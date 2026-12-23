import { Vector3 } from 'three';
import { Sculpt, type V3, alloys, highlights, jewel, sides } from './sculpt';

// AKVAN, the demon king. Centimetres, +Z front, +Y up.
const SKIN = '#654486';
const SOCKET = '#171024';
const LIP = '#462553';
const PAINT = '#ad8bd4';
const AMETHYST = '#9a35b8';
const TOOTH = '#dccaa4';
const TUSK = '#ead3a6';
const BROW = ['#190f24', '#2b1a3b'];
const BEARD = ['#160e20', '#231531', '#322044'];
// Root, middle and tip pigments of the mane.
const MANE = ['#1c132a', '#2a1a3f', '#432663'];
const WISP = ['#291c39', '#3e2658', '#653a89'];

type Shape = (t: number, a: number) => [number, number, number];
type P2 = [number, number];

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
// A downturned, clenched mouth whose upper lip hitches into a snarl over the canines.
const snarl = (x: number) => Math.exp(-(((Math.abs(x) - 3) / 1.45) ** 2));
const mouthY = (x: number) => -8.2 - 0.045 * x * x + 0.75 * snarl(x);
const gape = (x: number) => (0.25 + 0.65 * snarl(x)) * Math.sqrt(Math.max(0, 1 - (x / 6.6) ** 2));

/** Carved facial planes: depth displacement and baked light. */
function relief(x: number, y: number): [number, number] {
	const ax = Math.abs(x);
	const browY = 2.5 + 0.35 * Math.max(0, ax - 1.5);
	const brow =
		Math.exp(-(((y - browY) / 1.2) ** 2)) * clamp((ax - 0.2) / 1.2) * clamp((11.8 - ax) / 3);
	const socket = bump(ax, y, 4.9, 0.9, 2.7, 1.5);
	const bridge = Math.exp(-((x / 1.55) ** 2)) * clamp((3.5 - y) / 2.5) * clamp((y + 5) / 1.5);
	// Broad beast nose: a blunt, upturned pad with a sharp undercut.
	const snout = bump(x, y, 0, -3.8, 2.5, y < -3.8 ? 1.05 : 1.6);
	const wing = bump(ax, y, 2.85, -4.3, 1.35, 1.15);
	const nostril = bump(ax, y, 2, -5.2, 0.85, 0.55);
	const muzzlePad = bump(x, y, 0, -7.3, 5.6, 2.9);
	const cheek = bump(ax, y - 0.2 * (ax - 8.5), 8.6, -2, 2.8, 1.3);
	const hollow = bump(ax, y, 8.8, -5.8, 2.2, 1.9);
	const fold =
		Math.exp(-(((ax - (3.4 - 0.7 * (y + 4))) / 0.55) ** 2)) * bump(y, 0, -6.6, 0, 2.5, 1);
	// Two deep frown lines pinched above the nose.
	const furrow = bump(ax - 0.16 * (y - 4), y, 0.9, 4.2, 0.36, 2);
	const crease = bump(y, 0, 6.2 + 0.2 * ax, 0, 0.38, 1) + bump(y, 0, 10 + 0.09 * ax, 0, 0.4, 1);
	const scrunch = bump(y, 0, 0.3 - 0.3 * ax, 0, 0.3, 1) * Math.exp(-((x / 2) ** 4));
	const half = gape(x),
		off = y - mouthY(x);
	const mouth = half > 0.05 ? clamp((half - Math.abs(off)) / 0.45 + 0.5) : 0;
	const chin = bump(x, y, 0, -12.6, 3.6, 1.6);
	const dz =
		3.3 * brow -
		2.5 * socket +
		(1.8 + 0.3 * Math.max(0, -y)) * bridge +
		4.6 * snout +
		3.2 * wing -
		1.8 * nostril +
		2.1 * cheek -
		1.4 * hollow -
		0.95 * fold -
		0.85 * furrow -
		0.3 * crease * clamp((8 - ax) / 3) -
		0.4 * scrunch +
		3 * muzzlePad +
		1.4 * chin +
		0.9 * bump(x, y, 0, 3, 1.1, 1.1) -
		1.6 * mouth;
	let light =
		1 +
		0.45 * cheek +
		0.4 * brow * clamp(y - browY + 0.6) +
		0.3 * snout +
		0.18 * bridge -
		0.55 * socket -
		0.6 * nostril -
		0.28 * hollow -
		0.45 * fold -
		0.45 * furrow -
		0.22 * crease * clamp((8 - ax) / 3) -
		0.25 * scrunch;
	light += (0.15 - light) * mouth;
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

/** A smooth path that hugs the face. */
const drape = (knots: P2[], count: number, lift: number) =>
	curve(
		knots.map(([x, y]): V3 => [x, y, 0]),
		count
	).map((p) => {
		p.z = skinZ(p.x, p.y) + lift;
		p.x += Math.sign(p.x) * 0.5 * bump(Math.abs(p.x), p.y, 11, -1.8, 4, 1.8);
		return p;
	});

function skull(s: Sculpt) {
	const rows = 60;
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
		const mottle = 1 + 0.045 * Math.sin(x * 2.1 + y * 1.3) * Math.sin(y * 2.7 - x * 0.8);
		return (1 + (light - 1) * front ** 0.3) * (0.7 + 0.24 * clamp((y + 14) / 7)) * mottle;
	});
}

