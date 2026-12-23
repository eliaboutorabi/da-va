import { Vector3 } from 'three';
import { Sculpt, type V3, alloys, highlights, sides } from './sculpt';

// AKVAN, the demon king. Centimetres, +Z front, +Y up.
const SKIN = '#654486';
const SOCKET = '#171024';
const LIP = '#4a2a66';
const TOOTH = '#e8d6b2';
const TUSK = '#f1dfbd';
const BROW = ['#4b2483', '#7d45c4'];
// Root, middle and tip pigments of the mane.
const MANE = ['#271c3b', '#3a2461', '#6d36ab'];
const WISP = ['#372650', '#56308a', '#9a62d4'];

type Shape = (t: number, a: number) => [number, number, number];

const clamp = (n: number) => Math.min(1, Math.max(0, n));
const spline = (a: number, b: number, c: number, d: number, t: number) =>
	0.5 *
	(2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);

/** Smooth path through control points. */
function curve(knots: V3[], count: number): Vector3[] {
	const last = knots.length - 1;
	return Array.from({ length: count }, (_, j) => {
		const u = (j / (count - 1)) * last,
			i = Math.min(last - 1, Math.floor(u));
		const [a, b, c, d] = [i - 1, i, i + 1, i + 2].map((k) => knots[Math.min(last, Math.max(0, k))]);
		const at = (k: 0 | 1 | 2) => spline(a[k], b[k], c[k], d[k], u - i);
		return new Vector3(at(0), at(1), at(2));
	});
}

/** Elliptic tube with a free cross-section. from/to allow pigment changes along one form. */
function tube(
	s: Sculpt,
	ink: string,
	path: Vector3[],
	n: number,
	shape: Shape,
	up?: Vector3,
	from = 0,
	to = path.length - 1
) {
	const outs: Vector3[] = [],
		rights: Vector3[] = [];
	const out = up ? up.clone() : path[0].clone().sub(new Vector3(0, 2, -1));
	path.forEach((_, j) => {
		const tangent = path[Math.min(j + 1, path.length - 1)]
			.clone()
			.sub(path[Math.max(0, j - 1)])
			.normalize();
		if (up) out.copy(up);
		out.addScaledVector(tangent, -out.dot(tangent));
		if (out.lengthSq() < 0.001) out.set(1, 0, 0).addScaledVector(tangent, -tangent.x);
		out.normalize();
		outs.push(out.clone());
		rights.push(tangent.cross(out).normalize());
	});
	s.strip(
		ink,
		to - from + 1,
		n,
		(row, a, p) => {
			const j = from + row;
			const [rx, ry, shade] = shape(j / (path.length - 1), a);
			p.copy(path[j])
				.addScaledVector(rights[j], rx * Math.sin(a))
				.addScaledVector(outs[j], ry * Math.cos(a));
			return shade;
		},
		from === 0
	);
}

/** Round tapering form: radius runs r0 to r1, swelling by `belly` midway. */
const taper =
	(r0: number, r1: number, belly = 0, light = 1): Shape =>
	(t) => {
		const r = r0 + (r1 - r0) * t + belly * Math.sin(Math.PI * t);
		return [r, r, light * (0.9 + 0.16 * t)];
	};

// y, half width, front z, back z, z of the widest point
const PROFILE = [
	[-15, 2, 9.2, 4, 7],
	[-14, 5.6, 11, 1, 6],
	[-12.5, 8.5, 11.6, -1.5, 4.5],
	[-10.5, 10.4, 11.4, -4.5, 3],
	[-8.5, 11, 11.3, -7, 1],
	[-6, 11.6, 11.2, -9, 0],
	[-3, 12.6, 11.1, -10.8, 0],
	[0, 13, 11, -11.8, 0],
	[3, 12.7, 11.3, -12, 0],
	[6, 12.2, 11.2, -11.8, 0],
	[9, 11.4, 10.4, -11.3, 0],
	[12, 9.8, 8.8, -10.2, 0],
	[14.5, 7, 6, -8, -0.5],
	[16, 1.6, 1.2, -3, -0.5]
];
function profile(y: number) {
	let i = 0;
	while (i < PROFILE.length - 2 && y > PROFILE[i + 1][0]) i++;
	const a = PROFILE[Math.max(0, i - 1)],
		b = PROFILE[i],
		c = PROFILE[i + 1],
		d = PROFILE[Math.min(PROFILE.length - 1, i + 2)];
	const t = clamp((y - b[0]) / (c[0] - b[0]));
	const at = (k: number) => spline(a[k], b[k], c[k], d[k], t);
	return { w: at(1), f: at(2), b: at(3), m: at(4) };
}

