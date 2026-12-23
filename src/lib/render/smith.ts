import { Vector3 } from 'three';
import { Sculpt, sides, type V3 } from './sculpt';
import { Bust, manFace, curve, ears, creases } from './heads';

/* Kaveh the blacksmith. Centimetres, front +Z, up +Y.
 * head() carries all of the hair; hand() is the forge hammer prop. */

type Knot = [number, number, number, number];
/** Elevation, half width, half depth, z offset, baked light. */
type Station = [number, number, number, number?, number?];
/** Maps centimetres (u, v) on to a surface. */
type Place = (u: number, v: number) => V3;
/** u, v and thickness of a line drawn over a Place. */
type Mark = [number, number, number];
type Face = ReturnType<typeof manFace>;

// ---------------------------------------------------------------- pigments

const SKIN = '#a65230',
	SKIN_DEEP = '#66291b',
	SKIN_SHADE = '#83391f',
	SCAR = '#d29078',
	INK = '#150e12',
	SHIRT = '#85211f',
	SHIRT_DEEP = '#541217',
	SHIRT_LIT = '#a2342a',
	APRON = '#3d251c',
	APRON_EDGE = '#201310',
	LEATHER = '#43261a',
	LEATHER_LIT = '#623a24',
	LEATHER_DEEP = '#1d0f0b',
	STITCH = '#b58a55',
	BRASS = '#a9762c',
	BRASS_LIT = '#d6a64c',
	IRON = '#48434a',
	IRON_LIT = '#77707a',
	IRON_DEEP = '#2a262c',
	SAFFRON = '#cf9220',
	VIOLET = '#552870',
	CRIMSON = '#97231c',
	RUBY = '#8d0f24',
	PANTS = '#241e26',
	PANTS_DEEP = '#100c13',
	PANTS_LIT = '#3d3440';

const HAIR = ['#4b4650', '#6e6871', '#918b92', '#37323b'];
const BEARD = ['#29242b', '#464048', '#6b656d', '#332d34'];

// ---------------------------------------------------------------- tools

const clamp = (n: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, n));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

function form(b: Sculpt, color: string, table: Station[], n = 16) {
	b.loft(
		color,
		table.map(([y, w, d, z = 0, shade = 1]) => [y, w, d, 0, z, shade]),
		n
	);
}

/** An off-centre muscle belly: [y, radius, x, z, light]. */
function belly(b: Sculpt, color: string, rows: [number, number, number, number, number][], n = 12) {
	b.loft(
		color,
		rows.map(([y, r, x, z, shade]) => [y, r, r, x, z, shade]),
		n
	);
}

function section(table: Station[], y: number): V3 {
	let i = 1;
	while (i < table.length - 1 && table[i][0] < y) i++;
	const p = table[i - 1],
		q = table[i];
	const t = clamp((y - p[0]) / (q[0] - p[0]));
	return [mix(p[1], q[1], t), mix(p[2], q[2], t), mix(p[3] ?? 0, q[3] ?? 0, t)];
}

/** Point on a lofted surface at azimuth a (0 is front). */
function around(table: Station[], a: number, y: number, lift = 0): V3 {
	const [w, d, z] = section(table, y);
	return [(w + lift) * Math.sin(a), y, z + (d + lift) * Math.cos(a)];
}

function front(table: Station[], x: number, y: number, lift = 0): V3 {
	return around(table, Math.asin(clamp(x / section(table, y)[0], -0.97, 0.97)), y, lift);
}

