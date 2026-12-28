import { Vector3 } from 'three';
import { expect, test } from 'vitest';
import { FPS, step } from '../game/combat';
import { weapons } from '../game/moves';
import { practicePair } from '../game/training';
import { ids, neutral } from '../game/types';
import { holdFrame, windTicks } from '../game/weapon-charge';
import { createFighter } from './fighter';
import { strikingPoint } from './weapon-wake';

test.each(ids)('%s loads the grip at a standstill and swings through the timed contact', (id) => {
	const match = practicePair(id, 'rostam');
	const [f, opponent] = match.fighters;
	const { reach, advance, startup, active } = weapons[id];
	opponent.x = f.x + reach + advance + 0.32;
	const actor = createFighter(id, () => ({ sync() {}, dispose() {} }));
	const fist = actor.root.getObjectByName('rear fist')!;
	const blade = actor.root.getObjectByName('weapon')!;
	const tip = new Vector3();
	const drawn = new Vector3();
	const ready = new Vector3();
	const full = holdFrame(id) + windTicks(id);
	const hold = { ...neutral(), weapon: true };
	const rest = neutral();
	const contacts = new Set<number>();
	try {
		actor.pose(f, 1, opponent);
		const previous = fist.quaternion.clone();
		for (let tick = 0; tick < full + 70; tick++) {
			step(match, [tick < full ? hold : rest, rest]);
			actor.pose(f, 1, opponent);
			expect(fist.quaternion.angleTo(previous)).toBeLessThan(Math.PI / 3);
			previous.copy(fist.quaternion);
			if (f.action !== 'weapon') break;
			if (f.weaponHolding) {
				expect(blade.scale.y).toBeCloseTo(1, 2);
				if (f.weaponTicks === 1) fist.getWorldPosition(drawn);
				if (f.weaponCharge === 1) {
					expect(fist.getWorldPosition(new Vector3()).distanceTo(drawn)).toBeGreaterThan(0.05);
					expect(strikingPoint(f, actor.root, ready)).toBe(true);
				}
			}
			// The released attack has a longer recovery. Match its actual
			// first active tick and hold contact through hitstop and follow-up.
			if (f.age >= startup && f.age < startup + active) {
				contacts.add(f.age);
				expect(f.weaponPerfect).toBe(true);
				expect(strikingPoint(f, actor.root, tip)).toBe(true);
				expect(tip.x * f.facing).toBeGreaterThan(reach - 0.49);
				expect(tip.distanceTo(ready)).toBeGreaterThan(0.6);
				expect(Math.abs(tip.z)).toBeLessThan(0.32);
				expect(tip.y).toBeGreaterThan(1);
				expect(tip.y).toBeLessThan(1.62);
			}
		}
		expect(contacts.size).toBe(active);
		expect(f.action).toBe('idle');
	} finally {
		actor.dispose();
	}
});

test('Kaveh keeps the hammer head behind his face while closing guard', () => {
	const match = practicePair('kaveh', 'rostam');
	const [f, opponent] = match.fighters;
	const actor = createFighter('kaveh', () => ({ sync() {}, dispose() {} }));
	const hammer = actor.root.getObjectByName('weapon')!;
	const face = actor.root.getObjectByName('head')!;
	const center = new Vector3();
	try {
		for (let tick = 0; tick < 180; tick++) {
			f.time += 1 / FPS;
			opponent.x = f.x + 2.6 - Math.min(1.4, tick / 80);
			actor.pose(f, 1, opponent);
			center.set(0, 53, 0).applyQuaternion(hammer.quaternion).add(hammer.position);
			expect(face.position.x - center.x).toBeGreaterThan(30);
		}
	} finally {
		actor.dispose();
	}
});
