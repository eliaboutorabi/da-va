import { Vector3 } from 'three';
import { Sculpt, highlights, sides } from './sculpt';

const SKIN = '#b64532';
const HAIR = ['#6e1a2b', '#54111f', '#8f2a38'];
const LASH = '#1d0b10';
const { PI, abs, cos, exp, max, min, pow, sin, sqrt } = Math;
const clamp = (x: number, a = 0, b = 1) => min(b, max(a, x));
const step = (a: number, b: number, x: number) => {
	const t = clamp((x - a) / (b - a));
	return t * t * (3 - 2 * t);
};
const bump = (x: number, w: number, y: number, h: number) => exp(-((x / w) ** 2) - (y / h) ** 2);

// Height, half-width, front, widest plane, back.
const SKULL = [
	[-15, 1.6, 8.6, 7, 5.2],
	[-14.2, 3.9, 10.3, 5.5, 1.5],
	[-12.5, 6.4, 10.7, 4, -2],
	[-10, 8.8, 10.4, 2, -5.5],
	[-7, 10.6, 10.6, 0.5, -8.5],
	[-3, 12.1, 10.7, -0.5, -11],
	[1, 12.4, 10.2, -1, -12.5],
	[4.5, 12.1, 10.9, -1, -13],
	[8, 11.6, 10, -1.5, -13],
	[11.5, 10, 7.2, -2, -12],
	[14, 7.2, 3.6, -2.5, -9.5],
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

const browLine = (x: number) => 2.45 + 0.4 * min(x - 1.3, 5.2) - 0.5 * max(0, x - 6.5);

/** Facial anatomy as forward relief over the skull. */
function relief(x: number, y: number) {
	const a = abs(x),
		down = clamp((3.8 - y) / 6.6);
	const nose = (4.1 * pow(down, 1.2) + 0.5 * exp(-(((y + 0.2) / 1.3) ** 2))) * step(-4.9, -2.9, y);
	const q = ((a - 4.1) / 2.7) ** 2 + ((y - 1) / 1.7) ** 2;
	const wrinkle = 1 - step(4.5, 7.5, a);
	return (
		nose * exp(-pow(a / (1.15 + 0.75 * down), 3)) +
		1.9 * bump(a - 2, 0.9, y + 3.4, 0.95) - // nostril wings
		1.4 * exp(-q * q) + // sockets
		1.55 * exp(-(((y - browLine(a)) / 1.2) ** 2)) * step(0.2, 1.6, a) * (1 - step(8, 10.5, a)) -
		0.75 * crease(a, y, 0.8, 2.9, 1.5, 5.7, 0.45) - // furrowed glabella
		0.35 * wrinkle * exp(-(((y - 6.7 - 0.12 * a) / 0.45) ** 2)) -
		0.3 * wrinkle * exp(-(((y - 8.4 - 0.1 * a) / 0.45) ** 2)) +
		1.5 * bump(a - 8.2, 2.5, y + 1.3, 1.7) + // cheekbone
		1.35 * bump(a - 5.5, 1.9, y + 3.5, 1.5) - // grin-lifted cheek
		0.95 * crease(a, y, 2.9, -3.2, 7.9, -6.9, 0.6) - // nasolabial fold
		0.45 * crease(a, y, 2.4, -1.1, 6.3, -0.5, 0.5) - // eye bag
		1.3 * bump(a - 9, 2.2, y + 6.6, 2) - // cheek hollow
		0.8 * bump(a - 10, 2, y - 6, 2.5) + // temple
		1.3 * bump(a, 4.8, y + 6, 2.2) + // muzzle
		1.4 * bump(a, 2.7, y + 13, 1.4) - // chin
		0.5 * bump(a, 3, y + 11.7, 0.6) -
		0.3 * bump(a, 0.45, y + 5.5, 0.8) // philtrum
	);
}

const MOUTH = 6.8,
	GAPE = 2.1;
const seam = (x: number) => -8.6 + 0.04 * x * x;
const mouthAt = (x: number, y: number) => 1 - (x / MOUTH) ** 2 - ((y - seam(x)) / GAPE) ** 2;
const eyeZ = (x: number, y: number) => {
	const d = abs(x) - 4.1;
	return 8.95 - 0.2 * d - 0.125 * d * d - 0.22 * (y - 1) ** 2;
};
const eyeAt = (x: number, y: number) => {
	const d = abs(x) - 4.1,
		c = 1 - (d / 2.35) ** 2,
		h = y - 1 - 0.2 * d;
	return pow(max(0, c), 0.7) + min(0, c) - abs(h) / (h > 0 ? 1.15 : 0.95);
};

/** Front skin depth, so that every feature seats exactly on the face. */
function surf(x: number, y: number, carved = true) {
	const [, w, f, c] = tab(SKULL, y),
		k = sqrt(1 - clamp(abs(x) / w) ** 2);
	let z = c + (f - c) * k + relief(x, y) * step(0, 0.35, k);
	if (!carved) return z;
	const open = step(-0.25, 0.15, eyeAt(x, y));
	z += open * min(0, eyeZ(x, y) - 0.4 - z);
	return z - 2.7 * step(0, 0.35, mouthAt(x, y));
}

function skinLight(x: number, y: number) {
	const cavity =
		relief(x, y) - (relief(x + 1, y) + relief(x - 1, y) + relief(x, y + 1) + relief(x, y - 1)) / 4;
	const tone =
		clamp(1.02 + 0.6 * cavity, 0.38, 1.4) *
		(1 - 0.42 * step(6.5, 10.5, abs(x))) *
		(1 - 0.4 * step(-11.5, -14, y)) *
		(1 - 0.3 * step(8.5, 12, y)) *
		(1 - 0.5 * step(-0.3, 0.1, eyeAt(x, y)));
	const inside = step(-0.04, 0.25, mouthAt(x, y));
	return tone * (1 - inside) + 0.07 * inside;
}

function skull(b: Sculpt) {
	const lower = 40,
		rows = 49;
	b.strip(SKIN, rows, 56, (row, a, p) => {
		const y = row <= lower ? -15 + (23 * row) / lower : 8 + 8 * sin(((row - lower) / 8) * (PI / 2));
		// Concentrate columns on the face, not beneath the mane.
		const t = a - 0.6 * sin(a),
			[, w, , c, back] = tab(SKULL, y),
			x = w * sin(t);
		if (cos(t) >= 0) {
			p.set(x, y, surf(x, y));
			return skinLight(x, y);
		}
		p.set(x, y, c + (c - back) * cos(t));
		return 0.5;
	});
}

/** Flattened, fluted lock of hair with dark roots and lit, pointed tips. */
function ribbon(b: Sculpt, ink: string, path: Vector3[], face: Vector3, w: number, lit = 1) {
	const tangent = new Vector3(),
		right = new Vector3(),
		out = face.clone().normalize(),
		last = path.length - 1;
	b.strip(ink, path.length, 8, (j, a, p) => {
		if (a === 0) {
			tangent.subVectors(path[min(j + 1, last)], path[max(j - 1, 0)]).normalize();
			right.crossVectors(tangent, out).normalize();
			out.crossVectors(right, tangent).normalize();
		}
		const u = j / last,
			ridge = Math.round((a * 4) / PI) % 2 === 0,
			r = w * max(0.015, pow(1 - u, 0.7) * (0.6 + 1.2 * u)) * (ridge ? 1 : 0.62);
		p.copy(path[j])
			.addScaledVector(right, r * sin(a))
			.addScaledVector(out, 0.52 * r * cos(a));
		return lit * (ridge ? 1.2 : 0.5) * (0.58 + 0.55 * u + 0.2 * max(0, cos(a)));
	});
}

/** Bend a tapering strand from root to tip through a control point. */
function bend(a: Vector3, m: Vector3, z: Vector3, n: number, wave = 0) {
	return Array.from({ length: n }, (_, i) => {
		const t = i / (n - 1),
			s = 1 - t;
		return new Vector3()
			.addScaledVector(a, s * s)
			.addScaledVector(m, 2 * s * t)
			.addScaledVector(z, t * t)
			.add(new Vector3(wave * sin(t * 5.2) * t, 0, 0));
	});
}

function eyes(b: Sculpt) {
	for (const s of sides) {
		b.strip(
			'#e6c98e',
			5,
			16,
			(row, a, p) => {
				const r = 0.02 + (0.98 * row) / 4,
					x = s * 4.1 + 2.3 * r * sin(a),
					c = cos(a),
					h = (c > 0 ? 1.15 : -0.95) * pow(abs(c), 1.4) * r,
					y = 1 + 0.2 * (abs(x) - 4.1) + h;
				p.set(x, y, eyeZ(x, y));
				return (1 - 0.5 * r * r) * (h > 0.3 ? 0.62 : 0.95);
			},
			false
		);
		const disc = (
			ink: string,
			w: number,
			h: number,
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
						x = s * 4 + w * r * sin(a),
						y = 1.02 + h * r * cos(a);
					p.set(x, y, eyeZ(x, y) + lift);
					return light(r, a);
				},
				false
			);
		disc(LASH, 0.98, 0.98, 0.05, 3, () => 0.8);
		disc(
			highlights.venom,
			0.84,
			0.84,
			0.1,
			5,
			(r, a) => (1.2 - 0.55 * r * r) * (1 + 0.16 * cos(8 * a)) * (cos(a) > 0.5 ? 0.75 : 1)
		);
		disc(LASH, 0.27, 0.5, 0.15, 3, () => 0.4);
		b.oval(highlights.glint, [s * 4 - 0.32, 1.38, eyeZ(4, 1.38) + 0.17], 0.15, 0.17, 0.06, 0, 6);

		// Heavy lids follow both the eyeball and the surrounding socket.
		const lid = (up: boolean, r: number, inset: number, lift: number) =>
			Array.from({ length: 11 }, (_, i): [number, number, number, number] => {
				const d = -2.35 + 0.47 * i,
					c = pow(max(0, 1 - (d / 2.35) ** 2), 0.7),
					x = s * (4.1 + d),
					e = up ? 1 : -1,
					y = 1 + 0.2 * d + (up ? 1.15 : -0.95) * c;
				const z = max(eyeZ(x, y) + 0.1, surf(x, y + 0.35 * e) - 0.12);
				return [x, y - e * inset * c, z + lift, r * (0.5 + 0.5 * sin((PI * i) / 10))];
			});
		b.sweep(SKIN, lid(true, 0.42, 0, 0), 7);
		b.sweep('#97382c', lid(false, 0.34, 0, 0), 6);
		b.sweep(LASH, lid(true, 0.16, 0.3, 0.26), 5);

		// Brow mass and swept hairs.
		const on = (x: number, y: number, lift: number) => new Vector3(s * x, y, surf(x, y) + lift);
		const front = new Vector3(s * 0.25, 0.2, 1);
		const mass = Array.from({ length: 9 }, (_, i) => {
			const x = 1.25 + 0.93 * i;
			return on(x, browLine(x) + 0.35, 0.08);
		});
		ribbon(b, '#3b0f18', mass, front, 1.05);
		for (let i = 0; i < 6; i++) {
			const x = 1.6 + 0.95 * i,
				y = browLine(x) + 0.35,
				rise = 1.45 - 0.13 * i;
			const hair = bend(
				on(x, y - 0.3, 0.05),
				on(x + 0.45, y + 0.6 * rise, 0.55),
				on(x + 1.5, y + rise, 0.25),
				5
			);
			ribbon(b, i % 2 ? '#4c141e' : '#2b0b13', hair, front, 0.42);
		}
		b.oval('#240a10', [s * 1.15, -4.05, surf(1.15, -4.05) - 0.02], 0.58, 0.34, 0.34, s * 0.35, 8);
	}
}

