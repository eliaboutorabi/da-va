import { expect, test } from 'vitest';
import { createMatch, step, SUPER_FREEZE } from '../game/combat';
import { ids, neutral } from '../game/types';
import { createFighter } from './fighter';

test.each(ids)('%s winds up the super smoothly and releases without reversing the elbow', (id) => {
	const actor = createFighter(id, () => ({ sync() {}, dispose() {} }));
	const joints = ['rear forearm', 'lead forearm', 'rear fist', 'lead fist'].map((name) => {
		const part = actor.root.getObjectByName(name)!;
		const position = part.position.clone();
		return { part, position, velocity: position.clone(), delta: position.clone() };
	});
	try {
		for (const gap of [1.25, 2.8]) {
			const match = createMatch(id, 'rostam');
			match.phase = 'fight';
			const [f, rival] = match.fighters;
			f.x = -gap / 2;
			rival.x = gap / 2;
			f.meter = 100;
			let wind = 0,
				release = 0,
				impact = false;
			for (let tick = -15; tick < 190; tick++) {
				const c = neutral();
				c.super = tick === 0;
				step(match, [c, neutral()]);
				if (tick > 0 && f.action !== 'super') break;
				actor.pose(f, 1, rival, tick / SUPER_FREEZE);
				impact ||= f.action === 'super' && f.age === f.move?.startup;
				for (const { part, position, velocity, delta } of joints) {
					delta.subVectors(part.position, position);
					// During close-up, bound total travel. At full speed a hit can
					// be fast but the elbow should never flip its bend in one tick.
					if (tick >= 0 && tick <= SUPER_FREEZE) wind = Math.max(wind, delta.length());
					if (tick > SUPER_FREEZE) release = Math.max(release, velocity.distanceTo(delta));
					velocity.copy(delta);
					position.copy(part.position);
				}
			}
			expect(impact).toBe(true);
			expect(wind).toBeLessThan(18);
			expect(release).toBeLessThan(32);
		}
	} finally {
		actor.dispose();
	}
});
