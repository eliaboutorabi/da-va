import { Line3, Vector3 } from 'three';
import { expect, test } from 'vitest';
import { createMatch, FPS, step } from '../game/combat';
import { neutral } from '../game/types';
import { basics } from '../game/moves';
import { createFighter, type Costume } from './fighter';

const fitted: Costume = () => ({ sync() {}, dispose() {} });

test.each([1, -1] as const)('Rostam keeps his forearms under his guard facing %i', (facing) => {
	const model = createFighter('rostam', fitted);
	const [f, opponent] = createMatch('rostam', 'zahak').fighters;
	const joint = (name: string) => model.root.getObjectByName(name)!.position;
	f.facing = facing;
	f.x = 0;
	opponent.x = facing * 1.28;
	try {
		for (let tick = 0; tick < 180; tick++) {
			f.time = tick / FPS;
			if (tick === 90) f.action = 'block';
			model.pose(f, 1, opponent);
			if (tick < 15 || (tick >= 90 && tick < 110)) continue;
			for (const side of ['lead', 'rear']) {
				const hand = joint(side + ' fist');
				const elbow = joint(side + ' forearm');
				expect(hand.y - elbow.y).toBeGreaterThan(6);
				if (f.action === 'block') expect(joint('head').y - hand.y).toBeLessThan(32);
			}
		}
	} finally {
		model.dispose();
	}
});

test('captured guard loops hold in hitstop and stay continuous over a long idle', () => {
	const model = createFighter('rostam', fitted);
	const original = createFighter('rostam', fitted, false);
	const [f] = createMatch('rostam', 'zahak').fighters;
	const hand = model.root.getObjectByName('lead fist')!;
	const previous = hand.position.clone();
	const rotation = hand.quaternion.clone();
	let maxTravel = 0,
		maxAngle = 0,
		range = 0;
	try {
		for (let i = 0; i <= FPS * 12; i++) {
			f.time = i / FPS;
			model.pose(f);
			if (!i) {
				original.pose(f);
				expect(
					hand.position.distanceTo(original.root.getObjectByName('lead fist')!.position)
				).toBeGreaterThan(9);
			} else {
				maxTravel = Math.max(maxTravel, hand.position.distanceTo(previous));
				maxAngle = Math.max(maxAngle, hand.quaternion.angleTo(rotation));
			}
			range = Math.max(range, hand.position.y);
			previous.copy(hand.position);
			rotation.copy(hand.quaternion);
			if (i % 17 === 0) {
				model.pose(f);
				expect(hand.position.distanceTo(previous)).toBeLessThan(0.0001);
				expect(hand.quaternion.angleTo(rotation)).toBeLessThan(0.0001);
			}
		}
		expect(range).toBeGreaterThan(125);
		expect(maxTravel).toBeLessThan(4);
		expect(maxAngle).toBeLessThan(0.25);
	} finally {
		model.dispose();
		original.dispose();
	}
});

test.each(['punch', 'cross', 'uppercut'] as const)(
	'%s keeps the opposite hand clear of the coat during contact',
	(action) => {
		const model = createFighter('rostam', fitted);
		const [f, other] = createMatch('rostam', 'zahak').fighters;
		const hand = model.root.getObjectByName((action === 'cross' ? 'rear' : 'lead') + ' fist')!;
		const hip = model.root.getObjectByName('torso')!;
		f.x = 0;
		other.x = 1.3;
		const move = basics[action];
		try {
			for (let i = -10; i <= move.startup + move.active; i++) {
				f.time += 1 / FPS;
				if (i >= 0) {
					f.action = action;
					f.move = move;
					f.progress = i / (move.startup + move.active + move.recovery);
				}
				model.pose(f, 1, other);
				if (i < move.startup) continue;
				expect(hand.position.y - hip.position.y).toBeGreaterThan(43);
				expect(hand.position.x - hip.position.x).toBeGreaterThan(26);
				expect(Math.abs(hand.position.z)).toBeGreaterThan(24);
			}
		} finally {
			model.dispose();
		}
	}
);

test.each(['kick', 'roundhouse'] as const)(
	'%s clears the knee and reconverges on the original contact point',
	(action) => {
		const model = createFighter('rostam', fitted);
		const original = createFighter('rostam', fitted, false);
		const [f, other] = createMatch('rostam', 'zahak').fighters;
		const foot = model.root.getObjectByName('rear boot')!;
		const target = original.root.getObjectByName('rear boot')!;
		const hand = model.root.getObjectByName('rear fist')!;
		const knee = model.root.getObjectByName('rear shin')!;
		const shin = new Line3(knee.position, foot.position);
		const fingers = new Vector3(),
			nearest = new Vector3();
		const move = basics[action];
		const duration = move.startup + move.active + move.recovery;
		try {
			for (const distance of [1.18, 1.55, 2.56]) {
				f.x = 0;
				other.x = distance;
				let difference = 0,
					clearance = Infinity;
				for (let i = -30; i < duration; i++) {
					f.time += 1 / FPS;
					f.move = i < 0 ? undefined : move;
					f.action = i < 0 ? 'idle' : action;
					f.progress = Math.max(0, i / duration);
					model.pose(f, 1, other);
					original.pose(f, 1, other);
					if (i < 0) continue;
					fingers.set(0, -11, 0).applyQuaternion(hand.quaternion).add(hand.position);
					shin.closestPointToPoint(fingers, true, nearest);
					clearance = Math.min(
						clearance,
						hand.position.distanceTo(knee.position),
						nearest.distanceTo(fingers)
					);
					const travel = foot.position.distanceTo(target.position);
					if (i < move.startup) difference = Math.max(difference, travel);
					else if (i < move.startup + move.active) {
						expect(travel).toBeLessThan(0.1);
						expect(hand.userData.kickGuard).toBe(1);
					}
				}
				expect(clearance).toBeGreaterThan(25);
				expect(difference).toBeGreaterThan(8);
			}
		} finally {
			model.dispose();
			original.dispose();
		}
	}
);

test('a confirmed roundhouse keeps its captured guard through launch and hitstop', () => {
	const game = createMatch('rostam', 'zahak');
	game.phase = 'fight';
	const [f, other] = game.fighters;
	f.x = -0.62;
	other.x = 0.62;
	const model = createFighter('rostam', fitted);
	const hand = model.root.getObjectByName('rear fist')!;
	const idle = neutral();
	let launched = 0;
	try {
		for (let i = 0; i < 90; i++) {
			step(game, [{ ...idle, kick: i === 10 || i === 26 }, idle]);
			model.pose(f, 1, other, 1, 0, game.freeze);
			if (
				f.action !== 'roundhouse' ||
				!other.knocked ||
				f.age > basics.roundhouse.startup + basics.roundhouse.active
			)
				continue;
			launched++;
			expect(hand.userData.kickGuard).toBe(1);
		}
		expect(launched).toBeGreaterThan(2);
	} finally {
		model.dispose();
	}
});
