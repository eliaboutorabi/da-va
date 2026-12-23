import { Vector3 } from 'three';
import { Sculpt, highlights, sides } from './sculpt';

const SKIN = '#b64532';
const HAIR = ['#9c1f26', '#701420', '#c2382b', '#861924', '#ad2a28'];
const LASH = '#1d0b10';
const { PI, abs, cos, exp, floor, hypot, max, min, pow, round, sin, sqrt } = Math;
/** Repeatable noise in -1..1, so no two locks share a rhythm. */
const noise = (seed: number) => {
	const q = sin(seed * 127.1 + 311.7) * 43758.5;
	return 2 * (q - floor(q)) - 1;
};
const clamp = (x: number, a = 0, b = 1) => min(b, max(a, x));
const step = (a: number, b: number, x: number) => {
	const t = clamp((x - a) / (b - a));
	return t * t * (3 - 2 * t);
};
const bump = (x: number, w: number, y: number, h: number) => exp(-((x / w) ** 2) - (y / h) ** 2);

// Height, half-width, front, widest plane, back. The jaw hangs open.
const SKULL = [
	[-17.6, 2, 7.8, 5.8, 4.6],
	[-16.5, 5.2, 9.6, 5, 1.4],
	[-14, 7.9, 10.4, 3.8, -2],
	[-11, 9.6, 10.2, 2.2, -5.5],
	[-7.5, 10.9, 10.2, 0.6, -8.5],
	[-3, 12.1, 10.3, -0.5, -11],
	[1, 12.4, 10.2, -1, -12.5],
	[4.5, 12.1, 10.5, -1, -13],
	[8, 11.6, 9.5, -1.5, -13],
	[11.5, 10, 6.9, -2, -12],
	[14, 7.2, 3.5, -2.5, -9.5],
	[15.6, 3.4, -0.2, -3, -6],
	[16, 0.4, -2.6, -3, -3.4]
];
// Distance behind the face (-z), half-width, crown, underside.
const MANE = [
	[-5.5, 9, 11.8, -11.5],
	[-3, 14.4, 16.5, -15],
	[0, 17, 19.2, -16.5],
	[5, 19.2, 21, -17],
	[12, 20, 20.5, -17],
	[20, 16, 17.5, -15],
	[27, 10.5, 12.5, -8],
	[33, 5.5, 8, -4]
];

/** Cubic interpolation of a table keyed on its first column. */
function tab(table: number[][], key: number): number[] {
	let i = 0;
	while (i < table.length - 2 && key > table[i + 1][0]) i++;
	const a = table[i],
		b = table[i + 1],
		before = table[max(0, i - 1)],
		after = table[min(table.length - 1, i + 2)],
		h = b[0] - a[0],
		u = clamp((key - a[0]) / h);
	return a.map((p, k) => {
		const m = ((b[k] - before[k]) / (b[0] - before[0])) * h,
			n = ((after[k] - p) / (after[0] - a[0])) * h,
			d = b[k] - p;
		return p + u * (m + u * (3 * d - 2 * m - n + u * (m + n - 2 * d)));
	});
}

