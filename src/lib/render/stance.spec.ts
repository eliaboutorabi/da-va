import { expect, test } from 'vitest';
import { createMatch, FPS } from '../game/combat';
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
