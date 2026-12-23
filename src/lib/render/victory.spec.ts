import { Matrix4, Mesh, PerspectiveCamera, Vector3 } from 'three';
import { expect, test } from 'vitest';
import { ids } from '../game/types';
import { createFighter } from './fighter';
import { victoryLens } from './victory';

test.each(ids)('%s keeps the face and crown inside the victory shot', (id) => {
	const model = createFighter(id);
	const point = new Vector3();
	const transform = new Matrix4();
	try {
		// Measure the posed vertices. A bounding box would include empty
		// corners far above the horns and the end of the hammer.
		for (const facing of [1, -1] as const) {
			for (let frame = 0; frame <= 150; frame += 10) {
				model.pose({
					action: 'victory',
					time: frame / 60,
					progress: Math.min(1, frame / 38),
					facing,
					moving: 0,
					airborne: false,
					crouching: false
				});
			}
			model.root.updateMatrixWorld(true);
			for (const aspect of [390 / 844, 1, 1.1, 16 / 9]) {
				const lens = victoryLens(id, aspect);
				const camera = new PerspectiveCamera(28, aspect, 0.1, 120);
				const distance = (lens.field * 0.5) / Math.tan((camera.fov * Math.PI) / 360);
				const radius = Math.sqrt(distance ** 2 - lens.elevation ** 2);
				camera.position.set(
					facing * radius * Math.sin(lens.yaw),
					lens.center + lens.elevation,
					radius * Math.cos(lens.yaw)
				);
				camera.lookAt(0, lens.center, 0);
				camera.updateMatrixWorld();
				const panel = aspect <= 1.4 ? 0.4 : 0.35;
				const portrait = aspect <= 1;
				const parts = id === 'kaveh' ? ['head', 'weapon'] : ['head'];
				for (const name of parts) {
					const bone = model.root.getObjectByName(name) as Mesh;
					expect(bone.visible).toBe(true);
					const vertices = bone.geometry.attributes.position;
					transform
						.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
						.multiply(bone.matrixWorld);
					let top = -Infinity,
						side = 0,
						bottom = Infinity;
					for (let i = 0; i < vertices.count; i++) {
						point.fromBufferAttribute(vertices, i).applyMatrix4(transform);
						top = Math.max(top, point.y);
						bottom = Math.min(bottom, point.y);
						side = Math.max(side, Math.abs(point.x));
					}
					const view = name + ' at ' + aspect.toFixed(2);
					expect(top, view).toBeLessThan(portrait ? 0.48 : 0.96);
					expect(bottom, view).toBeGreaterThan(portrait ? -0.4 : -0.92);
					expect(side, view).toBeLessThan((portrait ? 1 : 1 - panel) - 0.03);
				}
			}
		}
	} finally {
		model.dispose();
	}
});
