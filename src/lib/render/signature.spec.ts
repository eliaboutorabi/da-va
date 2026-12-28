import { describe, expect, test } from 'vitest';
import { createMatch, step } from '../game/combat';
import { ids, neutral } from '../game/types';
import { moves } from '../game/moves';
import { createFighter } from './fighter';

describe.each(ids)('%s signature attacks', (id) => {
	test.each(['special', 'forward', 'down'] as const)(
		'%s moves through its startup, contact and recovery',
		(action) => {
			const actor = createFighter(id, () => ({ sync() {}, dispose() {} }));
			const joints = ['rear fist', 'lead fist', 'rear forearm', 'lead forearm'].map((name) => {
				const bone = actor.root.getObjectByName(name)!;
				const prev = bone.position.clone();
				return { bone, prev, delta: prev.clone(), velocity: prev.clone() };
			});
			try {
				const match = createMatch(id, 'rostam');
				match.phase = 'fight';
				const [f, rival] = match.fighters;
				f.x = -0.77;
				rival.x = 0.77;
				const move = moves[id][action];
				let speed = 0,
					velocityChange = 0,
					travel = 0,
					contact = false,
					frozen = 0;
				for (let frame = -18; frame < 110; frame++) {
					const c = neutral();
					if (frame === 0) {
						c.special = true;
						c.right = action === 'forward';
						c.down = action === 'down';
					}
					const time = f.time;
					step(match, [c, neutral()]);
					if (frame > 0 && f.action !== action) break;
					actor.pose(f, 1, rival);
					contact ||= f.action === action && f.age === move.startup;
					for (const j of joints) {
						j.delta.subVectors(j.bone.position, j.prev);
						if (frame >= 0) {
							const distance = j.delta.length();
							if (f.time === time) frozen = Math.max(frozen, distance);
							else {
								speed = Math.max(speed, distance);
								velocityChange = Math.max(velocityChange, j.velocity.distanceTo(j.delta));
								travel += distance;
							}
						}
						if (f.time !== time) j.velocity.copy(j.delta);
						j.prev.copy(j.bone.position);
					}
				}
				// At 60 Hz a wrist can travel a forearm length when a punch lands,
				// but must never skip an entire arm or reverse a full stroke in one tick.
				expect(speed).toBeLessThan(35);
				expect(velocityChange).toBeLessThan(33);
				expect(frozen).toBeLessThan(1e-4);
				expect(contact).toBe(true);
				expect(travel).toBeGreaterThan(80);
			} finally {
				actor.dispose();
			}
		}
	);
});
