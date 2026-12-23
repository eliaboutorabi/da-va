import { palettes } from './costume';
import { Color, Vector3 } from 'three';
import { Sculpt, alloys, sides, type V3 } from './sculpt';
import { Bust, curve, across, gaze, brow, modelling, auricle, Visage } from './heads';

/* Kaveh the blacksmith. Centimetres, front +Z, up +Y.
 * head() carries all of the hair; hand() is the forge hammer prop. */

type Knot = [number, number, number, number];
/** Elevation, half width, half depth, z offset, baked light. */
type Station = [number, number, number, number?, number?];
/** Maps centimetres (u, v) on to a surface. */
type Place = (u: number, v: number) => V3;
/** u, v and thickness of a line drawn over a Place. */
type Mark = [number, number, number];
/** Radial relief in centimetres at a bearing and elevation. */
type Carving = (a: number, y: number) => number;

// ---------------------------------------------------------------- pigments

const SKIN = palettes.kaveh.skin,
	SKIN_DEEP = '#66291b',
	SKIN_SHADE = '#83391f',
	SCAR = '#c07a60',
	SHIRT = '#85211f',
	SHIRT_DEEP = '#541217',
	SHIRT_LIT = '#a2342a',
	APRON = '#3d251c',
	APRON_EDGE = '#201310',
	LEATHER = '#43261a',
	LEATHER_LIT = '#623a24',
	LEATHER_DEEP = '#1d0f0b',
	STITCH = '#b58a55',
	BRASS = alloys.brass,
	BRASS_LIT = alloys.brassLit,
	IRON = alloys.iron,
	IRON_LIT = alloys.ironLit,
	IRON_DEEP = alloys.ironDeep,
	SAFFRON = '#cf9220',
	VIOLET = '#552870',
	CRIMSON = '#97231c',
	RUBY = '#8d0f24',
	PANTS = '#2b2430';

const HAIR = ['#464149', '#5d575f', '#777478', '#37323b'];
const BEARD = ['#37323b', '#574f51', '#867f7a', '#474248'];

// ---------------------------------------------------------------- tools

const clamp = (n: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, n));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** A soft brush on a surface of revolution, centred on bearing a0 and height y0. */
function bump(a: number, y: number, a0: number, y0: number, sa: number, sy: number) {
	const d = Math.atan2(Math.sin(a - a0), Math.cos(a - a0));
	return Math.exp(-((d / sa) ** 2) - ((y - y0) / sy) ** 2);
}
/** The same brush mirrored across the midline. */
const both = (a: number, y: number, a0: number, y0: number, sa: number, sy: number) =>
	bump(a, y, a0, y0, sa, sy) + bump(a, y, -a0, y0, sa, sy);

function form(b: Sculpt, color: string, table: Station[], n = 16) {
	b.loft(
		color,
		table.map(([y, w, d, z = 0, shade = 1]) => [y, w, d, 0, z, shade]),
		n
	);
}

/** Half width, half depth, z offset and light at an elevation. */
function section(table: Station[], y: number): Knot {
	let i = 1;
	while (i < table.length - 1 && table[i][0] < y) i++;
	const p = table[i - 1],
		q = table[i];
	const t = clamp((y - p[0]) / (q[0] - p[0]));
	return [
		mix(p[1], q[1], t),
		mix(p[2], q[2], t),
		mix(p[3] ?? 0, q[3] ?? 0, t),
		mix(p[4] ?? 1, q[4] ?? 1, t)
	];
}

/** Point on a lofted surface at azimuth a (0 is front). */
function around(table: Station[], a: number, y: number, lift = 0): V3 {
	const [w, d, z] = section(table, y);
	return [(w + lift) * Math.sin(a), y, z + (d + lift) * Math.cos(a)];
}

function front(table: Station[], x: number, y: number, lift = 0): V3 {
	return around(table, Math.asin(clamp(x / section(table, y)[0], -0.97, 0.97)), y, lift);
}

/** One continuous skin with muscle or drapery carved into it: raised forms
 * catch the light and creases hold shadow. */
function carve(
	b: Sculpt,
	color: string,
	table: Station[],
	rows: number,
	n: number,
	relief: Carving,
	tone = 0.07
) {
	const low = table[0][0],
		high = table[table.length - 1][0];
	b.strip(color, rows, n, (row, a, p) => {
		const y = mix(low, high, row / (rows - 1));
		const r = relief(a, y);
		p.set(...around(table, a, y, r));
		return section(table, y)[3] * clamp(1 + r * tone, 0.62, 1.24);
	});
}

function cord(b: Sculpt, color: string, path: V3[], r: number, n = 5) {
	b.sweep(
		color,
		path.map(([x, y, z]): Knot => [x, y, z, r]),
		n
	);
}

function draw(b: Sculpt, place: Place, color: string, path: Mark[], n = 4) {
	b.sweep(
		color,
		path.map(([u, v, r]): Knot => {
			const [x, y, z] = place(u, v);
			return [x, y, z, r];
		}),
		n
	);
}

function smooth(path: V3[], steps = 3): V3[] {
	return curve(
		path.map(([x, y, z]): Knot => [x, y, z, 1]),
		steps
	).map(([x, y, z]): V3 => [x, y, z]);
}

/** A closed, thin cloth or leather surface. v runs bottom to top, and
 * (increasing u) x (increasing v) must point along `off`, the outer face. */
function sheet(
	b: Sculpt,
	color: string,
	rows: number,
	cols: number,
	point: Place,
	[ox, oy, oz]: V3,
	light: (u: number, v: number) => number = () => 1
) {
	b.strip(
		color,
		rows + 2,
		cols * 2,
		(row, a, p) => {
			const i = Math.round((a * cols) / Math.PI);
			const outer = i < cols;
			const u = (outer ? i : 2 * cols - 1 - i) / (cols - 1);
			const v = clamp((row - 1) / (rows - 1));
			const t = row === 0 || row === rows + 1 ? 0 : outer ? 0.5 : -0.5;
			const [x, y, z] = point(u, v);
			p.set(x + ox * t, y + oy * t, z + oz * t);
			return light(u, v) * (outer ? 1 : 0.72);
		},
		false
	);
}

/** A flat strap or streamer. `normal` says which way its broad face looks. */
function ribbon(
	b: Sculpt,
	color: string,
	path: V3[],
	width: (t: number) => number,
	thick: number,
	normal: (p: V3) => V3
) {
	const points = path.map(([x, y, z]) => new Vector3(x, y, z));
	const tangent = new Vector3(),
		out = new Vector3(),
		side = new Vector3();
	const last = path.length - 1;
	b.strip(color, path.length, 4, (row, a, p) => {
		const i = Math.round((a * 2) / Math.PI);
		tangent.subVectors(points[Math.min(last, row + 1)], points[Math.max(0, row - 1)]).normalize();
		out.set(...normal(path[row]));
		out.addScaledVector(tangent, -out.dot(tangent)).normalize();
		side.crossVectors(tangent, out);
		p.copy(points[row])
			.addScaledVector(out, i === 0 || i === 3 ? thick / 2 : -thick / 2)
			.addScaledVector(side, ((i < 2 ? 1 : -1) * width(row / last)) / 2);
		return 0.9 + 0.12 * Math.sin((row / last) * 11);
	});
}

function hoop(b: Sculpt, y: number, w: number, d: number, h: number, color: string, z = 0, n = 20) {
	b.loft(
		color,
		[
			[y - h / 2, w - 0.6, d - 0.6, 0, z, 0.55],
			[y - h * 0.3, w, d, 0, z, 0.95],
			[y + h * 0.3, w, d, 0, z, 1.18],
			[y + h / 2, w - 0.5, d - 0.5, 0, z, 0.95]
		],
		n
	);
}

/** A closed horizontal roll or rope. */
function coil(
	b: Sculpt,
	color: string,
	y: number,
	rx: number,
	rz: number,
	thick: number,
	seg = 18,
	n = 6,
	z = 0,
	wave = 0
) {
	const path: Knot[] = [];
	for (let i = 0; i <= seg; i++) {
		const a = (2 * Math.PI * i) / seg;
		path.push([
			rx * Math.sin(a),
			y + wave * Math.sin(3 * a),
			z + rz * Math.cos(a),
			thick * (1 + 0.12 * Math.sin(5 * a))
		]);
	}
	b.sweep(color, path, n);
}

function stud(b: Sculpt, p: V3, r: number, color = BRASS_LIT) {
	b.oval(color, p, r, r, r * 0.8, 0, 5);
}

/** Rectangular buckle or inlaid border. */
function frame(b: Sculpt, place: Place, w: number, h: number, r: number, color = BRASS_LIT) {
	draw(b, place, color, [
		[-w, -h, r],
		[w, -h, r],
		[w, h, r],
		[-w, h, r],
		[-w, -h, r]
	]);
}

/** A small four-petalled guild rosette with leaves between. */
function blossom(b: Sculpt, place: Place, r: number, color = BRASS_LIT, heart = RUBY) {
	for (let i = 0; i < 4; i++) {
		const a = (i * Math.PI) / 2,
			c = Math.cos(a),
			s = Math.sin(a);
		draw(
			b,
			place,
			color,
			[
				[0, 0, r * 0.08],
				[c * r * 0.5, s * r * 0.5, r * 0.25],
				[c * r, s * r, 0.05]
			],
			5
		);
		const d = Math.cos(a + Math.PI / 4),
			e = Math.sin(a + Math.PI / 4);
		draw(b, place, BRASS, [
			[d * r * 0.25, e * r * 0.25, 0.08],
			[d * r * 0.48, e * r * 0.48, r * 0.14],
			[d * r * 0.72, e * r * 0.72, 0.04]
		]);
	}
	stud(b, place(0, 0), r * 0.2, heart);
}

/** The emblem of the uprising: the smith's anvil crowned by three rising
 * flames, held in an eight-pointed star. s is the star's radius. */