function behind(table: Station[], x: number, y: number, lift = 0): V3 {
	return around(table, Math.PI - Math.asin(clamp(x / section(table, y)[0], -0.97, 0.97)), y, lift);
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

/** The four-petalled star of Kaveh's standard, with leaves between. */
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

function trace(b: Sculpt, f: Face, color: string, lift: number, path: Mark[], n = 5) {
	draw(b, (x, y) => f.at(x, y, lift), color, path, n);
}

/** Small, level, deep-set eyes under heavy lids. */
function gaze(b: Sculpt, f: Face) {
	for (const s of sides) {
		trace(
			b,
			f,
			'#cfbaa6',
			0.12,
			[
				[s * 3, 0.95, 0.08],
				[s * 3.8, 1.1, 0.46],
				[s * 4.8, 1.18, 0.54],
				[s * 5.8, 1.3, 0.4],
				[s * 6.6, 1.5, 0.06]
			],
			7
		);
		b.oval('#3b2014', f.at(s * 4.6, 1.14, 0.55), 0.55, 0.55, 0.25, 0, 7);
		b.oval(INK, f.at(s * 4.6, 1.15, 0.76), 0.26, 0.27, 0.14, 0, 5);
		b.oval('#f3e6d2', f.at(s * 4.6 - 0.2, 1.32, 0.9), 0.1, 0.1, 0.08, 0, 4);
		trace(b, f, SKIN_SHADE, 0.5, [
			[s * 2.7, 1.2, 0.12],
			[s * 3.8, 1.86, 0.38],
			[s * 4.9, 2.02, 0.42],
			[s * 6, 2.03, 0.36],
			[s * 7.2, 1.55, 0.06]
		]);
		trace(b, f, INK, 0.68, [
			[s * 2.9, 1.06, 0.07],
			[s * 3.8, 1.52, 0.17],
			[s * 4.8, 1.66, 0.19],
			[s * 5.9, 1.7, 0.16],
			[s * 6.8, 1.52, 0.03]
		]);
		trace(b, f, SKIN_SHADE, 0.4, [
			[s * 3.1, 0.75, 0.08],
			[s * 4.2, 0.45, 0.23],
			[s * 5.4, 0.6, 0.23],
			[s * 6.6, 1.35, 0.05]
		]);
		// Tired bags and crow's feet from years at the fire.
		trace(b, f, SKIN_SHADE, 0.02, [
			[s * 2.9, -0.5, 0.05],
			[s * 4.6, -1.05, 0.18],
			[s * 6.6, -0.2, 0.03]
		]);
		trace(
			b,
			f,
			SKIN_DEEP,
			0,
			[
				[s * 7.6, 1.6, 0.15],
				[s * 9.8, 2.3, 0.02]
			],
			4
		);
		trace(
			b,
			f,
			SKIN_DEEP,
			0,
			[
				[s * 7.6, 0.8, 0.14],
				[s * 9.5, 0, 0.02]
			],
			4
		);
		// Heavy brows knotted toward the nose.
		trace(
			b,
			f,
			BEARD[0],
			0.35,
			[
				[s * 1.1, 2.75, 0.48],
				[s * 2.8, 3.25, 1.05],
				[s * 5, 4.35, 1.08],
				[s * 7.4, 4.8, 0.72],
				[s * 9.7, 3.9, 0.05]
			],
			7
		);
		for (let i = 0; i < 6; i++) {
			const x = 1.3 + i * 1.25,
				y = 3 + Math.min(i, 4) * 0.4;
			trace(
				b,
				f,
				BEARD[1 + (i % 2)],
				1,
				[
					[s * x, y - 0.55, 0.2],
					[s * (x + 0.8), y + 0.3, 0.34],
					[s * (x + 1.9), y + 0.6, 0.02]
				],
				4
			);
		}
	}
}

/** Furrows, the old forge scar through one brow, and a split cheek. */
function scars(b: Sculpt, f: Face) {
	for (const y of [7.5, 9.8])
		trace(b, f, SKIN_SHADE, -0.02, [
			[-6.6, y - 0.1, 0.03],
			[-3.2, y + 0.5, 0.2],
			[0, y, 0.11],
			[3.2, y + 0.55, 0.2],
			[6.6, y - 0.2, 0.03]
		]);
	trace(b, f, SCAR, 0.16, [
		[6.6, 10.4, 0.05],
		[6.1, 7.4, 0.3],
		[5.6, 5.3, 0.34]
	]);
	trace(b, f, SCAR, 1.45, [
		[5.6, 5.4, 0.18],
		[5.35, 4.3, 0.34],
		[5.1, 3.1, 0.16]
	]);
	trace(b, f, SCAR, 0.2, [
		[5.3, -0.2, 0.12],
		[6.3, -2, 0.36],
		[7.7, -4.6, 0.3],
		[8.9, -6.4, 0.05]
	]);
	trace(b, f, SKIN_DEEP, 0.08, [
		[5.8, -0.4, 0.05],
		[6.85, -2.2, 0.16],
		[8.2, -4.7, 0.04]
	]);
	for (const [x, y] of [
		[6.2, -1.8],
		[7.3, -3.9]
	])
		trace(
			b,
			f,
			SCAR,
			0.25,
			[
				[x - 0.8, y - 0.45, 0.13],
				[x + 0.8, y + 0.45, 0.13]
			],
			4
		);
	trace(b, f, SCAR, 0.15, [
		[-6.8, -2.4, 0.04],
		[-8.3, -3.6, 0.25],
		[-9.6, -4, 0.03]
	]);
}

/** Set mouth: a hard parting over a heavy lower lip. */
function lips(b: Sculpt, f: Face) {
	trace(b, f, '#38140f', 0.3, [
		[-4.2, -9.4, 0.05],
		[-2, -8.7, 0.3],
		[0, -8.65, 0.36],
		[2, -8.7, 0.3],
		[4.2, -9.4, 0.05]
	]);
	trace(
		b,
		f,
		'#8b3b2c',
		0.15,
		[
			[-3.2, -9.45, 0.06],
			[-1.5, -9.6, 0.55],
			[0, -9.65, 0.64],
			[1.5, -9.6, 0.55],
			[3.2, -9.45, 0.06]
		],
		6
	);
}

function whiskers(b: Sculpt, f: Face) {
	b.oval(BEARD[3], [0, -13.7, 6.6], 6.6, 4.3, 5.8, 0, 12);
	// Short, coarse curls climbing the jaw: y, rise, spread, count, drop, radius.
	const tiers = [
		[-14.8, 9.4, 1.3, 13, 4, 1.45],
		[-13, 9.6, 1.4, 13, 3.3, 1.3],
		[-11.2, 10, 1.46, 14, 2.6, 1]
	];
	tiers.forEach(([y0, rise, spread, count, drop, r], tier) => {
		for (let i = 0; i < count; i++) {
			const u = (2 * i) / (count - 1) - 1;
			const [x, y, z] = f.around(u * spread, y0 + rise * u * u, 0.35);
			const turn = (i + tier) % 2 ? 0.75 : -0.75;
			b.sweep(
				BEARD[(i * 3 + tier) % 4],
				curve([
					[x, y, z, r * 0.5],
					[x + turn, y - drop * 0.35, z + 0.8, r],
					[x - turn * 0.6, y - drop * 0.78, z + 0.7, r * 0.72],
					[x + turn * 0.6, y - drop * 0.95, z, 0.05]
				]),
				5,
				0.2
			);
		}
	});
	for (const s of sides) {
		// Sideburns run unbroken into the beard.
		for (let i = 0; i < 4; i++) {
			const [x, y, z] = f.around(s * (1.42 - i * 0.045), 4 - i * 2.8, 0.35);
			b.sweep(
				HAIR[(i + 3) % 4],
				[
					[x, y + 1, z - 0.4, 0.6],
					[x + s * 0.7, y - 1.2, z + 0.5, 1.25],
					[x, y - 3.4, z + 0.9, 0.05]
				],
				5,
				0.2
			);
		}
		// The great moustache: thick at the lip, waxed into an upward hook.
		const stache: Knot[] = [
			[s * 0.3, -6.2, 14, 1.25],
			[s * 2.8, -6.5, 14.3, 2.15],
			[s * 5.6, -8.2, 13.2, 1.95],
			[s * 8.5, -9.9, 11.8, 1.4],
			[s * 11.3, -9.2, 10.3, 0.95],
			[s * 12.8, -6.7, 9.6, 0.6],
			[s * 11.5, -5.2, 9.9, 0.12]
		];
		b.sweep(BEARD[0], curve(stache, 3), 8, 0.14);
		// Silvered strands combed along the upper, front and lower faces of the roll.
		[0.95, 0.25, -0.45].forEach((phi, i) =>
			b.sweep(
				BEARD[1 + (i % 2)],
				curve(
					stache.map(([x, y, z, r], k): Knot => [
						x,
						y + r * Math.sin(phi),
						z + r * Math.cos(phi),
						k === 0 || k === 6 ? 0.06 : 0.4
					])
				),
				4
			)
		);
		b.sweep(
			BEARD[2],
			[
				[s * 0.2, -10.6, 14.4, 0.3],
				[s * 1.1, -11.8, 14.7, 0.75],
				[s * 0.7, -13.8, 14, 0.05]
			],
			5
		);
	}
}

/** Iron-grey curls: a tousled cap and a swept-up forelock. */
function mane(b: Sculpt) {
	b.oval(HAIR[3], [0, 4.6, -2.2], 13, 12.8, 12, 0, 14);
	// Elevation, curls in a full turn, bare half-angle left for the face.
	const rows = [
		[-0.38, 18, 1.95],
		[-0.02, 20, 1.78],
		[0.34, 20, 1.3],
		[0.68, 18, 0],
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
					r = 2.6 * (1 - k / 7.5),
					lift = 0.1 + k * 0.38;
				const u = Math.cos(q) * r,
					v = Math.sin(q) * r;
				path.push([
					13.2 * ce * sa + u * ca - v * se * sa + lift * ce * sa,
					4.8 + 13 * se + v * ce + lift * se,
					-2 + 12.6 * ce * ca - u * sa - v * se * ca + lift * ce * ca,
					k === 0 ? 0.75 : k === 5 ? 0.08 : 1.4 - k * 0.12
				]);
			}
			b.sweep(HAIR[(i * 3 + row) % 4], path, 5, 0.18);
		}
	});
	for (let i = -3; i <= 3; i++) {
		const x = i * 2.6,
			n = Math.abs(i);
		b.sweep(
			HAIR[(i + 4) % 3],
			curve(
				[
					[x * 0.9, 12.4, 8.3 - n * 0.6, 0.8],
					[x, 17.4 - n * 0.3, 8.8 - n * 0.8, 2],
					[x * 1.15 + 1, 20.6 - n * 0.6, 2.8, 1.75],
					[x * 1.2 - 0.8, 18.8 - n * 0.7, -5.4, 0.1]
				],
				3
			),
			7,
			0.3
		);
	}
}

