import { MeshPhongMaterial, Vector3 } from 'three';
import { expect, test } from 'vitest';
import { ids } from '../game/types';
import { weapon } from './armory';

test.each(ids)('%s keeps a palm-sized grip, reachable striking end and one indexed draw', (id) => {
	const material = new MeshPhongMaterial();
	const mesh = weapon(id, material);
	const { geometry } = mesh;
	const { position, normal, finish, color } = geometry.attributes;
	expect(mesh.material).toBe(material);
	expect(mesh.children).toHaveLength(0);
	expect(position.count).toBeLessThan(7000);
	expect(geometry.index?.count).toBeLessThan(36000);
	for (const attribute of [normal, finish, color]) expect(attribute.count).toBe(position.count);

	// Coordinates are in cm, with the fist centred at the origin. The
	// damage trail follows the striking end even on off-axis weapons.
	const tip = new Vector3().fromArray(mesh.userData.tip as number[]);
	let grip = 0;
	let nearest = Infinity;
	const p = new Vector3();
	for (let i = 0; i < position.count; i++) {
		p.fromBufferAttribute(position, i);
		if (Math.abs(p.y) <= 6) grip = Math.max(grip, Math.hypot(p.x, p.z));
		nearest = Math.min(nearest, p.distanceTo(tip));
	}
	expect(grip).toBeGreaterThan(1);
	expect(grip).toBeLessThan(3.5);
	expect(tip.y).toBeGreaterThanOrEqual(65);
	expect(nearest).toBeLessThan(9);
	geometry.dispose();
	material.dispose();
});
