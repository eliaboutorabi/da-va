import { Vector3 } from 'three';
import { expect, test } from 'vitest';
import { step } from '../game/combat';
import { practicePair } from '../game/training';
import { ids, neutral } from '../game/types';
import { holdFrame, windTicks } from '../game/weapon-charge';
import { createFighter } from './fighter';
import { strikingPoint } from './weapon-wake';

test.each(ids)('%s folds the swing at point blank to keep the striking end on the target', (id) => {
	const actor = createFighter(id, () => ({ sync() {}, dispose() {} }));
	try {
		const m = practicePair(id, 'zahak');
		const [me, other] = m.fighters,
			tip = new Vector3();
		const hold = { ...neutral(), weapon: true },
			rest = neutral();
		const gold = holdFrame(id) + windTicks(id);
		for (let t = 0; t < 65 && !m.freeze; t++) {
			step(m, [t < gold ? hold : rest, rest]);
			actor.pose(me, 1, other);
		}
		expect(m.freeze).toBe(12);
		expect(strikingPoint(me, actor.root, tip)).toBe(true);
		// In local world units, the striking end lands within the
		// defender's torso radius, including after a side switch.
		const offset = tip.x * me.facing - Math.abs(other.x - me.x);
		expect(offset).toBeGreaterThan(-0.31);
		expect(offset).toBeLessThan(0.15);
		expect(Math.abs(tip.z)).toBeLessThan(0.24);
		expect(tip.y).toBeGreaterThan(1.1);
		expect(tip.y).toBeLessThan(1.65);
	} finally {
		actor.dispose();
	}
});
