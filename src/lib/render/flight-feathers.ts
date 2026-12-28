import { DynamicDrawUsage, Mesh, Vector3 } from 'three';
import { Sculpt, type V3 } from './sculpt';
import { cos, giltLit, sin, type Path } from './mythic-relief';

type Part = (shape: Sculpt, name: string) => Mesh;

/** Simurgh's long primaries sweep back against the train at rest. On the
 * upstroke the vanes separate at their roots, with the longest feathers
 * lagging behind. Keep the quill and shaft together in a single draw. */
export function flightFeathers(side: number, part: Part) {
	const b = new Sculpt();
	const vanes: { start: number; x: number; y: number; fan: number; flex: number }[] = [];
	let vertex = 0;
	const ridge = new Vector3(),
		right = new Vector3(),
		normalAxis = new Vector3(0, 0.2, side).normalize();
	const center = new Vector3(),
		tangent = new Vector3();
	for (const [row, count, width, ink, shaft] of [
		[0, 14, 8.2, '#146b79', giltLit],
		[1, 13, 7.2, '#eec489', '#ae6c2d'],
		[2, 11, 6.7, '#a52c19', '#f7a441'],
		[3, 10, 5.1, '#dc561f', giltLit]
	] as const) {
		for (let i = 0; i < count; i++) {
			const u = i / (count - 1);
			const length = (1 - 0.18 * row) * (1 + 0.024 * sin(i * 2.3) - 0.011 * cos(i * 4.4));
			const root: V3 = [-4 - 20 * u, 1 + 16 * u - row, side * (2 + 16 * u + row * 1.7)];
			const tip: V3 = [
				-(42 + 53 * u + 16 * sin(3.4 * u)) * length,
				(-45 + 96 * u + 4 * u * u) * length + 4 * u - 1.15 * row,
				side * (9 + 41 * u + 9 * sin(Math.PI * u) + 4 * row)
			];
			const color =
				row === 0 ? ['#164755', '#257980', '#145768'][i % 3] : row === 2 && i % 2 ? '#7e2119' : ink;
			vanes.push({ start: vertex, x: root[0], y: root[1], fan: u, flex: length });
			// The outer vane has a fluted, uneven edge and a raised pale shaft.
			const rows = row === 0 ? 19 : 14;
			const line: Path = [];
			const base = new Vector3(...root),
				span = new Vector3(...tip).sub(base);
			const offset = new Vector3()
				.crossVectors(span, normalAxis)
				.normalize()
				.multiplyScalar(side * (-10 + 2.1 * row))
				.addScaledVector(normalAxis, 2.7 + row * 0.3);
			b.strip(color, rows, 8, (j, a, p) => {
				const v = j / (rows - 1);
				if (a === 0) {
					center
						.copy(base)
						.addScaledVector(span, v)
						.addScaledVector(offset, 4 * v * (1 - v));
					tangent
						.copy(span)
						.addScaledVector(offset, 4 * (1 - 2 * v))
						.normalize();
					right.crossVectors(tangent, normalAxis).normalize();
					ridge.crossVectors(right, tangent).normalize();
				}
				const strand = sin(j * 4.4 + i + Math.abs(sin(a)) * 2.7);
				const radius = width * (0.86 * sin(Math.PI * v) + 0.36 * (1 - v) + 0.012);
				const edge = Math.abs(sin(a));
				p.copy(center)
					.addScaledVector(right, sin(a) * radius * (1 + 0.09 * strand * edge))
					.addScaledVector(ridge, cos(a) * radius * (a === 0 ? 0.25 : 0.17))
					.addScaledVector(tangent, edge * radius * 0.32);
				if (a === 0) line.push([p.x, p.y, p.z, 0.39 * (1.07 - v)]);
				return (0.52 + v * 0.66 - 0.23 * edge + 0.17 * strand) * (v > 0.82 ? 1.18 : 1);
			});
			b.sweep(shaft, line, 4);
			vertex += (rows + 2) * (8 + 4);
		}
	}
	const mesh = part(b, 'wing' + side);
	const { position, normal } = mesh.geometry.attributes;
	const points = position.array.slice(),
		axes = normal.array.slice();
	if ('setUsage' in position) position.setUsage(DynamicDrawUsage);
	if ('setUsage' in normal) normal.setUsage(DynamicDrawUsage);
	mesh.frustumCulled = false;
	function spread(time: number, open: number, load: number) {
		for (let j = 0; j < vanes.length; j++) {
			const { start, x, y, fan, flex } = vanes[j];
			const end = vanes[j + 1]?.start ?? vertex;
			const pulse = sin(2.2 * time - 2.9 * fan - 0.97 * flex + 0.36 * side);
			const angle =
				(fan - 0.56) * (0.47 - 0.73 * open) + flex * (load * (0.54 + fan * 0.76) + 0.05 * pulse);
			const s = sin(angle),
				c = cos(angle);
			for (let i = start; i < end; i++) {
				const k = i * 3,
					dx = points[k] - x,
					dy = points[k + 1] - y;
				position.setXY(i, x + dx * c - dy * s, y + dx * s + dy * c);
				normal.setXY(i, axes[k] * c - axes[k + 1] * s, axes[k] * s + axes[k + 1] * c);
			}
		}
		position.needsUpdate = normal.needsUpdate = true;
	}
	return { mesh, spread };
}