function emblem(b: Sculpt, place: Place, s: number) {
	const line = (color: string, path: Mark[], n = 4) =>
		draw(
			b,
			place,
			color,
			path.map(([u, v, r]): Mark => [u * s, v * s, r * s]),
			n
		);
	const star: Mark[] = [];
	for (let i = 0; i <= 16; i++) {
		const a = (i * Math.PI) / 8,
			q = i % 2 ? 0.8 : 1.05;
		star.push([q * Math.sin(a), q * Math.cos(a), 0.05]);
	}
	line(BRASS_LIT, star);
	// Horned face, waist and footing of the anvil.
	line(
		BRASS_LIT,
		[
			[0.64, -0.1, 0.012],
			[0.34, -0.15, 0.085],
			[0, -0.15, 0.125],
			[-0.45, -0.15, 0.115]
		],
		6
	);
	line(
		BRASS_LIT,
		[
			[0, -0.23, 0.14],
			[0, -0.33, 0.08],
			[0, -0.43, 0.13]
		],
		6
	);
	line(BRASS_LIT, [
		[-0.32, -0.5, 0.065],
		[0, -0.48, 0.09],
		[0.32, -0.5, 0.065]
	]);
	line(
		SAFFRON,
		[
			[0, 0.03, 0.04],
			[-0.08, 0.2, 0.125],
			[0.06, 0.42, 0.075],
			[0, 0.7, 0.008]
		],
		6
	);
	for (const k of sides)
		line(SAFFRON, [
			[k * 0.13, 0.02, 0.035],
			[k * 0.34, 0.15, 0.085],
			[k * 0.33, 0.33, 0.052],
			[k * 0.49, 0.52, 0.006]
		]);
	stud(b, place(0, 0.18 * s), 0.085 * s, RUBY);
}

/** Persian palmette springing from paired scrolls. */
function palmette(b: Sculpt, place: Place, s: number, color = BRASS_LIT) {
	const line = (path: Mark[]) =>
		draw(
			b,
			place,
			color,
			path.map(([u, v, r]): Mark => [u * s, v * s, r * s])
		);
	line([
		[0, -1.15, 0.03],
		[0, -0.3, 0.09],
		[0, 0.5, 0.07]
	]);
	line([
		[0, 0.4, 0.05],
		[0, 0.8, 0.21],
		[0, 1.25, 0.01]
	]);
	for (const k of sides) {
		line([
			[0, 0.05, 0.05],
			[k * 0.32, 0.38, 0.15],
			[k * 0.42, 0.92, 0.01]
		]);
		line([
			[0, -0.55, 0.08],
			[k * 0.48, -0.4, 0.09],
			[k * 0.72, 0, 0.08],
			[k * 0.62, 0.3, 0.06],
			[k * 0.42, 0.17, 0.03]
		]);
		line([
			[0, -0.9, 0.05],
			[k * 0.45, -0.92, 0.13],
			[k * 0.86, -0.58, 0.01]
		]);
	}
}

function tassel(b: Sculpt, [x, y, z]: V3, len: number, color: string) {
	stud(b, [x, y, z], 1.1);
	for (const k of [-1, 0, 1])
		b.sweep(
			color,
			[
				[x, y - 0.6, z, 0.65],
				[x + k * 0.8, y - len * 0.55, z + 0.2, 0.7],
				[x + k * 1.3, y - len, z, 0.06]
			],
			4
		);
}

// ---------------------------------------------------------------- head

const healed = new Color(SCAR);
class Weathered extends Visage {
	override vertex(row: number, i: number, point: Vector3, color: Color) {
		super.vertex(row, i, point, color);
		const { x, y, z } = point;
		if (z < 5 || x < 3) return;
		// A healed burn crosses the right brow and reappears on the cheek.
		const mark = (offset: number, mid: number, length: number) =>
			Math.exp(-((offset / 0.28) ** 2) - ((y - mid) / length) ** 2);
		const scar =
			mark(x - 5.55 - 0.18 * (y - 4), 6.3, 2.3) + mark(x - 6.5 + 0.57 * (y + 1), -2.75, 1.7);
		point.z += scar * 0.19;
		color.lerp(healed, 0.74 * scar);
	}
	override height(row: number) {
		if (row <= 6) return mix(-17, -11.2, row / 6);
		if (row <= 42) return mix(-11.2, 5.5, (row - 6) / 36);
		return mix(5.5, 16.5, (row - 42) / (this.rows - 43));
	}
}

function weathered(): Visage {
	const dusk = '#5a2018',
		flush = '#a53a27',
		lit = '#d58a5c',
		dark = '#250c0c';
	return new Weathered(
		SKIN,
		[
			[-17, 3.6, 3.6, 6.8, 0.45],
			[-15.8, 5.6, 5, 6.9, 0.65],
			[-14.4, 7, 6.4, 6.2, 0.88],
			[-12.8, 8.2, 7.7, 5.2],
			[-11, 9.5, 9, 4],
			[-9, 10.5, 10.4, 2.6],
			[-6.5, 10.8, 11.4, 1.5],
			[-3.5, 11.1, 12, 0.7],
			[-1, 11.4, 12.3, 0.3],
			[1.5, 11.3, 12.3, 0.1],
			[4.5, 11.1, 12.5, 0],
			[8, 11.4, 12.7, -0.3],
			[11, 10.8, 12.1, -0.9],
			[13.5, 8.8, 10, -1.3],
			[15.4, 5.6, 6.4, -1.5],
			[16.5, 0.8, 0.9, -1.6]
		],
		[
			[3.6, 4.1, 3.4, 1.15, 1.15],
			[0, 4.3, 1.7, 1.5, 0.7],
			[0.75, 4, 0.35, 1.3, -0.22],
			[4.5, 1.4, 2.6, 2.1, -1.5],
			[7.6, 3.2, 1.6, 1.7, 0.5],
			[4.6, -1.1, 2, 0.6, -0.3],
			[7, -2, 2.7, 2, 0.85, 0.35],
			[6.8, -6.2, 2.5, 3.1, -0.65],
			[4, -5.9, 0.7, 1.5, -0.4],
			[1.85, -4.35, 0.75, 0.8, 1.4],
			[0, -8.2, 3.5, 2.5, 0.9],
			[0, -6.8, 0.45, 0.7, -0.18],
			[0, -9.6, 1.8, 0.6, 0.45],
			[0, -11, 2.4, 0.8, -0.6],
			[0, -13.2, 3, 1.6, 1.2],
			[9.8, -10.2, 2.4, 2.4, 0.3, 0.8]
		],
		[
			[4.5, 2.5, 3.7, 1.5, dusk, 0.8],
			[2.9, 1.1, 0.8, 1.5, dusk, 0.35],
			[4.7, -0.9, 2, 0.5, dusk, 0.51],
			[6.7, -6, 2.4, 2.5, dusk, 0.34],
			[10.6, 4.5, 1.6, 3.6, dusk, 0.35],
			[1.9, -1, 0.7, 2.3, dusk, 0.28],
			[0, 7.2, 6, 0.45, dusk, 0.2],
			[0, 9.5, 6, 0.45, dusk, 0.18],
			[6.6, -1.7, 2.2, 0.9, lit, 0.4],
			[0, -1, 0.6, 3, lit, 0.35],
			[0, -3.8, 1.3, 0.9, flush, 0.4],
			[5.8, -3.4, 2.4, 1.4, flush, 0.36],
			[0, -5.6, 1.6, 0.4, dusk, 0.5],
			[0, -8.75, 2.9, 0.3, dark, 0.7],
			[2.4, -7.2, 2.2, 0.8, BEARD[0], 0.6],
			[0, -14.8, 6, 1.9, BEARD[0], 0.8],
			[8, -9.6, 2.8, 2.8, BEARD[0], 0.85],
			[10.4, -3.5, 1.5, 4.6, BEARD[0], 0.8]
		],
		[
			[-6.7, 1.3, 0],
			[-5.9, 1.55, 0.45],
			[-5.3, 1.7, 1.65],
			[-4.7, 2.05, 3.4],
			[-3.9, 2, 4.05],
			[-2.8, 1.8, 3.65],
			[-1.2, 1.65, 2.95],
			[0.6, 1.55, 2.45],
			[2.2, 1.35, 0.95],
			[4, 1.5, 0]
		],
		{ x: 4.8, y: 1.15, reach: 2.28, tilt: 0.24, upper: 0.79, lower: 0.55, front: 11.33 },
		[
			{
				path: [
					[7, 1.1],
					[8, 1.05],
					[9.5, 1.36]
				],
				width: 0.31,
				depth: 0.12,
				tint: 0.46
			},
			{
				path: [
					[7.1, 0.83],
					[8.1, 0.35],
					[9, -0.1]
				],
				width: 0.28,
				depth: 0.11,
				tint: 0.44
			},
			{
				path: [
					[2.7, -0.2],
					[4.6, -0.8],
					[6.6, -0.27]
				],
				width: 0.36,
				depth: 0.24,
				tint: 0.37
			},
			{
				path: [
					[2.6, -4.2],
					[3.7, -5.65],
					[4.8, -8.4]
				],
				width: 0.32,
				depth: 0.3,
				tint: 0.51
			},
			{
				path: [
					[0.6, 2.6],
					[0.97, 4.4],
					[0.81, 5.6]
				],
				width: 0.28,
				depth: 0.34,
				tint: 0.5
			},
			{
				path: [
					[0, 7.4],
					[3.4, 7.1],
					[6.4, 7.5]
				],
				width: 0.47,
				depth: 0.19,
				tint: 0.31
			},
			{
				path: [
					[0, 9.65],
					[2.3, 9.23],
					[5.9, 9.8]
				],
				width: 0.39,
				depth: 0.16,
				tint: 0.32
			}
		]
	);
}

function mouth(b: Sculpt, f: Visage) {
	b.sweep(
		'#85382d',
		across(f, -0.2, [
			[0, -9.35, 0.55],
			[1.4, -9.3, 0.5],
			[2.6, -9.05, 0.3],
			[3.3, -8.8, 0.04]
		]),
		7
	);
	b.sweep(
		'#32100f',
		across(f, 0.08, [
			[0, -8.72, 0.14],
			[1.6, -8.7, 0.13],
			[3.5, -8.95, 0.03]
		]),
		5
	);
}

/** Elevation of a piecewise outline at a distance from the midline. */
function outline(keys: [number, number][], u: number) {
	let i = 1;
	while (i < keys.length - 1 && keys[i][0] < u) i++;
	const [a, p] = keys[i - 1],
		[c, q] = keys[i];
	return mix(p, q, clamp((u - a) / (c - a)));
}

