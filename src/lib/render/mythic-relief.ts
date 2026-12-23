import { Vector3 } from 'three';
import { Sculpt, alloys, jewel, sides, type V3 } from './sculpt';

export type Path = [number, number, number, number][];
export const TAU = Math.PI * 2;
export const { sin, cos, abs, max, min } = Math;
export const { gilt, giltLit, bronze } = alloys;
export const mix = (a: number, b: number, k: number) => a + (b - a) * k;
export const bell = (u: number, w: number) => Math.exp(-(u * u) / (w * w));
export const knot = (p: V3, w: number): Path[number] => [...p, w];
export const range = (n: number) => Array.from({ length: n + 1 }, (_, i) => i / n);
export type Surface = (angle: number, y: number, raise?: number) => V3;
type Station = [number, number, number, number?, number?];

/** A rounded profile shared by the hide and everything sewn onto it.
 * Cross sections can shift in Z as they narrow, e.g. around the Achilles. */
export function hide(
	b: Sculpt,
	ink: string,
	profile: Station[],
	n = 20,
	deform?: (angle: number, y: number) => number
): Surface {
	function radius(y: number) {
		let i = 0;
		while (i < profile.length - 2 && y > profile[i + 1][0]) i++;
		const a = profile[i],
			c = profile[i + 1],
			u = max(0, min(1, (y - a[0]) / (c[0] - a[0])));
		return [
			mix(a[1], c[1], u),
			mix(a[2], c[2], u),
			mix(a[3] ?? 0, c[3] ?? 0, u),
			mix(a[4] ?? 1, c[4] ?? 1, u)
		];
	}
	const point: Surface = (angle, y, raise = 0) => {
		const [w, d, z] = radius(y);
		const r = raise + (deform?.(angle, y) ?? 0);
		return [sin(angle) * (w + r), y, z + cos(angle) * (d + r)];
	};
	b.strip(ink, profile.length, n, (i, a, p) => {
		const y = profile[i][0];
		p.set(...point(a, y));
		return (profile[i][4] ?? 1) * (1 + 0.095 * (deform?.(a, y) ?? 0));
	});
	return point;
}

/** Cambers a feather, tuft or blade around its raised spine. The transverse
 * section stays normal to the arc from the root to the outermost barb. */
export function quill(
	b: Sculpt,
	ink: string,
	root: V3,
	end: V3,
	width: number,
	normal: V3,
	shaft?: string,
	bow = 1,
	thickness = 0.3,
	curve = 0,
	rows = 7
) {
	const a = new Vector3(...root),
		d = new Vector3(...end).sub(a);
	const n = new Vector3(...normal).normalize(),
		cross = new Vector3().crossVectors(d, n).normalize();
	const tangent = new Vector3(),
		right = new Vector3(),
		out = new Vector3(),
		center = new Vector3();
	const line: Path = [];
	b.strip(ink, rows, 8, (j, angle, p) => {
		const u = j / (rows - 1);
		if (angle === 0) {
			center
				.copy(a)
				.addScaledVector(d, u)
				.addScaledVector(n, 4 * bow * u * (1 - u))
				.addScaledVector(cross, 4 * curve * u * (1 - u));
			tangent
				.copy(d)
				.addScaledVector(n, 4 * bow * (1 - 2 * u))
				.addScaledVector(cross, 4 * curve * (1 - 2 * u))
				.normalize();
			right.crossVectors(tangent, n).normalize();
			out.crossVectors(right, tangent).normalize();
		}
		const w = width * (0.86 * sin(Math.PI * u) + 0.36 * (1 - u) + 0.022);
		const ridge = cos(angle) * w * thickness * (angle === 0 ? 1.36 : 1);
		p.copy(center)
			.addScaledVector(right, w * sin(angle))
			.addScaledVector(out, ridge);
		if (shaft && angle === 0) line.push([p.x, p.y, p.z, min(0.29, width * 0.086) * (1.04 - u)]);
		return (0.57 + 0.51 * u + 0.25 * max(0, cos(angle))) * (angle === 0 ? 1.26 : 1);
	});
	if (shaft) b.sweep(shaft, line, 4);
}

export function medallion(b: Sculpt, [x, y, z]: V3, r: number, gem: string) {
	b.oval('#4b251b', [x, y, z], r * 1.11, r * 1.11, r * 0.24, 0, 14);
	b.oval(gilt, [x, y, z + 0.5], r, r, r * 0.23, 0, 14);
	b.oval('#602636', [x, y, z + 0.76], r * 0.84, r * 0.84, r * 0.23, 0, 12);
	for (let i = 0; i < 8; i++) {
		const a = (i * TAU) / 8;
		b.oval(
			giltLit,
			[x + sin(a) * 0.62 * r, y + cos(a) * 0.62 * r, z + 1 + r * 0.16],
			r * 0.105,
			r * 0.235,
			r * 0.085,
			-a,
			6
		);
	}
	jewel(b, [x, y, z + 0.17 * r + 1.05], r * 0.48, gem);
}

/** A border of paired ogees flanking a teardrop. */
export function arabesque(
	b: Sculpt,
	s: Surface,
	angle: number,
	base: number,
	height: number,
	span: number,
	ink: string,
	lift = 0.4,
	wire = 0.38
) {
	for (const side of sides) {
		const path: Path = [];
		for (const [u, v, w] of [
			[0, 0, 1],
			[0.75, 0.26, 1],
			[1, 0.54, 0.94],
			[0.72, 0.77, 0.88],
			[0.35, 0.82, 0.8],
			[0.18, 0.68, 0.7],
			[0.35, 0.57, 0.55],
			[0.53, 0.6, 0.18]
		]) {
			path.push(knot(s(angle + u * side * span, base + v * height, lift), w * wire));
		}
		b.sweep(ink, path, 5);
	}
	b.sweep(
		ink,
		[
			knot(s(angle, base + 0.56 * height, lift), 0.08),
			knot(s(angle, base + 0.88 * height, lift), wire * 1.67),
			knot(s(angle, base + height, lift), 0.08)
		],
		6
	);
}
