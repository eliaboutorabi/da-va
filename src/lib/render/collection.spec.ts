import { readFileSync } from 'node:fs';
import { Box3, SkinnedMesh, Texture, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { expect, test } from 'vitest';
import { createMatch } from '../game/combat';
import { ids } from '../game/types';
import { Director } from './direction';
import { createFighter } from './fighter';
import { fittedCostume } from './fitted';
import { stature } from './stature';

// Rostam and Zahak have their own fitted-asset tests and grip calibration.
const fitted = ids.filter((id) => id !== 'rostam' && id !== 'zahak');

test.each(fitted)('%s keeps the fitted skin, weapon grip and facial rig aligned', async (id) => {
	const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
	loader.register(() => ({
		name: 'EXT_texture_webp',
		loadTexture: () => Promise.resolve(new Texture())
	}));
	const file = readFileSync(`static/models/${id}.glb`);
	const { scene } = await loader.parseAsync(new Uint8Array(file).buffer, '');
	const factory = fittedCostume({ scene }, { name: id });
	const a = createFighter(id, factory);
	const b = createFighter(id, factory);
	const first = a.root.getObjectByName(id) as SkinnedMesh;
	const second = b.root.getObjectByName(id) as SkinnedMesh;
	const visible = (name: string) => a.root.getObjectByName(name)!.visible;
	const battle = createMatch(id, id);
	const [hero, rival] = battle.fighters;
	const shot = new Director(false).frame(battle, true);
	const weapon = a.root.getObjectByName('weapon')!;
	let released = 0;
	first.geometry.addEventListener('dispose', () => released++);
	try {
		expect(first.skeleton.bones).toHaveLength(id === 'fatemeh-khanum' ? 38 : 22);
		expect(first.skeleton).not.toBe(second.skeleton);
		expect(first.geometry).toBe(second.geometry);
		expect(visible('torso')).toBe(false);
		const { skinIndex, skinWeight, position } = first.geometry.attributes;
		const points = new Vector3();
		for (const side of ['R', 'L']) {
			const joint = first.skeleton.getBoneByName('Hand' + side)!;
			const slot = first.skeleton.bones.indexOf(joint);
			const bounds = new Box3();
			for (let i = 0; i < position.count; i++) {
				if (skinIndex.getX(i) === slot && skinWeight.getX(i) > 0.9)
					bounds.expandByPoint(points.fromBufferAttribute(position, i));
			}
			const extents = bounds.getSize(points);
			expect(Math.min(...extents.toArray())).toBeGreaterThan(7);
			expect(Math.max(...extents.toArray())).toBeLessThan(29);
			const grip: unknown = joint.userData.grip;
			expect(grip).toEqual([expect.any(Number), expect.any(Number), expect.any(Number)]);
			const socket = new Vector3().fromArray(grip as number[]);
			const origin = new Vector3().setFromMatrixPosition(
				first.skeleton.boneInverses[slot].clone().invert()
			);
			expect(bounds.clone().expandByScalar(1).containsPoint(origin.add(socket))).toBe(true);
		}
		for (const action of [
			'idle',
			'punch',
			'kick',
			'crouch',
			'block',
			'weapon',
			'special',
			'super',
			'victory'
		] as const) {
			hero.action = action;
			hero.crouching = action === 'crouch' || action === 'block';
			hero.progress = action === 'idle' ? 0 : 0.39;
			hero.time += 1;
			a.pose(hero, 1, rival);
			a.animateFace(battle, shot, 0, 0.6);
			a.root.updateMatrixWorld(true);
			expect(first.morphTargetInfluences?.[0]).toBeCloseTo(0.6);
			expect(second.morphTargetInfluences?.[0]).toBe(0);
			expect(
				first.skeleton.bones.every((bone) => bone.matrixWorld.elements.every(Number.isFinite))
			).toBe(true);
			if (action === 'idle') {
				first.computeBoundingBox();
				const box = first.boundingBox!.clone().applyMatrix4(first.matrixWorld);
				expect(Math.abs(box.min.y)).toBeLessThan(0.035);
				expect(box.max.y).toBeGreaterThan(1.72 * stature(id));
			}
			if (action === 'weapon') {
				expect(weapon.visible).toBe(true);
				const hand = first.skeleton.getBoneByName('HandR')!;
				const target = new Vector3()
					.fromArray(hand.userData.grip as number[])
					.applyMatrix4(hand.matrixWorld);
				expect(target.distanceTo(weapon.getWorldPosition(points))).toBeLessThan(0.001);
			}
		}
	} finally {
		a.dispose();
		b.dispose();
	}
	expect(released).toBe(1);
});
