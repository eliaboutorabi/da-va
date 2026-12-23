import type { BufferGeometry } from 'three';

// Rigid parts keep their own lighting in recesses. Voxelize once at load time
// so deeply nested armour and face details don't need a screen-space pass.
export function bakeOcclusion(geometry: BufferGeometry) {
	const point = geometry.getAttribute('position'),
		normal = geometry.getAttribute('normal'),
		ink = geometry.getAttribute('color');
	if (!point || !normal || !ink || point.count < 100) return;
	geometry.computeBoundingBox();
	const { min, max } = geometry.boundingBox!;
	const step = Math.max(1.18, (max.x - min.x) / 50, (max.y - min.y) / 50, (max.z - min.z) / 50);
	const w = 12 + Math.ceil((max.x - min.x) / step),
		h = 12 + Math.ceil((max.y - min.y) / step),
		d = 12 + Math.ceil((max.z - min.z) / step);
	const volume = new Uint8Array(w * h * d);
	const pos = new Float32Array(3 * point.count);
	const index = (x: number, y: number, z: number) => (x | 0) + w * ((y | 0) + h * (z | 0));
	for (let i = 0; i < point.count; i++) {
		const x = (pos[i * 3] = (point.getX(i) - min.x) / step + 5);
		const y = (pos[i * 3 + 1] = (point.getY(i) - min.y) / step + 5);
		const z = (pos[i * 3 + 2] = (point.getZ(i) - min.z) / step + 5);
		volume[index(x, y, z)] = 1;
	}
	for (let i = 0; i < point.count; i++) {
		const x = pos[i * 3],
			y = pos[i * 3 + 1],
			z = pos[i * 3 + 2];
		const a = normal.getX(i),
			b = normal.getY(i),
			c = normal.getZ(i);
		const near = index(x + 1.45 * a, y + 1.45 * b, z + 1.45 * c);
		const far = index(x + 2.6 * a, y + 2.6 * b, z + 2.6 * c);
		const neighbors =
			volume[far - w] +
			volume[far + w] +
			volume[far - 1] +
			volume[far + 1] +
			volume[far + w * h] +
			volume[far - w * h];
		const ao = Math.max(0.31, 1 - 0.21 * volume[near] - 0.115 * volume[far] - 0.083 * neighbors);
		ink.setXYZ(i, ink.getX(i) * ao, ink.getY(i) * ao, ink.getZ(i) * ao);
	}
}