function eyes(s: Sculpt) {
	for (const k of sides) {
		const cx = 4.9 * k,
			cy = 0.95,
			tilt = 0.24 * k;
		// The upper lid is cut low toward the nose for a hard glare.
		const rim = (a: number, r: number, lift: number): V3 => {
			const sn = Math.sin(a),
				u = 2.15 * r * Math.cos(a),
				v = r * sn * (sn > 0 ? 0.91 * (1 + 0.35 * k * Math.cos(a)) : 0.8);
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
					return 0.82 + 0.05 * row;
				},
				false
			);
		almond(SOCKET, 1.2, 0.12, 0.2);
		almond(highlights.frost, 0.96, 0.34, 0.55);
		const [x, y, z] = on(cx + 0.06 * k, cy + 0.03, 0.92);
		s.oval(highlights.ice, [x, y, z], 0.91, 0.84, 0.26, 0, 10);
		s.oval(SOCKET, [x, y, z + 0.27], 0.34, 0.62, 0.1, 0, 6);
		s.oval(highlights.glint, [x - 0.3, y + 0.27, z + 0.38], 0.15, 0.14, 0.07, 0, 6);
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
			tube(s, ink, curve(knots, 9), 5, taper(0.1, 0.1, r, light));
		};
		lid(SKIN, false, 1.3, 0.7, 0.43, 0.95);
		lid(SOCKET, false, 1.02, 1, 0.16, 1);
		lid(SKIN, true, 1.12, 0.55, 0.3, 1.05);

		// Thick knitted brows: a solid root mass under swept bristles.
		const root = drape(
			[
				[0.9 * k, 2.2],
				[3.6 * k, 3.3],
				[7.2 * k, 4.9],
				[10.6 * k, 5.4]
			],
			12,
			0.3
		);
		tube(s, BROW[0], root, 6, (t) => {
			const r = 0.2 + 0.75 * Math.sin(Math.PI * (0.15 + 0.85 * t));
			return [r, r * 0.6, 1];
		});
		for (let i = 0; i < 9; i++) {
			const x0 = 0.9 + 1.02 * i,
				y0 = 2 + 0.37 * Math.min(x0, 8.5);
			const hair = drape(
				[
					[k * x0, y0 - 0.3],
					[k * (x0 + 0.8), y0 + 0.75],
					[k * (x0 + 2), y0 + 1.25 + 0.14 * i]
				],
				7,
				1
			);
			tube(s, BROW[i % 2], hair, 4, (t) => {
				const r = 0.37 * (1 - t) ** 0.6 + 0.03;
				return [r, r * 0.6, 0.9 + 0.5 * t];
			});
		}
	}
}