function grin(b: Sculpt) {
	const arc = (n: number, e: number, r: number, z: (x: number, y: number) => number) =>
		Array.from({ length: n }, (_, i): [number, number, number, number] => {
			const t = -PI / 2 + (PI * i) / (n - 1),
				x = MOUTH * sin(t),
				y = seam(x) + e * GAPE * cos(t);
			return [x, y, z(x, y), r * (0.45 + 0.55 * cos(t))];
		});
	const bite = (x: number) => surf(x, seam(x), false) - 1;
	for (const e of sides) {
		b.sweep(
			e > 0 ? '#87302d' : '#9a3a34',
			arc(19, e, e > 0 ? 0.52 : 0.62, (x, y) => surf(x, y, false) - 0.1),
			7
		);
		b.sweep(
			'#6b1c27',
			arc(13, e, 0.62, (x) => bite(x) - 0.2),
			6
		);
	}
	const tooth = (x: number, e: number, length: number, r: number) => {
		const y = seam(x) + e * GAPE * sqrt(1 - (x / MOUTH) ** 2),
			z = bite(x);
		b.sweep(
			'#ead6ab',
			[
				[x, y + 0.25 * e, z - 0.1, 0.8 * r],
				[x, y - 0.25 * e * length, z + 0.16, r],
				[x * 0.995, y - 0.6 * e * length, z + 0.18, 0.68 * r],
				[x * 0.985, y - 0.87 * e * length, z + 0.04, 0.3 * r],
				[x * 0.975, y - e * length, z - 0.1, 0.03]
			],
			6
		);
	};
	// Interlocking rows, with leonine canines.
	const upper = [2.2, 2.15, 3.15, 2, 1.4],
		lower = [1.75, 1.7, 2.6, 1.6, 1.1];
	for (let i = 0; i < 5; i++) {
		for (const s of sides) {
			tooth(s * (0.62 + 1.17 * i), 1, upper[i], i === 2 ? 0.72 : 0.6 - 0.02 * i);
			if (i || s > 0) tooth(s * 1.21 * i, -1, lower[i], i === 2 ? 0.66 : 0.55 - 0.02 * i);
		}
	}
}