const bump = (x: number, y: number, cx: number, cy: number, sx: number, sy: number) =>
	Math.exp(-(((x - cx) / sx) ** 2) - ((y - cy) / sy) ** 2);
const grin = (x: number) => -8.7 + 0.052 * x * x;
const gape = (x: number) => 1.75 * Math.sqrt(Math.max(0, 1 - (x / 7.5) ** 2));

/** Carved facial planes: depth displacement and baked light. */
function relief(x: number, y: number): [number, number] {
	const ax = Math.abs(x);
	const browY = 3.2 + 0.3 * Math.max(0, ax - 2);
	const brow =
		Math.exp(-(((y - browY) / 1.25) ** 2)) * clamp((ax - 0.5) / 1.5) * clamp((11.5 - ax) / 3);
	const socket = bump(ax, y, 5.1, 1, 2.8, 1.6);
	const bridge = Math.exp(-((x / 1.6) ** 2)) * clamp((4 - y) / 3) * clamp((y + 5) / 1.5);
	const snout = bump(x, y, 0, -3.7, 2.5, 1.5);
	const wing = bump(ax, y, 2.7, -4.1, 1.35, 1.25);
	const nostril = bump(ax, y, 2, -5.2, 0.75, 0.5);
	const cheek = bump(ax, y - 0.16 * (ax - 8.5), 8.8, -1.9, 2.8, 1.35);
	const hollow = bump(ax, y, 9.4, -6, 2, 2.1);
	const fold =
		Math.exp(-(((ax - (3.4 - 0.72 * (y + 4))) / 0.55) ** 2)) * bump(y, 0, -6.8, 0, 2.7, 1);
	const furrow = bump(ax, y, 0.95, 4.5, 0.38, 1.8);
	const crease = bump(y, 0, 7.7 + 0.11 * ax, 0, 0.4, 1) + bump(y, 0, 9.6 + 0.07 * ax, 0, 0.4, 1);
	const bridgeFold = bump(y, 0, 0.4 - 0.18 * ax, 0, 0.35, 1) * Math.exp(-((x / 2) ** 4));
	const half = gape(ax),
		off = y - grin(ax);
	const mouth = half > 0.1 ? clamp((half - Math.abs(off)) / 0.45 + 0.5) : 0;
	const lips =
		(bump(off, 0, half + 0.7, 0, 0.65, 1) + bump(off, 0, -half - 0.8, 0, 0.8, 1)) *
		clamp((8 - ax) / 2);
	const chin = bump(x, y, 0, -12.8, 3.6, 1.6);
	const dz =
		2.5 * brow -
		2.5 * socket +
		(1.3 + 0.2 * Math.max(0, -y)) * bridge +
		3.1 * snout +
		2.1 * wing -
		1.1 * nostril +
		1.9 * cheek -
		1.1 * hollow -
		0.65 * fold -
		0.6 * furrow -
		0.25 * crease * clamp((8 - ax) / 3) -
		0.3 * bridgeFold +
		1.7 * bump(x, y, 0, -7.6, 6, 3.6) +
		0.9 * lips +
		1.6 * chin -
		0.45 * bump(x, y, 0, -13, 0.6, 1.4) +
		0.7 * bump(x, y, 0, 3.4, 1.1, 1.2) -
		2.7 * mouth;
	let light =
		1 +
		0.85 * cheek +
		0.3 * brow * clamp(y - browY + 0.7) +
		0.4 * snout +
		0.2 * bridge +
		0.25 * chin -
		0.6 * socket -
		0.7 * nostril -
		0.28 * hollow -
		0.45 * fold -
		0.3 * furrow -
		0.2 * crease * clamp((8 - ax) / 3) -
		0.25 * bridgeFold;
	light += (0.13 - light) * mouth;
	return [dz, light];
}

/** Depth of the sculpted face at a frontal position. */
function skinZ(x: number, y: number) {
	const { w, f, m } = profile(y);
	const s = Math.min(0.995, Math.abs(x) / w) ** (1 / 0.9),
		c = Math.sqrt(1 - s * s);
	return m + (f - m) * c ** 0.85 + relief(x, y)[0] * c ** 0.4;
}
const on = (x: number, y: number, lift = 0): V3 => [x, y, skinZ(x, y) + lift];