function muzzle(s: Sculpt) {
	for (const k of sides) {
		s.oval(SOCKET, on(2 * k, -5.2, 0.08), 0.85, 0.42, 0.4, 0.3 * k, 8);
		const flare: V3[] = [
			on(1 * k, -5.55, 0.15),
			on(2.5 * k, -5.65, 0.3),
			on(3.8 * k, -4.6, 0.25),
			on(3.7 * k, -3.1, 0.15),
			on(2.3 * k, -2.3, -0.15)
		];
		tube(s, SKIN, curve(flare, 13), 7, taper(0.16, 0.05, 0.55, 0.98));
	}
	const line = (lower: number, lift: number) =>
		Array.from({ length: 21 }, (_, i): V3 => {
			const x = -6.6 + 0.66 * i;
			return on(x, mouthY(x) + lower * (gape(x) + 0.3), lift);
		}).map((p) => new Vector3(...p));
	tube(
		s,
		SOCKET,
		line(0, 0),
		6,
		(t) => [gape(-6.6 + 13.2 * t) + 0.05, 0.2, 0.8],
		new Vector3(0, 0, 1)
	);
	for (const lower of [-1, 1]) {
		tube(s, LIP, line(lower, 0.1), 6, taper(0.12, 0.12, lower < 0 ? 0.56 : 0.38));
		// Clenched teeth, with canines biting past the opposite row.
		for (const x of [-4.4, -3, -1.75, -0.6, 0.6, 1.75, 3, 4.4]) {
			const fang = lower > 0 ? Math.abs(x) === 3 : Math.abs(x) === 4.4;
			const px = lower > 0 ? x : x * 0.92;
			const mid = mouthY(px),
				edge = mid + lower * (gape(px) + 0.1),
				end = mid - lower * (fang ? 0.75 : -0.03),
				z = skinZ(px, mid) + 0.65;
			const tooth: V3[] = [
				[px, edge, z - 0.35],
				[px, (edge + end) / 2, z],
				[px, end, z + (fang ? 0.45 : 0)]
			];
			tube(s, TOOTH, curve(tooth, 4), 5, taper(0.55, fang ? 0.06 : 0.42, 0, 0.9));
		}
	}
}

