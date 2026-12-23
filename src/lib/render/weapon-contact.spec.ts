import { Vector3 } from 'three';
import { expect, test } from 'vitest';
import { FPS } from '../game/combat';
import { weapons } from '../game/moves';
import { ids, type Pose } from '../game/types';
import { createFighter } from './fighter';

const idle: Pose = {
	action: 'idle',
	progress: 0,
	time: 0,
	facing: 1,
	moving: 0,
	airborne: false,
	crouching: false
};

test.each(ids)('%s sweeps the striking end through the opponent throughout active ticks', (id) => {
	const model = createFighter(id);
	const blade = model.root.getObjectByName('weapon')!;
	const fist = model.root.getObjectByName('rear fist')!;
	const arm = model.root.getObjectByName('rear forearm')!;
	const tip = new Vector3(),
		wrist = new Vector3(),
		forearm = new Vector3();
	const move = weapons[id];
	const duration = move.startup + move.active + move.recovery;
	const previous = fist.quaternion.clone();
	const point = blade.userData.tip as number[];
	let maxBend = 0,
		maxTurn = 0;
	try {
		for (const facing of [1, -1] as const) {
			for (const low of [false, true]) {
				const rival = {
					...idle,
					id: 'rostam' as const,
					crouching: low,
					x: facing * move.reach,
					y: 0
				};
				let startY = 0;
				// Approach and recover one simulation tick at a time. A single
				// keyframe will miss a wrist still catching up from the windup.
				for (let tick = -2; tick <= duration + 1; tick++) {
					const armed = tick >= 0 && tick < duration;
					model.pose(
						{
							...idle,
							x: 0,
							y: 0,
							action: armed ? 'weapon' : 'idle',
							facing,
							progress: armed ? tick / duration : 0,
							time: tick / FPS
						},
						1,
						rival
					);
					wrist.set(0, -1, 0).applyQuaternion(fist.quaternion);
					forearm.set(0, -1, 0).applyQuaternion(arm.quaternion);
					maxBend = Math.max(maxBend, wrist.angleTo(forearm));
					if (tick >= 0) maxTurn = Math.max(maxTurn, previous.angleTo(fist.quaternion));
					previous.copy(fist.quaternion);
					const active = tick - move.startup;
					if (active < 0 || active >= move.active) continue;
					blade.localToWorld(tip.fromArray(point));
					expect(blade.visible).toBe(true);
					expect(tip.x * facing).toBeGreaterThan(move.reach - 0.49);
					expect(Math.abs(tip.z)).toBeLessThan(0.32);
					expect(tip.y).toBeGreaterThan(low ? 0.72 : 1);
					expect(tip.y).toBeLessThan(low ? 1.31 : 1.62);
					if (!active) startY = tip.y;
					if (active === move.active - 1) expect(tip.y).toBeLessThan(startY - 0.045);
				}
			}
		}
		expect(maxBend).toBeLessThan(Math.PI / 6);
		expect(maxTurn).toBeLessThan(Math.PI / 3);
	} finally {
		model.dispose();
	}
});