function skull(s: Sculpt) {
	const rows = 54;
	s.strip(SKIN, rows, 56, (row, a, p) => {
		const u = row / (rows - 1),
			y = -15 + 31 * (u + 0.055 * Math.sin(2 * Math.PI * u));
		const t = a - 0.42 * Math.sin(a),
			sn = Math.sin(t),
			cs = Math.cos(t);
		const { w, f, b, m } = profile(y);
		let x = w * Math.sign(sn) * Math.abs(sn) ** 0.9;
		const front = Math.max(0, cs);
		const [dz, light] = front > 0 ? relief(x, y) : [0, 1];
		const z = m + (cs >= 0 ? f - m : m - b) * Math.sign(cs) * Math.abs(cs) ** 0.85;
		p.set(x, y, z + dz * front ** 0.4);
		x += Math.sign(x) * 0.8 * bump(Math.abs(x), y, 11, -1.8, 4, 1.8) * front;
		p.x = x;
		return (1 + (light - 1) * front ** 0.3) * (0.74 + 0.26 * clamp((y + 14) / 7));
	});
}

function eyes(s: Sculpt) {
	for (const k of sides) {
		const cx = 5.1 * k,
			cy = 1.05,
			tilt = 0.24 * k;
		const rim = (a: number, r: number, lift: number): V3 => {
			const u = 2.35 * r * Math.cos(a),
				v = 0.95 * r * Math.sin(a) * Math.abs(Math.sin(a)) ** 0.35;
			const x = cx + u * Math.cos(tilt) - v * Math.sin(tilt),
				y = cy + u * Math.sin(tilt) + v * Math.cos(tilt);
			return on(x, y, lift);
		};
		const almond = (ink: string, size: number, lift: number, dome: number) =>
			s.strip(
				ink,
				5,
				18,
				(row, a, p) => {
					const r = 1 - 0.245 * row;
					p.set(...rim(a, r * size, lift + dome * Math.sqrt(1 - r * r)));
					return 0.8 + 0.06 * row;
				},
				false
			);
		almond(SOCKET, 1.14, 0.12, 0.2);
		almond(highlights.ice, 0.93, 0.36, 0.7);
		const [x, y, z] = on(cx - 0.15 * k, cy, 1.1);
		s.oval(highlights.frost, [x, y, z], 0.92, 0.77, 0.3, tilt, 10);
		s.oval(SOCKET, [x, y, z + 0.27], 0.19, 0.62, 0.12, 0, 6);
		s.oval(highlights.glint, [x - 0.38, y + 0.27, z + 0.36], 0.18, 0.16, 0.1, 0, 6);
		const lid = (
			ink: string,
			lower: boolean,
			size: number,
			lift: number,
			r: number,
			light: number
		) => {
			const knots = Array.from({ length: 7 }, (_, i) =>
				rim(Math.PI * (lower ? 1 + i / 6 : 1 - i / 6), size, lift)
			);
			tube(s, ink, curve(knots, 9), 5, taper(0.12, 0.12, r, light));
		};
		lid(SKIN, false, 1.17, 0.85, 0.55, 1.12);
		lid(SOCKET, false, 0.99, 1.08, 0.17, 1);
		lid(SKIN, true, 1.12, 0.6, 0.28, 1.2);

		// Swept violet brows in layered tapering strands.
		for (let i = 0; i < 5; i++) {
			const knots: V3[] = [
				on(k * (1.2 + 0.55 * i), 2.7 + 0.3 * i, 0.2),
				on(k * (4 + 0.5 * i), 4 + 0.36 * i, 0.75),
				on(k * (8 + 0.3 * i), 5.1 + 0.55 * i, 0.9),
				[k * (12 + 0.3 * i), 6.8 + 1.05 * i, 8.8 - 0.35 * i],
				[k * (14.4 + 0.25 * i), 8.7 + 1.45 * i, 5.8 - 0.6 * i]
			];
			tube(s, BROW[i % 2], curve(knots, 11), 4, (t) => {
				const r = 0.12 + 0.62 * Math.sin(Math.PI * t ** 0.7) * (1 - 0.35 * t);
				return [r, r * 0.65, 0.9 + 0.4 * t];
			});
		}
	}
}