export function head(): Sculpt {
	const face = manFace(SKIN, { jaw: 1.1, hollow: 1.08, ridge: 1.25, nose: 1.2 }, '#382425');
	const b = new Bust(face);
	gaze(b, face);
	creases(b, face);
	scars(b, face);
	lips(b, face);
	ears(b, SKIN);
	whiskers(b, face);
	mane(b);
	return b;
}

// ---------------------------------------------------------------- torso

const TRUNK: Station[] = [
	[-10, 18.5, 13.5, 0, 0.6],
	[-3, 21.5, 14.5, 0, 0.8],
	[6, 19, 13.8, 0.3],
	[14, 18.5, 13.8, 0.6, 0.85],
	[23, 20.5, 14.5, 1],
	[31, 23.5, 15.5, 1.2, 0.85],
	[39, 28, 18, 2, 1.05],
	[47, 29.5, 17.5, 1.4, 1.12],
	[53, 27, 15, 0],
	[59, 18.5, 12.5, -1, 0.85],
	[62, 11, 10, -1, 0.65]
];

function neckAndChest(b: Sculpt) {
	form(
		b,
		SKIN,
		[
			[48, 15, 12.6, -1, 0.65],
			[57, 13.4, 12.2, -0.6, 0.85],
			[66, 10.6, 10.6, 0.8],
			[76, 9.6, 9.8, 2, 0.62]
		],
		14
	);
	for (const s of sides) {
		b.sweep(
			SKIN,
			[
				[s * 9.6, 72, -1, 2.6],
				[s * 6.8, 64, 8.4, 2.9],
				[s * 2.2, 56.5, 11.4, 1.5]
			],
			6
		);
		b.sweep(
			SHIRT,
			[
				[s * 7, 63.5, -5, 4],
				[s * 15, 58, -4, 6.4],
				[s * 25, 53, -3, 4.5]
			],
			8
		);
	}
	b.sweep(
		SKIN_SHADE,
		[
			[0, 68, 12, 0.3],
			[0, 64.5, 12.6, 1.2],
			[0, 61, 11.8, 0.2]
		],
		5
	);
	// Open collar over a broad chest.
	sheet(
		b,
		SKIN,
		9,
		9,
		(u, v) => {
			const y = 40 + v * 21;
			return front(TRUNK, (u - 0.5) * 2 * mix(0.8, 9.5, v), y, 0.55);
		},
		[0, 0, 0.7]
	);
	cord(
		b,
		SKIN_DEEP,
		[58, 53, 48, 43].map((y) => front(TRUNK, 0, y, 0.9)),
		0.45,
		4
	);
	for (const s of sides) {
		cord(
			b,
			SKIN_SHADE,
			[
				front(TRUNK, s * 0.4, 47.5, 0.9),
				front(TRUNK, s * 3.6, 47.6, 1),
				front(TRUNK, s * 6.5, 51, 0.9)
			],
			0.55,
			4
		);
		b.sweep(
			SHIRT_LIT,
			smooth([
				front(TRUNK, s * 9, 62, 1.4),
				front(TRUNK, s * 9.4, 54, 1.7),
				front(TRUNK, s * 6, 47, 1.6),
				front(TRUNK, s * 1.2, 40, 1)
			]).map(([x, y, z]): Knot => [x, y, z, y > 45 ? 1.8 : 0.9]),
			6
		);
		b.sweep(
			SHIRT_DEEP,
			[
				[s * 9.5, 68, 0, 1.2],
				[s * 11, 63, 9, 2.4],
				[s * 13.5, 55, 13.5, 0.2]
			],
			6
		);
	}
	for (let i = 0; i < 12; i++) {
		const [x, y, z] = front(TRUNK, ((i % 4) - 1.5) * 1.7, 47 + Math.floor(i / 4) * 3.2, 0.9);
		b.sweep(
			BEARD[i % 2],
			[
				[x, y, z, 0.16],
				[x + (i % 2 ? 0.5 : -0.5), y + 0.8, z + 0.5, 0.18],
				[x, y + 1.6, z + 0.2, 0.03]
			],
			3
		);
	}
}

/** Creases where the shirt strains over the flanks and back. */
function shirtFolds(b: Sculpt) {
	for (const s of sides)
		for (let i = 0; i < 4; i++) {
			const y = 17 + i * 8;
			b.sweep(
				i % 2 ? SHIRT_LIT : SHIRT_DEEP,
				[
					[...around(TRUNK, s * 1.05, y + 5, -0.2), 0.15],
					[...around(TRUNK, s * 1.55, y + 1, 0.15), 1.15],
					[...around(TRUNK, s * 2.2, y - 1, 0), 0.8],
					[...around(TRUNK, s * 2.75, y + 2, -0.2), 0.12]
				],
				5
			);
		}
}

const bibWidth = (y: number) =>
	y < 14 ? mix(17.5, 15, (y - 4) / 10) : y < 36 ? 14 : mix(14, 10.5, (y - 36) / 11);

