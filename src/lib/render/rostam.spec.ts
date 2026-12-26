import { readFileSync } from 'node:fs';
import { Box3, Mesh, SkinnedMesh, Texture, Vector3, type BufferGeometry } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { expect, test } from 'vitest';
import { createMatch } from '../game/combat';
import { Director } from './direction';
import { createFighter } from './fighter';
import { viperPair } from './vipers';
import { zahakCostume } from './zahak';
import { rostamCostume } from './rostam';

async function costume(id: 'rostam' | 'zahak') {
	const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
	loader.register(() => ({
		name: 'EXT_texture_webp',
		loadTexture: () => Promise.resolve(new Texture())
	}));
	const parse = async (name: string) => {
		const file = readFileSync(`static/models/${name}.glb`);
		return (await loader.parseAsync(new Uint8Array(file).buffer, '')).scene;
	};
	const scene = await parse(id);
	const face = new Texture(),
		hands = new Texture();
	return id === 'rostam'
		? rostamCostume(scene, face, hands)
		: zahakCostume({ scene, face, hands }, viperPair(await parse('zahak-viper')), new Texture());
}

test.each(['rostam', 'zahak'] as const)(
	'%s keeps the articulated hands and planted boots on the live skeleton',
	async (id) => {
		const skin = await costume(id);
		const name = id === 'rostam' ? 'Rostam' : 'Zahak';
		const actor = createFighter(id, skin);
		const model = actor.root.getObjectByName(name) as SkinnedMesh<BufferGeometry>;
		const weapon = actor.root.getObjectByName('weapon')!;
		const match = createMatch(id, id === 'rostam' ? 'zahak' : 'rostam');
		const [hero, opponent] = match.fighters;
		const shot = new Director(false).frame(match, true);
		const p = new Vector3(),
			box = new Box3();
		const palms = ['rear', 'lead'].map((side, i) => ({
			joint: model.skeleton.getBoneByName(i ? 'HandL' : 'HandR')!,
			fingers: actor.root.getObjectByName(side + ' fingers') as Mesh
		}));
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
				for (const { joint, fingers } of palms) {
					expect(fingers.visible).toBe(true);
					expect(
						joint
							.getWorldPosition(p)
							.distanceTo(new Vector3().setFromMatrixPosition(fingers.matrixWorld))
					).toBeLessThan(0.012);
					box.makeEmpty();
					for (let i = 0; i < fingers.geometry.attributes.position.count; i++)
						box.expandByPoint(fingers.getVertexPosition(i, p));
					if (joint.name === 'HandR' && weapon.visible) {
						const point = fingers.worldToLocal(weapon.getWorldPosition(p));
						expect(box.clone().expandByScalar(-2).containsPoint(point)).toBe(true);
						expect(point.distanceTo(new Vector3(0, -7, 3))).toBeLessThan(0.001);
					}
					if (joint.name === 'HandR' && action === 'punch') {
						expect(fingers.morphTargetInfluences!.every((v) => v === 0)).toBe(true);
					}
					const span = box.getSize(p).multiply(fingers.scale).toArray().map(Math.abs);
					expect(Math.min(...span)).toBeGreaterThan(5);
					expect(Math.max(...span)).toBeLessThan(26);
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
		expect(actor.root.getObjectByName(name)).toBeUndefined();
	}
);

test('a second Zahak shares the mesh but retains an independent skeleton and cape', async () => {
	const factory = await costume('zahak');
	const a = createFighter('zahak', factory);
	const b = createFighter('zahak', factory);
	const body = a.root.getObjectByName('Zahak') as SkinnedMesh;
	const other = b.root.getObjectByName('Zahak') as SkinnedMesh;
	let released = 0;
	body.geometry.addEventListener('dispose', () => released++);
	const battle = createMatch('zahak', 'zahak');
	const shot = new Director(false).frame(battle, true);
	try {
		expect(other.geometry).toBe(body.geometry);
		expect(other.skeleton).not.toBe(body.skeleton);
		expect(other.skeleton.bones).toHaveLength(22);
		for (const name of ['Zahak cape', 'lead viper', 'rear viper neck']) {
			expect(a.root.getObjectsByProperty('name', name)).toHaveLength(1);
			expect(a.root.getObjectByName(name)).not.toBe(b.root.getObjectByName(name));
		}
		a.animateFace(battle, shot, 0, 0.6);
		expect(body.morphTargetInfluences?.[0]).toBeCloseTo(0.6);
		expect(other.morphTargetInfluences?.[0]).toBe(0);
		a.dispose();
		expect(released).toBe(0);
		b.pose(battle.fighters[1], 1, battle.fighters[0]);
		b.animateFace(battle, shot, 1);
		b.root.updateMatrixWorld(true);
		other.computeBoundingBox();
		const box = other.boundingBox!.clone().applyMatrix4(other.matrixWorld);
		expect(Math.abs(box.min.y)).toBeLessThan(0.01);
		expect(box.max.y).toBeGreaterThan(1.9);
	} finally {
		b.dispose();
	}
	expect(released).toBe(1);
	expect(b.root.getObjectByName('Zahak cape')).toBeUndefined();
	expect(b.root.getObjectByName('Zahak')).toBeUndefined();
});