function muzzle(s: Sculpt) {
	for (const k of sides) {
		s.oval(SOCKET, on(2 * k, -5.15, 0.08), 0.85, 0.42, 0.4, 0.3 * k, 8);
		const flare: V3[] = [
			on(1 * k, -5.55, 0.15),
			on(2.5 * k, -5.65, 0.25),
			on(3.75 * k, -4.7, 0.2),
			on(3.7 * k, -3.2, 0.15),
			on(2.4 * k, -2.4, -0.1)
		];
		tube(s, SKIN, curve(flare, 13), 7, taper(0.16, 0.05, 0.52, 1.18));
	}
	for (const lower of [-1, 1]) {
		const knots = Array.from({ length: 11 }, (_, i) => {
			const x = -7.6 + 1.52 * i;
			return on(x, grin(x) + lower * (gape(x) + 0.35), 0.1);
		});
		tube(s, LIP, curve(knots, 19), 6, taper(0.18, 0.18, lower < 0 ? 0.55 : 0.42));
		// Interlocking teeth with long canines.
		for (const x of [-5.7, -4.4, -3, -1.7, -0.56, 0.56, 1.7, 3, 4.4, 5.7]) {
			const fang = Math.abs(x) === 3;
			const low = lower < 0,
				px = low ? x * 0.9 : x;
			const edge = grin(px) + lower * gape(px);
			const length = fang ? (low ? 2.1 : 2.5) : 1.05;
			const z = skinZ(px, edge + lower * 0.7) - 0.45;
			const tooth: V3[] = [
				[px, edge + lower * 0.2, z - 0.4],
				[px, edge - lower * length * 0.45, z],
				[px, edge - lower * length, z + (fang ? 0.55 : 0.1)]
			];
			tube(s, TOOTH, curve(tooth, 4), 5, taper(fang ? 0.68 : 0.58, fang ? 0.05 : 0.27));
		}
	}
}

function tusks(s: Sculpt) {
	for (const k of sides) {
		const path = curve(
			[
				[6.6 * k, -7.6, skinZ(6.6, -7.6) - 1.8],
				[8.6 * k, -9.6, 12.4],
				[11.2 * k, -11.6, 14.8],
				[13.9 * k, -10.8, 16.8],
				[15.1 * k, -7.6, 18],
				[14.3 * k, -3.8, 18.2],
				[12.2 * k, -0.7, 17.2]
			],
			24
		);
		tube(s, TUSK, path, 10, (t, a) => {
			const r = 2.15 * (1 - t ** 1.7) ** 0.85 + 0.06;
			const vein = 1 + 0.025 * Math.cos(5 * a);
			return [r * vein, r * vein, (0.66 + 0.45 * clamp(t * 2.2)) * vein];
		});
		// Chased gold ferrule where each tusk leaves the cheek.
		for (const [from, to, r, ink] of [
			[3, 7, 2.3, alloys.gold],
			[3, 4, 2.5, alloys.shine],
			[6, 7, 2.45, alloys.bronze]
		] as const)
			tube(s, ink, path.slice(from, to + 1), 10, (_, a) => {
				const q = r + 0.08 * Math.cos(5 * a);
				return [q, q, 1];
			});
	}
}

function horns(s: Sculpt) {
	for (const k of sides) {
		const path = curve(
			[
				[4.6 * k, 8, 8.4],
				[6.6 * k, 11.6, 12.2],
				[9.4 * k, 15.2, 13.4],
				[10.6 * k, 19.6, 12.6],
				[9.6 * k, 23.6, 11],
				[7.2 * k, 26.4, 11]
			],
			24
		);
		tube(s, alloys.gold, path, 12, (t, a) => {
			const twist = Math.cos(3 * a - k * t * 24),
				r = 2.75 * (1 - t) ** 0.78 + 0.07;
			const q = r * (1 + 0.14 * twist);
			return [q, q, 0.88 + 0.32 * twist + 0.12 * t];
		});
		for (const [from, to, r, ink] of [
			[3, 6, 3.05, alloys.bronze],
			[4, 5, 3.3, alloys.shine]
		] as const)
			tube(s, ink, path.slice(from, to + 1), 12, (_, a) => {
				const q = r * (1 + 0.035 * Math.cos(6 * a));
				return [q, q, 1];
			});
	}
}