/** A short smith's beard hugging the jaw, grown in fine, crisp waves. */
function fullBeard(b: Sculpt, f: Visage) {
	const top: [number, number][] = [
		[0, -10.72],
		[0.14, -11.87],
		[0.27, -10.9],
		[0.42, -8.4],
		[0.62, -6],
		[0.82, -2.6],
		[1, 3.6]
	];
	const hem: [number, number][] = [
		[0, -16.75],
		[0.36, -16.2],
		[0.64, -14.8],
		[0.8, -12.8],
		[1, -5]
	];
	f.growth = { hair: new Color(BEARD[0]), outline: top };
	const brink = -12.4;
	const place = (u: number, v: number, lift: number): V3 => {
		const e = Math.abs(u);
		const ragged = (0.19 * Math.sin(u * 19 + 2) + 0.13 * Math.sin(u * 33)) * clamp(1 - v * 2.5);
		const y = mix(outline(hem, e), outline(top, e), v) + ragged,
			k = clamp((brink - y) / (brink + 16.75));
		const [x, , z] = f.around(u * 1.4, Math.max(y, brink), lift);
		return [x * (1 - 0.06 * k ** 1.4), y, 5.2 + (z - 5.2) * (1 - 0.3 * k * k) + 0.3 * k];
	};
	const depth = (u: number, v: number) =>
		0.75 * (0.66 + 0.34 * Math.cos(u * 1.4)) * Math.max(0, 4 * v * (1 - v)) ** 0.45;
	const n = 46,
		outer = 35;
	b.strip(
		BEARD[0],
		13,
		n,
		(row, a, p) => {
			const i = Math.round((a * n) / (2 * Math.PI)),
				v = row / 12;
			if (i >= outer) {
				p.set(...place(1 - (2 * (i - outer + 1)) / (n - outer + 1), v, -0.5));
				return 0.6;
			}
			const u = (2 * i) / (outer - 1) - 1;
			p.set(...place(u, v, depth(u, v)));
			return 0.95 + 0.15 * Math.sin(i * 2.6 + row * 1.9);
		},
		false
	);
	// Many small S-curves, overlapping downwards from roots sunk in the mass.
	const count = 128;
	for (let i = 0; i < count; i++) {
		const u0 = ((i * 0.618034) % 1) * 1.94 - 0.97,
			from = 0.1 + (0.91 * (i + 0.5)) / count,
			to = Math.max(-0.08, from - 0.24 - 0.08 * Math.sin(i * 2.9));
		// The mouth and lower lip stay clear.
		if (Math.abs(u0) < 0.2 && from > 0.93) continue;
		const r = 0.12 + 0.052 * Math.sin(i * 4.3),
			spin = i % 2 ? 1 : -1;
		b.sweep(
			BEARD[i % 13 === 6 ? 2 : [0, 1, 3, 0, 3][i % 5]],
			[0, 0.25, 0.5, 0.75, 1].map((t, j): Knot => {
				const v = mix(from, to, t),
					u = u0 + spin * 0.026 * Math.sin(t * 5.2 + i) * t;
				const lift = depth(u, Math.max(0.07, v)) + [-0.11, 0.07, 0.14, 0.07, 0.03][j];
				return [...place(u, v, lift), r * [0.25, 1, 0.82, 0.52, 0.04][j]];
			}),
			3
		);
	}
}

function whiskers(b: Sculpt, f: Visage) {
	b.oval(BEARD[3], [0, -13.3, 6.8], 5.8, 3.2, 5.2, 0, 12);
	fullBeard(b, f);
	for (const s of sides) {
		// Broad salt-and-pepper whiskers, curling back into the cheek at the ends.
		const stache: Knot[] = [
			[-s * 0.19, -6.74, 13.44, 1.2],
			[s * 2.6, -7.19, 13.41, 1.68],
			[s * 4.78, -8, 12.58, 1.81],
			[s * 6.3, -9.37, 11.16, 1.67],
			[s * 7.54, -10.19, 10.03, 1.34],
			[s * 8.79, -9.88, 9.35, 0.91],
			[s * 9.56, -8.25, 8.52, 0.055]
		];
		// A slimmer core, so the combed hairs make the outline.
		b.sweep(BEARD[0], curve(stache.map(([x, y, z, r]): Knot => [x, y, z, r * 0.92])), 8, 0.08);
		// Fine dark and silvered hairs sweep down across the roll, towards the tip.
		const track = curve(stache, 3),
			end = track.length - 1;
		for (let i = 0; i < 24; i++) {
			const start = Math.round((i / 23) * (end - 7)),
				phi = 1.25 - ((i * 0.618034) % 1) * 1.3;
			b.sweep(
				BEARD[[1, 0, 2, 3][i % 4]],
				[0, 1, 2, 3, 4, 5].map((j): Knot => {
					const [x, y, z, r] = track[Math.min(end, start + Math.round(j * 1.5))],
						a = phi - j * 0.24;
					return [
						x,
						y + 0.92 * r * Math.sin(a),
						z + 0.92 * r * Math.cos(a),
						[0.03, 0.14, 0.14, 0.12, 0.09, 0.02][j]
					];
				}),
				3
			);
		}
		b.sweep(
			BEARD[0],
			[
				[s * 0.17, -10.69, 13.66, 0.21],
				[s * 0.49, -11.69, 13.97, 0.46],
				[s * 0.7, -13.8, 13.8, 0.05]
			],
			5
		);
	}
}

/** Iron-grey curls: a tousled cap and a swept-back forelock. */
function mane(b: Sculpt) {
	b.oval(HAIR[3], [0, 4.6, -2.2], 12.8, 12.6, 12, 0, 14);
	// Short curls settle over the bare temples and turn behind the ear.
	for (const side of sides) {
		for (let i = 0; i < 10; i++) {
			const x = side * (10.4 + 0.37 * Math.sin(i * 1.21)),
				z = 4.7 - 1.32 * i;
			const h = 6.8 + 0.38 * Math.sin(i * 1.72) - i * 0.23;
			b.sweep(
				HAIR[i % 4],
				curve([
					[x, h, z, 0.51],
					[x * 1.13, h - 1.14, z + 0.57, 0.74],
					[x * 1.17, h - 2.22, z - 0.35, 0.65],
					[x * 1.12, h - 3.35, z - 0.7, 0.42],
					[x * 1.11, h - 4.22, z + 0.13, 0.04]
				]),
				5
			);
		}
	}
	// Elevation, curls in a full turn, bare half-angle left for the face.
	const rows = [
		[-0.38, 14, 1.95],
		[-0.02, 16, 1.78],
		[0.34, 17, 1.3],
		[0.68, 16, 0],
		[1.02, 13, 0],
		[1.34, 7, 0]
	];
	rows.forEach(([e, count, bare], row) => {
		for (let i = 0; i < count; i++) {
			const a = (2 * Math.PI * (i + 0.5 * (row % 2))) / count;
			if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < bare) continue;
			const sa = Math.sin(a),
				ca = Math.cos(a),
				se = Math.sin(e),
				ce = Math.cos(e);
			const spin = (i * 7 + row) % 2 ? 1 : -1;
			const path: Knot[] = [];
			for (let k = 0; k < 6; k++) {
				const q = i * 2.3 + row + k * 1.15 * spin,
					r = 2.4 * (1 - k / 7.5),
					lift = 0.1 + k * 0.32;
				const u = Math.cos(q) * r,
					v = Math.sin(q) * r;
				path.push([
					12.9 * ce * sa + u * ca - v * se * sa + lift * ce * sa,
					4.8 + 12.6 * se + v * ce + lift * se,
					-2 + 12.4 * ce * ca - u * sa - v * se * ca + lift * ce * ca,
					k === 0 ? 0.55 : k === 5 ? 0.04 : 1.05 - k * 0.14
				]);
			}
			b.sweep(HAIR[(i * 3 + row) % 4], path, 4, 0.18);
			// A fine stray riding each curl breaks up its solid outline.
			b.sweep(
				HAIR[(i + row) % 3],
				path
					.slice(0, 5)
					.map(([x, y, z, r], k): Knot => [
						x * 1.035,
						y + 0.75 * r * spin,
						z + (z + 2) * 0.035,
						[0.05, 0.22, 0.2, 0.13, 0.02][k]
					]),
				3
			);
		}
	});
	// A receding hairline. The temples turn back into the ear, and
	// streaks of silver follow the longer waves over the crown.
	const wave = (u: number, t: number, r: number): Knot => {
		const edge = Math.abs(u),
			root = Math.exp(-8 * t),
			swell = Math.sin(u * 8 + 9 * t),
			angle = 2.38 * t + 0.07 * swell + 0.05 * Math.cos(u * 34) - 0.06 * root;
		const x =
			u * (10.73 + 1.65 * Math.sin(angle)) +
			0.8 * swell +
			2.12 * Math.sin(1.6 * angle) * (1 - edge) +
			(edge - 1) * Math.cos(11 * t - u * 2.5);
		const y =
			11.98 +
			6.6 * Math.sin(angle) -
			2.93 * t -
			6.51 * edge ** 3 +
			0.87 * Math.sin(u * 6 + 2.71 * t) -
			0.44 * swell;
		const z =
			11.95 * Math.cos(angle) -
			t * 2.65 -
			4.73 * edge ** 2 +
			0.41 * u -
			2.15 * root +
			0.37 * Math.sin(u * 13 + 9 * t);
		return [x, y, z, r];
	};
	for (let i = -8; i <= 8; i++) {
		const u = i / 8;
		const lock: Knot[] = [];
		const gleam: Knot[] = [];
		for (let j = 0; j <= 12; j++) {
			const t = j / 12;
			const r = 0.39 + (1.12 + 0.21 * Math.sin(i * 11)) * Math.sin(Math.PI * t) ** 0.58;
			const [x, y, z] = wave(u, t, r);
			lock.push([x, y, z, r]);
			gleam.push([
				x - 0.25,
				y + 0.86 * r * Math.sin(2.4 * t),
				z + 0.88 * r * Math.cos(2.4 * t),
				Math.min(0.16, r * 0.23)
			]);
		}
		b.sweep(HAIR[(i + 9) % 2 ? 0 : 3], lock, 7, 0.14);
		if (i % 2) b.sweep(HAIR[(i + 9) % 3 === 1 ? 2 : 1], gleam, 4);
	}
	// A silver-templed cowlick turns back across the widow's peak.
	for (let i = 0; i < 3; i++) {
		const roll: Knot[] = [
			[3.9 - i * 0.7, 12, 6.4, 0.48],
			[1.3 - i * 1.2, 15.25 - i * 0.16, 10.3, 2.07],
			[-2.6 - i * 0.85, 14.51 - i * 0.23, 11.2 - i * 0.34, 1.42],
			[-3 - i * 0.96, 12.31 - i * 0.41, 12.15 - i * 0.56, 0.84],
			[-1.5 - i * 1.2, 11.95 - i * 0.34, 13.15 - i * 0.54, 0.55],
			[-1.55 - i * 1.08, 13.37 - i * 0.45, 11.75 - i * 0.58, 0.04]
		];
		b.sweep(HAIR[[0, 1, 3][i]], curve(roll, 3), 7, 0.22);
		b.sweep(
			HAIR[2],
			curve(
				roll.map(([x, y, z, r]): Knot => [x, y + 0.14 * r, z + 0.875 * r, r * 0.18]),
				3
			),
			4
		);
	}
	for (const s of sides) {
		for (let i = 0; i < 6; i++) {
			const x = s * (10.7 + i * 0.16);
			const y = Math.sin(i * 2.36 + s * 0.75);
			if (i < 3)
				b.sweep(
					HAIR[i],
					curve([
						[s * (10.35 + i * 0.39), 6.2, 5.9 - i, 0.67],
						[s * (11.05 + i * 0.39), 3.95, 4.46 - i, 1.1],
						[s * (11.27 + i * 0.33), 0.48 + y * 0.46, 3.82 - i, 1.05],
						[s * (10.68 + i * 0.4), -2.5 + y * 0.82, 3.64 - i, 0.05]
					]),
					5,
					0.16
				);
			b.sweep(
				HAIR[i % 4],
				curve(
					[
						[s * (8.79 + i * 0.35), 9.8, 7 - i, 1.1],
						[x, 7.8, 5.8 - i, 1.25],
						[x * 1.076, 5.75 + y, 2.5 - i, 1.3],
						[x * 1.1, 3.55 + y * 1.54, -1.5 - i, 1.12],
						[x * (0.975 + y * 0.035), 1.9 + y * 1.45, -3.3 - i, 0.05]
					],
					3
				),
				6,
				0.15
			);
		}
	}
}

