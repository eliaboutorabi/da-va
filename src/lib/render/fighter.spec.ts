import { createMatch, step } from '../game/combat';
import { Box3, Mesh, Vector3 } from 'three';
import { expect, test } from 'vitest';
import { ids, neutral, type Action, type Pose } from '../game/types';
import { createFighter } from './fighter';
import { basics, moves, type Move } from '../game/moves';

const contact = (move: Move) => move.startup / (move.startup + move.active + move.recovery);

const rest: Pose = {
	action: 'idle',
	progress: 0,
	time: 0,
	facing: 1,
	airborne: false,
	crouching: false,
	moving: 0
};
test.each(ids)('%s holds floor contact and projects its strikes toward either opponent', (id) => {
	const model = createFighter(id);
	const bounds = new Box3();
	// setFromObject includes invisible geometry. In a closed punch the
	// unloaded open claws can project past the actual striking knuckles.
	function measure() {
		model.root.updateMatrixWorld();
		bounds.makeEmpty();
		model.root.traverseVisible((part) => {
			if (part instanceof Mesh) bounds.expandByObject(part, true);
		});
	}
	try {
		const checks: [Action, number, number][] = [
			['punch', contact(basics.punch), 1],
			['kick', contact(basics.kick), 1.14]
		];
		if (id === 'zahak') checks.push(['special', contact(moves.zahak.special), 2.35]);
		if (id === 'gordafarid') checks.push(['special', contact(moves.gordafarid.special), 1.33]);
		for (const facing of [-1, 1] as const) {
			for (const [action, progress, reach] of checks) {
				model.pose({ ...rest, action, progress, facing, time: progress });
				measure();
				const extension = facing > 0 ? bounds.max.x : -bounds.min.x;
				expect(Math.abs(extension - reach)).toBeLessThan(0.095);
				expect(Math.abs(bounds.min.y)).toBeLessThan(0.02);
			}
			for (let i = 0; i <= 16; i++) {
				model.pose({ ...rest, action: 'walk', moving: 1, time: i / 16, facing });
				measure();
				expect(Math.abs(bounds.min.y)).toBeLessThan(0.02);
			}
			model.pose({ ...rest, action: 'ko', facing, time: 2, progress: 1 });
			measure();
			expect(bounds.max.y).toBeLessThan(1.1);
			expect(bounds.min.y).toBeGreaterThan(-0.085);
		}
	} finally {
		model.dispose();
	}
});

test('Zahak keeps elbows behind his guard and palms aligned to the bracers', () => {
	const model = createFighter('zahak');
	try {
		for (const facing of [-1, 1] as const) {
			for (const side of ['rear', 'lead']) {
				const forearm = model.root.getObjectByName(side + ' forearm')!;
				const palm = model.root.getObjectByName(side + ' palm')!;
				const fist = model.root.getObjectByName(side + ' fist')!;
				for (const action of [
					'idle',
					'walk',
					'punch',
					'cross',
					'special',
					'super',
					'block'
				] as const) {
					for (let i = 0; i <= 16; i++) {
						model.pose({ ...rest, action, progress: i / 16, facing, time: i / 8 });
						const wrist = palm.visible ? palm : fist;
						const axis = new Vector3(0, palm.visible ? 1 : -1, 0).applyQuaternion(wrist.quaternion);
						const shaft = wrist.position.clone().sub(forearm.position);
						expect(shaft.length()).toBeGreaterThan(15);
						expect(axis.dot(shaft.normalize())).toBeGreaterThan(0.96);
						expect(fist.visible).toBe(!palm.visible);
						if (action === 'idle') {
							expect(palm.visible).toBe(true);
							expect(palm.position.x - forearm.position.x).toBeGreaterThan(10);
						}
					}
				}
			}
		}
	} finally {
		model.dispose();
	}
});