function ears(s: Sculpt) {
	const forward = new Vector3(0, 0, 1);
	for (const k of sides) {
		const ear = curve(
			[
				[11.6 * k, 0.2, 0.4],
				[14.2 * k, 1.4, 0],
				[16.2 * k, 3.8, -1.3],
				[18.8 * k, 7.2, -3.4]
			],
			10
		);
		const blade = (t: number) => 2.9 * (1 - t ** 1.6) + 0.06;
		tube(s, SKIN, ear, 10, (t) => [blade(t), 0.9 * (1 - t) + 0.08, 1.02 + 0.2 * t], forward);
		const inner = ear.slice(1, 9).map((p) => p.clone().add(new Vector3(0, 0.1, 0.75)));
		tube(s, LIP, inner, 8, taper(1.1, 0.04, 0.45, 0.75), forward);
		for (const e of [-1, 1]) {
			const helix = ear.map((p, i) => {
				const q = blade(i / 9) * 0.86;
				return p.clone().add(new Vector3(-0.66 * k * e * q, 0.75 * e * q, 0.55));
			});
			tube(s, SKIN, helix, 5, taper(0.45, 0.06, 0.1, 1.25));
		}
		const hoop = Array.from({ length: 17 }, (_, i) => {
			const a = (2 * Math.PI * i) / 16;
			return new Vector3(
				k * (13.7 + 0.8 * Math.sin(a)),
				-3.6 + 2.5 * Math.cos(a),
				0.5 + 2.2 * Math.sin(a)
			);
		});
		tube(s, alloys.gold, hoop, 6, (t) => [0.48, 0.48, 1 + 0.25 * Math.sin(t * 12)]);
	}
}

/** One lock: grooved, flattened, tapering, turning violet toward the tip. */
function lock(s: Sculpt, knots: V3[], radius: number, rows: number, n: number, inks: string[]) {
	const path = curve(knots, rows);
	const groove: Shape = (t, a) => {
		const g = n === 8 ? Math.cos(4 * a) : Math.cos(2 * a);
		const r =
			radius * (0.66 + 0.55 * Math.sin(Math.PI * Math.min(1, t * 1.2))) * (1 - t) ** 0.62 + 0.05;
		const q = r * (1 + 0.14 * g);
		return [q, q * 0.58, 0.94 + 0.32 * g + 0.16 * Math.cos(a) + 0.2 * t];
	};
	const a = Math.round(rows * 0.45),
		b = Math.round(rows * 0.72);
	tube(s, inks[0], path, n, groove, undefined, 0, a);
	tube(s, inks[1], path, n, groove, undefined, a, b);
	tube(s, inks[2], path, n, groove, undefined, b, rows - 1);
}

// radius, then control points. Mirrored locks are listed for +X only.
type Lock = [number, ...V3[]];
const CENTRE: Lock[] = [
	[4.4, [0, 13, 5], [0, 22, 9], [-1, 31, 5], [1, 35, -5], [3, 33, -15], [2, 27, -17], [1, 28, -11]],
	[3, [1, 12, 8.5], [-3, 18, 11], [-4, 25, 9], [0, 30, 4], [6, 30, 0], [9, 26, 1], [6, 25, 3]],
	[4.8, [0, 14, -7], [0, 12, -19], [2, 2, -22], [-2, -9, -21], [2, -21, -27], [0, -32, -23]]
];
const PAIRED: Lock[] = [
	// towering crown
	[
		4,
		[3.5, 13, 4],
		[7, 23, 3],
		[9, 31, -3],
		[13, 33, -12],
		[17, 28, -17],
		[18, 23, -12],
		[15, 23, -9]
	],
	[4.2, [3, 15, -1], [4, 25, -3], [6, 33, -10], [8, 32, -21], [10, 25, -27], [13, 23, -31]],
	// swept temple wings
	[3.8, [6, 14, 1], [13, 19, -4], [19, 23, -11], [24, 21, -19], [24, 16, -23], [20, 16, -21]],
	[3.6, [9, 10, 3], [14, 12, -4], [19, 13, -12], [24, 9, -18], [25, 3, -18], [21, 3, -15]],
	[3.5, [10.5, 7, -2], [15, 5, -9], [18, -1, -14], [22, -6, -18], [25, -4, -23], [23, 1, -25]],
	[4.6, [7, 15, 1], [8, 18, -6], [11, 25, -11], [16, 26, -17], [21, 20, -23], [19, 14, -25]],
	[4.8, [7, 10, -3], [7, 14, -8], [11, 18, -14], [16, 16, -18], [21, 9, -22], [18, 5, -27]],
	[4.2, [4, 14, -5], [7, 16, -9], [6, 15, -17], [11, 8, -20], [12, -1, -26], [16, -5, -31]],
	// rear cascade
	[4.4, [5, 12, -9], [9, 6, -19], [8, -5, -18], [12, -15, -23], [10, -25, -22], [15, -31, -27]],
	[3.8, [10, 6, -7], [14, 0, -13], [12, -9, -15], [17, -17, -20], [16, -24, -26], [20, -22, -30]],
	[3.2, [7, -2, -9], [10, -9, -13], [7, -16, -16], [9, -23, -17], [5, -29, -21], [6, -32, -17]],
	[3.6, [3, 8, -12], [3, -1, -17], [6, -10, -17], [3, -19, -19], [5, -27, -18], [9, -28, -21]]
];