/** The skull is drawn in a little about the throat: a longer, smaller head
 * sits far more nobly on these shoulders. */
class Proud extends Bust {
	override mesh(...args: Parameters<Sculpt['mesh']>): ReturnType<Sculpt['mesh']> {
		const mesh = super.mesh(...args);
		mesh.geometry.translate(0, 12, 0);
		mesh.geometry.scale(0.91, 0.935, 0.91);
		mesh.geometry.translate(0, -12, 0);
		mesh.geometry.computeBoundingSphere();
		return mesh;
	}
}

export function head(): Sculpt {
	const face = weathered();
	const b = new Proud(face);
	b.hairTones = [...HAIR, ...BEARD];
	gaze(b, face, '#634124');
	brow(
		b,
		face,
		[BEARD[0], BEARD[1], BEARD[2]],
		[
			[1.3, 2.87, 0.35],
			[2.8, 3.63, 0.55],
			[4.8, 4.08, 0.61],
			[6.8, 4.25, 0.4],
			[8.5, 3.55, 0.04]
		]
	);
	modelling(b, face);
	mouth(b, face);
	auricle(b, face);
	whiskers(b, face);
	mane(b);
	return b;
}

// ---------------------------------------------------------------- torso

/* A deep V: narrow waist, broad chest and lats. The shoulder joints sit at
 * the edge of the rib cage so the arms spring from it cleanly. */
const TRUNK: Station[] = [
	[-10, 16.5, 12.4, 0, 0.6],
	[-3, 18.2, 13, 0, 0.8],
	[6, 16.3, 12.1, 0.3],
	[14, 15.9, 12, 0.6, 0.9],
	[23, 18.2, 12.9, 1],
	[31, 22, 14.4, 1.2, 0.92],
	[39, 25.4, 16, 1.8, 1.04],
	[47, 26.2, 15.6, 1.2, 1.1],
	[53, 24.2, 13.8, 0],
	[59, 16.8, 11.4, -1, 0.88],
	[62, 10.4, 9.4, -1, 0.7]
];

/** Pectorals, lats, shoulder blades, spine and the pull of the shirt. */
const physique: Carving = (a, y) =>
	2.3 * both(a, y, 0.48, 44, 0.42, 6.5) -
	1.1 * bump(a, y, 0, 44, 0.14, 9) -
	0.9 * both(a, y, 0.55, 35, 0.5, 2.6) +
	1.7 * both(a, y, 1.75, 36, 0.42, 11) +
	1.6 * both(a, y, 2.65, 54, 0.45, 8) +
	1.4 * both(a, y, 2.55, 42, 0.34, 7) -
	1.5 * bump(a, y, Math.PI, 34, 0.14, 22) +
	0.9 * both(a, y, 2.88, 17, 0.17, 12) +
	0.65 * Math.sin(y * 0.85 + Math.abs(Math.sin(a)) * 4) * both(a, y, 1.6, 19, 0.7, 10) +
	// The shirt blouses above the sash, away from the flat of the bib.
	0.7 * Math.sin(y * 0.7 + 3 * a) * Math.exp(-(((y - 19) / 6) ** 2)) * ((1 - Math.cos(a)) / 2);

const trunk = (a: number, y: number, lift = 0) => around(TRUNK, a, y, lift + physique(a, y));
const bearing = (x: number, y: number) => Math.asin(clamp(x / section(TRUNK, y)[0], -0.97, 0.97));
/** Points on the chest and on the back at a lateral offset. */
const chest = (x: number, y: number, lift = 0) => trunk(bearing(x, y), y, lift);
const spine = (x: number, y: number, lift = 0) => trunk(Math.PI - bearing(x, y), y, lift);

const NECK: Station[] = [
	[48, 14, 11.6, -1, 0.65],
	[56, 12.6, 11.2, -0.6, 0.85],
	[63, 9.8, 9.8, 0.8],
	[69, 8.7, 9, 1.6, 0.85],
	[74.5, 7.6, 8, 1.8, 0.62]
];

function neckAndChest(b: Sculpt) {
	// Corded neck: the long muscles run from behind the ears to the breastbone.
	carve(
		b,
		SKIN,
		NECK,
		10,
		24,
		(a, y) => {
			const side = Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
			const run = mix(0.12, 1.45, clamp((y - 56) / 17));
			return 1.2 * Math.exp(-(((side - run) / 0.24) ** 2)) + 0.8 * bump(a, y, 0, 66, 0.2, 2.2);
		},
		0.11
	);
	for (const s of sides)
		b.sweep(
			SHIRT,
			[
				[s * 6, 64.5, -4.5, 3.8],
				[s * 13.5, 59.8, -3.6, 6.4],
				[s * 23.5, 52.5, -2.5, 5.2]
			],
			8
		);
	// Open collar over a broad, cleft chest.
	sheet(
		b,
		SKIN,
		10,
		11,
		(u, v) => {
			const y = 39 + v * 22;
			return chest((u - 0.5) * 2 * mix(0.8, 9, v), y, 0.55);
		},
		[0, 0, 0.7],
		(u, v) =>
			1 -
			0.3 * Math.exp(-(((u - 0.5) / 0.08) ** 2)) * (1 - v * 0.5) +
			0.13 * Math.exp(-(((Math.abs(u - 0.5) - 0.3) / 0.18) ** 2) - ((v - 0.3) / 0.25) ** 2)
	);
	for (const s of sides) {
		cord(
			b,
			SKIN_SHADE,
			[chest(s * 0.5, 55, 0.8), chest(s * 4, 57.3, 0.9), chest(s * 7.4, 58.6, 0.7)],
			0.4,
			4
		);
		// Turned-back lapels lie flat against the chest.
		ribbon(
			b,
			SHIRT_LIT,
			smooth([
				chest(s * 8.6, 61.5, 1.5),
				chest(s * 9.4, 54, 1.8),
				chest(s * 6, 46.5, 1.7),
				chest(s * 1, 39, 1.2)
			]),
			(t) => 1.4 + 3.6 * Math.sin(Math.PI * (0.15 + t * 0.75)),
			1.1,
			([x]) => [x * 0.03, 0.25, 1]
		);
		b.sweep(
			SHIRT_DEEP,
			[
				[s * 8.6, 66, 0, 1.1],
				[s * 9.8, 62, 8, 2.1],
				[s * 12, 55, 12.6, 0.2]
			],
			6
		);
	}
}

const bibWidth = (y: number) =>
	y < 16
		? mix(14, 11.4, (y - 4) / 12)
		: y < 36
			? mix(11.4, 12, (y - 16) / 20)
			: mix(12, 9, (y - 36) / 11);

function bib(b: Sculpt) {
	sheet(
		b,
		APRON,
		18,
		13,
		(u, v) => {
			const y = 4 + v * 43;
			return chest((u - 0.5) * 2 * bibWidth(y), y, 1.35);
		},
		[0, 0, 1.1],
		(u, v) => 0.96 + 0.2 * Math.sin(u * 11 + v * 7) * Math.sin(u * 4 - v * 17)
	);
	const heights = [4, 9, 14, 20, 26, 32, 36, 41, 47];
	for (const s of sides) {
		cord(
			b,
			APRON_EDGE,
			heights.map((y) => chest(s * bibWidth(y), y, 1.7)),
			0.85
		);
		cord(
			b,
			STITCH,
			heights.map((y) => chest(s * (bibWidth(y) - 1.9), y, 2.1)),
			0.22,
			3
		);
		for (const y of [18, 25, 32, 39]) stud(b, chest(s * (bibWidth(y) - 0.8), y, 2.3), 0.75);
		const buckle = chest(s * 7.8, 44, 2.9);
		frame(b, (u, v) => [buckle[0] + u, buckle[1] + v, buckle[2]], 1.9, 1.9, 0.5);
		stud(b, buckle, 0.9, BRASS);
	}
	const top = [-9, -5, 0, 5, 9];
	cord(
		b,
		APRON_EDGE,
		top.map((x) => chest(x, 47, 1.7)),
		1
	);
	for (const x of [-4.5, 0, 4.5]) stud(b, chest(x, 44.6, 2.3), 0.65);
	// Guild rosette tooled on the breast.
	blossom(b, (u, v) => chest(u, 34 + v, 2.35), 4.6, BRASS, BRASS_LIT);
	// Pocket holding a punch and a chisel.
	for (const [x, lean] of [
		[-7.8, -0.8],
		[-4.4, 0.4]
	]) {
		const [px, py, pz] = chest(x, 23, 2.7);
		b.sweep(
			IRON_LIT,
			[
				[px, py - 3, pz, 0.7],
				[px + lean, py + 5.5, pz + 0.3, 0.7]
			],
			6
		);
		b.oval(IRON, [px + lean, py + 5.8, pz + 0.3], 1.05, 0.65, 1.05, 0, 6);
	}
	sheet(b, LEATHER_LIT, 5, 7, (u, v) => chest(-10 + u * 8.4, 15 + v * 8, 3), [0, 0, 0.9]);
	cord(
		b,
		STITCH,
		[-9.4, -7.6, -5.8, -4, -2.2].map((x) => chest(x, 21.8, 3.6)),
		0.22,
		3
	);
}