function bib(b: Sculpt) {
	sheet(
		b,
		APRON,
		18,
		13,
		(u, v) => {
			const y = 4 + v * 43;
			return front(TRUNK, (u - 0.5) * 2 * bibWidth(y), y, 1.35);
		},
		[0, 0, 1.1],
		(u, v) => 0.96 + 0.2 * Math.sin(u * 11 + v * 7) * Math.sin(u * 4 - v * 17)
	);
	const heights = [4, 9, 14, 20, 26, 32, 36, 41, 47];
	for (const s of sides) {
		cord(
			b,
			APRON_EDGE,
			heights.map((y) => front(TRUNK, s * bibWidth(y), y, 1.7)),
			0.85
		);
		cord(
			b,
			STITCH,
			heights.map((y) => front(TRUNK, s * (bibWidth(y) - 2.1), y, 2.1)),
			0.22,
			3
		);
		for (const y of [18, 25, 32, 39]) stud(b, front(TRUNK, s * (bibWidth(y) - 1), y, 2.3), 0.85);
		const buckle = front(TRUNK, s * 9, 44.5, 2.9);
		frame(b, (u, v) => [buckle[0] + u, buckle[1] + v, buckle[2]], 2.1, 2.1, 0.55);
		stud(b, buckle, 1, BRASS);
	}
	const top = [-10.5, -6, 0, 6, 10.5];
	cord(
		b,
		APRON_EDGE,
		top.map((x) => front(TRUNK, x, 47, 1.7)),
		1
	);
	for (const x of [-5.5, 0, 5.5]) stud(b, front(TRUNK, x, 44.6, 2.3), 0.7);
	// Stamped guild star on the breast.
	blossom(b, (u, v) => front(TRUNK, u, 34 + v, 2.35), 5.2, BRASS, BRASS_LIT);
	// Pocket holding a punch and a chisel.
	for (const [x, lean] of [
		[-9, -1],
		[-5.2, 0.4]
	]) {
		const [px, py, pz] = front(TRUNK, x, 23, 2.7);
		b.sweep(
			IRON_LIT,
			[
				[px, py - 3, pz, 0.8],
				[px + lean, py + 5.5, pz + 0.3, 0.8]
			],
			6
		);
		b.oval(IRON, [px + lean, py + 5.8, pz + 0.3], 1.15, 0.7, 1.15, 0, 6);
	}
	sheet(b, LEATHER_LIT, 5, 7, (u, v) => front(TRUNK, -12 + u * 10, 15 + v * 8, 3), [0, 0, 0.9]);
	cord(
		b,
		STITCH,
		[-11.3, -9, -7, -5, -2.7].map((x) => front(TRUNK, x, 21.8, 3.6)),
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
			front(TRUNK, s * 9.2, 45, 2.5),
			front(TRUNK, s * 11, 53, 2.6),
			[s * 12, 62.5, 8.5],
			[s * 12.5, 66.5, -2],
			[s * 11.5, 61, -12],
			behind(TRUNK, s * 8, 49, lift),
			behind(TRUNK, 0, 36, lift),
			behind(TRUNK, -s * 9, 23, lift),
			behind(TRUNK, -s * 14.5, 11, lift)
		]);
		ribbon(b, LEATHER, path, () => 4.6, 1.2, normal);
		for (const [x, y] of [
			[s * 8.5, 49.5],
			[-s * 5.5, 28]
		])
			stud(b, behind(TRUNK, x, y, 3.2), 1.1);
	}
	const [x, y, z] = behind(TRUNK, 0, 36, 3);
	b.oval(BRASS, [x, y, z], 3.6, 4.6, 1.1, 0, 4);
	b.oval(BRASS_LIT, [x, y, z - 0.9], 1.8, 2.4, 0.8, 0, 6);
}

function belt(b: Sculpt) {
	hoop(b, 9.6, 20.4, 16.1, 5.4, LEATHER, 0.5, 24);
	for (const y of [7.3, 11.9]) hoop(b, y, 20.8, 16.5, 0.8, APRON_EDGE, 0.5, 24);
	for (const a of [-2.6, -2, -1.4, -0.85, -0.45, 0.45, 0.85, 1.4, 2, 2.6])
		stud(b, [20.8 * Math.sin(a), 9.6, 0.5 + 16.5 * Math.cos(a)], 1.15);
	frame(b, (u, v) => [2.5 + u, 9.6 + v, 17.6 - u * u * 0.03], 3.2, 3.3, 0.8);
	cord(
		b,
		BRASS,
		[
			[2.5, 9.6, 17.4],
			[6, 9.6, 17.7]
		],
		0.55
	);
	// The smith's iron hook ring.
	const ring: Knot[] = [];
	for (let i = 0; i <= 12; i++) {
		const a = (i * Math.PI) / 6;
		ring.push([-5 + 2.9 * Math.sin(a), 4 + 3.1 * Math.cos(a), 18.9, 0.8]);
	}
	b.sweep(BRASS_LIT, ring, 6);
	cord(
		b,
		LEATHER_LIT,
		[
			[-5, 11.5, 17.2],
			[-5, 9, 18.3],
			[-5, 6.6, 19]
		],
		1.1
	);
}

/** Saffron and violet cloth wound beneath the belt and knotted at the left hip. */
function waistCloth(b: Sculpt) {
	coil(b, SAFFRON, 4.6, 20.2, 15.3, 1.9, 24, 6, 0.3, 0.6);
	coil(b, '#a96c17', 2.2, 20.9, 15.6, 1.3, 24, 5, 0.2, -0.7);
	coil(b, VIOLET, 0.2, 20.8, 15.4, 1.5, 24, 5, 0.1, 0.8);
	b.oval(SAFFRON, [19.3, 3.5, 10.4], 4, 3.4, 3.4, -0.5, 9);
	const facing = (): V3 => [0.45, 0.1, 0.9];
	const tails: [string, V3[], number][] = [
		[
			SAFFRON,
			[
				[19, 3, 12],
				[21.5, -8, 12.6],
				[22, -17, 11.4],
				[25, -28, 11]
			],
			7
		],
		[
			VIOLET,
			[
				[20.5, 3, 9],
				[26, -6, 8],
				[27.5, -16, 9],
				[31, -24, 7]
			],
			6
		]
	];
	for (const [color, knots, w] of tails) {
		const path = smooth(knots, 4);
		ribbon(b, color, path, (t) => w * (0.65 + 0.45 * t), 0.9, facing);
		cord(
			b,
			BRASS_LIT,
			path.map(([x, y, z]): V3 => [x, y, z + 0.8]),
			0.32,
			3
		);
		const [x, y, z] = path[path.length - 1];
		tassel(b, [x, y - 0.5, z], 7, color);
	}
}

/** Embroidered red skirts of the shirt at hips and seat. */
function skirts(b: Sculpt) {
	for (const s of sides) {
		const place: Place = (u, v) => [
			s * mix(26, 20, v) + s * 0.8 * Math.sin(u * 9) * (1 - v),
			mix(-23, 7, v),
			1 - s * (u - 0.5) * mix(18, 13, v)
		];
		sheet(b, CRIMSON, 7, 8, place, [s, 0, 0]);
		const outer: Place = (u, v) => {
			const [x, y, z] = place(u, v);
			return [x + s * 0.8, y, z];
		};
		for (const v of [0.07, 0.19])
			draw(
				b,
				outer,
				BRASS_LIT,
				[0, 0.2, 0.4, 0.6, 0.8, 1].map((u): Mark => [u, v, 0.4])
			);
		const panel: Place = (u, v) => {
			const t = clamp((v + 23) / 30);
			return outer(0.5 + (s * u) / -mix(18, 13, t), t);
		};
		palmette(b, (u, v) => panel(u, v - 9), 6);
	}
	const rear: Place = (u, v) => [
		(0.5 - u) * mix(26, 22, v),
		mix(-24, 6, v),
		mix(-19.5, -15.6, v) - 0.8 * Math.sin(u * 12) * (1 - v)
	];
	sheet(b, CRIMSON, 7, 9, rear, [0, 0, -1]);
	const t = (v: number) => clamp((v + 24) / 30);
	const stitched: Place = (u, v) => {
		const [x, y, z] = rear(0.5 - u / mix(26, 22, t(v)), t(v));
		return [x, y, z - 0.9];
	};
	draw(b, stitched, BRASS_LIT, [
		[-11.5, -21, 0.5],
		[0, -21, 0.5],
		[11.5, -21, 0.5]
	]);
	palmette(b, (u, v) => stitched(u, v - 11), 6);
}