function mane(s: Sculpt) {
	const all: Lock[] = [...CENTRE];
	for (const k of sides)
		PAIRED.forEach(([r, ...knots], i) => {
			const sway = Math.sin(i * 2.3 + k) * 1.3;
			all.push([
				r,
				...knots.map(([x, y, z], j): V3 => {
					const t = j / (knots.length - 1);
					return [k * (x + sway * t * 0.6), y + sway * t * (1 - t) * 3, z - sway * t * 0.5];
				})
			]);
		});
	all.forEach(([r, ...knots], i) => {
		lock(s, knots, r * 1.22, i < CENTRE.length ? 20 : 16, 8, MANE);
		const side = i % 2 ? 1 : -1;
		const stray = (spread: number, lift: number) =>
			knots.map(([x, y, z], j): V3 => {
				const t = j / (knots.length - 1),
					wave = Math.sin(t * 7 + i);
				return [
					x + side * spread * (0.5 + wave * t),
					y + lift * t * t + wave * 1.2 * t,
					z + Math.cos(t * 6 + i) * spread * 0.6 * t
				];
			});
		lock(s, stray(2.8, 1.4), r * 0.6, 11, 5, WISP);
		if (i % 4 === 0) lock(s, stray(-3.4, -1.8), r * 0.38, 11, 4, WISP);
	});

	// Grooved under-layer closes the scalp beneath the locks.
	const LINE = [11.5, 10, 7, 5.5, -2, -8, -10];
	s.strip(
		MANE[0],
		11,
		48,
		(row, a, p) => {
			const turn = (Math.min(a, 2 * Math.PI - a) / Math.PI) * (LINE.length - 1),
				i = Math.min(LINE.length - 2, Math.floor(turn));
			const low = LINE[i] + (LINE[i + 1] - LINE[i]) * (turn - i);
			const u = row / 10,
				y = low + (16.3 - low) * u;
			const { w, f, b, m } = profile(Math.min(16, y));
			const g = Math.cos(12 * a + u * 3),
				// The last ring draws in to close the crown.
				swell =
					row === 10 ? 0.1 : 1.015 + Math.sin(Math.PI * Math.min(0.75, u)) * (0.08 + 0.035 * g);
			const sn = Math.sin(a),
				cs = Math.cos(a);
			p.set(
				w * swell * Math.sign(sn) * Math.abs(sn) ** 0.9,
				y,
				m + (cs >= 0 ? f - m : m - b) * swell * Math.sign(cs) * Math.abs(cs) ** 0.85
			);
			// Follow the brow relief at the hairline so the skin never pokes through.
			if (cs > 0) p.z += relief(p.x, y)[0] * cs ** 0.4;
			return 0.9 + 0.35 * g + 0.15 * u;
		},
		false
	);
	// Gold clasp binding the crown plume.
	const clasp = curve(CENTRE[0].slice(1) as V3[], 20).slice(2, 5);
	tube(s, alloys.gold, clasp, 14, (t, a) => {
		const q = 3.9 + 0.35 * Math.sin(Math.PI * t) + 0.12 * Math.cos(7 * a);
		return [q, q * 0.66, 0.85 + 0.45 * t];
	});
}

export function head(): Sculpt {
	const s = new Sculpt();
	skull(s);
	eyes(s);
	muzzle(s);
	tusks(s);
	horns(s);
	ears(s);
	mane(s);
	return s;
}