function mane(b: Sculpt) {
	const hull = (s: number, a: number, lift: number, scale = 1) => {
		const [, w, top, base] = tab(MANE, s);
		return new Vector3(
			(w * scale + lift) * sin(a),
			(top + base) / 2 + (((top - base) / 2) * scale + lift) * cos(a),
			-s
		);
	};
	// Dark, fluted undercoat closes every gap between the locks.
	b.strip(HAIR[1], 12, 48, (row, a, p) => {
		const u = row / 11,
			groove = cos(12 * a);
		p.copy(hull(-5.5 + 34.5 * u, a, 0.45 * groove * u, sqrt(1 - 0.97 * u ** 8)));
		return 0.42 + 0.16 * groove;
	});
	// Origin, count, length, width, flare: brow to nape.
	const layers = [
		[-5.5, 21, 14.5, 2.5, 5.8],
		[-1, 20, 19, 3, 5],
		[6, 19, 20, 3.1, 4],
		[13, 16, 21, 3.1, 2.2]
	];
	layers.forEach(([from, count, length, width, flare], layer) => {
		for (let i = 0; i < count; i++) {
			const f = -2.51 + (5.02 * (i + 0.5)) / count + 0.084 * sin(i * 4.374 + layer * 0.535),
				vary = sin(i * 2.4 + layer * 1.7),
				reach = length + 1.2 * vary,
				lift = flare * (1 - 0.3 * abs(cos(f))) * (0.88 + 0.12 * vary),
				turn = i % 2 ? 1 : -1;
			const path = Array.from({ length: 9 }, (_, j) => {
				const t = j / 8,
					angle = f + 0.38 * sin(f) * t + turn * 0.29 * sin(4.5 * t + 0.5 * vary) * t;
				return hull(
					from + reach * (t - 0.1 * t ** 4),
					angle,
					0.35 + 0.91 * sin(PI * t) + lift * pow(t, 2.2)
				);
			});
			const lit = 0.98 + 0.12 * vary + 0.12 * max(0, cos(f));
			ribbon(b, HAIR[(i * 2 + layer) % 3], path, new Vector3(sin(f), cos(f), 0), width * 1.45, lit);
		}
	});
}