/** Crossed harness holding the bib, with a brass lozenge at the back. */
function harness(b: Sculpt) {
	const normal = ([x, y, z]: V3): V3 => [x * 0.3, Math.max(0, y - 52) * 3, z];
	for (const s of sides) {
		const lift = 1.9 + s * 0.25;
		const path = smooth([
			chest(s * 8, 45, 2.5),
			chest(s * 10, 53, 2.6),
			[s * 11.2, 61, 7.6],
			[s * 11.8, 66, -3],
			[s * 10.5, 60, -11.4],
			spine(s * 7.5, 49, lift),
			spine(0, 36, lift),
			spine(-s * 8, 23, lift),
			spine(-s * 12.5, 11, lift)
		]);
		ribbon(b, LEATHER, path, () => 4.2, 1.2, normal);
		for (const [x, y] of [
			[s * 8, 49.5],
			[s * 4, 43],
			[-s * 5, 28],
			[-s * 10, 17]
		])
			stud(b, spine(x, y, 3.2), 1.1);
	}
	// The great riveted lozenge where the straps cross.
	const [x, y, z] = spine(0, 36, 3);
	b.oval(BRASS, [x, y, z], 4.8, 6, 1.2, 0, 4);
	b.oval(BRASS_LIT, [x, y, z - 1], 2.2, 2.8, 0.9, 0, 6);
	const corners: V3[] = [
		[x, y + 6, z - 0.8],
		[x + 4.8, y, z - 0.8],
		[x, y - 6, z - 0.8],
		[x - 4.8, y, z - 0.8]
	];
	cord(b, BRASS_LIT, [...corners, corners[0]], 0.55, 4);
	for (const p of corners) stud(b, p, 0.9);
}

/** Back yoke and the pull of the shirt from shoulder and armpit to waist. */
function shirtFolds(b: Sculpt) {
	const yoke = [-20, -14, -7, 0, 7, 14, 20];
	cord(
		b,
		SHIRT_DEEP,
		yoke.map((x) => spine(x, 54 - Math.abs(x) * 0.08, 0.3)),
		0.6,
		4
	);
	for (const s of sides) {
		for (const [from, mid, to] of [
			[
				[22, 43],
				[15, 37],
				[7, 33]
			],
			[
				[20, 31],
				[14, 24],
				[9, 17]
			]
		]) {
			const fold = (color: string, drop: number, r: number) =>
				b.sweep(
					color,
					[from, mid, to].map(([x, y], i): Knot => [
						...spine(s * x, y - drop, 0.2),
						i === 1 ? r : 0.1
					]),
					5
				);
			fold(SHIRT_LIT, 0, 1.2);
			fold(SHIRT_DEEP, 2.1, 0.8);
		}
		for (const [a, high, low] of [
			[1.25, 36, 17],
			[1.75, 31, 15]
		])
			b.sweep(
				SHIRT_LIT,
				[
					[...trunk(s * (a + 0.25), high, 0.1), 0.1],
					[...trunk(s * a, (high + low) / 2, 0.3), 1.2],
					[...trunk(s * (a - 0.2), low, 0.1), 0.1]
				],
				5
			);
	}
}

function belt(b: Sculpt) {
	hoop(b, 9.6, 17.8, 14.1, 5, LEATHER, 0.5, 24);
	for (const y of [7.4, 11.8]) hoop(b, y, 18.1, 14.4, 0.8, APRON_EDGE, 0.5, 24);
	for (const a of [-2.6, -2, -1.4, -0.85, -0.45, 0.45, 0.85, 1.4, 2, 2.6])
		stud(b, [18.1 * Math.sin(a), 9.6, 0.5 + 14.4 * Math.cos(a)], 1.05);
	frame(b, (u, v) => [2.2 + u, 9.6 + v, 15.5 - u * u * 0.03], 3, 3.1, 0.75);
	cord(
		b,
		BRASS,
		[
			[2.2, 9.6, 15.3],
			[5.6, 9.6, 15.5]
		],
		0.55
	);
	// The smith's iron hook ring.
	const ring: Knot[] = [];
	for (let i = 0; i <= 12; i++) {
		const a = (i * Math.PI) / 6;
		ring.push([-4.6 + 2.6 * Math.sin(a), 4 + 2.9 * Math.cos(a), 16.8, 0.75]);
	}
	b.sweep(BRASS_LIT, ring, 6);
	cord(
		b,
		LEATHER_LIT,
		[
			[-4.6, 11.5, 14.8],
			[-4.6, 9, 15.8],
			[-4.6, 6.4, 16.7]
		],
		1
	);
}

/** A hanging length of dyed cloth with gilt selvedges, a soft fold and a
 * tassel. (fx, fz) is the direction its broad face looks. */
function streamer(
	b: Sculpt,
	color: string,
	crease: string,
	knots: V3[],
	w: number,
	[fx, fz]: [number, number]
) {
	const path = smooth(knots, 4),
		last = path.length - 1;
	const width = (t: number) => w * (0.62 + 0.55 * t);
	ribbon(b, color, path, width, 0.9, () => [fx, 0.1, fz]);
	const line = (k: number) =>
		path.map(([x, y, z], i): V3 => {
			const across = k * width(i / last);
			return [x - fz * across + fx * 0.65, y, z + fx * across + fz * 0.65];
		});
	for (const k of [-0.38, 0.38]) cord(b, BRASS_LIT, line(k), 0.34, 3);
	cord(b, crease, line(0.07), 0.55, 3);
	const [x, y, z] = path[last];
	tassel(b, [x, y - 0.5, z], 7, color);
}

/** Saffron and violet cloth bunched about the waist and knotted at the left hip. */
function waistCloth(b: Sculpt) {
	// A thick wrap riding above the belt, and two more slung beneath it.
	coil(b, SAFFRON, 15, 17.3, 14.2, 1.8, 28, 6, 0.5, 0.7);
	coil(b, '#a96c17', 17, 16.5, 13.2, 0.9, 28, 4, 0.5, -0.9);
	coil(b, SAFFRON, 4.8, 17.6, 12.8, 2.1, 24, 6, 0.3, 0.8);
	coil(b, '#a96c17', 2.3, 18.3, 13.6, 1.3, 24, 5, 0.2, -1);
	coil(b, VIOLET, 0.2, 18, 13.4, 1.5, 24, 5, 0.1, 1);
	b.oval(SAFFRON, [17.8, 4.6, 9.4], 4.5, 3.7, 3.8, -0.5, 10);
	b.oval(VIOLET, [19.2, 1.3, 8], 3.1, 2.7, 2.9, 0.4, 8);
	b.sweep(
		SAFFRON,
		[
			[17, 5.5, 11, 1],
			[21.5, 9, 10.6, 1.8],
			[23.6, 5.6, 10.4, 1.6],
			[20, 2.6, 11.6, 0.7]
		],
		6,
		0.14
	);
	streamer(
		b,
		SAFFRON,
		'#a96c17',
		[
			[16.6, 3, 11],
			[20.6, -9, 13.8],
			[22, -23, 14],
			[26, -39, 13]
		],
		7.6,
		[0.45, 0.9]
	);
	streamer(
		b,
		VIOLET,
		'#3a1a4e',
		[
			[18.6, 2, 9],
			[25.4, -8, 11],
			[29, -21, 12.2],
			[33, -34, 10]
		],
		6.6,
		[0.45, 0.9]
	);
	// A third length falls behind the hip, as seen from the back.
	streamer(
		b,
		SAFFRON,
		'#a96c17',
		[
			[14.5, 4, -12.6],
			[19, -9, -15.6],
			[20.6, -22, -16.4],
			[23, -34, -15.6]
		],
		6,
		[0.36, -0.93]
	);
}

/** A short knotted fringe hanging from a point on a hem. */
function fringe(b: Sculpt, color: string, [x, y, z]: V3, lean: number) {
	b.sweep(
		color,
		[
			[x, y + 0.3, z, 0.55],
			[x + lean * 0.4, y - 2.4, z, 0.75],
			[x + lean * 0.6, y - 5, z, 0.06]
		],
		3
	);
}

/** Embroidered red skirts of the shirt at the hips and the smith's hide behind. */
function skirts(b: Sculpt) {
	for (const s of sides) {
		const place: Place = (u, v) => [
			s * mix(29.2, 17.7, v) + s * 1.2 * Math.sin(u * 9) * (1 - v),
			mix(-27, 7, v) - 2.5 * (1 - v) * Math.sin(u * Math.PI),
			1 - s * (u - 0.5) * mix(19, 12.5, v)
		];
		sheet(b, CRIMSON, 8, 9, place, [s, 0, 0]);
		const outer: Place = (u, v) => {
			const [x, y, z] = place(u, v);
			return [x + s * 1, y, z];
		};
		for (const [v, r] of [
			[0.05, 0.65],
			[0.17, 0.35]
		])
			draw(
				b,
				outer,
				BRASS_LIT,
				[0, 0.2, 0.4, 0.5, 0.6, 0.8, 1].map((u): Mark => [u, v, r])
			);
		for (let i = 0; i < 8; i++) fringe(b, i % 2 ? CRIMSON : SHIRT_LIT, place((i + 0.5) / 8, 0), s);
		for (const u of [0.08, 0.92])
			draw(
				b,
				outer,
				BRASS,
				[0.17, 0.45, 0.72, 0.96].map((v): Mark => [u, v, 0.35])
			);
		const panel: Place = (u, v) => {
			const t = clamp((v + 27) / 34);
			return outer(0.5 + (s * u) / -mix(19, 12.5, t), t);
		};
		palmette(b, (u, v) => panel(u, v - 7.5), 6);
		blossom(b, (u, v) => panel(u, v - 19), 3, BRASS_LIT, SAFFRON);
		for (const k of sides) for (const y of [-2, -13.5]) stud(b, panel(k * 4.6, y), 0.6, BRASS_LIT);
	}
	// A leather flap over the seat, with the red shirt tail showing beneath.
	const rear: Place = (u, v) => [
		(0.5 - u) * mix(26, 21, v),
		mix(-25, 6, v),
		mix(-17.6, -13.2, v) - 0.8 * Math.sin(u * 12) * (1 - v)
	];
	const tail: Place = (u, v) => {
		const [x, y, z] = rear(u, v);
		return [x * 1.08, y - 5 * (1 - v), z + 1.2];
	};
	sheet(b, CRIMSON, 7, 9, tail, [0, 0, -0.8]);
	for (let i = 0; i < 9; i++) fringe(b, i % 2 ? CRIMSON : SHIRT_LIT, tail((i + 0.5) / 9, 0), 0);
	sheet(
		b,
		APRON,
		7,
		9,
		rear,
		[0, 0, -1],
		(u, v) => 0.98 + 0.2 * Math.sin(u * 10 + v * 6) * Math.sin(u * 4 - v * 13)
	);
	const t = (v: number) => clamp((v + 25) / 31);
	const stitched: Place = (u, v) => {
		const [x, y, z] = rear(0.5 - u / mix(26, 21, t(v)), t(v));
		return [x, y, z - 0.9];
	};
	draw(b, stitched, APRON_EDGE, [
		[-10.4, 3, 0.7],
		[-11.5, -10, 0.8],
		[-12.4, -23, 0.8],
		[0, -23.6, 0.8],
		[12.4, -23, 0.8],
		[11.5, -10, 0.8],
		[10.4, 3, 0.7]
	]);
	for (const s of sides)
		for (const [x, y] of [
			[8.8, -2],
			[9.6, -11.5],
			[10.3, -21],
			[5, -21.5]
		])
			stud(b, stitched(s * x, y), 0.8);
	palmette(b, (u, v) => stitched(u, v - 11), 6);
}

