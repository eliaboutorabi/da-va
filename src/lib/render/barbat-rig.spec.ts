import { expect, test } from 'vitest';
import { Vector3, type Mesh } from 'three';
import { createMatch, step, SUPER_FREEZE } from '../game/combat';
import { neutral } from '../game/types';
import { barbatScore } from '../barbat-score';
import { createFighter } from './fighter';

test.each(['victory', 'special', 'down', 'forward', 'super'] as const)(
	'Barbad keeps both hands on the barbat for each %s note',
	(action) => {
		const model = createFighter('barbad', () => ({ sync() {}, dispose() {} }));
		const match = createMatch('barbad', 'rostam');
		const [player, rival] = match.fighters;
		player.meter = 100;
		player.wins = 1;
		match.phase = 'fight';
		rival.x = 3;
		const neck = model.root.getObjectByName('mantle')!;
		const fret = model.root.getObjectByName('lead fist') as Mesh;
		const pick = model.root.getObjectByName('rear fist') as Mesh;
		const point = new Vector3();
		const notes = new Set<number>();
		try {
			for (let frame = -5; frame < 150; frame++) {
				const c = neutral();
				if (frame === 0) {
					if (action === 'victory') rival.health = 0;
					else if (action === 'super') c.super = true;
					else {
						c.special = true;
						c.right = action === 'forward';
						c.down = action === 'down';
					}
				}
				step(match, [c, neutral()]);
				model.pose(player, 1, rival, Math.max(0, frame / SUPER_FREEZE));
				if (player.action !== action) continue;
				const beat = action === 'victory' ? match.phaseFrame : player.age - player.move!.startup;
				if (!barbatScore[action]!.some(([tick]) => tick === beat)) continue;
				notes.add(beat);
				expect(neck.visible).toBe(true);
				model.root.updateMatrixWorld(true);
				const local = (hand: Mesh, y: number, z: number) => {
					point.set(0, y, z).applyQuaternion(hand.quaternion).add(hand.position);
					neck.worldToLocal(neck.parent!.localToWorld(point));
					// Project into the soundboard's coordinates: bridge at -12,
					// frets from 17 to 45 and the first peg at 43.
					const u = 1 - point.x,
						v = point.y - 29;
					return {
						across: 0.71 * u - 0.704 * v,
						along: 0.704 * u + 0.71 * v,
						depth: -point.z - 30.5
					};
				};
				const lead = local(fret, -7.15, 3.55);
				const rear = local(pick, -9.6, 6.7);
				expect(lead.along).toBeGreaterThan(20);
				expect(lead.along).toBeLessThan(37);
				expect(Math.abs(lead.across)).toBeLessThan(1);
				expect(Math.abs(lead.depth)).toBeLessThan(3);
				expect(Math.abs(rear.across)).toBeLessThan(2);
				expect(rear.along).toBeGreaterThan(-10);
				expect(rear.along).toBeLessThan(-2);
			}
			expect(notes.size).toBe(barbatScore[action]!.length);
		} finally {
			model.dispose();
		}
	}
);
