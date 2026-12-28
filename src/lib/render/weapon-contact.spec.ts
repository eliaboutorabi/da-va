import { readFileSync } from 'node:fs';
import { Mesh, Vector3, Texture } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { fittedCostume } from './fitted';
import { Director } from './direction';
import { expect, test } from 'vitest';
import { createMatch, FPS } from '../game/combat';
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

test.each(ids.flatMap((id) => [true, false].map((fitted) => ({ id, fitted }))))(
	'$id sweeps the striking end through the opponent throughout active ticks (fitted $fitted)',
	async ({ id, fitted }) => {
		// Exercise the actual bracers and fitted grips, and the lighter fallback
		// used while a scan is unavailable. All distances are in world space.
		async function load() {
			const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
			gltf.register(() => ({
				name: 'EXT_texture_webp',
				loadTexture: () => Promise.resolve(new Texture())
			}));
			const { scene } = await gltf.parseAsync(
				new Uint8Array(readFileSync(`static/models/${id}.glb`)).buffer,
				''
			);
			return fittedCostume(
				{ scene },
				{ name: id === 'rostam' ? 'Rostam' : id === 'zahak' ? 'Zahak' : id }
			);
		}
		const model = createFighter(id, fitted ? await load() : undefined);
		const match = createMatch(id, 'rostam');
		const shot = new Director(false).frame(match, true);
		const hand = model.root.getObjectByName('rear fingers') as Mesh | undefined;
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
						if (fitted) model.animateFace(match, shot, 0, 0);
						wrist.set(0, -1, 0).applyQuaternion(fist.quaternion);
						forearm.set(0, -1, 0).applyQuaternion(arm.quaternion);
						maxBend = Math.max(maxBend, wrist.angleTo(forearm));
						if (tick >= 0) maxTurn = Math.max(maxTurn, previous.angleTo(fist.quaternion));
						previous.copy(fist.quaternion);
						const active = tick - move.startup;
						if (active < 0 || active >= move.active) continue;
						blade.localToWorld(tip.fromArray(point));
						expect(blade.visible).toBe(true);
						if (fitted) {
							const pose = hand!.morphTargetInfluences!;
							// The fist stays closed through both diagonal grip shapes.
							expect(pose[2] + pose[8] + pose[9]).toBe(1);
							const center = hand!.localToWorld(new Vector3(0, -7, 3));
							expect(center.distanceTo(blade.getWorldPosition(wrist))).toBeLessThan(0.001);
						}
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
	}
);
