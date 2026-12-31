import { Vector3 } from 'three';
import { expect, test } from 'vitest';
import { createMatch, step } from '../game/combat';
import { ids, neutral } from '../game/types';
import { weapons } from '../game/moves';
import { holdFrame, windTicks } from '../game/weapon-charge';
import { createFighter } from './fighter';

test.each(ids)('%s lifts and plants the lead foot, then checks the weapon on a miss', (id) => {
	const m = createMatch(id, 'rostam');
	const [a, b] = m.fighters;
	a.x = -1.875;
	b.x = 1.875;
	m.phase = 'fight';
	const model = createFighter(id, () => ({ sync() {}, dispose() {} }));
	const blade = model.root.getObjectByName('weapon')!;
	const foot = model.root.getObjectByName('lead boot')!;
	const anchor = model.root.getObjectByName('rear boot')!;
	const rear = new Vector3(),
		planted = new Vector3();
	const tip = new Vector3(),
		last = new Vector3(),
		landing = new Vector3(),
		point = new Vector3();
	const release = holdFrame(id) + windTicks(id);
	const start = weapons[id].startup;
	let highest = 0,
		peak = 0,
		checked = false;
	try {
		for (let t = -9; t < release + start + 26; t++) {
			const c = neutral();
			c.weapon = t >= 0 && t < release;
			step(m, [c, neutral()]);
			model.root.position.set(a.x, a.y, 0);
			model.pose(a, 1, b, 1, 0, m.freeze);
			if (a.action !== 'weapon') continue;
			const tick = a.age - start;
			blade.localToWorld(tip.fromArray(blade.userData.tip as number[]));
			foot.getWorldPosition(point);
			// The trailing leg pushes against the floor while loading,
			// then lifts the heel as the lead leg takes the weight.
			anchor.getWorldPosition(rear);
			if (t === holdFrame(id)) planted.copy(rear);
			if (t > holdFrame(id) && t <= release) expect(rear.distanceTo(planted)).toBeLessThan(0.01);

			if (t >= release && tick <= 0) {
				highest = Math.max(highest, point.y);
				// The spear thrust stays at trunk height throughout the release.
				if (id === 'gordafarid') expect(tip.y).toBeLessThan(1.56);
			}
			if (tick === 0) {
				expect(highest - point.y).toBeGreaterThan(0.025);
				expect(rear.y - planted.y).toBeGreaterThan(0.025);
				// The tip must still be travelling when it meets the target.
				expect(tip.distanceTo(last)).toBeGreaterThan(0.07);
				landing.copy(tip);
			}
			if (tick > 0) peak = Math.max(peak, tip.distanceTo(last));
			if (tick === 10) {
				expect(tip.distanceTo(landing)).toBeGreaterThan(0.1);
				checked = true;
			}
			last.copy(tip);
		}
		expect(checked).toBe(true);
		expect(peak).toBeLessThan(0.46);
	} finally {
		model.dispose();
	}
});

test.each(ids)('%s checks the stroke on guard and only on guard', (id) => {
	const m = createMatch(id, 'rostam');
	const [a, b] = m.fighters;
	a.x = -0.6;
	b.x = 0.6;
	m.phase = 'fight';
	const models = [true, false].map(() => createFighter(id, () => ({ sync() {}, dispose() {} })));
	const points = models.map(() => new Vector3());
	const hips = models.map((m) => m.root.getObjectByName('torso')!);
	let deflected = false;
	let separation = 0;
	try {
		for (let t = -10; t < 60; t++) {
			const c = neutral(),
				d = neutral();
			c.weapon = t === 0;
			d.block = true;
			step(m, [c, d]);
			if (m.events.some((e) => e.type === 'block')) {
				expect(a.weaponGuardAt).toBe(a.age);
				deflected = true;
			}
			if (deflected && a.action !== 'weapon') break;
			for (const [index, model] of models.entries()) {
				// Compare the same actors and spacing, varying only the resistance.
				model.root.position.set(a.x, a.y, 0);
				model.pose(index ? { ...a, weaponGuardAt: undefined } : a, 1, b, 1, 0, m.freeze);
				const blade = model.root.getObjectByName('weapon')!;
				blade.localToWorld(points[index].fromArray(blade.userData.tip as number[]));
			}
			const gap = points[0].distanceTo(points[1]);
			if (deflected && a.age === a.weaponGuardAt! + 5) {
				// A blocked blow rocks the attacker back onto the trailing
				// leg. The hand must not take all the impulse on its own.
				expect(hips[1].position.x - hips[0].position.x).toBeGreaterThan(6);
			}
			if (!deflected || a.age === a.weaponGuardAt) expect(gap).toBeCloseTo(0, 5);
			else if (a.age - a.weaponGuardAt! <= 6) separation = Math.max(gap, separation);
		}
		expect(deflected).toBe(true);
		expect(separation).toBeGreaterThan(0.12);
		expect(a.weaponGuardAt).toBeUndefined();
	} finally {
		for (const model of models) model.dispose();
	}
});

test.each(ids)('%s takes the load through the knee while the charged hit is held', (id) => {
	const m = createMatch(id, 'rostam');
	const [a, b] = m.fighters;
	m.phase = 'fight';
	a.x = -1.03;
	b.x = 1.03;
	const release = holdFrame(id) + windTicks(id) + 2;
	const model = createFighter(id, () => ({ sync() {}, dispose() {} }));
	const hips = model.root.getObjectByName('torso')!;
	const blade = model.root.getObjectByName('weapon')!;
	const point = new Vector3(),
		tip = new Vector3(),
		first = new Vector3();
	let standing = 0,
		previous = 0,
		measured = false;
	try {
		for (let t = -8; t < release + 32; t++) {
			const c = neutral();
			c.weapon = t >= 0 && t < release;
			step(m, [c, neutral()]);
			model.root.position.set(a.x, a.y, 0);
			model.pose(a, 1, b, 1, 0, m.freeze);
			if (!m.freeze && !standing) continue;
			const height = hips.getWorldPosition(point).y;
			blade.localToWorld(tip.fromArray(blade.userData.tip as number[]));
			if (!standing) {
				standing = previous = height;
				first.copy(tip);
			}
			// Body continues to compress, with the edge still in contact.
			expect(previous - height).toBeGreaterThanOrEqual(-0.001);
			expect(previous - height).toBeLessThan(0.01);
			expect(tip.distanceTo(first)).toBeLessThan(0.08);
			previous = height;
			if (!m.freeze) {
				expect(standing - height).toBeGreaterThan(0.03);
				measured = true;
				break;
			}
		}
		expect(measured).toBe(true);
	} finally {
		model.dispose();
	}
});