function tusks(s: Sculpt) {
	for (const k of sides) {
		const path = curve(
			[
				[5.35 * k, -9.7, skinZ(5.35, -9.7) - 1.4],
				[7.7 * k, -10.75, 14.5],
				[9.8 * k, -10.9, 15.8],
				[11.9 * k, -9.4, 16.8],
				[12.78 * k, -6.5, 17.27],
				[12.33 * k, -3.68, 16.94],
				[10.67 * k, -1.38, 16.42]
			],
			24
		);
		tube(s, TUSK, path, 10, (t, a) => {
			const r = 1.64 * (1 - t ** 1.6) ** 0.8 + 0.06;
			const growth = 1 + 0.03 * Math.cos(5 * a) + 0.025 * Math.sin(t * 55) * (1 - t);
			return [r * growth, r * growth, (0.58 + 0.52 * clamp(t * 1.8)) * growth];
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
			40
		);
		// Overlapping growth rings and fluting, worn smooth toward the tip.
		tube(s, alloys.gold, path, 12, (t, a) => {
			const ring = (((t * 13 + 0.12 * Math.sin(3 * a)) % 1) - 0.5) * (1 - t ** 3);
			const flute = Math.cos(6 * a + t * 5);
			const r = 2.5 * (1 - t) ** 0.78 + 0.07;
			const q = r * (1 + 0.17 * ring + 0.06 * flute);
			return [q, q, 0.8 + 0.4 * ring + 0.12 * flute + 0.3 * t];
		});
		for (const [from, to, r, ink] of [
			[5, 10, 2.8, alloys.bronze],
			[7, 8, 3.05, alloys.shine]
		] as const)
			tube(s, ink, path.slice(from, to + 1), 12, (_, a) => {
				const q = r * (1 + 0.035 * Math.cos(6 * a));
				return [q, q, 1];
			});
	}
}

function crown(s: Sculpt) {
	const band = drape(
		[
			[-10.6, 8.4],
			[-6, 8.3],
			[-2.5, 7.9],
			[0, 6.8],
			[2.5, 7.9],
			[6, 8.3],
			[10.6, 8.4]
		],
		33,
		0.35
	);
	tube(s, alloys.gold, band, 6, (t) => [0.75, 0.5, 0.95 + 0.25 * Math.sin(t * 60)]);
	for (const [x, h] of [
		[-6, 2],
		[-3, 2.8],
		[0, 4.6],
		[3, 2.8],
		[6, 2]
	] as const) {
		const point = drape(
			[
				[x, 8],
				[x, 8 + h * 0.5],
				[x * 1.04, 8 + h]
			],
			6,
			0.45
		);
		tube(s, x ? alloys.gold : alloys.shine, point, 6, (t) => [
			1.15 * (1 - t) + 0.06,
			0.4 * (1 - t) + 0.08,
			0.9 + 0.3 * t
		]);
	}
	jewel(s, on(0, 8.2, 0.9), 1.35, AMETHYST);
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
		tube(s, SKIN, ear, 10, (t) => [blade(t), 0.9 * (1 - t) + 0.08, 0.86 + 0.2 * t], forward);
		const inner = ear.slice(1, 9).map((p) => p.clone().add(new Vector3(0, 0.1, 0.75)));
		tube(s, LIP, inner, 8, taper(1.1, 0.04, 0.45, 0.85), forward);
		for (const e of [-1, 1]) {
			const helix = ear.map((p, i) => {
				const q = blade(i / 9) * 0.86;
				return p.clone().add(new Vector3(-0.66 * k * e * q, 0.75 * e * q, 0.55));
			});
			tube(s, SKIN, helix, 5, taper(0.45, 0.06, 0.1, 1.05));
		}
		// Medallion earring with an amethyst and pendant drop.
		const hoop = Array.from({ length: 11 }, (_, i) => {
			const a = (2 * Math.PI * i) / 10;
			return new Vector3(k * 13.4, -3 + 1.2 * Math.cos(a), 0.6 + 1.1 * Math.sin(a));
		});
		tube(s, alloys.gold, hoop, 6, () => [0.3, 0.3, 1.1]);
		s.oval(alloys.gold, [13.6 * k, -5.8, 0.8], 0.6, 2, 2, 0, 12);
		s.oval(alloys.shine, [14 * k, -5.8, 0.8], 0.45, 1.35, 1.35, 0, 10);
		s.oval(AMETHYST, [14.35 * k, -5.8, 0.8], 0.4, 0.85, 0.85, 0, 8);
		s.oval(AMETHYST, [13.7 * k, -8.8, 0.8], 0.55, 1, 0.55, 0, 8);
	}
}

/** Surface of the beard: X runs ear to ear, u from the upper edge to the point. */
function beardPoint(X: number, u: number, lift: number): V3 {
	const e = Math.abs(X) / 11.2;
	const top = -10 + 8.8 * clamp((Math.abs(X) - 7.5) / 3.7) ** 1.3;
	const y = top + (-19.5 + 10.5 * e ** 0.9 - top) * u,
		yy = Math.max(-12.5, y);
	const limit = profile(yy).w * 0.97;
	const x = Math.max(-limit, Math.min(limit, X * (1 - 0.45 * u * u)));
	return [x, y, skinZ(x, yy) - (yy - y) * 0.3 + lift];
}
const beardDepth = (u: number) => 0.15 + 1.3 * Math.sin(Math.PI * Math.min(1, 0.15 + 0.75 * u));

