import { Vector3 } from 'three';
import { expect, test } from 'vitest';
import { createMatch, step } from '../game/combat';
import { ids, neutral } from '../game/types';
import { createFighter, type Costume } from './fighter';

const fitted: Costume = () => ({ sync() {}, dispose() {} });

test.each(ids)('%s takes the impact while the combat clock is stopped', (id) => {
	const actor = createFighter(id, fitted);
	const head = actor.root.getObjectByName('head')!;
	const wrist = actor.root.getObjectByName('rear fist')!;
	const start = new Vector3(),
		frozen = new Vector3();
	try {
		for (const kind of ['punch', 'kick', 'uppercut', 'roundhouse', 'sweep'] as const) {
			const m = createMatch('rostam', id);
			m.phase = 'fight';
			const [opponent, fighter] = m.fighters;
			fighter.x = 0.47;
			opponent.x = -0.47;
			let at = -1,
				travel = 0,
				peak = 0;
			for (let i = -15; i < 40; i++) {
				const c = neutral();
				if (i === 0) {
					c.punch = kind === 'punch' || kind === 'uppercut';
					c.kick = !c.punch;
					c.right = kind === 'roundhouse';
					c.down = kind === 'uppercut' || kind === 'sweep';
				}
				step(m, [c, neutral()]);
				if (at >= 0 && fighter.progress > 0) break;
				const before = head.position.clone();
				actor.pose(fighter, 1, opponent, 1, 0, m.freeze);
				if (fighter.action !== 'hit') continue;
				if (at < 0) {
					at = fighter.time;
					start.copy(before);
					expect(head.position.distanceTo(start), kind).toBeGreaterThan(0.5);
				}
				expect(fighter.time).toBe(at);
				peak = Math.max(peak, head.position.distanceTo(before));
				travel = Math.max(travel, head.position.distanceTo(start));
				// Rendering again without another tick cannot advance an arm.
				frozen.copy(wrist.position);
				actor.pose(fighter, 1, opponent, 1, 0, m.freeze);
				expect(wrist.position.distanceTo(frozen), kind).toBeLessThan(0.001);
			}
			expect(travel, kind).toBeGreaterThan(5);
			expect(peak, kind).toBeLessThan(16);
		}
	} finally {
		actor.dispose();
	}
});

test.each(ids)('%s plants the front foot while the rear leg steps underneath', (id) => {
	const actor = createFighter(id, fitted);
	const m = createMatch('rostam', id);
	m.phase = 'fight';
	const [opponent, fighter] = m.fighters;
	fighter.x = 0.47;
	opponent.x = -0.47;
	const boot = actor.root.getObjectByName('lead boot')!;
	const rear = actor.root.getObjectByName('rear boot')!;
	const frontPoint = new Vector3(),
		rearPoint = new Vector3();
	let planted = 0,
		first = 0,
		slip = 0,
		lift = 0;
	try {
		for (let t = -8; t < 92; t++) {
			const c = neutral();
			c.down = c.punch = t === 0;
			step(m, [c, neutral()]);
			actor.pose(fighter, 1, opponent, 1, 0, m.freeze);
			if (fighter.action !== 'rise' || fighter.age < 3) continue;
			boot.getWorldPosition(frontPoint);
			rear.getWorldPosition(rearPoint);
			if (!planted++) first = frontPoint.x;
			slip = Math.max(slip, Math.abs(frontPoint.x - first));
			lift = Math.max(lift, rearPoint.y - frontPoint.y);
		}
		expect(planted).toBeGreaterThan(6);
		expect(slip).toBeLessThan(0.01);
		expect(lift).toBeGreaterThan(0.09);
	} finally {
		actor.dispose();
	}
});