test('a punch can chain from the contact pose into an opposite cross and an arcing uppercut', () => {
	const model = createFighter('rostam');
	const rear = model.root.getObjectByName('rear fist')!;
	const lead = model.root.getObjectByName('lead fist')!;
	try {
		model.pose({ ...rest, action: 'punch', progress: contact(basics.punch), time: 6 / 60 });
		const previous = rear.position.clone();
		model.pose({ ...rest, action: 'cross', progress: 0, time: 7 / 60 });
		expect(rear.position.distanceTo(previous)).toBeLessThan(20);
		model.pose({ ...rest, action: 'cross', progress: contact(basics.cross), time: 15 / 60 });
		expect(lead.position.x).toBeGreaterThan(previous.x);
		expect(rear.position.x).toBeLessThan(50);
		model.pose({ ...rest, action: 'uppercut', progress: contact(basics.uppercut), time: 27 / 60 });
		const chin = rear.position.clone();
		model.pose({ ...rest, action: 'uppercut', progress: 16 / 34, time: 31 / 60 });
		expect(rear.position.y - chin.y).toBeGreaterThan(20);
		expect(rear.position.x).toBeLessThan(chin.x);
	} finally {
		model.dispose();
	}
});

test('Kaveh keeps hold of his hammer and strikes the floor during the super', () => {
	const model = createFighter('kaveh');
	const weapon = model.root.getObjectByName('weapon')!;
	const fist = model.root.getObjectByName('rear fist')!;
	const bounds = new Box3();
	const slam = contact(moves.kaveh.super);
	try {
		for (const progress of [0, slam / 2, slam, 0.75, 1]) {
			model.pose({ ...rest, action: 'super', time: progress, progress });
			expect(weapon.position.distanceTo(fist.position)).toBeLessThan(10);
			weapon.updateWorldMatrix(true, false);
			bounds.setFromObject(weapon, true);
			if (progress === 0) expect(bounds.max.y).toBeGreaterThan(1.9);
			if (progress === slam) expect(Math.abs(bounds.min.y)).toBeLessThan(0.02);
		}
	} finally {
		model.dispose();
	}
});

test.each(ids)(
	'%s keeps rigid limbs and clears the head and rib cage throughout every attack',
	(id) => {
		const model = createFighter(id);
		const head = model.root.getObjectByName('head')!;
		const torso = model.root.getObjectByName('torso')!;
		const axis = new Vector3(),
			offset = new Vector3();
		const limbs = ['rear', 'lead'].map((side) => {
			const part = (name: string) => model.root.getObjectByName(side + ' ' + name)!;
			const arm = part('arm'),
				forearm = part('forearm'),
				hand = part('fist');
			const thigh = part('thigh'),
				knee = part('shin'),
				foot = part('boot');
			const segments = [
				[arm, forearm],
				[forearm, hand],
				[thigh, knee],
				[knee, foot]
			].map(([a, b]) => ({ a, b, length: a.position.distanceTo(b.position) }));
			return { forearm, hand, segments, lastWrist: hand.quaternion.clone() };
		});
		let drift = 0,
			closestFace = Infinity,
			closestRibs = Infinity,
			maxRoll = 0;
		try {
			const attacks = { ...basics, ...moves[id] };
			// Sample actual simulation ticks, including the release and recovery
			// frames where a pole flip can be invisible on the impact keyframe.
			for (const action of Object.keys(attacks) as (keyof typeof attacks)[]) {
				const move = attacks[action];
				const duration = move.startup + move.active + move.recovery;
				for (let i = 0; i <= duration; i++) {
					model.pose({ ...rest, action, progress: i / duration, time: i / 60 });
					axis.set(0, 1, 0).applyQuaternion(torso.quaternion);
					for (const { forearm, hand, segments, lastWrist } of limbs) {
						for (const { a, b, length } of segments)
							drift = Math.max(drift, Math.abs(a.position.distanceTo(b.position) - length));
						closestFace = Math.min(closestFace, hand.position.distanceTo(head.position));
						for (const center of [forearm.position, hand.position]) {
							offset.subVectors(center, torso.position);
							offset.addScaledVector(axis, -Math.max(0, Math.min(52, offset.dot(axis))));
							closestRibs = Math.min(closestRibs, offset.length());
						}
						if (i > 0) maxRoll = Math.max(maxRoll, lastWrist.angleTo(hand.quaternion));
						lastWrist.copy(hand.quaternion);
					}
				}
			}
			expect(drift).toBeLessThan(1e-4);
			expect(closestFace).toBeGreaterThan(20);
			expect(closestRibs).toBeGreaterThan(20);
			expect(maxRoll).toBeLessThan(Math.PI / 2);
		} finally {
			model.dispose();
		}
	}
);

