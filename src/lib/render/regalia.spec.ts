import { BufferGeometry, Float32BufferAttribute, Mesh } from 'three';
import { test, expect } from 'vitest';
import { drape } from './regalia';

test('silk lags behind a dash while the attachment stays fixed, including after resets', () => {
	const geometry = new BufferGeometry();
	const points = new Float32BufferAttribute([0, 0, -14, 0, -15, -18, 0, -56, -30], 3);
	geometry.setAttribute('position', points);
	const train = drape(new Mesh(geometry), 'train');
	const rest = points.array.slice();
	const t = 1 / 60;
	for (let i = 0; i < 18; i++) train(i * t, t, 1, 1);
	expect(points.array.slice(0, 3)).toEqual(rest.slice(0, 3));
	const extent = points.getZ(2) - rest[8];
	expect(extent).toBeLessThan(-5);
	expect(Math.abs(points.getZ(1) - rest[5])).toBeLessThan(Math.abs(extent));
	const frozen = points.array.slice();
	train(17 * t, 0, -1, 1);
	expect(points.array).toEqual(frozen);
	train(0, -17 * t, 0, 1);
	expect(points.array).toEqual(rest);
	geometry.dispose();
});