function beard(s: Sculpt) {
	// Solid under-form, so no skin shows between the hairs.
	s.strip(BEARD[0], 14, 56, (row, a, p) => {
		const u = 1 - row / 13,
			c = Math.cos(a),
			groove = Math.cos(14 * a + u * 4);
		const lift = c >= 0 ? 0.15 + Math.sqrt(c) * (beardDepth(u) + 0.2 * groove) : 0.15 + 1.6 * c;
		p.set(...beardPoint(11.2 * Math.sin(a), u, lift));
		return 1 + 0.3 * groove;
	});
	for (const layer of [0, 1])
		for (let i = -9; i <= 9; i++) {
			const X = Math.max(-11.2, Math.min(11.2, i * 1.18 + layer * 0.55));
			const u = (layer ? 0.48 : 0.03) + 0.07 * Math.sin(i * 2.7);
			const knots = [0, 0.5, 1].map((f, j) =>
				beardPoint(
					X + 0.35 * Math.sin(i + j * 2),
					u + 0.55 * f,
					beardDepth(Math.min(1, u + 0.55 * f)) + [0, 0.45, 0.2][j]
				)
			);
			tube(s, BEARD[1 + ((i + layer + 20) % 2)], curve(knots, 6), 4, (t) => {
				const r = 0.62 * (1 - t) ** 0.55 + 0.04;
				return [r, r * 0.65, 0.85 + 0.55 * t];
			});
		}
	// Twisted locks gathered into a point below the chin.
	for (let i = -3; i <= 3; i++) {
		const knots: V3[] = [
			beardPoint(i * 1.7, 0.4, 1.1),
			beardPoint(i * 1.5, 0.8, 1.6),
			[i * 0.7 + 0.4 * Math.sin(i * 2), -19.5 + Math.abs(i) * 0.7, 13],
			[i * 0.2, -22.5 + Math.abs(i) * 1.3, 12.2]
		];
		tube(s, BEARD[1 + (Math.abs(i) % 2)], curve(knots, 10), 5, (t, a) => {
			const r = (1.15 * (1 - t) ** 0.7 + 0.05) * (1 + 0.16 * Math.cos(2 * a + t * 8));
			return [r, r * 0.7, 0.9 + 0.3 * t + 0.25 * Math.cos(2 * a + t * 8)];
		});
	}
	// Heavy drooping moustache framing the snarl.
	// Three coarse, twisted clumps, broken up by frizzy loose hairs.
	for (const k of sides)
		for (let i = 0; i < 10; i++) {
			const clump = i < 3,
				j = clump ? i : (i - 3) * 0.4,
				end = clump ? 0 : Math.sin(i * 4.7);
			const path = drape(
				[
					[0.25 * k, -6.2 - 0.1 * j],
					[2.8 * k, -5.8 - 0.25 * j],
					[5.3 * k, -6.8 - 0.45 * j],
					[(6.9 + 0.5 * end) * k, -8.6 - 0.7 * j],
					[(7.5 + 0.3 * j + 1.3 * end) * k, -10.8 - 0.85 * j]
				],
				clump ? 14 : 11,
				clump ? 1.45 - 0.25 * i : 1.75 - 0.3 * j
			);
			path.forEach((p, n) => {
				const t = n / (path.length - 1),
					wave = Math.sin(t * 15 + i * 2.1) * t;
				p.x += 0.3 * wave * k;
				p.y += 0.45 * wave;
			});
			tube(s, BEARD[(i + 1) % 3], path, clump ? 7 : 3, (t, a) => {
				const body = (0.25 + 0.4 * Math.sin(Math.PI * t ** 0.7)) * (1 - t ** 3) + 0.03;
				const g = Math.cos(3 * a + t * 17);
				const r = clump ? body * (1 + 0.24 * g) : 0.2 * (1 - t) ** 0.5 + 0.025;
				return [r, r * 0.75, (clump ? 1 + 0.35 * g : 1.35) + 0.4 * t];
			});
		}
}