test('lead boots plant in separate lanes and an attack tracks a crouching opponent', () => {
	const a = createFighter('zahak'),
		b = createFighter('rostam');
	const left = { ...rest, x: -0.59, y: 0 };
	const right = { ...rest, x: 0.59, y: 0, facing: -1 as const };
	try {
		a.pose(left, 1, right);
		b.pose(right, 1, left);
		const ankle = (actor: typeof a) => actor.root.getObjectByName('lead boot')!.position;
		expect(Math.abs(ankle(a).z - ankle(b).z)).toBeGreaterThan(20);
		const punch = { ...left, action: 'punch' as const, progress: contact(basics.punch) };
		a.pose(punch, 1, right);
		const fist = a.root.getObjectByName('rear fist')!;
		const high = fist.position.y;
		a.pose(punch, 1, { ...right, crouching: true });
		expect(fist.position.y).toBeLessThan(high - 20);
	} finally {
		a.dispose();
		b.dispose();
	}
});

test('the White Div raises his arms during the super close-up with a paused pose clock', () => {
	const model = createFighter('div-e-sepid');
	const wrist = model.root.getObjectByName('rear fist')!;
	const state = { ...rest, action: 'super' as const, time: 1 / 60 };
	try {
		const start = wrist.position.y;
		const last = wrist.quaternion.clone();
		let rotation = 0;
		for (let frame = 0; frame <= 24; frame++) {
			model.pose(state, 1, undefined, frame / 24);
			rotation = Math.max(rotation, last.angleTo(wrist.quaternion));
			last.copy(wrist.quaternion);
		}
		expect(wrist.position.y - start).toBeGreaterThan(50);
		expect(rotation).toBeLessThan(Math.PI / 2);
	} finally {
		model.dispose();
	}
});

test('Zahak stops the serpent bite at a close rival and respects the range at a distance', () => {
	const model = createFighter('zahak');
	try {
		const viper = model.root.getObjectByName('lead viper')!;
		for (const gap of [1.18, 2.46, 4.25]) {
			for (const facing of [1, -1] as const) {
				model.pose(
					{
						...rest,
						action: 'special',
						progress: contact(moves.zahak.special),
						facing,
						x: 0,
						y: 0
					},
					1,
					{ ...rest, x: facing * gap, y: 0 }
				);
				const bite = viper.position.x / 100;
				expect(bite).toBeGreaterThan(Math.min(gap, 2.67) - 0.5);
				expect(bite).toBeLessThan(Math.min(gap, 2.67) - 0.25);
			}
		}
	} finally {
		model.dispose();
	}
});

test.each(ids)('%s sweeps the rear hand below the shoulder without a one-frame reversal', (id) => {
	const actor = createFighter(id);
	const hand = actor.root.getObjectByName('rear fist')!;
	const previous = hand.quaternion.clone();
	try {
		for (const low of [true, false]) {
			const battle = createMatch(id, id === 'rostam' ? 'zahak' : 'rostam');
			battle.phase = 'fight';
			const [fighter, rival] = battle.fighters;
			fighter.x = -0.62;
			rival.x = 0.62;
			let rotation = 0;
			for (let tick = -3; tick < 62; tick++) {
				const player = neutral();
				if (tick === 0) {
					player.kick = true;
					player.down = low;
					player.right = !low;
				}
				step(battle, [player, neutral()]);
				actor.pose(fighter, 1, rival);
				if (tick === 0) expect(fighter.action).toBe(low ? 'kick' : 'roundhouse');
				if (tick >= 0) rotation = Math.max(rotation, previous.angleTo(hand.quaternion));
				previous.copy(hand.quaternion);
			}
			expect(rotation).toBeLessThan(Math.PI / 3);
		}
	} finally {
		actor.dispose();
	}
});
