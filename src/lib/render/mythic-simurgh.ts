import { Vector3 } from 'three';
import { Sculpt, alloys, highlights, sides, jewel, ivory, ink, type V3 } from './sculpt';

const { gold, shine, bronze } = alloys;
const cream = '#e8d3ac',
	buff = '#c49a70',
	red = '#b92d1f',
	crimson = '#841f22',
	orange = '#df6a1d',
	flame = '#ee9a30',
	teal = '#0f716f',
	aqua = '#1fa092';
const TAU = Math.PI * 2;

/** Catmull-Rom through the control points, t in [0, 1]. */
function spline(p: V3[], t: number) {
	const last = p.length - 1,
		i = Math.min(Math.floor(t * last), last - 1),
		u = t * last - i;
	const a = p[Math.max(i - 1, 0)],
		b = p[i],
		c = p[i + 1],
		d = p[Math.min(i + 2, last)];
	const at = (k: number) =>
		0.5 *
		(2 * b[k] +
			(c[k] - a[k]) * u +
			(2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u +
			(3 * b[k] - a[k] - 3 * c[k] + d[k]) * u * u * u);
	return new Vector3(at(0), at(1), at(2));
}

// Pointed vane: narrow root, full belly, needle tip.
const vane = (t: number) =>
	t < 0.34
		? 0.48 + 0.52 * Math.sin((t / 0.34) * Math.PI * 0.5)
		: Math.max(0.025, Math.max(0, Math.cos(((t - 0.34) / 0.66) * Math.PI * 0.5)) ** 0.85);

function frame(path: V3[], face: V3, t: number) {
	const c = spline(path, t);
	const T = spline(path, Math.min(1, t + 0.02))
		.sub(spline(path, Math.max(0, t - 0.02)))
		.normalize();
	const O = new Vector3(...face);
	O.addScaledVector(T, -O.dot(T)).normalize();
	const R = new Vector3().crossVectors(T, O);
	return { c, O, R };
}

// Cross-sections: [across, height, light]. Midrib, groove, lifted margin.
type Section = [number, number, number][];
const twin: Section = [
	[0, 1, 1.24],
	[0.52, 0.35, 0.76],
	[1, 0, 1.12],
	[0.52, -0.35, 0.76],
	[0, -1, 1.24],
	[-0.52, -0.35, 0.76],
	[-1, 0, 1.12],
	[-0.52, 0.35, 0.76]
];
const flat: Section = [
	[0, 1, 1.18],
	[0.95, 0.12, 0.98],
	[0.55, -0.3, 0.64],
	[0, -0.4, 0.6],
	[-0.55, -0.3, 0.64],
	[-0.95, 0.12, 0.82]
];

function feather(
	b: Sculpt,
	color: string,
	path: V3[],
	face: V3,
	width: number,
	thick: number,
	rows: number,
	section = flat
) {
	const n = section.length;
	let f = frame(path, face, 0);
	b.strip(color, rows, n, (j, a, p) => {
		const i = Math.round((a / TAU) * n) % n,
			t = j / (rows - 1),
			[x, h, light] = section[i];
		if (!i) f = frame(path, face, t);
		p.copy(f.c)
			.addScaledVector(f.R, x * width * vane(t))
			.addScaledVector(f.O, h * thick * Math.max(0.15, vane(t)));
		return light * (0.8 + 0.28 * t);
	});
}

function quill(b: Sculpt, path: V3[], face: V3, thick: number, sign: number) {
	b.sweep(
		sign > 0 ? shine : gold,
		Array.from({ length: 10 }, (_, j) => {
			const t = 0.04 + (0.84 * j) / 9,
				f = frame(path, face, t);
			f.c.addScaledVector(f.O, sign * thick * vane(t));
			return [f.c.x, f.c.y, f.c.z, 0.27 * (1 - j / 11)];
		}),
		4
	);
}

// Skull sections: elevation, half width, front depth, rear depth.
const skull: [number, number, number, number][] = [
	[-14.5, 4, 4.5, 6],
	[-12, 6.3, 6.8, 8],
	[-9, 7.9, 8.6, 9.4],
	[-6, 9.2, 9.8, 10.4],
	[-3, 10.4, 10.4, 11.3],
	[0, 11, 10.7, 12],
	[3, 10.8, 10.9, 12],
	[6, 10, 10.2, 11.6],
	[9, 8.8, 9, 10.7],
	[12, 7, 7.1, 9],
	[14.5, 4.5, 4.4, 6.5],
	[16, 1.2, 1.4, 3]
];

function surf(y: number, a: number, lift = 0): V3 {
	const h = Math.max(-14.5, Math.min(16, y));
	let i = 0;
	while (i < skull.length - 2 && h > skull[i + 1][0]) i++;
	const u = (h - skull[i][0]) / (skull[i + 1][0] - skull[i][0]);
	const mix = (k: number) => skull[i][k] * (1 - u) + skull[i + 1][k] * u;
	const s = Math.sin(a),
		c = Math.cos(a),
		turn = Math.acos(c);
	const socket = 1 - 0.13 * Math.exp(-(((h - 1) / 2.5) ** 2) - ((turn - 0.7) / 0.24) ** 2);
	const x = (mix(1) + lift) * Math.sign(s) * Math.abs(s) ** 0.9 * (1 - 0.2 * Math.max(0, c) ** 2);
	const z = c > 0 ? (mix(2) + lift) * c ** 0.8 : (mix(3) + lift) * c;
	return [x * socket, y, z * socket];
}

/** A contour feather lying on the skull, from (y0,a0) to (y1,a1). */
function tuft(b: Sculpt, color: string, y0: number, a0: number, y1: number, a1: number, w: number) {
	const path = [0, 1, 2, 3].map((k) => {
		const t = k / 3;
		return surf(y0 + (y1 - y0) * t, a0 + (a1 - a0) * t, [0.1, 0.75, 1, 1.55][k]);
	});
	const mid: V3 = [(y0 + y1) / 2, (a0 + a1) / 2, 0];
	const out = surf(mid[0], mid[1], 2),
		base = surf(mid[0], mid[1]);
	feather(b, color, path, [out[0] - base[0], 0, out[2] - base[2]], w, 0.42, 5);
}

// Upper and lower mandible: [x, y, z] silhouettes and half widths.
type Jaw = { top: V3[]; bot: V3[]; wide: number[] };
const upper: Jaw = {
	top: [
		[0, 4.4, 7.5],
		[0, 4, 12],
		[0, 2.8, 16.2],
		[0, 0.4, 19.8],
		[0, -3, 21.8],
		[0, -6.4, 21.6],
		[0, -9.4, 19.7]
	],
	bot: [
		[0, -4.2, 7.5],
		[0, -4.1, 11.5],
		[0, -4, 14.8],
		[0, -4.3, 17.2],
		[0, -5.2, 18.9],
		[0, -7, 19.6],
		[0, -9.5, 19.6]
	],
	wide: [4.5, 3.7, 3, 2.35, 1.75, 1.05, 0.06]
};
const lower: Jaw = {
	top: [
		[0, -4.5, 6],
		[0, -5, 10],
		[0, -5.2, 13.5],
		[0, -5.6, 16],
		[0, -6.3, 17.8]
	],
	bot: [
		[0, -9, 6],
		[0, -8.7, 10],
		[0, -8.2, 13.5],
		[0, -7.5, 16],
		[0, -6.5, 17.8]
	],
	wide: [4.4, 3.4, 2.5, 1.5, 0.08]
};

function jawPoint(jaw: Jaw, t: number, a: number, lift = 0) {
	const top = spline(jaw.top, t),
		bot = spline(jaw.bot, t);
	const widths = jaw.wide.map((w): V3 => [w, 0, 0]);
	const w = Math.max(0.05, spline(widths, t).x) + lift;
	const s = Math.sin(a),
		c = Math.cos(a);
	const k = c > 0 ? 0.3 + 0.7 * c ** 0.85 : 0.3 + 0.3 * c;
	const p = bot.clone().lerp(top, k);
	p.x = -w * Math.sign(s) * Math.abs(s) ** 0.8;
	p.y += lift * c;
	return p;
}

function trace(
	b: Sculpt,
	color: string,
	jaw: Jaw,
	from: number,
	to: number,
	a: number,
	r: number,
	lift = 0.04
) {
	b.sweep(
		color,
		Array.from({ length: 9 }, (_, j) => {
			const u = j / 8,
				p = jawPoint(jaw, from + (to - from) * u, a, lift);
			return [p.x, p.y, p.z, r * (1 - 0.7 * u)];
		}),
		4
	);
}

function beak(b: Sculpt) {
	b.oval('#35121a', [0, -4.7, 10.5], 2.9, 0.9, 6, 0, 12);
	for (const [jaw, color, rows] of [
		[upper, gold, 22],
		[lower, '#d38d25', 14]
	] as const)
		b.strip(color, rows, 16, (j, a, p) => {
			const t = j / (rows - 1),
				c = Math.cos(a);
			p.copy(jawPoint(jaw, t, a));
			// bright culmen, shaded cutting edge and burnt hooked tip
			return (0.86 + 0.3 * Math.max(0, c) ** 3 - 0.2 * Math.max(0, -c)) * (1 - 0.45 * t ** 4);
		});
	trace(b, shine, upper, 0.08, 0.86, 0, 0.28);
	for (const s of sides) {
		trace(b, '#3a1520', upper, 0, 0.93, s * 2.2, 0.38, 0.12);
		trace(b, shine, upper, 0.02, 0.82, s * 1.7, 0.27, 0.1);
		trace(b, bronze, upper, 0.08, 0.66, s * 0.72, 0.16);
		trace(b, shine, lower, 0.02, 0.9, s * 1.35, 0.23, 0.08);
		// nostril slit under a raised hood
		trace(b, ink, upper, 0.16, 0.34, s * 0.98, 0.45, 0.07);
		trace(b, shine, upper, 0.13, 0.37, s * 0.77, 0.3, 0.1);
		// fleshy gape running back into the cheek
		b.sweep(
			'#8a4a1c',
			[
				[s * 7.8, -2.4, 5.6, 0.2],
				[s * 6.7, -3.7, 7.4, 0.55],
				[s * 4.5, -4.2, 8.8, 0.45]
			],
			6
		);
	}
	b.sweep(
		bronze,
		Array.from({ length: 13 }, (_, j) => {
			const p = jawPoint(upper, 0.045, -1.9 + (3.8 * j) / 12, 0.1);
			return [p.x, p.y, p.z, 0.48];
		}),
		6
	);
}

function eye(b: Sculpt, s: number) {
	const turn = 0.66,
		cos = Math.cos(turn),
		sin = Math.sin(turn);
	// u runs toward the temple, v up, d out of the socket
	const at = (u: number, v: number, d: number): V3 => [
		s * (6.3 + u * cos + d * sin),
		1 + v,
		8.75 - u * sin + d * cos
	];
	const depth = (u: number, v: number) => Math.max(0, 0.95 * (1 - (u / 3) ** 2 - (v / 2.4) ** 2));
	const edge = (u: number, up: boolean) => {
		const q = Math.max(0, 1 - (u / 2.8) ** 2);
		return 0.27 * u + (up ? (0.89 + 0.16 * u) * q ** 0.6 : -1.16 * q ** 0.75);
	};
	const almond = (color: string, scale: number, d: number) =>
		b.strip(color, 5, 18, (j, a, p) => {
			const r = [1, 0.82, 0.58, 0.3, 0.02][j];
			// mirrored ring order keeps both eyes facing outward
			const w = 2.8 * Math.cos(a * s),
				h = edge(w, Math.sin(a * s) >= 0);
			const x = w * r * scale,
				y = (h * r + 0.05 * (1 - r)) * scale;
			p.set(...at(x, y, depth(x, y) + d));
			return 0.9 + 0.1 * (1 - r);
		});
	const disc = (color: string, u: number, v: number, w: number, h: number, d: number) =>
		b.strip(color, 3, 14, (j, a, p) => {
			const r = [1, 0.6, 0.03][j],
				x = u + r * w * Math.cos(a * s),
				y = v + r * h * Math.sin(a * s);
			p.set(...at(x, y, depth(x, y) + d));
			return j ? 1.08 : 0.72;
		});
	almond(ink, 1.2, -0.12);
	almond('#697e75', 1, 0.08);
	disc('#06363c', -0.25, 0, 1.19, 1.1, 0.14);
	disc('#10c2ae', -0.25, -0.02, 1.03, 0.93, 0.2);
	disc(highlights.frost, -0.25, -0.5, 0.53, 0.23, 0.27);
	disc(ink, -0.28, 0.08, 0.42, 0.78, 0.32);
	disc(highlights.glint, -0.68, 0.42, 0.24, 0.24, 0.42);
	const lid = (color: string, up: boolean, lift: number, r: number) =>
		b.sweep(
			color,
			Array.from({ length: 11 }, (_, j) => {
				const u = -2.9 + (5.8 * j) / 10,
					v = edge(u, up) + lift;
				return [...at(u, v, depth(u, v) + 0.2), r * (0.35 + 0.65 * Math.sin((Math.PI * j) / 10))];
			}),
			6
		);
	lid(ink, true, 0.08, 0.21);
	lid(buff, true, 0.56, 0.63);
	lid(ink, false, 0, 0.19);
	lid(cream, false, -0.42, 0.34);
	// Small swept coverts, overlapping the larger temple feathers.
	for (let i = 0; i < 6; i++) {
		const h = 1.15 - i * 0.54;
		const path: V3[] = [
			at(2.1, h, 0.04),
			at(3.52, h + 0.29, 0.82),
			at(4.8, h + 0.79, 1.12),
			at(6.86, h + 1.78, 0.8)
		];
		feather(b, i === 0 ? teal : i % 2 ? cream : ivory, path, [s * 0.79, 0.13, 0.59], 0.58, 0.31, 6);
	}
}

export function head(): Sculpt {
	const b = new Sculpt();

	// neck core, then the continuous skull with carved eye sockets
	b.loft(
		buff,
		[
			[-21.5, 8.8, 8.8, 0, 0, 0.6],
			[-15, 8.9, 9, 0, 0, 0.75],
			[-10, 8.7, 8.8, 0, -0.3, 0.82],
			[-5.8, 8.4, 8.4, 0, -0.5, 0.85]
		],
		24
	);
	b.strip(cream, 23, 30, (j, a, p) => {
		const y = -14.5 + (30.5 * j) / 22;
		p.set(...surf(y, a));
		return 0.82 + 0.2 * Math.max(0, Math.cos(a)) + 0.04 * Math.sin(a * 13 + y);
	});

	beak(b);
	for (const s of sides) {
		eye(b, s);

		// ivory facial disc flowing back into flame coloured nape
		for (const [i, y] of [-9, -6.4, -3.8].entries())
			tuft(b, i % 2 ? cream : ivory, y, s * 0.72, y - 0.6 + i * 0.3, s * 1.45, 1.35);
		for (const [i, y] of [-10, -7.2, -4.4, -2].entries())
			tuft(b, i % 2 ? ivory : cream, y, s * 1.08, y - 0.5 + i * 0.6, s * 1.98, 1.65);
		for (const [i, y] of [-10, -6.5, -3, 0.5, 4].entries()) {
			tuft(b, i % 2 ? cream : ivory, y, s * 1.5, y + i * 0.55 - 1, s * 2.4, 1.85);
			tuft(b, i % 2 ? orange : red, y + 1.5, s * 2.05, y + i * 0.5, s * 2.9, 2.1);
		}
		// temple streaks and forehead fan
		tuft(b, ivory, 2.2, s * 1.05, 5.4, s * 1.9, 1.2);
		tuft(b, teal, 0.2, s * 1.18, 1.8, s * 2.2, 0.9);
		tuft(b, cream, 6.3, s * 0.15, 11.5, s * 0.9, 1.5);
		tuft(b, orange, 8.5, s * 0.55, 13, s * 1.7, 1.8);
		tuft(b, red, 10.5, s * 0.25, 15.6, s * 1.35, 1.9);
		tuft(b, red, 6.5, s * 1.15, 10, s * 2.25, 2.1);
		tuft(b, crimson, 12.5, s * 1.2, 13.5, s * 2.7, 2.2);

		// layered rear of the skull
		for (const [i, y] of [13, 8, 3, -2, -7].entries()) {
			tuft(b, [red, orange, red, crimson, teal][i], y, s * 2.6, y - 6, s * 2.85, 2.5);
			if (i < 4) tuft(b, [orange, red, teal, red][i], y - 1.5, s * 3.05, y - 8, s * 3.13, 2.1);
		}

		// angry brow plumes: low at the bridge, rising steeply to the temple
		const brows: [string, V3[], number][] = [
			[
				ivory,
				[
					[s * 1.5, 2.6, 11.5],
					[s * 5.2, 3.5, 11],
					[s * 8.9, 5.2, 7.7],
					[s * 11.6, 7.6, 1.5],
					[s * 13.6, 10.8, -4]
				],
				1.35
			],
			[
				red,
				[
					[s * 1.2, 4.2, 11],
					[s * 4.8, 5.7, 10.2],
					[s * 8.6, 8.3, 6],
					[s * 11, 11.4, -1],
					[s * 13, 15.8, -8]
				],
				1.55
			],
			[
				teal,
				[
					[s * 2.6, 6, 10],
					[s * 5.8, 8.6, 8],
					[s * 8, 12, 3],
					[s * 9.6, 14.6, -5],
					[s * 10.6, 19, -11]
				],
				1.25
			]
		];
		for (const [color, path, w] of brows) {
			const face: V3 = [s * 0.65, 0.3, 0.7];
			feather(b, color, path, face, w, 0.7, 13, twin);
			quill(b, path, face, 0.72, 1);
		}
		b.sweep(
			'#6b2a22',
			[
				[s * 1.8, 2.3, 11.1, 0.2],
				[s * 5.4, 2.8, 10.8, 0.52],
				[s * 8.8, 4.3, 7.6, 0.4],
				[s * 11, 6.3, 2.5, 0.05]
			],
			6
		);

		// gilded forehead scrollwork
		b.sweep(
			gold,
			[
				[s * 0.8, 6, 11, 0.45],
				[s * 2.5, 6.9, 10.6, 0.42],
				[s * 3.7, 8.6, 9.7, 0.34],
				[s * 3.2, 10, 9.1, 0.27],
				[s * 2.3, 9.5, 9.4, 0.18],
				[s * 2.6, 8.9, 9.7, 0.05]
			],
			6
		);

		// long streaming crest
		const crest: [string, string, V3[], number][] = [
			[
				orange,
				flame,
				[
					[s * 2.5, 12, 6],
					[s * 5, 19, -3],
					[s * 8, 20.5, -15.34],
					[s * 10.5, 19, -24.7],
					[s * 13, 22.5, -32.5],
					[s * 12.5, 29, -34.84]
				],
				2.7
			],
			[
				red,
				orange,
				[
					[s * 5.5, 9.5, 4],
					[s * 9.5, 14, -4],
					[s * 13, 13.5, -15.34],
					[s * 16.5, 11.5, -25.48],
					[s * 19.5, 14.5, -33.28],
					[s * 20, 21.5, -36.4]
				],
				3.1
			],
			[
				teal,
				aqua,
				[
					[s * 2, 13, 2],
					[s * 3.8, 21, -5],
					[s * 5.8, 23.5, -15.34],
					[s * 7.5, 25.5, -23.14],
					[s * 8.5, 30.5, -27.04]
				],
				2.2
			],
			[
				ivory,
				cream,
				[
					[s * 7.5, 6, 1],
					[s * 11.5, 8.5, -7],
					[s * 13.5, 7, -16.9],
					[s * 15.5, 5, -25.48],
					[s * 18, 7, -31.72],
					[s * 18.5, 12.5, -33.28]
				],
				2.5
			],
			[
				red,
				flame,
				[
					[s * 8, 1.5, -4],
					[s * 11, 1, -13],
					[s * 12.5, -2.5, -20.02],
					[s * 14.5, -4.5, -27.04],
					[s * 17, -1.5, -32.5]
				],
				2.6
			],
			[
				teal,
				aqua,
				[
					[s * 6.5, -3, -7],
					[s * 8.5, -7, -14.56],
					[s * 10, -10, -20.8],
					[s * 12, -9.5, -26.26],
					[s * 13.5, -5.5, -29.38]
				],
				2.1
			],
			// curled side horns of flame that frame the face from the front
			[
				red,
				flame,
				[
					[s * 7, 9.5, 2],
					[s * 13, 12, -1],
					[s * 18.2, 13.5, -5],
					[s * 20.3, 18, -8],
					[s * 18, 21.5, -8],
					[s * 16, 19.5, -6.5]
				],
				1.7
			]
		];
		for (const [i, [color, accent, path, w]] of crest.entries()) {
			// the framing horns turn their broad side forward
			const face: V3 = i === 6 ? [s * 0.3, 0.2, 1] : [s, 0.55, 0.4];
			feather(b, color, path, face, w, 0.85, 14, twin);
			quill(b, path, face, 0.86, 1);
			if (i < 2 || i === 3) quill(b, path, face, 0.86, -1);
			if (i === 6) continue;
			const barb = [0.24, 0.44, 0.65, 0.85].map((t, k): V3 => {
				const p = spline(path, t);
				return [p.x + s * [0.3, 1, 1.5, 1.6][k], p.y - [0.3, 2.5, 3.5, 2][k], p.z - k * 0.5];
			});
			feather(b, accent, barb, face, 0.95, 0.42, 8);
		}
		// short forelock flicks
		const lock: V3[] = [
			[s * 1.3, 10, 8.6],
			[s * 2.1, 16, 8],
			[s * 3.3, 19.6, 2.5],
			[s * 4.6, 19.5, -4],
			[s * 5.8, 22, -7]
		];
		feather(b, orange, lock, [s, 0.2, 0.7], 1.55, 0.6, 14, twin);
		quill(b, lock, [s, 0.2, 0.7], 0.62, 1);
	}
	jewel(b, [0, 6.2, 10.9], 1.35, '#11a596');

	// central spine of the crest, streaming from brow to far behind
	const spine: [string, V3[], number][] = [
		[
			red,
			[
				[0, 11, 8],
				[0, 19.5, 4],
				[0, 23.5, -8],
				[0, 22.5, -19.24],
				[0, 25, -28.6],
				[0, 31, -32.5]
			],
			3.2
		],
		[
			ivory,
			[
				[0, 14, -3],
				[0, 17.5, -13],
				[0, 15.5, -22.36],
				[0, 15, -30.16],
				[0, 19.5, -37.18]
			],
			2.7
		],
		[
			orange,
			[
				[0, 8, -9],
				[0, 8.5, -16.9],
				[0, 5, -23.92],
				[0, 4.5, -30.16],
				[0, 9, -34.06]
			],
			2.9
		],
		[
			teal,
			[
				[0, 0, -10.5],
				[0, -2, -16.12],
				[0, -7, -20.8],
				[0, -9, -26.26],
				[0, -6, -30.16]
			],
			2.4
		]
	];
	for (const [color, path, w] of spine) {
		feather(b, color, path, [1, 0.2, 0], w, 1, 16, twin);
		for (const sign of sides) quill(b, path, [1, 0.2, 0], 1.02, sign);
	}

	// cascading throat hackles, lowest rows laid first
	for (let row = 3; row >= 0; row--) {
		const count = 14,
			y = -7.8 - row * 3.5;
		for (let i = 0; i < count; i++) {
			const a = ((i + (row % 2) * 0.5) / count) * TAU,
				s = Math.sin(a),
				c = Math.cos(a),
				front = Math.max(0, c);
			const end = Math.max(-23.8, y - 6.8 - 1.4 * front);
			const at = (r: number, h: number, sway: number): V3 => [
				Math.sin(a + sway) * r,
				h,
				Math.cos(a + sway) * (r + 0.7 * front)
			];
			const sway = 0.07 * Math.sign(s);
			const color =
				c > 0.55
					? row === 3 && c > 0.8
						? aqua
						: (i + row) % 2
							? cream
							: ivory
					: c > -0.15
						? [cream, orange, flame, red][row]
						: [orange, red, crimson, teal][(row + i) % 4];
			const lift = (3 - row) * 0.18;
			feather(
				b,
				color,
				[
					// front roots sit low enough to clear the lower mandible
					at(8.6 + lift, y + 1 - 2 * front, 0),
					at(9.8 + lift, y - 2 - front, 0),
					at(10.3 + lift, (y + end) / 2 - 1.5, sway),
					at(10.1 + lift, end, sway * 2)
				],
				[s, 0.15, c],
				2.35,
				0.55,
				6
			);
		}
	}
	return b;
}