export function torso(): Sculpt {
	const b = new Sculpt();
	carve(b, SHIRT, TRUNK, 28, 36, physique, 0.085);
	neckAndChest(b);
	shirtFolds(b);
	bib(b);
	harness(b);
	belt(b);
	waistCloth(b);
	skirts(b);
	return b;
}

// ---------------------------------------------------------------- apron

/** Lower leather apron, hung from the belt and cut to a pointed hem. */
export function sash(): Sculpt {
	const b = new Sculpt();
	const half = (v: number) =>
		v > 0.85 ? mix(11.4, 9, (v - 0.85) / 0.15) : mix(14.6, 11.4, v / 0.85);
	const hem = (u: number) => -33 - 7 * (1 - Math.abs(2 * u - 1));
	// Tucked under the belt, then flaring clear of the thighs.
	const depth = (u: number, v: number) =>
		(v > 0.86 ? mix(1.5, -0.9, (v - 0.86) / 0.14) : mix(5.6, 1.5, v / 0.86)) -
		(u - 0.5) * (u - 0.5) * 6 +
		0.6 * Math.sin(u * 8) * (1 - v);
	const hide: Place = (u, v) => [(u - 0.5) * 2 * half(v), mix(hem(u), 3, v), depth(u, v)];
	sheet(
		b,
		APRON,
		16,
		13,
		hide,
		[0, 0, 1.2],
		(u, v) => 0.95 + 0.22 * Math.sin(u * 9 - v * 8) * Math.sin(u * 3 + v * 19)
	);
	const raised =
		(lift: number): Place =>
		(u, v) => {
			const [x, y, z] = hide(u, v);
			return [x, y, z + lift];
		};
	// Address the surface in centimetres for the ornament.
	const on =
		(lift: number): Place =>
		(x, y) => {
			let u = clamp(0.5 + x / 24),
				v = 0;
			for (let i = 0; i < 3; i++) {
				v = clamp((y - hem(u)) / (3 - hem(u)));
				u = clamp(0.5 + x / (2 * half(v)));
			}
			return [x, y, depth(u, v) + lift];
		};
	// Rolled edge, a broad gilt band and a fine inner thread.
	const rim = (lift: number, color: string, u: number, v: number, r: number) =>
		draw(
			b,
			raised(lift),
			color,
			[
				[u, 0.97],
				[u, 0.85],
				[u, 0.56],
				[u, 0.28],
				[u, v],
				[0.27, v],
				[0.5, v],
				[0.73, v],
				[1 - u, v],
				[1 - u, 0.28],
				[1 - u, 0.56],
				[1 - u, 0.85],
				[1 - u, 0.97]
			].map(([p, q]): Mark => [p, q, r])
		);
	rim(0.7, APRON_EDGE, 0, 0, 1.1);
	rim(0.9, BRASS_LIT, 0.085, 0.07, 0.48);
	rim(0.8, BRASS, 0.155, 0.135, 0.22);
	for (const s of sides) {
		for (const y of [-2, -9, -16, -23, -30])
			stud(b, on(1.3)(s * (half((y + 33) / 36) - 0.9), y), 0.9);
		for (const u of [0.16, 0.32]) stud(b, raised(1.3)(0.5 + s * u, 0.035), 0.9);
		blossom(b, (u, v) => on(1.1)(s * 5.6 + u, -2 + v), 2);
	}
	stud(b, on(1.3)(0, -37.4), 1.2, RUBY);
	// A broad patch pocket with a turned lip, stitching and corner rivets.
	sheet(
		b,
		LEATHER,
		4,
		9,
		(u, v) => on(1.1)(mix(-10, 10, u), mix(-11.5, -5, v) - 1.2 * Math.sin(u * Math.PI) * (1 - v)),
		[0, 0, 0.9]
	);
	const lip = [-10, -5, 0, 5, 10];
	cord(
		b,
		LEATHER_LIT,
		lip.map((x) => on(1.9)(x, -5)),
		0.75
	);
	cord(
		b,
		STITCH,
		lip.map((x) => on(1.9)(x * 0.9, -6.7)),
		0.22,
		3
	);
	cord(b, APRON_EDGE, [on(1.8)(0, -5), on(1.8)(0, -12.4)], 0.45, 4);
	for (const s of sides) stud(b, on(2)(s * 8.8, -6.4), 0.75);
	// One bold gilt palmette, large enough to read across the arena.
	const tree: Place = (u, v) => on(1.2)(u, v - 24);
	palmette(b, tree, 8.6);
	for (const k of sides) {
		draw(b, tree, BRASS, [
			[k * 1, -5.5, 0.4],
			[k * 4.5, -7.6, 0.9],
			[k * 7.8, -5.4, 0.2]
		]);
		stud(b, tree(k * 5.2, 9), 0.85);
	}
	stud(b, tree(0, -3), 1.3, RUBY);
	return b;
}

// ---------------------------------------------------------------- standard

const POLE_LOW: V3 = [16, 2, -20],
	POLE_HIGH: V3 = [-16, 122, -28];
const pole = (y: number): V3 => {
	const t = (y - POLE_LOW[1]) / (POLE_HIGH[1] - POLE_LOW[1]);
	return [mix(POLE_LOW[0], POLE_HIGH[0], t), y, mix(POLE_LOW[2], POLE_HIGH[2], t)];
};

/** The Derafsh-e Kaviani: the smith's leather apron raised as a royal standard. */
export function back(): Sculpt {
	const b = new Sculpt();
	cord(b, '#5a3319', [2, 32, 62, 92, 122].map(pole), 1.5, 8);
	for (const y of [3, 26, 44, 72, 117]) {
		const [x0, y0, z0] = pole(y - 1.8),
			[x1, y1, z1] = pole(y + 1.8);
		b.sweep(
			BRASS,
			[
				[x0, y0, z0, 2.1],
				[x1, y1, z1, 2.1]
			],
			8
		);
	}
	// Leather sockets lash the pole to the harness.
	for (const y of [26, 44]) {
		const [x, , z] = pole(y);
		cord(b, LEATHER, [spine(x * 0.7, y, 1), [x, y, z]], 2.2, 6);
	}
	// Finial: a forge sun of eight gilt rays round a ruby.
	const [tx, ty, tz] = pole(122);
	const sun = ty + 6;
	stud(b, [tx, ty + 0.5, tz], 2.5);
	for (let i = 0; i < 8; i++) {
		const a = (i * Math.PI) / 4,
			x = Math.sin(a),
			y = Math.cos(a),
			long = i % 2 ? 6.6 : 10;
		b.sweep(
			BRASS_LIT,
			[
				[tx + 2.6 * x, sun + 2.6 * y, tz, 1.3],
				[tx + 5 * x, sun + 5 * y, tz, 0.85],
				[tx + long * x, sun + long * y, tz, 0.05]
			],
			4
		);
	}
	b.oval(BRASS, [tx, sun, tz], 3.9, 3.9, 1.6, 0, 10);
	b.oval(RUBY, [tx, sun, tz + 1.2], 2.2, 2.2, 1.3, 0, 8);
	const [cx, cy, cz] = pole(116);
	cord(
		b,
		BRASS,
		[
			[cx + 3.5, cy, cz - 0.5],
			[cx - 41, cy, cz - 1]
		],
		1.2,
		7
	);
	stud(b, [cx - 42, cy, cz - 1], 2.3);
	// The hide keeps the pointed hem of the apron it once was.
	const hem = (u: number) => 82 - 9 * (1 - Math.abs(2 * u - 1));
	const field: Place = (u, v) => {
		const y = mix(hem(u), 115, v);
		const [x, , z] = pole(y);
		return [x - 1.8 - (1 - u) * 37, y, z - 1 + 2.6 * Math.sin(u * 6 + v * 2) * (1 - u)];
	};
	sheet(
		b,
		'#64201d',
		12,
		13,
		field,
		[0, 0, 1],
		(u, v) => 0.94 + 0.16 * Math.sin(u * 13 + v * 5) * Math.sin(v * 11)
	);
	const raised =
		(lift: number): Place =>
		(u, v) => {
			const [x, y, z] = field(u, v);
			return [x, y, z + lift];
		};
	// Ornament coordinates are centimetres from the middle of the field.
	const art: Place = (x, y) => {
		const u = clamp(0.5 + x / 37);
		const v = clamp((98 + y - hem(u)) / (115 - hem(u)));
		return raised(1)(u, v);
	};
	const run = [0, 0.17, 0.33, 0.5, 0.67, 0.83, 1];
	for (const [inset, color, r] of [
		[0.025, BRASS_LIT, 0.85],
		[0.1, BRASS, 0.4]
	] as const) {
		const lo = inset,
			hi = 1 - inset;
		const at = (k: number) => mix(lo, hi, k);
		for (const v of [lo, hi])
			draw(
				b,
				raised(0.9),
				color,
				run.map((k): Mark => [at(k), v, r])
			);
		for (const u of [lo, hi])
			draw(
				b,
				raised(0.9),
				color,
				run.map((k): Mark => [u, at(k), r])
			);
	}
	for (const s of sides)
		for (const k of sides) {
			stud(b, art(s * 14.2, k * 12.4), 1.7);
			stud(b, art(s * 14.2, k * 12.4 + 0.1), 1.05, k > 0 ? RUBY : VIOLET);
		}
	emblem(b, art, 12.8);
	for (let i = 0; i < 5; i++) {
		const [x, y, z] = field(i / 4, 0);
		tassel(b, [x, y - 0.8, z], i === 2 ? 10 : 8, [CRIMSON, SAFFRON, VIOLET][i % 3]);
	}
	const flow = (): V3 => [0.1, 0.2, 1];
	const streamers: [string, V3, number][] = [
		[CRIMSON, [cx - 40, cy, cz - 1], -8],
		[SAFFRON, [cx - 39, cy - 1, cz - 2.5], -24],
		[VIOLET, [tx, ty, tz - 2], -12]
	];
	streamers.forEach(([color, [x, y, z], fall], i) => {
		const path = smooth(
			[
				[x, y, z],
				[x - 13, y + 3 + fall * 0.12, z - 3],
				[x - 23, y + fall * 0.66, z + 1],
				[x - 39 - i * 3, y + fall, z - 2]
			],
			4
		);
		ribbon(b, color, path, (t) => 5.8 * (1 - 0.75 * t), 0.7, flow);
		cord(
			b,
			BRASS_LIT,
			path.map(([px, py, pz]): V3 => [px, py, pz + 0.5]),
			0.28,
			3
		);
	});
	return b;
}

