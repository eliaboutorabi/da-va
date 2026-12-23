import { readFileSync } from 'node:fs';
import { Box3, SkinnedMesh, Texture, Vector3, type BufferGeometry } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { expect, test } from 'vitest';
import { createMatch } from '../game/combat';
import { Director } from './direction';
import { createFighter } from './fighter';
import { rostamCostume } from './rostam';

test('Rostam keeps both fists and planted boots on the live skeleton and frees the weapon hand', async () => {
	// Parse the actual shipping skin. Only pixel decoding needs a browser.
	const file = readFileSync('static/models/rostam.glb');
	const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
	loader.register(() => ({
		name: 'EXT_texture_webp',
		loadTexture: () => Promise.resolve(new Texture())
	}));
	const { scene } = await loader.parseAsync(new Uint8Array(file).buffer, '');
	const skin = rostamCostume(scene, new Texture(), new Texture());
	const actor = createFighter('rostam', skin);
	const model = actor.root.getObjectByName('Rostam') as SkinnedMesh<BufferGeometry>;
	const weapon = actor.root.getObjectByName('weapon')!;
	const match = createMatch('rostam', 'zahak');
	const [hero, opponent] = match.fighters;
	const shot = new Director(false).frame(match, true);
	const p = new Vector3(),
		box = new Box3();
	const { skinIndex, skinWeight, position } = model.geometry.attributes;
	const fists = ['HandR', 'HandL'].map((name) => {
		const joint = model.skeleton.getBoneByName(name)!;
		const index = model.skeleton.bones.indexOf(joint);
		const ids: number[] = [];
		for (let i = 0; i < position.count; i++)
			if (skinIndex.getX(i) === index && skinWeight.getX(i) > 0.95) ids.push(i);
		return { joint, ids };
	});
	try {
		expect(model.isSkinnedMesh).toBe(true);
		expect(actor.root.getObjectByName('torso')?.visible).toBe(false);
		for (const action of ['idle', 'punch', 'block', 'weapon', 'kick', 'super'] as const) {
			hero.action = action;
			hero.time += 1;
			hero.progress = action === 'idle' ? 0 : 0.4;
			actor.pose(hero, 1, opponent);
			actor.animateFace(match, shot, 0, 0.7);
			actor.root.updateMatrixWorld(true);
			expect(model.morphTargetInfluences?.[0]).toBeCloseTo(0.7);
			expect(weapon.visible).toBe(action === 'weapon');
			for (const { joint, ids } of fists) {
				const toJoint = joint.matrixWorld.clone().invert().multiply(model.matrixWorld);
				box.makeEmpty();
				for (const i of ids) box.expandByPoint(model.getVertexPosition(i, p).applyMatrix4(toJoint));
				const span = box.getSize(p);
				expect(Math.min(...span.toArray())).toBeGreaterThan(12);
				expect(Math.max(...span.toArray())).toBeLessThan(20);
			}
			model.computeBoundingBox();
			const bounds = model.boundingBox!.clone().applyMatrix4(model.matrixWorld);
			expect(bounds.min.y).toBeGreaterThan(-0.02);
			if (action === 'idle') {
				expect(bounds.min.y).toBeCloseTo(0, 1);
				expect(bounds.max.y).toBeGreaterThan(1.85);
			}
		}
	} finally {
		actor.dispose();
	}
	expect(actor.root.getObjectByName('Rostam')).toBeUndefined();
});
