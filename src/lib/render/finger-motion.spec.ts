import { Box3, Group, SkinnedMesh, Vector3 } from 'three';
import { expect, test } from 'vitest';
import { FPS, createMatch } from '../game/combat';
import { ids } from '../game/types';
import { makeHands } from './gesture';

// Use skin assignments instead of mesh vertex numbers. Each landmark
// is the outermost part of a fingertip in the open hand.
function fingertips(mesh: SkinnedMesh) {
	const { anatomy, skinIndex, skinWeight } = mesh.geometry.attributes;
	return [3, 6, 9, 12, 15].map((slot) => {
		let index = -1,
			distance = 0;
		for (let i = 0; i < anatomy.count; i++) {
			if (anatomy.getW(i) > 2 || skinIndex.getX(i) !== slot || skinWeight.getX(i) < 0.9) continue;
			const reach = Math.hypot(anatomy.getX(i), anatomy.getY(i));
			if (reach > distance) {
				distance = reach;
				index = i;
			}
		}
		expect(index).toBeGreaterThanOrEqual(0);
		return index;
	});
}

test.each(ids)(
	'%s flexes all five digits independently while guarding and holds at hitstop',
	(id) => {
		const group = new Group(),
			hands = makeHands(id, group);
		const [f] = createMatch(id, 'rostam').fighters;
		const wrist = new Group();
		wrist.userData.guard = 1;
		const lead = hands.attach(1, new Group(), wrist);
		const hand = group.getObjectByName('lead fingers') as SkinnedMesh;
		const tips = fingertips(hand);
		const span = tips.map(() => new Box3());
		const current = new Vector3();
		const previous = tips.map(() => new Vector3());
		let travel = 0,
			asymmetry = 0;
		try {
			for (let tick = 0; tick < 300; tick++) {
				f.time = tick / FPS;
				f.action = tick < 150 ? 'idle' : 'block';
				lead.pose(f, 0);
				for (const [i, tip] of tips.entries()) {
					hand.getVertexPosition(tip, current);
					if ((tick >= 15 && tick < 150) || tick > 165) {
						travel = Math.max(travel, current.distanceTo(previous[i]));
						if (tick > 165) span[i].expandByPoint(current);
					}
					previous[i].copy(current);
				}
				// The ring and index fingers must rotate independently of the
				// pose blend and must not simply follow the wrist as a rigid unit.
				const { bones } = hand.skeleton;
				asymmetry = Math.max(
					asymmetry,
					Math.abs(bones[6].matrixWorld.elements[6] - bones[12].matrixWorld.elements[6])
				);
				if (tick % 13 === 0) {
					lead.pose(f, 0);
					for (const [i, tip] of tips.entries()) {
						expect(hand.getVertexPosition(tip, current).distanceTo(previous[i])).toBeLessThan(1e-6);
					}
				}
			}
			expect(asymmetry).toBeGreaterThan(0.03);
			expect(travel).toBeLessThan(0.65);
			for (const box of span) expect(box.getSize(current).length()).toBeGreaterThan(0.7);
		} finally {
			hands.dispose();
		}
	}
);

test('Barbad presses a different fret on the next note without shifting the hand anchor', () => {
	const group = new Group(),
		hands = makeHands('barbad', group);
	const [f] = createMatch('barbad', 'rostam').fighters;
	const wrist = new Group();
	wrist.userData.strings = 1;
	f.action = 'victory';
	const lead = hands.attach(1, new Group(), wrist);
	const hand = group.getObjectByName('lead fingers') as SkinnedMesh;
	const [, index, middle] = fingertips(hand);
	const anchor = new Vector3(),
		rest = new Vector3(),
		p = new Vector3();
	const k = hand.skeleton.bones;
	try {
		for (let tick = 0; tick <= 45; tick++) {
			f.time = tick / FPS;
			wrist.userData.noteTick = tick;
			const grip = lead.pose(f, 0);
			if (!tick) {
				anchor.copy(grip);
				hand.getVertexPosition(index, rest);
			}
			expect(grip.distanceTo(anchor)).toBeLessThan(1e-5);
			if (tick === 27) {
				expect(hand.getVertexPosition(index, p).distanceTo(rest)).toBeGreaterThan(0.5);
				expect(Math.abs(k[9].matrixWorld.elements[6])).toBeLessThan(0.01);
				hand.getVertexPosition(middle, rest);
			}
		}
		expect(hand.getVertexPosition(middle, p).distanceTo(rest)).toBeGreaterThan(0.5);
		expect(Math.abs(k[6].matrixWorld.elements[6])).toBeLessThan(0.01);
	} finally {
		hands.dispose();
	}
});