/** Flat lavender warpaint: one connected swirl per cheek, branches growing off its spine. */
function warpaint(s: Sculpt) {
	const strokes: [number, P2[]][] = [
		// spine, temple to cheek curl
		[
			0.65,
			[
				[11, 3],
				[10.9, 1],
				[9.6, -0.9],
				[7.6, -1.9],
				[6.2, -3.2],
				[6.5, -4.7],
				[7.8, -4.6],
				[7.6, -3.6]
			]
		],
		// lower flame
		[
			0.5,
			[
				[9.6, -0.9],
				[9.9, -2.9],
				[8.9, -4.6],
				[8.7, -6.1],
				[9.8, -6.6]
			]
		],
		// temple curl
		[
			0.55,
			[
				[10.9, 1],
				[11.3, 4.4],
				[10.3, 6.8],
				[8.6, 7],
				[8.5, 5.8],
				[9.4, 5.7]
			]
		]
	];
	for (const k of sides)
		for (const [width, knots] of strokes) {
			const path = curve(
				knots.map(([x, y]): V3 => [x * k, y, 0]),
				22
			);
			s.strip(PAINT, path.length, 4, (j, a, p) => {
				const along = path[Math.min(j + 1, path.length - 1)]
					.clone()
					.sub(path[Math.max(0, j - 1)])
					.normalize();
				const w = width * (1 - j / (path.length - 1)) ** 0.6 + 0.03;
				const x = path[j].x - along.y * w * Math.sin(a),
					y = path[j].y + along.x * w * Math.sin(a);
				const swell = Math.sign(x) * 0.8 * bump(Math.abs(x), y, 11, -1.8, 4, 1.8);
				p.set(x + swell, y, skinZ(x, y) + 0.14 + 0.1 * Math.cos(a));
				return 0.82;
			});
		}
}

