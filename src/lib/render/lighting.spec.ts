import { Group, MeshStandardMaterial, PlaneGeometry, Vector3, Vector4 } from 'three';
import { expect, test } from 'vitest';
import { GroundShadow } from './ground-shadow';
import { finishScan } from './scan-material';

test('each grounded sole mirrors its ankle, releases on lift and rebinds on a roster swap', () => {
	const plane = new PlaneGeometry(1, 1);
	const shadow = new GroundShadow(plane);
	const root = new Group();
	const a = new Group(),
		b = new Group();
	a.name = 'lead boot';
	b.name = 'rear boot';
	root.add(a, b);
	root.position.x = 1.25;
	a.position.set(34, 9, 20);
	b.position.set(-50, 9, -15);
	a.rotation.y = Math.PI / 2;
	const uniforms = shadow.material.uniforms;
	const foot = uniforms.left.value as Vector4,
		pressure = uniforms.weight.value as Vector3;
	try {
		for (const sign of [1, -1]) {
			root.scale.set(sign * 0.01, 0.01, 0.01);
			shadow.track(root, 1.25, 0);
			expect(foot.x).toBeCloseTo(sign * 0.385);
			expect(foot.y).toBeCloseTo(0.2);
			expect(foot.z).toBeCloseTo(sign);
			expect(pressure.toArray()).toEqual([1, 1, 1]);
		}
		a.position.y = 104;
		shadow.track(root, 1.25, 0);
		expect(pressure.x).toBeLessThan(0.02);
		expect(pressure.y).toBe(1);
		root.position.y = 1;
		shadow.track(root, 1.25, 1);
		expect(pressure.y).toBeLessThan(0.02);
		expect(pressure.z).toBeLessThan(0.4);
		shadow.track(new Group(), 0, 0);
		expect(pressure.toArray()).toEqual([0, 0, 1]);
	} finally {
		shadow.material.dispose();
		plane.dispose();
	}
});

test('surface detail preserves the glTF normal orientation and portrait shader cache keys', () => {
	const a = new MeshStandardMaterial(),
		b = a.clone();
	a.normalScale.set(0.72, -0.72);
	a.customProgramCacheKey = () => 'hero';
	b.customProgramCacheKey = () => 'king';
	try {
		finishScan(a, 'rostam');
		finishScan(b, 'zahak');
		expect(a.customProgramCacheKey()).not.toEqual(b.customProgramCacheKey());
		expect(a.normalScale.y).toBeLessThan(0);
		expect(a.normalScale.y).toBeCloseTo(-a.normalScale.x);
	} finally {
		a.dispose();
		b.dispose();
	}
});