/** Loose temple locks overlap the sideburns and settle over the shoulder. */
function ruff(b: Sculpt) {
	for (const side of sides) {
		for (let i = 0; i < 14; i++) {
			const t = i / 13,
				lift = sin(i * 3.95 + side),
				c = HAIR[i % 3];
			const a = new Vector3(side * (4 + 7 * t), 10 - 13 * t, 7.4 - 1.6 * t);
			const m = new Vector3(
				side * (14 + 7 * sin(3.14 * t) + 4 * lift),
				17 - 26 * t + lift * 4,
				6 - 12 * t
			);
			const z = new Vector3(
				side * (22 - 6 * t + 5.1 * lift),
				-6 - 22 * t + 6 * lift,
				-24 + 21 * t + 7 * lift
			);
			const path = bend(a, m, z, 12, side * (3.1 + 2.3 * lift));
			ribbon(b, c, path, new Vector3(0.47 * side, 0, 1), 4.2, 1.04);
			if (i % 2 === 0)
				ribbon(
					b,
					'#a53740',
					path.map((p, j) => new Vector3(p.x + side * (1.1 + j * 0.04), p.y - 0.77, p.z + 1.04)),
					new Vector3(0.43 * side, 0, 1),
					2.25,
					1.08
				);
		}
		for (let i = 0; i < 3; i++) {
			const path = bend(
				new Vector3(side * (1.6 + i * 0.4), 9, 9),
				new Vector3(side * (1 + i * 3), 22, 6),
				new Vector3(side * (7 + i * 4), 20 + 2 * i, -9),
				12,
				side * 1.76
			);
			ribbon(b, HAIR[i % 3], path, new Vector3(0, 0.46, 1), 3.8);
		}
	}
}
function beard(b: Sculpt) {
	// Jaw growth joins the mane, lengthening towards the pointed chin.
	const jaw = [
		[9.2, -5.5, 6.5],
		[8.5, -8, 6.5],
		[7.4, -10.3, 6.4],
		[5.8, -12, 7],
		[4, -13.2, 7.6],
		[2.2, -13.6, 9.2]
	];
	for (const s of sides)
		jaw.forEach(([x, y, length], i) => {
			const z = surf(x, y),
				k = 0.86 - 0.1 * i;
			const path = bend(
				new Vector3(s * x, y + 0.6, z - 0.5),
				new Vector3(s * (x + 0.5), y - 0.5 * length, z + 0.9),
				new Vector3(s * x * k, y - length, z - 1.6),
				7,
				s * 0.4
			);
			ribbon(b, HAIR[(i + 1) % 3], path, new Vector3(s * (0.8 - 0.12 * i), 0, 1), 1.75, 0.9);
		});
	const chin = [
		[-1.5, -23.2, 1.5],
		[1.5, -23.6, 1.5],
		[-0.6, -24.4, 1.4],
		[0.7, -24.7, 1.3],
		[0, -25, 1.45]
	];
	chin.forEach(([x, tip, w], i) => {
		const z = surf(x, -12.9) + 0.12 * i;
		const path = bend(
			new Vector3(x, -12.6, z - 0.55),
			new Vector3(x * 1.5, -18, z + 1.4),
			new Vector3(x * 0.25, tip, z - 2.4),
			8,
			i % 2 ? 0.35 : -0.35
		);
		ribbon(b, HAIR[i % 3], path, new Vector3(0.15 * x, 0, 1), w);
	});
}

export function head(): Sculpt {
	const b = new Sculpt();
	skull(b);
	eyes(b);
	grin(b);
	mane(b);
	ruff(b);
	beard(b);
	return b;
}
