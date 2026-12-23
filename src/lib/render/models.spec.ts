import { Mesh, Vector3 } from 'three';
import { expect, test } from 'vitest';
import { ids } from '../game/types';
import { createFighter } from './fighter';
import { serpent } from './regalia';
import { fighterMaterial } from './material';

test.each(ids)('%s supplies a surface finish for every vertex in the rig', (id) => {
	const model = createFighter(id);
	try {
		model.root.traverse((part) => {
			if (!(part instanceof Mesh)) return;
			const { position, finish } = (part as Mesh).geometry.attributes;
			expect(finish.count).toBe(position.count);
			expect(finish.itemSize).toBe(1);
		});
	} finally {
		model.dispose();
	}
});

test.each(['gordafarid', 'rostam', 'zahak'] as const)(
	'%s has matching rounded elbow caps after limb scaling',
	(id) => {
		const model = createFighter(id);
		try {
			model.root.updateMatrixWorld();
			const arm = model.root.getObjectByName('lead arm') as Mesh;
			const forearm = model.root.getObjectByName('lead forearm') as Mesh;
			const elbow = forearm.getWorldPosition(new Vector3());
			const v = new Vector3();
			const radii: number[] = [];
			for (const bone of [arm, forearm]) {
				const { position, finish } = bone.geometry.attributes;
				let samples = 0;
				for (let i = 0; i < position.count; i++) {
					if (finish.getX(i) !== 1) continue;
					v.fromBufferAttribute(position, i);
					if (bone === arm ? v.y < -35 : v.y > 0) {
						radii.push(v.applyMatrix4(bone.matrixWorld).distanceTo(elbow));
						samples++;
					}
				}
				expect(samples).toBeGreaterThan(10);
			}
			expect(Math.max(...radii) - Math.min(...radii)).toBeLessThan(0.0001);
		} finally {
			model.dispose();
		}
	}
);

test('the viper opens its jaw during the approach and closes at contact', () => {
	const material = fighterMaterial();
	const parts: Mesh[] = [];
	try {
		const move = serpent((shape) => {
			const mesh = shape.mesh(material);
			parts.push(mesh);
			return mesh;
		}, 1);
		const jaw = parts.find((part) => part.name === 'lead viper jaw')!;
		const angle = (extension: number) => {
			move(new Vector3(), 0, extension, 0, 0, 0, 0, 0, 0);
			return jaw.rotation.z;
		};
		const rest = angle(0),
			open = angle(0.5),
			bite = angle(1);
		expect(jaw.parent?.name).toBe('lead viper');
		expect(open).toBeLessThan(rest - 0.15);
		expect(bite).toBeGreaterThan(rest);
	} finally {
		for (const mesh of parts) mesh.geometry.dispose();
		material.dispose();
	}
});
