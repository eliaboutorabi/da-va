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
			if (t >= release && tick <= 0) {
				highest = Math.max(highest, point.y);
				// The spear thrust stays at trunk height throughout the release.
				if (id === 'gordafarid') expect(tip.y).toBeLessThan(1.56);
			}
			if (tick === 0) {
				expect(highest - point.y).toBeGreaterThan(0.025);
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
