import { expect, test } from 'vitest';
import { createMatch, FPS } from '../game/combat';
import { speeds } from '../game/moves';
import { ids } from '../game/types';
import { createFighter, type Costume } from './fighter';

// Keep the same rig used by a fitted costume. The scanned meshes aren't
// needed to measure the motion of their drivers, in local centimetres.
const drivers: Costume = () => ({ sync() {}, dispose() {} });

test.each(ids)('%s gathers its guard with a step into range and settles without sliding', (id) => {
	const actor = createFighter(id, drivers);
	const [fighter, opponent] = createMatch(id, 'rostam').fighters;
	const hips = actor.root.getObjectByName('torso')!.position;
	const head = actor.root.getObjectByName('head')!.position;
	const hands = ['rear', 'lead'].map((side) => {
		const hand = actor.root.getObjectByName(side + ' fist')!.position;
		const boot = actor.root.getObjectByName(side + ' boot')!.position;
		return { hand, boot, planted: boot.clone(), previous: hand.clone() };
	});
	const heights = [0, 0];
	let slide = 0,
		step = 0,
		clearance = Infinity;
	try {
		fighter.x = 0;
		for (let tick = 0; tick < 300; tick++) {
			fighter.time = tick / FPS;
			opponent.x = 2.46 - 1.28 * Math.min(1, Math.max(0, (tick - 120) / 40));
			actor.pose(fighter, 1, opponent);
			const settled = tick < 120 || tick >= 180;
			for (const { hand, previous, boot, planted } of hands) {
				if (!tick || tick === 180) planted.copy(boot);
				if (settled) {
					slide = Math.max(slide, planted.distanceTo(boot));
					heights[tick < 120 ? 0 : 1] += (hand.y - hips.y) / 240;
				}
				if (tick) step = Math.max(step, previous.distanceTo(hand));
				clearance = Math.min(clearance, hand.distanceTo(head));
				previous.copy(hand);
			}
		}
		expect(slide).toBeLessThan(0.05);
		expect(step).toBeLessThan(5);
		expect(clearance).toBeGreaterThan(38);
		expect(heights[1]).toBeGreaterThan(heights[0] + 5);
	} finally {
		actor.dispose();
	}
});

// Measure movement in arena space. A planted boot must translate exactly
// against the fighter, including a shorter retreat and mirrored scale.
test.each(ids)('%s keeps the support foot planted advancing and retreating', (id) => {
	const actor = createFighter(id, drivers);
	const [fighter] = createMatch(id, 'rostam').fighters;
	const boots = ['rear', 'lead'].map((side) => {
		const position = actor.root.getObjectByName(side + ' boot')!.position;
		return { position, previous: position.clone() };
	});
	let maxDrift = 0;
	try {
		for (const facing of [1, -1] as const) {
			for (const sign of [1, -1]) {
				fighter.facing = facing;
				const travel = speeds[id] * facing * (sign > 0 ? 1 : -0.78);
				let plants = 0;
				for (let tick = -15; tick < 90; tick++) {
					fighter.time += 1 / FPS;
					fighter.action = tick < 0 ? 'idle' : 'walk';
					fighter.moving = tick < 0 ? 0 : sign;
					actor.pose(fighter);
					for (const { position, previous } of boots) {
						if (tick > 12 && position.y < 9.900001 && previous.y < 9.900001) {
							const relative = (position.x - previous.x) * actor.root.scale.x;
							maxDrift = Math.max(maxDrift, Math.abs(travel + relative));
							plants++;
						}
						previous.copy(position);
					}
				}
				expect(plants).toBeGreaterThan(58);
			}
		}
		expect(maxDrift).toBeLessThan(0.001);
	} finally {
		actor.dispose();
	}
});

test.each(ids)('%s relaxes the fingers and follows a high or low opponent with the head', (id) => {
	const actor = createFighter(id, drivers);
	const [fighter, opponent] = createMatch(id, id).fighters;
	const head = actor.root.getObjectByName('head')!;
	const hands = ['rear', 'lead'].map((side) => actor.root.getObjectByName(side + ' fist')!);
	const peak = [0, 0];
	let high = 0;
	try {
		fighter.x = 0;
		opponent.x = 2.4;
		for (let tick = 0; tick < 300; tick++) {
			fighter.time = tick / FPS;
			opponent.y = tick < 240 ? 0 : tick < 270 ? 1 : 0;
			opponent.crouching = tick >= 270;
			actor.pose(fighter, 1, opponent);
			if (tick === 269) high = head.rotation.z;
			hands.forEach((hand, i) => {
				peak[i] = Math.max(peak[i], Number(hand.userData.gesture));
			});
		}
		expect(Math.min(...peak)).toBeGreaterThan(0.35);
		expect(high - head.rotation.z).toBeGreaterThan(0.28);
		fighter.action = 'block';
		for (let tick = 0; tick < 10; tick++) {
			fighter.time += 1 / FPS;
			actor.pose(fighter, 1, opponent);
		}
		for (const { userData } of hands) {
			expect(userData.gesture).toBe(0);
			expect(userData.guard).toBe(1);
		}
	} finally {
		actor.dispose();
	}
});

test('the fitted driver keeps combat props without generating a second costume', () => {
	for (const [name, expected] of [
		['jamshid', ['cup']],
		['fatemeh-khanum', ['cup']],
		['kaveh', ['mantle']],
		['barbad', ['mantle']],
		['rudabeh', ['Rudabeh braid']],
		['akvan', []],
		['simurgh', ['train', 'wing-1', 'wing1']],
		['manticore', ['tail', 'tail arc', 'sting']],
		['ezhdeha', ['tail', 'tail arc', 'tail blade']]
	] as const) {
		const model = createFighter(name, drivers);
		try {
			const props = model.root.children[0].children.filter((part) => part.userData.keepWithCostume);
			expect(props.map((part) => part.name).sort()).toEqual([...expected].sort());
		} finally {
			model.dispose();
		}
	}
});

test.each(['div-e-sepid', 'akvan', 'ezhdeha', 'manticore'] as const)(
	'%s keeps the guard outside its horns and muzzle',
	(id) => {
		const actor = createFighter(id, drivers);
		const [fighter, opponent] = createMatch(id, 'rostam').fighters;
		const head = actor.root.getObjectByName('head')!.position;
		const hands = ['rear', 'lead'].map(
			(side) => actor.root.getObjectByName(side + ' fist')!.position
		);
		try {
			fighter.action = 'block';
			let closest = Infinity;
			for (let i = 0; i < 60; i++) {
				fighter.time = i / FPS;
				fighter.crouching = i >= 30;
				actor.pose(fighter, 1, opponent);
				if (i >= 10) for (const hand of hands) closest = Math.min(closest, head.distanceTo(hand));
			}
			expect(closest).toBeGreaterThan(id === 'div-e-sepid' ? 45 : 38);
		} finally {
			actor.dispose();
		}
	}
);
