import { readFileSync } from 'node:fs';
import { Texture, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { expect, test } from 'vitest';
import { createMatch, FPS } from '../game/combat';
import { basics } from '../game/moves';
import { Director } from './direction';
import { createFighter } from './fighter';
import { fittedCostume } from './fitted';

test('the fitted pleats gather over a kick without flipping past the belt', async () => {
	const id = 'fatemeh-khanum';
	const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
	loader.register(() => ({
		name: 'EXT_texture_webp',
		loadTexture: () => Promise.resolve(new Texture())
	}));
	const { scene } = await loader.parseAsync(
		new Uint8Array(readFileSync(`static/models/${id}.glb`)).buffer,
		''
	);
	const model = createFighter(id, fittedCostume({ scene }, { name: id }));
	const match = createMatch(id, 'rostam');
	const [f, rival] = match.fighters;
	const shot = new Director(false).frame(match, true);
	const pelvis = model.root.getObjectByName('Pelvis')!;
	const folds = Array.from({ length: 16 }, (_, i) => model.root.getObjectByName('Pleat' + i)!);
	const normal = new Vector3(),
		cloth = new Vector3();
	try {
		for (const action of ['kick', 'roundhouse', 'block'] as const) {
			const move = action === 'block' ? undefined : basics[action];
			const duration = move ? move.startup + move.active + move.recovery : 24;
			let peak = 0,
				rest = 0;
			for (let i = -10; i < duration + 18; i++) {
				const active = i >= 0 && i < duration;
				f.action = active ? action : 'idle';
				f.crouching = f.action === 'block';
				f.progress = active ? i / duration : 0;
				f.time += 1 / FPS;
				model.pose(f, 1, rival);
				model.animateFace(match, shot, 0, 0);
				normal.setFromMatrixColumn(pelvis.matrix, 1).normalize();
				rest = 0;
				for (const fold of folds) {
					cloth.setFromMatrixColumn(fold.matrix, 1);
					const angle = normal.angleTo(cloth);
					peak = Math.max(peak, angle);
					rest = Math.max(rest, angle);
				}
			}
			expect(peak).toBeGreaterThan(0.95);
			expect(peak).toBeLessThan(action === 'block' ? 1.24 : Math.PI / 2);
			expect(rest).toBeLessThan(0.7);
		}
	} finally {
		model.dispose();
	}
});