export function torso(): Sculpt {
	const b = new Sculpt();
	form(b, SHIRT, TRUNK, 24);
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

/** Lower leather apron, hung from the front of the belt. */
export function sash(): Sculpt {
	const b = new Sculpt();
	const half = (v: number) =>
		v < 0.18 ? mix(8.5, 14, v / 0.18) : mix(14, 11.5, (v - 0.18) / 0.82);
	const depth = (u: number, v: number) =>
		1 + (1 - v) * 4.5 - (u - 0.5) * (u - 0.5) * 7 + 0.7 * Math.sin(u * 8) * (1 - v);
	const hide: Place = (u, v) => [(u - 0.5) * 2 * half(v), mix(-32, 3, v), depth(u, v)];
	sheet(
		b,
		APRON,
		14,
		13,
		hide,
		[0, 0, 1.2],
		(u, v) => 0.95 + 0.22 * Math.sin(u * 9 - v * 8) * Math.sin(u * 3 + v * 19)
	);
	// Address the surface in centimetres for the ornament.
	const on =
		(lift: number): Place =>
		(x, y) => {
			const v = clamp((y + 32) / 35);
			const u = clamp(0.5 + x / (2 * half(v)));
			return [x, y, depth(u, v) + lift];
		};
	const rows = [3, -5, -13, -21, -25.7, -32];
	for (const s of sides) {
		draw(
			b,
			on(0.8),
			APRON_EDGE,
			rows.map((y): Mark => [s * half((y + 32) / 35), y, 0.85])
		);
		draw(
			b,
			on(0.95),
			BRASS,
			[-2, -13, -25].map((y): Mark => [s * (half((y + 32) / 35) - 2.8), y, 0.35])
		);
		for (const y of [-1, -8, -15, -22, -28])
			stud(b, on(1.1)(s * (half((y + 32) / 35) - 1.3), y), 0.85);
	}
	draw(b, on(0.8), APRON_EDGE, [
		[-8.5, -32, 0.9],
		[0, -32, 0.9],
		[8.5, -32, 0.9]
	]);
	for (const x of [-6, -2, 2, 6]) stud(b, on(1.1)(x, -29.8), 0.85);
	// Pocket flap and its seam.
	draw(b, on(1.1), LEATHER_LIT, [
		[-10, -6, 0.7],
		[-5, -7.6, 0.9],
		[0, -8.4, 1],
		[5, -7.6, 0.9],
		[10, -6, 0.7]
	]);
	for (const x of [-9, 9]) stud(b, on(2)(x, -6.2), 1);
	palmette(b, (u, v) => on(1)(u, v - 20), 8);
	for (const s of sides) blossom(b, (u, v) => on(1.1)(s * 7 + u, -2.5 + v), 2);
	return b;
}

// ---------------------------------------------------------------- standard

const POLE_LOW: V3 = [16, 2, -20],
	POLE_HIGH: V3 = [-16, 114, -27];
const pole = (y: number): V3 => {
	const t = (y - POLE_LOW[1]) / (POLE_HIGH[1] - POLE_LOW[1]);
	return [mix(POLE_LOW[0], POLE_HIGH[0], t), y, mix(POLE_LOW[2], POLE_HIGH[2], t)];
};

/** The Derafsh-e Kaviani: the smith's leather apron raised as a royal standard. */
export function back(): Sculpt {
	const b = new Sculpt();
	cord(b, '#5a3319', [2, 30, 58, 86, 114].map(pole), 1.55, 8);
	for (const y of [3, 26, 44, 108]) {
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
		cord(b, LEATHER, [behind(TRUNK, x * 0.7, y, 1), [x, y, z]], 2.2, 6);
	}
	const [tx, ty, tz] = pole(114);
	stud(b, [tx, ty + 1.5, tz], 2.8);
	b.sweep(
		BRASS_LIT,
		[
			[tx, ty + 3, tz, 1],
			[tx - 1.2, ty + 7.5, tz, 3],
			[tx - 2.6, ty + 12, tz, 1.3],
			[tx - 3.8, ty + 16, tz, 0.08]
		],
		4
	);
	const [cx, cy, cz] = pole(108);
	cord(
		b,
		BRASS,
		[
			[cx + 3, cy, cz - 0.5],
			[cx - 34, cy, cz - 1]
		],
		1.2,
		7
	);
	stud(b, [cx - 35, cy, cz - 1], 2.1);
	const field: Place = (u, v) => {
		const y = mix(74, 106.5, v) - 2 * Math.sin(u * Math.PI) * (1 - v);
		const [x, , z] = pole(y);
		return [x - 1.5 - (1 - u) * 31, y, z - 1 + 2.4 * Math.sin(u * 6 + v * 2) * (1 - u)];
	};
	sheet(
		b,
		'#64201d',
		12,
		12,
		field,
		[0, 0, 1],
		(u, v) => 0.94 + 0.16 * Math.sin(u * 13 + v * 5) * Math.sin(v * 11)
	);
	// Ornament coordinates are centimetres from the middle of the field.
	const art: Place = (x, y) => {
		const [px, py, pz] = field(clamp(0.5 + x / 31), clamp(0.5 + y / 32.5));
		return [px, py, pz + 0.95];
	};
	const run = [-1, -0.6, -0.2, 0.2, 0.6, 1];
	for (const s of sides) {
		draw(
			b,
			art,
			BRASS_LIT,
			run.map((k): Mark => [k * 14.6, s * 15.4, 0.75])
		);
		draw(
			b,
			art,
			BRASS_LIT,
			run.map((k): Mark => [s * 14.6, k * 15.4, 0.75])
		);
		for (const k of sides) {
			stud(b, art(s * 14.6, k * 15.4), 1.6, BRASS_LIT);
			stud(b, art(s * 10.6, k * 11.2), 1.35, k > 0 ? RUBY : VIOLET);
		}
	}
	blossom(b, art, 12.5, BRASS_LIT, BRASS);
	stud(b, art(0, 0), 2, RUBY);
	for (let i = 0; i < 5; i++) {
		const [x, y, z] = field(0.06 + i * 0.22, 0);
		tassel(b, [x, y - 0.8, z], 7.5, [CRIMSON, SAFFRON, VIOLET][i % 3]);
	}
	const flow = (): V3 => [0.1, 0.2, 1];
	const streamers: [string, V3, number][] = [
		[CRIMSON, [cx - 34, cy, cz - 1], -4],
		[SAFFRON, [cx - 33, cy - 1, cz - 2.5], -17],
		[VIOLET, [tx, ty, tz - 2], -9]
	];
	streamers.forEach(([color, [x, y, z], fall], i) => {
		const path = smooth(
			[
				[x, y, z],
				[x - 11, y + 2 + fall * 0.15, z - 3],
				[x - 20, y + fall * 0.65, z + 1],
				[x - 33 - i * 3, y + fall, z - 2]
			],
			4
		);
		ribbon(b, color, path, (t) => 5.5 * (1 - 0.75 * t), 0.7, flow);
	});
	return b;
}

// ---------------------------------------------------------------- arms

export function upperArm(): Sculpt {
	const b = new Sculpt();
	form(
		b,
		SKIN,
		[
			[-39, 4.4, 4.6, 0, 0.7],
			[-35, 7.1, 7.3, 0, 0.8],
			[-30, 7.7, 8.1],
			[-22, 9.7, 10.3],
			[-14, 10, 10.6],
			[-6, 9.4, 9.8, 0, 0.8],
			[1, 8, 8, 0, 0.8]
		],
		16
	);
	belly(
		b,
		SKIN,
		[
			[-32, 2, 0, 3, 0.85],
			[-26, 6.4, 0, 4.2, 1],
			[-21, 8, 0, 4, 1.12],
			[-14, 5.4, 0, 2.6, 0.95]
		],
		14
	);
	belly(b, SKIN, [
		[-33, 2, -2, -1.5, 0.8],
		[-25, 6.8, -3.8, -2.6, 0.95],
		[-17, 7.8, -3.2, -2.8, 1.08],
		[-9, 4, -2, -1.5, 0.9]
	]);
	belly(b, SKIN, [
		[-36, 2.5, 3.5, 0, 0.85],
		[-30, 4.6, 4.4, 1, 1.05],
		[-22, 2, 5, 0.5, 0.9]
	]);
	b.sweep(
		SKIN_DEEP,
		[
			[-4.4, -34, 7, 0.15],
			[-2.2, -27, 10.2, 0.6],
			[1, -21, 11.6, 0.3],
			[4.6, -17, 10.4, 0.1]
		],
		4
	);
	b.sweep(
		'#8f4230',
		[
			[1.5, -36, 7.2, 0.15],
			[3, -30, 9.6, 0.42],
			[1.6, -25, 11.7, 0.4],
			[3.4, -20, 11.7, 0.36],
			[2.6, -17, 11.2, 0.15]
		],
		4
	);
	// Spark burns.
	for (const [x, y, z] of [
		[-6, -24, 8.4],
		[5.4, -28, 8.2],
		[-4.5, -30, 7.4]
	])
		b.oval(SKIN_DEEP, [x, y, z], 0.7, 0.55, 0.45, 0, 5);
	const sleeve: Station[] = [
		[-16, 11.3, 11.7, 0, 0.65],
		[-12, 11.7, 12.1, 0, 0.95],
		[-7, 11.6, 12, 0, 0.85],
		[0, 12.8, 13, 0, 1.08],
		[6, 10.4, 10.4],
		[10.5, 3, 3]
	];
	form(b, SHIRT, sleeve, 18);
	coil(b, SHIRT_LIT, -14.6, 11.3, 11.7, 2.1, 18, 7, 0, 0.7);
	coil(b, SHIRT_DEEP, -17.6, 10.3, 10.9, 1.7, 18, 6, 0, -0.8);
	coil(b, BRASS, -11.2, 11.9, 12.3, 0.4, 18, 3);
	for (let i = 0; i < 6; i++) {
		const a = i * 1.05 - 2.6;
		b.sweep(
			i % 2 ? SHIRT_LIT : SHIRT_DEEP,
			[
				[...around(sleeve, a, 4, -0.2), 0.15],
				[...around(sleeve, a + 0.4, -3 - (i % 3), 0.1), 1.05],
				[...around(sleeve, a + 0.7, -11, -0.1), 0.12]
			],
			5
		);
	}
	return b;
}

export function forearm(): Sculpt {
	const b = new Sculpt();
	form(
		b,
		SKIN,
		[
			[-37, 5.2, 4.8, 0, 0.85],
			[-31, 6, 5.6],
			[-22, 8.1, 7.9],
			[-14, 9.9, 9.7],
			[-6, 10.3, 10.3, 0, 1.05],
			[1, 8.6, 8.8, 0, 0.85],
			[6, 3, 3, 0, 0.7]
		],
		14
	);
	belly(b, SKIN, [
		[-28, 1.5, 1.6, 1.4, 0.85],
		[-17, 6.8, 3.8, 2.2, 1],
		[-9, 8, 3.6, 1.8, 1.12],
		[-2, 5.4, 2.2, 1, 1],
		[4, 1.5, 1.1, 0.5, 0.8]
	]);
	belly(b, SKIN, [
		[-27, 1.5, -2, -0.5, 0.85],
		[-15, 6.6, -3.4, -1.2, 1],
		[-6, 7, -3, -1, 1.06],
		[2, 2, -1, 0, 0.85]
	]);
	b.sweep(
		SKIN_DEEP,
		[
			[1.8, -19, 8.8, 0.12],
			[-0.3, -10, 10.6, 0.6],
			[-3, -2, 9.6, 0.12]
		],
		4
	);
	b.sweep(
		'#8f4230',
		[
			[-4.5, -18, 7.6, 0.15],
			[-3.6, -11, 9.8, 0.42],
			[-6, -6, 8.8, 0.34],
			[-5.4, -1, 7.6, 0.12]
		],
		4
	);
	// A healed burn across the outer forearm.
	b.sweep(
		SCAR,
		[
			[5.2, -15, 8.6, 0.1],
			[7.4, -10.5, 8.2, 0.7],
			[9, -7, 7, 0.1]
		],
		4
	);
	const cuff: Station[] = [
		[-37, 7, 6.6, 0, 0.7],
		[-32, 7.3, 6.9],
		[-27, 8.7, 8.5],
		[-21, 10.6, 10.4, 0, 1.05],
		[-16.5, 12.2, 12, 0, 1.1]
	];
	form(b, LEATHER, cuff, 18);
	coil(b, LEATHER_LIT, -16.5, 12.1, 11.9, 1.2, 18, 6);
	coil(b, STITCH, -18.8, 11.6, 11.4, 0.22, 18, 3);
	for (const y of [-23.5, -32.5]) {
		const [w, d] = section(cuff, y);
		hoop(b, y, w + 0.9, d + 0.9, 2.6, LEATHER_DEEP, 0, 18);
		frame(b, (u, v) => around(cuff, -1.05 + u / 10, y + v, 1.5), 1.6, 1.6, 0.45);
	}
	const plate: Place = (u, v) => around(cuff, (u - 0.5) * 1.15, mix(-30.5, -19, v), 1.1);
	sheet(b, IRON, 6, 7, plate, [0, 0, 1.1]);
	for (const u of [0, 1])
		cord(
			b,
			BRASS,
			[0, 0.33, 0.66, 1].map((v): V3 => {
				const [x, y, z] = plate(u, v);
				return [x, y, z + 0.5];
			}),
			0.55
		);
	blossom(b, (u, v) => around(cuff, u / 9.5, -24.6 + v, 2), 3.6, BRASS_LIT, BRASS);
	for (let i = 0; i < 9; i++) {
		const a = (i * 2 * Math.PI) / 9 + 0.35;
		stud(b, around(cuff, a, -20.2, 0.3), 0.85);
	}
	for (let i = 0; i < 4; i++) {
		const y = -30 + i * 3.2;
		for (const s of sides)
			cord(
				b,
				STITCH,
				[around(cuff, Math.PI - s * 0.28, y, 0.3), around(cuff, Math.PI + s * 0.28, y + 2.8, 0.3)],
				0.35,
				3
			);
	}
	return b;
}

/** Heavy forge gauntlet, closed. Wrist at the origin, knuckles downward. */
export function fist(): Sculpt {
	const b = new Sculpt();
	form(
		b,
		LEATHER,
		[
			[-10.8, 7.4, 3.6, -0.3],
			[-8, 8.4, 5, 0.2],
			[-3.5, 7.6, 5, 0.2],
			[1.5, 6, 5, 0, 0.85],
			[4.5, 6.2, 5.6, 0, 0.75]
		],
		12
	);
	for (let i = 0; i < 4; i++) {
		const x = i * 3.9 - 5.85,
			q = i === 3 ? 0.88 : 1;
		b.sweep(
			i % 2 ? LEATHER : '#4a2a1c',
			[
				[x * 0.9, -4, -2, 2 * q],
				[x, -10.2, -1.5, 2.35 * q],
				[x, -12.6, 2.3, 2.05 * q],
				[x, -11.4, 5.7, 2 * q],
				[x, -7.8, 6.3, 1.75 * q],
				[x * 0.94, -5.8, 4.2, 1.2 * q]
			],
			7
		);
		b.oval(IRON, [x, -10.6, -2.3], 1.75 * q, 1.9 * q, 1.8 * q, 0, 7);
		stud(b, [x, -10.6, -4.1 * q], 0.65);
		cord(
			b,
			STITCH,
			[
				[x * 0.3, 1, -5],
				[x * 0.65, -3.5, -5.2],
				[x * 0.92, -7.8, -4.2]
			],
			0.22,
			3
		);
		if (i < 3)
			cord(
				b,
				LEATHER_DEEP,
				[
					[x + 1.95, -8.4, -3],
					[x + 1.95, -13.4, 2],
					[x + 1.95, -10.4, 6.8],
					[x + 1.95, -6.8, 6]
				],
				0.45,
				4
			);
	}
	b.oval(LEATHER_LIT, [-5, -3.6, 3.6], 3.8, 5.4, 3.8, -0.45, 9);
	b.sweep(
		LEATHER_LIT,
		[
			[-5.6, -0.5, 2, 3.2],
			[-7.5, -5.2, 4.8, 2.9],
			[-5.9, -8.4, 7.4, 2.35],
			[-2.2, -9.7, 8.6, 2.15],
			[1, -9.8, 8.2, 1.2]
		],
		8
	);
	coil(b, LEATHER_DEEP, 1.6, 6.4, 5.4, 1.05, 14, 5);
	stud(b, [0, 1.6, 6.3], 1.3);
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
}

/** Forge hammer: haft along +Y from -15 to 45, striking face toward +X. */
export function hand(): Sculpt {
	const b = new Sculpt();
	b.loft(
		'#56301a',
		[
			[-13, 2.5, 2.5, 0, 0, 0.8],
			[-8, 2.3],
			[8, 2.3, 2.3, 0, 0, 1.1],
			[20, 2.6],
			[44, 2.8, 2.8, 0, 0, 0.8]
		],
		10
	);
	b.loft(
		BRASS,
		[
			[-15, 1.6, 1.6, 0, 0, 0.6],
			[-14, 3.6],
			[-12, 3.8, 3.8, 0, 0, 1.2],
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
	for (const y of [-10, 10.8, 19]) coil(b, BRASS_LIT, y, 2.7, 2.7, 0.8, 10, 4);
	// Iron langets riveted up the haft.
	for (const s of sides) {
		cord(
			b,
			IRON,
			[
				[s * 2.7, 13, 0],
				[s * 3, 26, 0]
			],
			0.95
		);
		for (const y of [14.5, 18.5, 22]) stud(b, [s * 3.7, y, 0], 0.7);
	}
	b.loft(
		BRASS,
		[
			[22, 3, 3, 0, 0, 0.65],
			[23.5, 4.2],
			[25.5, 5, 5, 0, 0, 1.15]
		],
		8
	);
	forged(
		b,
		IRON,
		[
			[-14.5, 0.62, 1],
			[-12, 0.86, 1.3],
			[-12, 0.86, 0.85],
			[-10, 0.88, 0.75],
			[-9, 1, 1.35],
			[-9, 1, 0.95],
			[9, 1, 1.05],
			[9, 1, 1.4],
			[10, 0.9, 0.65],
			[11, 0.9, 0.65],
			[11, 1.04, 1.5],
			[11, 1.04, 1],
			[13.5, 1.04, 1.1],
			[13.5, 1.04, 1.55],
			[14.8, 0.89, 1.25]
		],
		35,
		9.6,
		8.6,
		2.7
	);
	const faces: [Place, number][] = [
		[(u, v) => [u, 35 + v, 8.75], 6],
		[(u, v) => [-u, 35 + v, -8.75], 6],
		[(u, v) => [14.95, 35 + v, -u], 5]
	];
	for (const [place, r] of faces) {
		frame(b, place, r + 0.8, r + 0.8, 0.45, BRASS);
		blossom(b, place, r, BRASS_LIT, BRASS);
		for (const x of sides)
			for (const y of sides) stud(b, place(x * (r - 0.8), y * (r - 0.8)), 0.8, IRON_LIT);
	}
	// Bright wear along the striking edges, and the wedge that locks the haft.
	frame(b, (u, v) => [14.85, 35 + v, u], 6.4, 7.3, 0.35, IRON_LIT);
	b.oval(IRON_DEEP, [0, 44.6, 0], 3.6, 0.9, 3.2, 0, 8);
	stud(b, [0, 45.2, 0], 1.3, IRON_LIT);
	return b;
}

// ---------------------------------------------------------------- legs

export function thigh(): Sculpt {
	const b = new Sculpt();
	const leg: Station[] = [
		[-52, 5, 5, 0, 0.55],
		[-48, 9.2, 9.6, 0, 0.65],
		[-43, 13, 13.6, 0, 0.95],
		[-38, 13.6, 14.2, 0, 1.1],
		[-32, 11.8, 12.4, 0, 0.75],
		[-25, 13.8, 14.4],
		[-16, 15.8, 16],
		[-7, 15.4, 15.6],
		[1, 13, 13, 0, 0.85],
		[8, 7, 7, 0, 0.7]
	];
	form(b, PANTS, leg, 18);
	belly(b, PANTS, [
		[-37, 3, 2, 3, 0.85],
		[-27, 10, 4.2, 4, 1],
		[-17, 12, 4.4, 3.8, 1.1],
		[-6, 7, 3, 2.5, 0.95]
	]);
	// Gathers above the knee.
	for (let i = 0; i < 11; i++) {
		const a = -2.7 + i * 0.54;
		b.sweep(
			i % 2 ? PANTS_LIT : PANTS_DEEP,
			[
				[...around(leg, a, -31, -0.3), 0.2],
				[...around(leg, a + 0.1, -39, 0.1), i % 2 ? 1.35 : 1.05],
				[...around(leg, a + 0.24, -47, 0), 0.25]
			],
			5
		);
	}
	// Long diagonal drapery.
	for (let i = 0; i < 4; i++)
		for (const [color, drop, r] of [
			[PANTS_DEEP, 0, 1.15],
			[PANTS_LIT, 3, 0.75]
		] as const) {
			const a = -2.3 + i * 1.15,
				y = -9 - (i % 2) * 6 - drop;
			b.sweep(
				color,
				[
					[...around(leg, a, y + 8, -0.3), 0.15],
					[...around(leg, a + 0.45, y - 3, 0.15), r],
					[...around(leg, a + 0.95, y - 11, 0.1), r * 0.8],
					[...around(leg, a + 1.35, y - 14, -0.3), 0.12]
				],
				5
			);
		}
	return b;
}

export function shin(): Sculpt {
	const b = new Sculpt();
	const blouse: Station[] = [
		[-17, 8, 8.4, -0.5, 0.6],
		[-13, 11.6, 12.2, -0.5, 0.9],
		[-8, 12.6, 13, 0, 1.1],
		[-2, 10.6, 11, 0, 0.8],
		[5, 7, 7, 0, 0.6]
	];
	form(b, PANTS, blouse, 16);
	for (let i = 0; i < 8; i++) {
		const a = i * 0.79;
		b.sweep(
			i % 2 ? PANTS_LIT : PANTS_DEEP,
			[
				[...around(blouse, a, 0, -0.3), 0.15],
				[...around(blouse, a + 0.12, -8, 0.1), 1],
				[...around(blouse, a + 0.22, -15, -0.2), 0.2]
			],
			4
		);
	}
	const shaft: Station[] = [
		[-49, 6.4, 7, 0, 0.65],
		[-44, 7.2, 7.8],
		[-39, 7.6, 8.4, 0, 0.8],
		[-32, 8.2, 9, -0.3],
		[-25, 10.2, 11, -1, 1.1],
		[-19, 10.8, 11.6, -1],
		[-13, 10.4, 11, -0.6, 0.75]
	];
	form(b, LEATHER, shaft, 18);
	const cuff: Station[] = [
		[-18, 11.2, 12, -0.8, 0.5],
		[-15.5, 12.2, 13, -0.8],
		[-12, 12.6, 13.4, -0.6, 1.12],
		[-10.5, 11.4, 12, -0.6, 0.55]
	];
	form(b, LEATHER_LIT, cuff, 18);
	coil(b, STITCH, -12.4, 12.6, 13.4, 0.25, 18, 3, -0.6);
	coil(b, LEATHER_DEEP, -16.6, 11.9, 12.7, 0.65, 18, 4, -0.8);
	// Front seam with its double stitching.
	for (const x of [-1.3, 1.3])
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
		hoop(b, y, w + 0.8, d + 0.8, 2.8, color, z, 18);
		frame(b, (u, v) => front(shaft, -3.4 + u, y + v, 1.3), 2, 1.9, 0.5, BRASS);
		for (const x of [1, 3.8]) stud(b, front(shaft, x, y, 1.2), 0.55);
	}
	// Creased leather above the ankle, and scuffed highlights.
	for (let i = 0; i < 3; i++)
		for (const [color, drop, r] of [
			[LEATHER_DEEP, 0, 0.95],
			[LEATHER_LIT, 1.6, 0.7]
		] as const) {
			const y = -39 - i * 3.2 - drop,
				tilt = i % 2 ? 2 : -1,
				a = -2.2 + i * 0.45;
			b.sweep(
				color,
				[
					[...around(shaft, a, y + tilt, -0.2), 0.12],
					[...around(shaft, a + 1.1, y, 0.1), r],
					[...around(shaft, a + 2.2, y + tilt * 0.4, 0.05), r * 0.8],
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
			[-9, 9.4, 16.6, 0, 7.4, 0.7],
			[-8, 10.3, 17.6, 0, 7.4],
			[-6.2, 10.2, 17.5, 0, 7.4, 1.2]
		],
		18
	);
	b.loft(
		STITCH,
		[
			[-6.3, 10.4, 17.7, 0, 7.4, 0.55],
			[-5.4, 10.1, 17.4, 0, 7.4, 0.85]
		],
		18
	);
	const upper: Station[] = [
		[-5.6, 9.6, 16.8, 7.4, 0.65],
		[-2.6, 9.7, 16.6, 7.2],
		[0, 8.9, 13.8, 5, 1.1],
		[2.5, 7.9, 10, 2, 0.85],
		[5, 7.5, 8.8, 0.5],
		[10, 7.8, 8.3, 0, 0.7]
	];
	form(b, LEATHER, upper, 18);
	b.oval(LEATHER_LIT, [0, -2.6, 16.4], 8.7, 4, 8, 0, 14);
	b.oval(LEATHER_LIT, [0, -2, -3.4], 8.4, 4.8, 6.4, 0, 10);
	const seam: Knot[] = [];
	for (let i = -5; i <= 5; i++) {
		const a = i * 0.29;
		seam.push([8.9 * Math.sin(a), -2.6 + 2.9 * Math.cos(a), 14.8 - 1.6 * Math.cos(a), 0.6]);
	}
	b.sweep(LEATHER_DEEP, seam, 5);
	for (let i = 0; i < 2; i++) {
		const z = 8 + i * 2.8,
			y = 3.4 - i * 1.9;
		b.sweep(
			LEATHER_DEEP,
			[
				[-7.8, -2.4, z - 1, 0.2],
				[-4.6, y - 0.7, z + 0.7, 0.8],
				[0, y + 0.4, z, 0.65],
				[4.6, y - 0.7, z + 0.7, 0.8],
				[7.8, -2.4, z - 1, 0.2]
			],
			5
		);
	}
	// Buckled ankle harness.
	hoop(b, 4.6, 8.4, 9.8, 2.8, LEATHER_DEEP, 0.5, 18);
	for (const s of sides) {
		b.sweep(
			LEATHER_DEEP,
			[
				[s * 8, 4.6, 3, 1.2],
				[s * 9.2, 0, 5.5, 1.3],
				[s * 9.6, -5, 7.5, 1.1]
			],
			6
		);
		stud(b, [s * 9.6, 1, 4.8], 1.6, BRASS);
		for (const z of [-5, 2, 9, 16, 21]) {
			const x = 10.2 * Math.sqrt(Math.max(0, 1 - ((z - 7.4) / 17.5) ** 2));
			stud(b, [s * x, -6.8, z], 0.65, IRON_LIT);
		}
	}
	frame(
		b,
		(u, v) => [4 + u, 4.6 + v, 1 + 9.8 * Math.sqrt(1 - ((4 + u) / 8.4) ** 2)],
		2,
		1.9,
		0.5,
		BRASS
	);
	return b;
}