/** A soft crease or ridge along a segment. */
function crease(x: number, y: number, a: number, b: number, c: number, d: number, w: number) {
	const t = clamp(((x - a) * (c - a) + (y - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2));
	return exp(-((x - a - t * (c - a)) ** 2 + (y - b - t * (d - b)) ** 2) / (w * w));
}

// Low between the eyes, rising steeply outwards: a permanent glare.
const browLine = (x: number) => 1.85 + 0.48 * min(x - 1.3, 4.7) - 0.4 * max(0, x - 6);

/** Leonine anatomy as forward relief over the skull. */
function relief(x: number, y: number) {
	const a = abs(x),
		down = clamp((3.6 - y) / 6.2);
	const bridge = 3.4 * pow(down, 1.1) * step(-5.2, -3.3, y) * exp(-pow(a / (1.65 + 0.9 * down), 4));
	// The whole muzzle thrusts forward, the upper jaw further than the lower.
	const snout = 3.4 * exp(-pow(a / 6.2, 4)) * step(1.5, -3.5, y) * (1 - 0.6 * step(-7, -12.5, y));
	const q = ((a - 4.1) / 2.6) ** 2 + ((y - 1) / 1.5) ** 2;
	const brow =
		exp(-(((y - browLine(a)) / 1.15) ** 2)) * step(-0.4, 1.3, a) * (1 - step(7.2, 10, a));
	const wrinkle = 1 - step(4, 7.5, a);
	return (
		bridge +
		snout +
		2.8 * bump(a, 4.4, y + 5.1, 2.6) + // muzzle block
		1.6 * bump(a - 2.6, 1.9, y + 5, 1.8) + // whisker pads
		1.2 * bump(a - 2.4, 1, y + 3, 1) - // flared nostril wings
		1.6 * exp(-q * q) + // sockets
		2.5 * brow +
		0.9 * bump(a - 1.5, 0.8, y - 2.9, 1.1) - // knotted corrugators
		1.1 * crease(a, y, 0.65, 2.3, 1.2, 5.6, 0.5) - // glabella furrows
		0.4 * crease(a, y, 2.3, 4.7, 3, 6.6, 0.5) -
		0.3 * wrinkle * exp(-(((y - 6.9 - 0.16 * a) / 0.5) ** 2)) -
		0.25 * wrinkle * exp(-(((y - 8.5 - 0.12 * a) / 0.5) ** 2)) -
		0.8 * crease(a, y, 0, 1.4, 2, 0.5, 0.42) - // snarl bunching up the nose
		0.8 * crease(a, y, 0, 0.1, 2.7, -0.9, 0.42) -
		0.55 * crease(a, y, 0.6, -1.1, 3.1, -1.9, 0.4) +
		1.4 * bump(a - 8, 2.4, y + 0.6, 1.6) + // cheekbone
		1.2 * bump(a - 4.9, 1.5, y + 2.5, 1.5) - // raised levator
		1.3 * crease(a, y, 3.6, -1.7, 6.9, -5.2, 0.65) - // snarl fold
		0.9 * crease(a, y, 6.9, -5.2, 7.9, -10.5, 0.75) -
		0.45 * crease(a, y, 2.5, -0.6, 6.2, -0.4, 0.45) - // under-eye
		1.1 * bump(a - 9, 2, y + 6, 2) + // cheek hollow
		0.7 * bump(a - 8.3, 1.3, y + 9.6, 2) - // clenched masseter
		0.8 * bump(a - 10, 2, y - 6, 2.5) + // temple
		1.5 * bump(a, 2.8, y + 15.1, 1.3) - // chin
		0.6 * crease(a, y, 0, -4, 0, -5.4, 0.4) // philtrum
	);
}

// The open maw: an arched lip line above, a dropped jaw below, corners down.
const MOUTH = 5.5,
	CENTER = -8.7;
const gape = (upper: boolean) => (upper ? 3.2 : 4.2);
const warp = (x: number) => 0.6 * exp(-(((abs(x) - 2.9) / 1.3) ** 2)) - 0.035 * x * x;
/** 1 on the lip line, 0 in the throat. */
const mouthAt = (x: number, y: number) => {
	const h = y - CENTER - warp(x);
	return hypot(x / MOUTH, h / gape(h > 0));
};
const lipPoint = (a: number, r: number): [number, number] => {
	const x = r * MOUTH * sin(a);
	return [x, CENTER + r * gape(cos(a) > 0) * cos(a) + warp(x)];
};

const EYE = 4.1,
	EYE_W = 2.15,
	TILT = 0.3,
	UPPER = 0.66,
	LOWER = 0.68;
const eyeZ = (x: number, y: number) => {
	const d = abs(x) - EYE;
	return 9.15 - 0.2 * d - 0.125 * d * d - 0.22 * (y - 1) ** 2;
};
const lidLine = (x: number, up: boolean) => {
	const d = abs(x) - EYE;
	return 1 + TILT * d + (up ? UPPER : -LOWER) * pow(max(0, 1 - (d / EYE_W) ** 2), 0.7);
};
const eyeAt = (x: number, y: number) => {
	const d = abs(x) - EYE,
		c = 1 - (d / EYE_W) ** 2,
		h = y - 1 - TILT * d;
	return pow(max(0, c), 0.7) + min(0, c) - abs(h) / (h > 0 ? UPPER : LOWER);
};

/** Uncut face depth, on which lips, teeth and hair are seated. */
function face(x: number, y: number) {
	const [, w, f, c] = tab(SKULL, y),
		k = sqrt(1 - clamp(abs(x) / w) ** 2);
	return c + (f - c) * k + relief(x, y) * step(0, 0.35, k);
}

/** Face depth with the eye sockets and the maw cut out. */
function surf(x: number, y: number) {
	let z = face(x, y);
	z += step(-0.25, 0.15, eyeAt(x, y)) * min(0, eyeZ(x, y) - 0.4 - z);
	return z + step(1.24, 1.08, mouthAt(x, y)) * min(0, 1.5 - z);
}

function skinLight(x: number, y: number) {
	const a = abs(x);
	const cavity =
		relief(x, y) - (relief(x + 1, y) + relief(x - 1, y) + relief(x, y + 1) + relief(x, y - 1)) / 4;
	const fur = 1 + 0.06 * sin(7.1 * x + 3.3 * y) * sin(6.1 * y - 2 * x);
	return (
		fur *
		clamp(1.02 + 0.62 * cavity, 0.34, 1.4) *
		(1 + 0.14 * bump(a - 2, 2.2, y + 5, 1.6)) * // pale muzzle
		(1 - 0.5 * step(6.5, 10.5, a)) *
		(1 - 0.5 * step(-12.5, -15, y)) *
		(1 - 0.4 * step(6.5, 10, y)) *
		(1 - 0.45 * crease(a, y, 2.1, 0.3, 2.9, -1.9, 0.5)) * // tear line
		(1 - 0.6 * step(-0.5, 0.1, eyeAt(x, y)))
	);
}

function skull(b: Sculpt) {
	const lower = 50,
		cap = 8,
		base = SKULL[0][0];
	b.strip(SKIN, lower + cap + 1, 60, (row, a, p) => {
		const y =
			row <= lower
				? base + ((8 - base) * row) / lower
				: 8 + 8 * sin(((row - lower) / cap) * (PI / 2));
		// Concentrate columns on the face, not beneath the mane.
		const t = a - 0.6 * sin(a),
			[, w, , c, back] = tab(SKULL, y),
			x = w * sin(t);
		if (cos(t) >= 0) {
			p.set(x, y, surf(x, y));
			return skinLight(x, y);
		}
		p.set(x, y, c + (c - back) * cos(t));
		return 0.4;
	});
}

/** Thin, keeled wisp: a buried point at the root, dark below and lit at the tip. */
function ribbon(b: Sculpt, ink: string, path: Vector3[], normal: Vector3, w: number, lit = 1) {
	const tangent = new Vector3(),
		right = new Vector3(),
		out = normal.clone().normalize(),
		last = path.length - 1;
	b.strip(ink, path.length, 3, (j, a, p) => {
		if (a === 0) {
			tangent.subVectors(path[min(j + 1, last)], path[max(j - 1, 0)]).normalize();
			right.crossVectors(tangent, out).normalize();
			out.crossVectors(right, tangent).normalize();
		}
		const u = j / last,
			r = w * max(0.015, min(1, 0.15 + 6 * u) * pow(1 - u, 0.8) * (0.75 + 1.1 * u));
		p.copy(path[j])
			.addScaledVector(right, r * sin(a))
			.addScaledVector(out, 0.45 * r * cos(a));
		return lit * (a === 0 ? 1.2 : 0.62) * (0.5 + 0.72 * u);
	});
}

/** Bend a strand from root to tip through a control point, with a loose wave. */
function bend(a: Vector3, m: Vector3, z: Vector3, n: number, wave = 0, phase = 0) {
	return Array.from({ length: n }, (_, i) => {
		const t = i / (n - 1),
			s = 1 - t,
			swing = wave * t * sin(6.5 * t + phase);
		return new Vector3()
			.addScaledVector(a, s * s)
			.addScaledVector(m, 2 * s * t)
			.addScaledVector(z, t * t)
			.add(new Vector3(0.7 * swing, 0.85 * swing, 0.6 * wave * t * cos(5.5 * t + phase)));
	});
}

function eyes(b: Sculpt) {
	for (const s of sides) {
		b.strip(
			'#7d5230',
			5,
			16,
			(row, a, p) => {
				const r = 0.02 + (0.98 * row) / 4,
					x = s * EYE + EYE_W * r * sin(a),
					open = (cos(a) > 0 ? UPPER : -LOWER) * pow(abs(cos(a)), 1.4),
					y = 1 + TILT * (abs(x) - EYE) + open * r;
				p.set(x, y, eyeZ(x, y));
				return (1 - 0.6 * r * r) * (cos(a) > 0.3 ? 0.55 : 0.9);
			},
			false
		);
		// Iris and pupil are clipped by the lids, so the stare is never wide.
		const disc = (
			ink: string,
			size: number,
			lift: number,
			rows: number,
			light: (r: number, a: number) => number
		) =>
			b.strip(
				ink,
				rows,
				16,
				(row, a, p) => {
					const r = max(0.02, row / (rows - 1)),
						x = s * (EYE - 0.15) + size * r * sin(a),
						y = clamp(0.98 + size * r * cos(a), lidLine(x, false), lidLine(x, true));
					p.set(x, y, eyeZ(x, y) + lift);
					return light(r, a);
				},
				false
			);
		disc(LASH, 1, 0.05, 3, () => 0.7);
		disc(
			highlights.venom,
			0.85,
			0.1,
			5,
			(r, a) => (1.2 - 0.6 * r * r) * (1 + 0.16 * cos(8 * a)) * (cos(a) > 0.5 ? 0.7 : 1)
		);
		disc(LASH, 0.32, 0.15, 3, () => 0.4);
		b.oval(highlights.glint, [s * EYE - 0.42, 1.3, eyeZ(EYE, 1.3) + 0.17], 0.12, 0.12, 0.05, 0, 6);

		const lid = (up: boolean, r: number, inset: number, lift: number) =>
			Array.from({ length: 11 }, (_, i): [number, number, number, number] => {
				const x = s * (EYE + EYE_W * (-1 + i / 5)),
					e = up ? 1 : -1,
					y = lidLine(x, up) - e * inset * sin((PI * i) / 10);
				const z = max(eyeZ(x, y) + 0.1, surf(x, y + 0.35 * e) - 0.12);
				return [x, y, z + lift, r * (0.5 + 0.5 * sin((PI * i) / 10))];
			});
		b.sweep(SKIN, lid(true, 0.46, -0.16, 0.08), 7);
		b.sweep('#7d2c25', lid(false, 0.34, -0.1, 0), 6);
		b.sweep(LASH, lid(true, 0.17, 0.12, 0.24), 5);
		b.sweep(LASH, lid(false, 0.12, 0.1, 0.16), 5);

		// Short, overlapping brow fur instead of a solid eyebrow.
		for (let i = 0; i < 14; i++) {
			const x = 1.1 + 0.48 * i,
				y = browLine(x) + 0.1 + 0.4 * (i % 2),
				rise = 1.1 - 0.06 * i + 0.2 * noise(i);
			const on = (dx: number, dy: number, lift: number) =>
				new Vector3(s * (x + dx), y + dy, face(x + dx, y + dy) + lift);
			const hair = bend(on(0, 0, -0.1), on(0.8, 0.5 * rise, 0.4), on(2, rise, 0.05), 5);
			ribbon(b, i % 2 ? '#6b1c20' : '#4a141b', hair, new Vector3(s * 0.25, 0.2, 1), 0.4);
		}
	}
}

/** Broad, wedge-shaped nose leather with carved comma nostrils. */
function nose(b: Sculpt) {
	b.strip(
		'#5a2023',
		8,
		24,
		(row, a, p) => {
			const r = max(0.02, row / 7),
				x = 2.45 * r * sin(a) * (1 + 0.35 * cos(a)),
				y = -2.9 + 1.45 * r * cos(a),
				side = abs(x);
			const nostril = max(
				bump(side - 1.25, 0.52, y + 3.25, 0.4),
				crease(side, y, 1.25, -3.25, 2, -2.75, 0.3)
			);
			const split = bump(x, 0.2, y + 3.95, 0.7);
			p.set(x, y, face(x, y) + 0.42 * (1 - r ** 4) - 0.1 * r - 0.75 * nostril - 0.2 * split);
			return (
				(1.15 - 0.35 * r ** 4 + 0.25 * step(-2.6, -1.8, y)) *
				(1 - 0.92 * nostril) *
				(1 - 0.5 * split)
			);
		},
		false
	);
	// Fine whiskers sprout from the pads.
	for (const s of sides)
		for (let i = 0; i < 6; i++) {
			const row = i % 3,
				x = 3.1 + 0.65 * (i % 2),
				y = -4 - 0.65 * row,
				z = face(x, y),
				reach = 6.6 - 0.5 * i;
			b.sweep(
				'#e3bd9f',
				Array.from({ length: 5 }, (_, j): [number, number, number, number] => {
					const t = j / 4;
					return [
						s * (x + reach * t),
						y + (0.9 - 0.7 * row) * t - 1.1 * t * t,
						z + 1.5 * t - 2.4 * t * t,
						0.055 * (1 - 0.85 * t)
					];
				}),
				3
			);
		}
}

function maw(b: Sculpt) {
	// Each ring is [scale of the lip line, lift off the face, light], from the inside out.
	const lips = (ink: string, rings: [number, number, number][]) =>
		b.strip(
			ink,
			rings.length,
			44,
			(row, a, p) => {
				const [r, lift, light] = rings[row],
					[x, y] = lipPoint(a, r);
				p.set(x, y, face(x, y) + lift);
				return light * skinLight(x, y);
			},
			false
		);
	lips(SKIN, [
		[1.02, 0.4, 0.5],
		[1.1, 0.52, 0.75],
		[1.2, 0.34, 0.95],
		[1.31, 0.12, 1],
		[1.44, -0.2, 1]
	]);
	lips('#4a171b', [
		[0.88, -0.75, 0.5],
		[0.95, 0.05, 0.8],
		[1.02, 0.5, 1.15],
		[1.09, 0.48, 0.9]
	]);
	// A smooth throat hides the coarse edge of the cut-out.
	b.strip(
		'#6b1722',
		8,
		44,
		(row, a, p) => {
			const r = max(0.02, (0.94 * row) / 7),
				[x, y] = lipPoint(a, r),
				[ex, ey] = lipPoint(a, 1);
			p.set(x, y, 2.6 + (face(ex, ey) - 3.1) * step(0.45, 0.94, r));
			return 0.12 + 0.7 * r ** 5;
		},
		false
	);
	b.strip('#a33d43', 8, 12, (row, a, p) => {
		const t = row / 7,
			w = 2.65 * sqrt(1 - 0.96 * t ** 5),
			x = -w * sin(a);
		const groove = cos(a) > 0 ? 0.3 * exp(-((x / 0.5) ** 2)) : 0;
		p.set(x, -11.3 + 0.7 * sin(PI * t) + 0.3 * w * cos(a) - groove, 3.5 + 7.6 * t);
		return (0.3 + 0.7 * t) * (1 - groove);
	});

	const rim = (x: number, e: number, r: number) =>
		CENTER + warp(x) + e * r * gape(e > 0) * sqrt(max(0, 1 - (x / (r * MOUTH)) ** 2));
	for (const e of sides)
		b.sweep(
			'#8a2c37',
			Array.from({ length: 13 }, (_, i): [number, number, number, number] => {
				const x = 4.7 * sin(-PI / 2 + (PI * i) / 12),
					y = rim(x, e, 0.93);
				return [x, y, face(x, y) - 0.95, 0.5 - 0.06 * abs(x)];
			}),
			6
		);

	const tooth = (x: number, e: number, length: number, r: number) => {
		const y = rim(x, e, 0.93),
			z = face(x, y) - 0.65,
			hook = 0.13 * length;
		b.sweep(
			'#ead6ab',
			[
				[x, y + 0.3 * e, z - 0.25, 0.8 * r],
				[x * 1.01, y - 0.22 * e * length, z + hook, r],
				[x * 1.01, y - 0.55 * e * length, z + 1.1 * hook, 0.72 * r],
				[x * 0.99, y - 0.84 * e * length, z + 0.3 * hook, 0.34 * r],
				[x * 0.96, y - e * length, z - 0.7 * hook, 0.03]
			],
			7
		);
	};
	// Tiny incisors, dominant canines, then shearing cheek teeth: a cat's bite.
	const upper = [
		[0.33, 0.8, 0.32],
		[0.95, 0.9, 0.33],
		[1.52, 1.1, 0.34],
		[2.42, 3.7, 0.72],
		[3.3, 1.25, 0.46],
		[3.9, 0.9, 0.38]
	];
	const lower = [
		[0.29, 0.7, 0.28],
		[0.83, 0.75, 0.29],
		[1.32, 0.9, 0.3],
		[2.05, 2.75, 0.62],
		[2.95, 1.1, 0.44],
		[3.6, 0.85, 0.36]
	];
	for (const s of sides) {
		for (const [x, length, r] of upper) tooth(1.17 * s * x, 1, 1.12 * length, 1.15 * r);
		for (const [x, length, r] of lower) tooth(1.17 * s * x, -1, 1.12 * length, 1.15 * r);
	}
}

/** A point on the mane's envelope, by distance behind the face and angle from the crown. */
function hull(s: number, a: number, lift: number, scale = 1) {
	const [, w, top, base] = tab(MANE, s);
	return new Vector3(
		(w * scale + lift) * sin(a),
		(top + base) / 2 + (((top - base) / 2) * scale + lift) * cos(a),
		-s
	);
}

/** The hairline arches over the brow and down in front of the ears. */
function hairline(f: number, size: number, lift: number) {
	const x = 10.4 * size * sin(f),
		y = 1.2 + 8.9 * size * cos(f);
	return new Vector3(x, y, face(x, y) + lift);
}

function mane(b: Sculpt) {
	// A furred scalp closes the temples between the hairline and the undercoat.
	b.strip(HAIR[1], 37, 6, (row, a, p) => {
		const f = -2.15 + (4.3 * row) / 36,
			section = [
				() => hull(-1.5, f, 0.4),
				() => hull(-4, f, 0.4),
				() => hairline(f, 1.06, 0.5),
				() => hairline(f, 0.97, -0.3),
				() => hull(-4, f, -1.5),
				() => hull(-1.5, f, -1)
			];
		p.copy(section[round((a * 3) / PI)]());
		return 0.62 + 0.12 * noise(row);
	});
	// A padded, fluted undercoat fills every parting between the locks.
	b.strip(HAIR[1], 12, 48, (row, a, p) => {
		const u = row / 11,
			groove = cos(12 * a + 5 * u);
		const pad = (0.55 + 0.4 * groove) * step(0, 0.15, u);
		p.copy(hull(-5.5 + 34.5 * u, a, pad, sqrt(1 - 0.97 * u ** 8)));
		return 0.44 + 0.16 * groove;
	});
	// Origin, clumps, length, width, flare: brow to nape.
	const layers = [
		[-5.5, 15, 15, 1.25, 2.8],
		[-3, 15, 19, 1.4, 3.8],
		[2, 14, 21, 1.5, 3.8],
		[8, 12, 21, 1.6, 3.2],
		[14, 9, 21, 1.7, 2.2]
	];
	layers.forEach(([from, count, length, width, flare], layer) => {
		for (let i = 0; i < 3 * count; i++) {
			// Three strands share a clump's rhythm, then split apart towards the tips.
			const clump = floor(i / 3) + 40 * layer,
				k = (i % 3) - 1,
				own = noise(i + 200 * layer + 0.5),
				vary = noise(clump),
				phase = 3 * noise(clump + 0.3) + 0.5 * k,
				wave = 0.19 + 0.08 * noise(clump + 0.7),
				rate = 7 + 1.8 * vary,
				reach = length + 2 * vary + 2.2 * own,
				lift = flare * (0.85 + 0.35 * own);
			const f = -2.6 + (5.2 * (i + 0.5)) / (3 * count) + 0.03 * vary;
			const path = Array.from({ length: 11 }, (_, j) => {
				const t = j / 10;
				return hull(
					from + reach * (t - 0.1 * t ** 4),
					f + 0.36 * sin(f) * t + wave * t ** 0.8 * sin(rate * t + phase) + 0.08 * k * t * t,
					-0.3 + 1.7 * sin(PI * t) + lift * t ** 2.2 + 0.9 * t * sin(rate * t + 2 * phase)
				);
			});
			ribbon(
				b,
				HAIR[(clump + (k ? 0 : 2)) % HAIR.length],
				path,
				new Vector3(sin(f), cos(f), 0),
				width * (1.12 + 0.36 * own),
				1 + 0.16 * own + 0.12 * max(0, cos(f))
			);
		}
	});
}

/** Temple and forehead locks sweep off the face and settle over the shoulder. */
function ruff(b: Sculpt) {
	for (const side of sides) {
		for (let i = 0; i < 39; i++) {
			const clump = floor(i / 3) + 20 * side,
				k = (i % 3) - 1,
				own = noise(i + 60 * side + 0.2),
				vary = noise(clump + 0.4),
				f = 0.03 + (2.05 * i) / 38 + 0.044 * vary,
				out = side * f;
			const path = bend(
				hairline(out, 1 + 0.057 * own, -0.45),
				hull(-3 + vary, out + side * (0.18 * vary + 0.16 * Math.cos(4 * f)), 5.2 + 1.64 * own),
				hull(
					11 + 4 * vary + 3 * own - 3 * f,
					out + side * (0.4 * sin(f) + 0.12 * vary + 0.1 * k),
					3 + 1.6 * own
				),
				11,
				side * (2.38 + 1.01 * vary),
				3 * vary + 0.6 * k
			);
			ribbon(
				b,
				HAIR[(floor(i / 3) + (k ? 0 : 2)) % HAIR.length],
				path,
				new Vector3(sin(out), cos(f), 0.8),
				1.42 + 0.43 * own,
				1.02 + 0.14 * own
			);
		}

		// Fine wisps lie flat across the hairline and vanish into the locks.
		for (let i = 0; i < 22; i++) {
			const f = side * (0.05 + 0.095 * i),
				own = noise(i + 31 * side);
			ribbon(
				b,
				HAIR[(i * 2 + 1) % HAIR.length],
				bend(
					hairline(f, 0.95 + 0.03 * own, -0.2),
					hairline(f + 0.05 * own, 1.12, 1.1),
					hull(-2 + own, f + 0.12 * own, 2.2),
					7,
					0.3 * own
				),
				new Vector3(0.6 * sin(f), 0.6 * cos(f), 1),
				0.65,
				0.95
			);
		}
	}
}

function beard(b: Sculpt) {
	// Jaw growth joins the mane, lengthening towards the chin.
	const jaw = [
		[9.6, -4.6, 6.4],
		[9.2, -6.4, 6.8],
		[8.7, -8.2, 6.8],
		[8, -9.9, 6.8],
		[7.2, -11.4, 7],
		[6.3, -12.7, 7.4],
		[5.3, -13.8, 7.8],
		[4.2, -14.5, 8.2],
		[3, -14.9, 8.7],
		[1.9, -15.1, 9.1]
	];
	for (const s of sides)
		jaw.forEach(([x, height, length], i) => {
			for (const k of sides) {
				const y = 1.04 * height + 0.3 * k,
					z = face(x, y),
					vary = noise(i + 0.4 * k + 15 * s);
				const path = bend(
					new Vector3(s * x, y, z - 0.4),
					new Vector3(s * (x + 0.8 + 0.4 * k), y - 0.5 * length, z + 1 + 0.6 * vary),
					new Vector3(s * (x * (0.9 - 0.05 * i) + 0.8 * k), y - length - 1.5 * vary, z - 1.6),
					9,
					s * (0.9 + 0.3 * vary),
					3 * vary
				);
				ribbon(
					b,
					HAIR[(i * 2 + k + 1) % HAIR.length],
					path,
					new Vector3(s * (0.8 - 0.07 * i), 0, 1),
					1.05,
					0.95 + 0.12 * vary
				);
			}
		});
	// Root, tip, width.
	const chin = [
		[-3, -21.8, 0.85],
		[3, -22.1, 0.85],
		[-1.7, -23.4, 0.9],
		[1.7, -23, 0.9],
		[-2.1, -22.6, 1.2],
		[2.1, -22.9, 1.2],
		[-1.2, -23.8, 1.25],
		[1.3, -24.2, 1.25],
		[-0.5, -24.7, 1.2],
		[0.6, -24.4, 1.15],
		[0, -25, 1.2]
	];
	chin.forEach(([x, tip, w], i) => {
		const y = -15 - 0.12 * abs(x),
			z = face(x, y) + 0.1 * i;
		const path = bend(
			new Vector3(x, y, z - 0.5),
			new Vector3(x * 1.4, -19.2, z + 1.5),
			new Vector3(x * 0.4, tip, z - 2.2),
			8,
			i % 2 ? 0.5 : -0.5,
			0.6 * i
		);
		ribbon(b, HAIR[i % HAIR.length], path, new Vector3(0.15 * x, 0, 1), w);
	});
}

export function head(): Sculpt {
	const b = new Sculpt();
	skull(b);
	eyes(b);
	nose(b);
	maw(b);
	mane(b);
	ruff(b);
	beard(b);
	return b;
}