// ---------------------------------------------------------------- arms

export function upperArm(): Sculpt {
	const b = new Sculpt();
	// Biceps, three-headed triceps and the grooves that part them.
	const muscle: Station[] = [
		[-39.5, 3.8, 4, 0, 0.8],
		[-36, 7.3, 7.5, 0, 0.88],
		[-31, 7.9, 8.3],
		[-24, 9.4, 10.2],
		[-16, 9.8, 10.4],
		[-8, 10, 10.4, 0, 0.88],
		[1, 8.6, 8.6, 0, 0.8]
	];
	const swell: Carving = (a, y) =>
		2.8 * bump(a, y, 0, -23, 0.85, 6.5) +
		2.1 * bump(a, y, Math.PI, -19, 0.7, 8) +
		1.4 * both(a, y, 2.25, -22, 0.42, 6) -
		1.2 * both(a, y, 1.4, -24, 0.28, 9) +
		1 * both(a, y, 1.57, -13, 0.6, 4) -
		0.8 * bump(a, y, 0, -32.5, 0.3, 4);
	carve(b, SKIN, muscle, 20, 24, swell, 0.09);
	const skin = (a: number, y: number, lift = 0) => around(muscle, a, y, swell(a, y) + lift);
	b.sweep(
		'#8f4230',
		(
			[
				[0.22, -36, 0.12],
				[0.36, -30, 0.36],
				[0.14, -25, 0.34],
				[0.31, -20, 0.3],
				[0.24, -17, 0.12]
			] as const
		).map(([a, y, r]): Knot => [...skin(a, y, -0.05), r]),
		4
	);
	// Spark burns.
	for (const [a, y] of [
		[-0.65, -24],
		[0.64, -28],
		[-0.6, -30]
	])
		b.oval(SKIN_DEEP, skin(a, y, -0.15), 0.65, 0.5, 0.45, 0, 5);
	// Shirt sleeve over a heavy shoulder, shoved up into a thick double roll.
	const sleeve: Station[] = [
		[-15.5, 10.6, 11.3, 0, 0.7],
		[-11, 11.3, 12.2, 0, 0.95],
		[-6, 11.2, 11.9, 0, 0.9],
		[0, 12.5, 12.7, 0, 1.08],
		[5, 11, 11.1],
		[9.5, 3.2, 3.2]
	];
	carve(
		b,
		SHIRT,
		sleeve,
		14,
		24,
		(a, y) =>
			1.15 * Math.sin(a * 4 + y * 0.5) * Math.exp(-(((y + 7) / 7) ** 2)) +
			0.9 * both(a, y, 1.57, -1, 0.8, 6),
		0.15
	);
	coil(b, SHIRT_LIT, -13.1, 10.6, 11.6, 2.3, 18, 7, 0, 1);
	coil(b, SHIRT_DEEP, -16.6, 10, 11.1, 1.8, 18, 6, 0, -1.1);
	coil(b, SHIRT, -9.6, 10.8, 11.7, 1.2, 18, 5, 0, 0.9);
	return b;
}

export function forearm(): Sculpt {
	const b = new Sculpt();
	// Swelling below the elbow, then drawn in hard to a sinewy wrist.
	const muscle: Station[] = [
		[-37, 5, 4.4, 0, 0.85],
		[-30, 5.7, 5.2],
		[-22, 7.4, 7],
		[-14, 9.2, 8.9],
		[-7, 9.8, 9.7, 0, 1.04],
		[0, 8.2, 8.5, 0, 0.9],
		[5, 3.8, 4, 0, 0.75]
	];
	const swell: Carving = (a, y) =>
		2.2 * both(a, y, 1.15, -7, 0.62, 7.5) +
		1.5 * bump(a, y, Math.PI, -11, 0.7, 8) -
		1.1 * bump(a, y, 0, -13, 0.25, 10) -
		0.9 * both(a, y, 2.25, -14, 0.25, 9) +
		0.9 * bump(a, y, Math.PI, 1, 0.35, 3);
	carve(b, SKIN, muscle, 20, 24, swell, 0.095);
	const skin = (a: number, y: number, lift = 0) => around(muscle, a, y, swell(a, y) + lift);
	b.sweep(
		'#8f4230',
		(
			[
				[-0.61, -20, 0.06],
				[-0.4, -11, 0.18],
				[-0.62, -6, 0.17],
				[-0.69, -1, 0.1]
			] as const
		).map(([a, y, r]): Knot => [...skin(a, y), r]),
		4
	);
	// A healed burn across the outer forearm.
	b.sweep(
		SCAR,
		(
			[
				[0.65, -15, 0.1],
				[0.79, -10.5, 0.55],
				[0.92, -7, 0.1]
			] as const
		).map(([a, y, r]): Knot => [...skin(a, y, -0.1), r]),
		4
	);
	// Deep gauntlet, snug at the wrist and flaring into a heavy turned rim.
	const cuff: Station[] = [
		[-37, 6.9, 6.3, 0, 0.7],
		[-32, 7.1, 6.6],
		[-27, 8.3, 7.9],
		[-20.5, 10.7, 10.4, 0, 1.1]
	];
	form(b, LEATHER, cuff, 18);
	coil(b, LEATHER_LIT, -20.5, 10.6, 10.3, 1.4, 18, 6);
	coil(b, STITCH, -23, 9.8, 9.5, 0.25, 18, 3);
	const [w, d] = section(cuff, -32.5);
	hoop(b, -32.5, w + 0.8, d + 0.8, 2.4, LEATHER_DEEP, 0, 18);
	frame(b, (u, v) => around(cuff, -1.05 + u / 8, -32.5 + v, 1.4), 1.3, 1.4, 0.4);
	const plate: Place = (u, v) => around(cuff, (u - 0.5) * 1.2, mix(-30, -23, v), 0.9);
	sheet(b, IRON, 6, 7, plate, [0, 0, 1]);
	for (const u of [0, 1])
		cord(
			b,
			BRASS,
			[0, 0.33, 0.66, 1].map((v): V3 => {
				const [x, y, z] = plate(u, v);
				return [x, y, z + 0.5];
			}),
			0.45
		);
	blossom(b, (u, v) => around(cuff, u / 7.6, -26.5 + v, 1.7), 2.7, BRASS_LIT, BRASS);
	for (let i = 0; i < 6; i++) {
		const a = (i * Math.PI) / 3 + 0.5;
		stud(b, around(cuff, a, -23.8, 0.3), 0.75);
	}
	for (let i = 0; i < 2; i++) {
		const y = -30 + i * 4;
		for (const s of sides)
			cord(
				b,
				STITCH,
				[around(cuff, Math.PI - s * 0.3, y, 0.3), around(cuff, Math.PI + s * 0.3, y + 3.2, 0.3)],
				0.32,
				3
			);
	}
	return b;
}

// ---------------------------------------------------------------- hammer

/** Faceted octagonal prism along x. Repeated profile rows keep edges crisp. */
function forged(
	b: Sculpt,
	color: string,
	profile: V3[],
	cy: number,
	hy: number,
	hz: number,
	c: number
) {
	const corners: [number, number][] = [
		[hy, c - hz],
		[hy, hz - c],
		[hy - c, hz],
		[c - hy, hz],
		[-hy, hz - c],
		[-hy, c - hz],
		[c - hy, -hz],
		[hy - c, -hz]
	];
	b.strip(color, profile.length, 16, (row, a, p) => {
		const i = Math.round((a * 8) / Math.PI);
		const [y, z] = corners[(Math.floor(i / 2) + (i % 2)) % 8];
		const [x, size, shade] = profile[row];
		p.set(x, cy + y * size, z * size);
		return shade;
	});
	// Gilt bindings shrink-fitted round both shoulders of the head.
	for (const x of [-10.7, 10.7])
		cord(
			b,
			BRASS,
			[...corners, corners[0]].map(([y, z]): V3 => [x, cy + y * 0.95, z * 0.95]),
			0.75,
			4
		);
}