/** One lock: wavy, grooved, thick at the root, turning violet toward the tip. */
function lock(s: Sculpt, knots: V3[], radius: number, rows: number, n: number, inks: string[]) {
	const path = curve(knots, rows).map((p, j) => {
		const t = j / (rows - 1);
		p.x += Math.sin(t * 12 + radius * 3) * 1.3 * t;
		p.z += Math.cos(t * 10 + radius * 5) * t;
		return p;
	});
	const groove: Shape = (t, a) => {
		const g = n === 8 ? Math.cos(4 * a + t * 6) : Math.cos(2 * a + t * 6);
		const r =
			radius *
				(0.66 + 0.55 * Math.sin(Math.PI * Math.min(1, t * 1.2)) + 0.3 * (1 - t) ** 4) *
				(1 - t) ** 0.62 *
				(0.55 + 0.45 * Math.min(1, t * 5)) +
			0.05;
		const q = r * (1 + 0.16 * g);
		return [q, q * 0.62, 0.94 + 0.34 * g + 0.16 * Math.cos(a) + 0.2 * t];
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
		// Every lock grows out of the skull: its first point is buried inside the scalp.
		const [x0, y0, z0] = knots[0];
		const root: V3 = [x0 * 0.6, 6 + (y0 - 6) * 0.6, -3 + (z0 + 3) * 0.6];
		lock(s, [root, ...knots], r * 1.2, i < CENTRE.length ? 18 : 14, 8, MANE);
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
		lock(s, stray(2.8, 1.4), r * 0.55, 11, 4, WISP);
	});

	// Deep root masses under the locks close gaps at the topknot and nape.
	const roots: [V3[], number, number][] = [
		[
			[
				[0, 11, 0],
				[0, 18, 2],
				[0, 25, 1],
				[0, 29, -5]
			],
			7,
			3
		],
		[
			[
				[0, 12, -5],
				[0, 6, -10],
				[0, -3, -12],
				[0, -12, -14],
				[0, -21, -19]
			],
			9.5,
			3
		]
	];
	for (const [knots, r0, r1] of roots)
		tube(s, MANE[0], curve(knots, 14), 16, (t, a) => {
			const g = Math.cos(8 * a + t * 5);
			const q = (r0 + (r1 - r0) * t) * (1 + 0.08 * g);
			return [q, q * 0.65, 0.95 + 0.3 * g];
		});

	// Grooved under-layer closes the scalp beneath the locks.
	const LINE = [11.5, 10, 7, 5.5, -2, -8, -10];
	s.strip(
		MANE[0],
		12,
		56,
		(row, a, p) => {
			const turn = (Math.min(a, 2 * Math.PI - a) / Math.PI) * (LINE.length - 1),
				i = Math.min(LINE.length - 2, Math.floor(turn));
			const low = LINE[i] + (LINE[i + 1] - LINE[i]) * (turn - i);
			const u = row / 11,
				y = low + (16.3 - low) * u;
			const { w, f, b, m } = profile(Math.min(16, y));
			const g = Math.cos(14 * a + u * 5),
				// The last ring draws in to close the crown.
				swell = row === 11 ? 0.1 : 1.02 + Math.sin(Math.PI * Math.min(0.75, u)) * (0.1 + 0.04 * g);
			const sn = Math.sin(a),
				cs = Math.cos(a);
			p.set(
				w * swell * Math.sign(sn) * Math.abs(sn) ** 0.9,
				y,
				m + (cs >= 0 ? f - m : m - b) * swell * Math.sign(cs) * Math.abs(cs) ** 0.85
			);
			// Follow the brow relief at the hairline so the skin never pokes through.
			if (cs > 0) p.z += relief(p.x, y)[0] * cs ** 0.4;
			return 0.95 + 0.35 * g + 0.15 * u;
		},
		false
	);
	// Strands combed from the hairline back into the topknot.
	for (const k of sides)
		for (let i = 0; i < 9; i++) {
			const a0 = 0.15 + 0.27 * i,
				turn = (a0 / Math.PI) * (LINE.length - 1),
				n = Math.min(LINE.length - 2, Math.floor(turn));
			const low = LINE[n] + (LINE[n + 1] - LINE[n]) * (turn - n);
			const path = Array.from({ length: 9 }, (_, j) => {
				const u = j / 8,
					a = k * (a0 + (Math.PI - a0) * 0.45 * u * u),
					y = low + (15.6 - low) * u;
				const { w, f, b, m } = profile(y);
				const swell = 1.04 + 0.16 * Math.sin(Math.PI * Math.min(0.75, u));
				const sn = Math.sin(a),
					cs = Math.cos(a);
				const x = w * swell * Math.sign(sn) * Math.abs(sn) ** 0.9;
				const z = m + (cs >= 0 ? f - m : m - b) * swell * Math.sign(cs) * Math.abs(cs) ** 0.85;
				return new Vector3(x, y, z + (cs > 0 ? relief(x, y)[0] * cs ** 0.4 : 0));
			});
			tube(s, i % 3 ? MANE[1] : WISP[1], path, 4, (t) => {
				const r = 0.85 * Math.sin(Math.PI * (0.08 + 0.87 * t));
				return [r, r * 0.6, 0.9 + 0.4 * t];
			});
		}

	// Gold clasp binding the crown plume.
	const clasp = curve(CENTRE[0].slice(1) as V3[], 20).slice(2, 5);
	tube(s, alloys.gold, clasp, 14, (t, a) => {
		const q = 4.3 + 0.35 * Math.sin(Math.PI * t) + 0.12 * Math.cos(7 * a);
		return [q, q * 0.68, 0.85 + 0.45 * t];
	});
}

export function head(): Sculpt {
	const s = new Sculpt();
	skull(s);
	eyes(s);
	muzzle(s);
	beard(s);
	warpaint(s);
	tusks(s);
	horns(s);
	crown(s);
	ears(s);
	mane(s);
	return s;
}