/** Forge hammer: haft along +Y from -15 to 46, striking face toward +X. */
export function hand(): Sculpt {
	const b = new Sculpt();
	b.loft(
		'#56301a',
		[
			[-13, 2.5, 2.5, 0, 0, 0.8],
			[-8, 2.3],
			[8, 2.4, 2.4, 0, 0, 1.1],
			[20, 2.8],
			[44, 3, 3, 0, 0, 0.8]
		],
		10
	);
	b.loft(
		BRASS,
		[
			[-16.5, 1.4, 1.4, 0, 0, 0.6],
			[-15, 3.8],
			[-12.5, 4.1, 4.1, 0, 0, 1.2],
			[-10.5, 2.8]
		],
		10
	);
	const wrap: Knot[] = [];
	for (let i = 0; i <= 64; i++) {
		const a = (i * Math.PI) / 4;
		wrap.push([2.4 * Math.sin(a), -10 + i * 0.31, 2.4 * Math.cos(a), 0.75]);
	}
	b.sweep(LEATHER, wrap, 4);
	for (const y of [-10, 10.8, 19]) coil(b, BRASS_LIT, y, 2.8, 2.8, 0.85, 10, 4);
	// Iron langets riveted up the haft.
	for (const s of sides) {
		cord(
			b,
			IRON,
			[
				[s * 2.8, 13, 0],
				[s * 3.2, 25, 0]
			],
			0.95
		);
		for (const y of [14.5, 18.5, 22]) stud(b, [s * 3.9, y, 0], 0.7);
	}
	b.loft(
		BRASS,
		[
			[20.5, 3, 3, 0, 0, 0.65],
			[22, 4.6],
			[24.5, 5.8, 5.8, 0, 0, 1.15]
		],
		8
	);
	forged(
		b,
		IRON,
		[
			[-15.8, 0.62, 1],
			[-13, 0.86, 1.3],
			[-13, 0.86, 0.85],
			[-10.8, 0.88, 0.75],
			[-9.7, 1, 1.35],
			[-9.7, 1, 0.95],
			[9.7, 1, 1.05],
			[9.7, 1, 1.4],
			[10.8, 0.9, 0.65],
			[11.9, 0.9, 0.65],
			[11.9, 1.04, 1.5],
			[11.9, 1.04, 1],
			[14.6, 1.04, 1.1],
			[14.6, 1.04, 1.55],
			[16, 0.89, 1.25]
		],
		35,
		11,
		10,
		3
	);
	const faces: [Place, number, number, number][] = [
		[(u, v) => [u, 35 + v, 10.15], 8.6, 7.8, 7],
		[(u, v) => [-u, 35 + v, -10.15], 8.6, 7.8, 7],
		[(u, v) => [16.15, 35 + v, -u], 6.2, 7, 5.6]
	];
	for (const [place, w, h, s] of faces) {
		frame(b, place, w, h, 0.45, BRASS);
		emblem(b, place, s);
		for (const x of sides)
			for (const y of sides) stud(b, place(x * (w - 1.1), y * (h - 1.1)), 0.75, IRON_LIT);
	}
	// The wedge that locks the haft.
	b.oval(IRON_DEEP, [0, 46.1, 0], 3.8, 0.9, 3.4, 0, 8);
	stud(b, [0, 46.8, 0], 1.4, IRON_LIT);
	return b;
}

// ---------------------------------------------------------------- legs

/** A gathered fold: a full round ridge parted from the next by a tight crease. */
const pleat = (x: number) => 1.6 * Math.abs(Math.sin(x / 2)) - 1;

export function thigh(): Sculpt {
	const b = new Sculpt();
	// Full Persian shalvar: close at the hip, billowing low over the knee, with
	// spiralling drape, sagging swags and tight gathers. The folds are part of
	// the cloth, so nothing can cut through it.
	carve(
		b,
		PANTS,
		[
			[-51, 6, 6.2, 0, 0.6],
			[-47, 11, 11.6, 0, 0.72],
			[-42, 13.8, 14.7, -0.3, 1.04],
			[-35, 14.4, 15.1, -0.4, 1.08],
			[-26, 12.5, 13.3, 0, 0.9],
			[-16, 12.4, 13, 0, 1],
			[-5, 12.2, 12.5],
			[2, 10.6, 11, 0, 0.9],
			[8, 6, 6, 0, 0.75]
		],
		24,
		36,
		(a, y) =>
			1.5 * pleat(a * 7 + 1.6 * Math.sin(y * 0.14)) * Math.exp(-(((y + 42) / 7.5) ** 2)) +
			1.3 * pleat(a * 3 + y * 0.22) * Math.exp(-(((y + 21) / 14) ** 2)) +
			0.9 * Math.sin(y * 0.62 + 1.7 * Math.sin(a * 2)) * Math.exp(-(((y + 31) / 9) ** 2)),
		0.2
	);
	return b;
}

export function shin(): Sculpt {
	const b = new Sculpt();
	carve(
		b,
		PANTS,
		[
			[-16.5, 7.6, 8, -0.5, 0.6],
			[-13.2, 9.6, 10.2, -0.6, 0.62],
			// The cloth blouses out and hangs over the turned boot top.
			[-10.8, 12.9, 13.6, -0.6, 0.85],
			[-6.5, 14, 14.7, -0.4, 1.12],
			[-1, 12.4, 13, 0, 0.96],
			[5, 8.5, 9, 0, 0.72]
		],
		14,
		36,
		(a, y) =>
			1.3 * pleat(a * 7 + y * 0.22) * Math.exp(-(((y + 9) / 7) ** 2)) +
			0.7 * Math.sin(a * 3 - y * 0.55) * Math.exp(-(((y + 3) / 5) ** 2)),
		0.2
	);
	// Heavy riding boots shaped to the calf.
	const shaft: Station[] = [
		[-49, 6.6, 7.2, 0, 0.65],
		[-44, 6.5, 7.2],
		[-39, 6.9, 7.8, 0, 0.82],
		[-32, 8, 9, -0.5],
		[-24, 9.3, 10.4, -1.1, 1.12],
		[-18, 9.2, 10.1, -0.9],
		[-13, 8.8, 9.4, -0.6, 0.75]
	];
	form(b, LEATHER, shaft, 18);
	const cuff: Station[] = [
		[-18, 9.4, 10.2, -0.8, 0.5],
		[-15.5, 10.4, 11.2, -0.8],
		[-11.5, 11, 11.8, -0.6, 1.12],
		[-10, 10, 10.6, -0.6, 0.55]
	];
	form(b, LEATHER_LIT, cuff, 18);
	coil(b, STITCH, -12, 11, 11.8, 0.25, 18, 3, -0.6);
	coil(b, LEATHER_DEEP, -16.6, 10.1, 10.9, 0.65, 18, 4, -0.8);
	// Front seam with its double stitching.
	for (const x of [-1.2, 1.2])
		cord(
			b,
			STITCH,
			[-44, -39, -32, -25, -19].map((y) => front(shaft, x, y, 0.35)),
			0.22,
			3
		);
	for (const [y, color] of [
		[-23, LEATHER_DEEP],
		[-36, LEATHER_LIT]
	] as const) {
		const [w, d, z] = section(shaft, y);
		hoop(b, y, w + 0.6, d + 0.6, 2.4, color, z, 18);
		frame(b, (u, v) => front(shaft, -2.8 + u, y + v, 1.1), 1.7, 1.6, 0.45, BRASS);
		for (const x of [0.8, 3.2]) stud(b, front(shaft, x, y, 1), 0.5);
	}
	// Creased leather above the ankle, and scuffed highlights.
	for (let i = 0; i < 3; i++)
		for (const [color, drop, r] of [
			[LEATHER_DEEP, 0, 0.75],
			[LEATHER_LIT, 1.4, 0.55]
		] as const) {
			const y = -39 - i * 3.2 - drop,
				tilt = i % 2 ? 2 : -1,
				a = -2.2 + i * 0.45;
			b.sweep(
				color,
				[
					[...around(shaft, a, y + tilt, -0.2), 0.12],
					[...around(shaft, a + 1.1, y, 0.05), r],
					[...around(shaft, a + 2.2, y + tilt * 0.4, 0), r * 0.8],
					[...around(shaft, a + 3.2, y, -0.2), 0.12]
				],
				5
			);
		}
	return b;
}

export function foot(): Sculpt {
	const b = new Sculpt();
	b.loft(
		'#17100e',
		[
			[-9, 8.1, 15.4, 0, 6.8, 0.7],
			[-8, 8.9, 16.3, 0, 6.8],
			[-6.2, 8.8, 16.2, 0, 6.8, 1.2]
		],
		18
	);
	b.loft(
		STITCH,
		[
			[-6.3, 9, 16.4, 0, 6.8, 0.55],
			[-5.4, 8.7, 16.1, 0, 6.8, 0.85]
		],
		18
	);
	const upper: Station[] = [
		[-5.6, 8.3, 15.6, 6.8, 0.65],
		[-2.6, 8.3, 15.4, 6.6],
		[0, 7.6, 12.8, 4.6, 1.1],
		[2.5, 6.7, 9.2, 1.8, 0.85],
		[5, 6.4, 7.9, 0.4],
		[10, 6.8, 7.4, 0, 0.7]
	];
	form(b, LEATHER, upper, 18);
	b.oval(LEATHER_LIT, [0, -2.7, 15], 7.5, 3.8, 7.6, 0, 14);
	b.oval(LEATHER_LIT, [0, -2, -3.2], 7.3, 4.8, 6, 0, 10);
	const seam: Knot[] = [];
	for (let i = -5; i <= 5; i++) {
		const a = i * 0.29;
		seam.push([7.7 * Math.sin(a), -2.6 + 2.9 * Math.cos(a), 13.6 - 1.6 * Math.cos(a), 0.55]);
	}
	b.sweep(LEATHER_DEEP, seam, 5);
	for (let i = 0; i < 2; i++) {
		const z = 7.4 + i * 2.6,
			y = 3.2 - i * 1.9;
		b.sweep(
			LEATHER_DEEP,
			[
				[-6.7, -2.4, z - 1, 0.2],
				[-4, y - 0.7, z + 0.6, 0.7],
				[0, y + 0.4, z, 0.6],
				[4, y - 0.7, z + 0.6, 0.7],
				[6.7, -2.4, z - 1, 0.2]
			],
			5
		);
	}
	// Buckled ankle harness.
	hoop(b, 4.6, 7.2, 8.7, 2.6, LEATHER_DEEP, 0.5, 18);
	for (const s of sides) {
		b.sweep(
			LEATHER_DEEP,
			[
				[s * 6.9, 4.6, 2.8, 1.1],
				[s * 7.9, 0, 5.2, 1.2],
				[s * 8.3, -5, 7, 1]
			],
			6
		);
		stud(b, [s * 8.3, 1, 4.5], 1.4, BRASS);
		for (const z of [-5, 2, 9, 15, 19.5]) {
			const x = 8.8 * Math.sqrt(Math.max(0, 1 - ((z - 6.8) / 16.2) ** 2));
			stud(b, [s * x, -6.8, z], 0.6, IRON_LIT);
		}
	}
	frame(
		b,
		(u, v) => [3.4 + u, 4.6 + v, 1 + 8.7 * Math.sqrt(1 - ((3.4 + u) / 7.2) ** 2)],
		1.7,
		1.7,
		0.45,
		BRASS
	);
	return b;
}
