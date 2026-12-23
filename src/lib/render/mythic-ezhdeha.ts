import { Vector3 } from 'three';
import { Sculpt, alloys, highlights, sides } from './sculpt';
import type { V3 } from './sculpt';

type Knot = [number, number, number, number];
type Surface = (z: number, a: number, p: Vector3) => number;
type Finish = (t: number, a: number) => [number, number];

const hide = '#453947';
const hideLit = '#64526a';
const hideDeep = '#2b2230';
const pit = '#140c12';
const lipInk = '#6a2b2a';
const flesh = '#8a2a20';
const fang = '#f0dcae';
const locks = ['#d44314', '#ee7423', '#9f2f13'];

// Z, top, underside and half-width of the skull; Z, rim, underside and half-width of the jaw.
const SKULL = [
	[-13, 5, -1, 3],
	[-10, 12, -6, 8.6],
	[-6, 15.3, -8.6, 11.4],
	[-2, 14.8, -9, 12.2],
	[2, 12.2, -7.9, 12.1],
	[6, 8.6, -6.6, 10.8],
	[9, 5.6, -5.6, 8.7],
	[12, 2.6, -4.9, 5.9],
	[15, 0.9, -4.6, 4.9],
	[18, -0.1, -5, 5],
	[21, -0.5, -5.9, 5.1],
	[23, -1.5, -5.9, 3.9],
	[24, -2.8, -5, 2.1]
];
const JAW = [
	[-3, -3.5, -7.5, 9],
	[0, -4.2, -9.6, 10.2],
	[3, -5.6, -10.8, 9.8],
	[6, -7, -11.8, 8.6],
	[9, -8.4, -12.8, 7],
	[12, -9.6, -13.6, 5.6],
	[15, -10.4, -14.2, 4.7],
	[17.5, -10.8, -14.5, 3.9],
	[19, -11, -13.8, 2.6],
	[19.6, -11.6, -12.6, 1.2]
];

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const bell = (d: number, w: number) => Math.exp(-(d * d) / (w * w));
const power = (x: number, e: number) => Math.sign(x) * Math.pow(Math.abs(x), e);

function curve(keys: number[][], at: number, c: number): number {
	const last = keys.length - 1;
	const z = clamp(at, keys[0][0], keys[last][0]);
	let i = 0;
	while (i < last - 1 && z > keys[i + 1][0]) i++;
	const slope = (k: number) => {
		const l = keys[Math.max(0, k - 1)],
			r = keys[Math.min(last, k + 1)];
		return (r[c] - l[c]) / (r[0] - l[0]);
	};
	const span = keys[i + 1][0] - keys[i][0],
		t = (z - keys[i][0]) / span,
		q = t * t,
		k = q * t;
	return (
		(2 * k - 3 * q + 1) * keys[i][c] +
		(3 * q - 2 * k) * keys[i + 1][c] +
		span * ((k - 2 * q + t) * slope(i) + (k - q) * slope(i + 1))
	);
}

/** Skull and upper muzzle. Angle 0 is the crown, PI the palate. */
const face: Surface = (z, a, p) => {
	const u = Math.sin(a),
		c = Math.cos(a),
		au = Math.abs(u),
		side = Math.sign(u);
	const top = curve(SKULL, z, 1),
		low = curve(SKULL, z, 2);
	let x = curve(SKULL, z, 3) * Math.pow(au, 0.8);
	let y = (top + low) / 2 + ((top - low) / 2) * power(c, 0.9);
	const eye = bell(y - 1, 1.7) * bell(z - 10, 2.9);
	const brow = bell(y - 3.4 - (10 - z) * 0.55, 1.15) * bell(z - 9, 3.8) * au;
	const cheek = bell(y + 2.7, 1.6) * bell(z - 6, 4) * au;
	const hollow = bell(y + 1.4, 1.8) * bell(z - 14, 2.4) * au;
	const nose = bell(z - 21.6, 1.7) * bell(x - 3.3, 1.5) * bell(y + 1.8, 1.7);
	const ridge = bell(x, 1.3) * Math.max(0, c) * bell(z - 15, 5);
	const fold = Math.sin((z + 0.5 * y) * 2) * bell(z - 16.5, 3) * bell(y + 1.5, 2.2) * au;
	const lip = bell(c + 0.45, 0.28) * clamp((z - 7) / 4, 0, 1);
	x += brow * 0.9 + cheek + nose * 0.6 + fold * 0.3 + lip * 0.4 - eye - hollow * 0.7;
	y += brow * 0.5 + nose * 0.9 + ridge * 0.55;
	p.set(side * x, y, z + brow * 0.9 + cheek * 0.6 - eye);
	const light =
		0.92 +
		0.24 * c +
		0.4 * brow +
		0.32 * cheek +
		0.22 * nose +
		0.3 * ridge +
		0.24 * fold +
		0.15 * lip -
		0.55 * eye -
		0.26 * hollow;
	return Math.max(0.25, light);
};

/** Dropped mandible with a hollowed gum channel on its upper side. */
const jaw: Surface = (z, a, p) => {
	const u = Math.sin(a),
		c = Math.cos(a);
	const rim = curve(JAW, z, 1),
		low = curve(JAW, z, 2);
	const edge = bell(c + 0.5, 0.25),
		muscle = bell(z - 3, 3.4) * Math.abs(u);
	const x = curve(JAW, z, 3) * power(u, 0.72) + Math.sign(u) * (edge * 0.4 + muscle * 0.7);
	const y =
		c >= 0
			? rim + 0.55 * Math.abs(Math.sin(2 * a)) - 1.7 * c * c
			: rim - (rim - low) * Math.pow(-c, 0.85);
	p.set(x, y, z);
	return Math.max(0.35, 0.86 + 0.24 * c + 0.4 * edge + 0.12 * muscle);
};

function normal(f: Surface, z: number, a: number): Vector3 {
	const l = new Vector3(),
		r = new Vector3(),
		q = new Vector3(),
		k = new Vector3();
	f(z, a - 0.06, l);
	f(z, a + 0.06, r);
	f(z + 0.3, a, q);
	f(z - 0.3, a, k);
	return r.sub(l).cross(k.sub(q)).normalize();
}
function on(f: Surface, z: number, a: number, lift: number): Vector3 {
	const p = new Vector3();
	f(z, a, p);
	return p.addScaledVector(normal(f, z, a), lift);
}
const knot = (p: Vector3, r: number): Knot => [p.x, p.y, p.z, r];
const triple = (p: Vector3): V3 => [p.x, p.y, p.z];

const plain: Finish = (t, a) => [1, (0.72 + 0.4 * t) * (1 + 0.28 * Math.cos(a))];
const strand: Finish = (t, a) => {
	const groove = Math.cos(4 * a);
	return [1 + 0.16 * groove, (0.5 + 0.6 * t) * (1 + 0.32 * groove) * (1 + 0.14 * Math.cos(a))];
};
const HORN_ROWS = 41;
const hornSize = [0.87, 1, 1.05, 1.0];
const hornLight = [0.38, 0.92, 1.3, 1.08];
const segmented: Finish = (t, a) => {
	const q = Math.round(t * (HORN_ROWS - 1)) % 4;
	return [hornSize[q], hornLight[q] * (0.95 + 0.25 * Math.cos(a))];
};

/** Smooth tapered form with a flattened section facing the hint direction. */
function tube(
	b: Sculpt,
	ink: string,
	knots: Knot[],
	rows: number,
	n: number,
	hint: V3,
	flat = 1,
	finish: Finish = plain
) {
	const center: Vector3[] = [],
		radius: number[] = [];
	const last = knots.length - 1;
	for (let j = 0; j < rows; j++) {
		const t = (j / (rows - 1)) * last,
			i = Math.min(Math.floor(t), last - 1),
			f = t - i;
		const at = (m: number) => {
			const p = knots[Math.max(0, i - 1)][m],
				q = knots[i][m],
				r = knots[i + 1][m],
				s = knots[Math.min(last, i + 2)][m];
			return q + 0.5 * f * (r - p + f * (2 * p - 5 * q + 4 * r - s + f * (3 * (q - r) + s - p)));
		};
		center.push(new Vector3(at(0), at(1), at(2)));
		radius.push(Math.max(0.01, at(3)));
	}
	const out = new Vector3(hint[0], hint[1], hint[2]).normalize(),
		right = new Vector3(),
		along = new Vector3();
	b.strip(
		ink,
		rows,
		n,
		(j, a, p) => {
			if (a === 0) {
				along.subVectors(center[Math.min(j + 1, rows - 1)], center[Math.max(0, j - 1)]).normalize();
				if (Math.abs(out.dot(along)) > 0.98) out.set(along.y, along.z, along.x);
				right.crossVectors(along, out).normalize();
				out.crossVectors(right, along).normalize();
			}
			const [size, light] = finish(j / (rows - 1), a);
			const r = radius[j] * size;
			p.copy(center[j])
				.addScaledVector(right, r * Math.sin(a))
				.addScaledVector(out, r * flat * Math.cos(a));
			return light;
		},
		false
	);
}

/** One carved lock: a travelling S-wave which tightens into a hooked tip. */
function curl(
	b: Sculpt,
	ink: string,
	o: V3,
	d: V3,
	facing: V3,
	length: number,
	r: number,
	wave: number,
	hook: number,
	droop: number
) {
	const dir = new Vector3(d[0], d[1], d[2]).normalize();
	const across = new Vector3(facing[0], facing[1], facing[2]).cross(dir).normalize();
	const hint = new Vector3().crossVectors(dir, across);
	const p = new Vector3(o[0], o[1], o[2]),
		step = new Vector3();
	const path: Knot[] = [];
	const count = 10;
	for (let i = 0; i < count; i++) {
		const t = i / (count - 1),
			bend = Math.max(0, t - 0.5);
		path.push(knot(p, r * Math.pow(1 - t, 0.75) * (0.65 + 1.5 * t) + 0.02));
		const turn = wave * Math.sin(5.2 * t + 0.3) + hook * 4 * bend * bend;
		step.copy(dir).multiplyScalar(Math.cos(turn)).addScaledVector(across, Math.sin(turn));
		step.y -= droop * t;
		p.addScaledVector(step.normalize(), length / (count - 1));
	}
	tube(b, ink, path, count, 8, triple(hint), 0.6, strand);
}

/** Mirrored local frame: t runs outward, u upward, n out of the face. */
class Pose {
	readonly t = new Vector3();
	readonly u = new Vector3();
	readonly n: Vector3;
	readonly s: number;
	readonly o: Vector3;
	constructor(s: number, o: Vector3, facing: V3, roll: number) {
		this.s = s;
		this.o = o;
		this.n = new Vector3(s * facing[0], facing[1], facing[2]).normalize();
		const t = new Vector3(0, 1, 0).cross(this.n).multiplyScalar(s).normalize();
		const u = new Vector3().crossVectors(this.n, t).multiplyScalar(s);
		this.t.copy(t).multiplyScalar(Math.cos(roll)).addScaledVector(u, Math.sin(roll));
		this.u.copy(u).multiplyScalar(Math.cos(roll)).addScaledVector(t, -Math.sin(roll));
	}
	at(x: number, y: number, d: number): Vector3 {
		return this.o
			.clone()
			.addScaledVector(this.t, x)
			.addScaledVector(this.u, y)
			.addScaledVector(this.n, d);
	}
	/** Domed disc; a taper above 0 pinches its two corners into an almond. */
	disc(b: Sculpt, ink: string, [x, y, d]: V3, w: number, h: number, dome: number, taper = 0) {
		b.strip(
			ink,
			4,
			12,
			(row, a, p) => {
				const k = (row / 3) * (Math.PI / 2),
					r = Math.cos(k),
					v = Math.sin(a * this.s);
				p.copy(
					this.at(x + w * r * Math.cos(a), y + h * r * power(v, 1 + taper), d + dome * Math.sin(k))
				);
				return 0.62 + 0.45 * Math.sin(k);
			},
			false
		);
	}
}

function scale(b: Sculpt, f: Surface, ink: string, z: number, a: number, l: number, w: number) {
	const path = [
		knot(on(f, z, a, 0), w * 0.6),
		knot(on(f, z - l * 0.45, a, 0.22), w),
		knot(on(f, z - l, a, 0.5), 0.03)
	];
	tube(b, ink, path, 4, 6, triple(normal(f, z, a)), 0.36);
}

function anatomy(b: Sculpt) {
	const zAt = (row: number) => 24 - 37 * Math.pow(row / 37, 1.12);
	b.strip(hide, 38, 38, (row, a, p) => face(zAt(row), a, p));
	b.strip(hide, 24, 24, (row, a, p) => jaw(19.6 - 22.6 * Math.pow(row / 23, 1.15), a, p));

	// Overlapping crown and temple scales, leaving the eye sockets clear.
	for (let i = 0; i < 7; i++) {
		const z = 13 - 2.2 * i,
			reach = i < 4 ? 3 : 6,
			w = curve(SKULL, z, 3) * 0.17;
		for (let j = -reach; j <= reach; j++) {
			const a = (j + (i % 2) * 0.5 * Math.sign(j)) * 0.31;
			if (i < 4 && Math.abs(a) > 0.86) continue;
			scale(b, face, (i + Math.abs(j)) % 3 ? hide : hideLit, z, a, 3.5, w);
		}
	}
	for (let i = 0; i < 3; i++) scale(b, face, hideLit, 20.2 - 2.3 * i, 0, 3.1, 1.05 + 0.12 * i);
	for (let i = 0; i < 4; i++) scale(b, face, alloys.gilt, 11.4 - 2.7 * i, 0, 2.7, 0.62 + 0.14 * i);

	for (const s of sides) {
		for (let i = 0; i < 8; i++) {
			const low = i % 2;
			for (let row = 0; row < 2; row++) {
				const z = 19.52 - i * 1.42 - 0.61 * row;
				scale(
					b,
					face,
					(row + low) % 2 ? '#7d4328' : '#704031',
					z,
					s * (1.39 + 0.34 * row + 0.07 * low),
					2.64,
					0.66
				);
			}
			scale(b, jaw, low ? hide : hideLit, 14 - 1.5 * i, s * (1.98 + low * 0.45), 3.4, 1.15);
		}
		// Masseter bridges the skull and mandible behind the lip corner.
		b.oval(hideDeep, [s * 7.7, -5.7, 3.9], 2, 2.7, 2.8, s * 0.2, 12);
	}
	for (let i = -1; i <= 1; i++) {
		const root = on(jaw, 16.8 - Math.abs(i) * 1.4, Math.PI + i * 0.75, -0.25);
		const { x, y, z } = root;
		tube(
			b,
			alloys.gilt,
			[knot(root, 0.7), [x * 1.08, y - 0.9, z - 0.5, 0.5], [x * 1.15, y - 1.7, z - 1.9, 0.02]],
			5,
			6,
			[0, 0, 1]
		);
	}
}

function maw(b: Sculpt) {
	b.strip(flesh, 10, 12, (row, a, p) => {
		const z = 18.6 - 1.25 * row,
			u = Math.sin(a),
			c = Math.cos(a);
		p.set(curve(JAW, z, 3) * 0.84 * u, curve(JAW, z, 1) - 0.9 + 0.35 * c - 0.5 * (1 - u * u), z);
		return 1.05 - 0.05 * row;
	});
	b.strip(flesh, 11, 12, (row, a, p) => {
		const z = 21.8 - 1.35 * row,
			u = Math.sin(a);
		p.set(
			curve(SKULL, z, 3) * 0.8 * u,
			curve(SKULL, z, 2) - 0.25 + 1.1 * u * u + 0.3 * Math.cos(a),
			z
		);
		return row % 2 ? 0.55 : 0.9;
	});
	// Furnace at the back of the throat, set just in front of the torso's neck.
	b.oval('#5c1512', [0, -7.3, 7.6], 6.5, 3.4, 1.6, 0, 14);
	b.oval('#d94e18', [0, -7.2, 8.4], 3.6, 1.9, 1.2, 0, 12);
	b.oval(highlights.amber, [0, -7.1, 9], 2.1, 1, 0.9, 0, 10);
	const tongue: Knot[] = [
		[0, -9.6, 9, 2.2],
		[0, -9.9, 12.5, 2.4],
		[0, -10.5, 15.5, 1.9],
		[0, -10.2, 18, 1.1],
		[0, -9.2, 20, 0.04]
	];
	tube(b, '#b83b2a', tongue, 11, 10, [0, 1, 0], 0.4, (t, a) => {
		const cleft = bell(Math.sin(a / 2), 0.25);
		return [1 - 0.35 * cleft, (0.7 + 0.4 * t) * (1 - 0.4 * cleft)];
	});

	for (const s of sides) {
		for (const x of [1.2, 3.2])
			tube(
				b,
				'#ee7a22',
				[
					[s * x, -8.6, 9, 0.6],
					[s * x * 1.15, -7.6, 11, 0.5],
					[s * x, -6.6, 12.4, 0.3],
					[s * x * 1.1, -6.3, 14, 0.02]
				],
				6,
				5,
				[s, 0, 0]
			);
		// A single lip line runs over the muzzle, round the corner and out to the chin.
		const lip: Knot[] = [];
		for (const z of [23.4, 21.5, 19, 16.5, 14, 11.5, 9])
			lip.push(knot(on(face, z, s * 2.32, 0.05), 0.42));
		lip.push([s * 8.7, -5.3, 6, 0.5]);
		for (const z of [7.6, 10, 12.5, 15, 17.2, 19]) lip.push(knot(on(jaw, z, s * 1.5, 0), 0.4));
		tube(b, lipInk, lip, 25, 5, [s, 0, 0.3]);

		const tooth = (root: Vector3, l: number, r: number, up: number, flare: number) => {
			const { x, y, z } = root;
			tube(
				b,
				fang,
				[
					[x, y - up * 0.3, z, r * 0.9],
					[x + s * flare, y + up * l * 0.35, z + 0.18 * l, r],
					[x + s * flare * 1.2, y + up * l * 0.72, z + 0.14 * l, r * 0.62],
					[x + s * flare * 0.7, y + up * l, z - 0.12 * l, 0.02]
				],
				5,
				5,
				[0, 0, 1]
			);
		};
		tooth(on(face, 19.6, s * 2.28, 0), 4.8, 0.88, -1, 0.35);
		tooth(on(face, 23.1, s * 2.55, -0.1), 1.7, 0.42, -1, 0.05);
		tooth(on(jaw, 17, s * 1.28, 0), 3.9, 0.74, 1, 0.3);
		for (let i = 0; i < 4; i++) {
			tooth(on(face, 17.4 - 1.8 * i, s * 2.42, 0), 2 - 0.25 * i, 0.46, -1, 0.1);
			if (i < 3) tooth(on(jaw, 14.8 - 1.7 * i, s * 1.25, 0), 1.7 - 0.2 * i, 0.44, 1, 0.1);
		}
		tooth(on(jaw, 18.8, s * 0.95, 0), 1.4, 0.36, 1, 0.05);
	}
}

function features(b: Sculpt) {
	for (const s of sides) {
		const eye = new Pose(s, new Vector3(s * 7, 1, 9.5), [0.7, 0.06, 0.71], 0.24);
		eye.disc(b, pit, [0, 0, -0.35], 2.75, 1.5, 0.6);
		eye.disc(b, '#b04a12', [0, 0, -0.1], 2.15, 1.05, 0.85, 0.35);
		eye.disc(b, highlights.amber, [-0.12, 0, 0.62], 0.98, 0.86, 0.25);
		eye.disc(b, pit, [-0.12, 0, 0.83], 0.2, 0.82, 0.08);
		eye.disc(b, highlights.glint, [-0.5, 0.32, 0.86], 0.17, 0.15, 0.06);
		// Scowling upper lid, lower lid, then a creased pouch beneath.
		const lids: [string, number, number, number][] = [
			[hideLit, 0.86, 0.46, 0.68],
			[hideDeep, -0.92, 0.32, 0.5],
			[hide, -1.75, 0.36, 0.25]
		];
		for (const [ink, high, r, out] of lids) {
			const path: Knot[] = [];
			for (let i = 0; i < 7; i++) {
				const k = Math.pow(Math.sin((Math.PI * i) / 6), 0.8);
				path.push(knot(eye.at(-2.5 + (5.1 * i) / 6, high * k, 0.05 + out * k), 0.1 + r * k));
			}
			tube(b, ink, path, 9, 6, triple(eye.n));
		}

		const nostril = new Pose(s, on(face, 22.6, s * 0.82, 0.02), [0.55, 0.5, 0.67], 0.35);
		nostril.disc(b, pit, [0, 0, 0.1], 1.3, 0.82, 0.2);
		const rim: Knot[] = [];
		for (let i = 0; i < 9; i++) {
			const t = 0.35 + i * 0.68;
			rim.push(
				knot(
					nostril.at(1.38 * Math.cos(t), 0.92 * Math.sin(t), 0.1),
					0.18 + 0.3 * Math.sin((Math.PI * i) / 8)
				)
			);
		}
		tube(b, hideLit, rim, 13, 6, triple(nostril.n));

		// Brow blade, gilt lower edge and the row of thorns it carries.
		const brow: number[][] = [
			[13.6, 1.05, 0.25, 0.42],
			[11.7, 0.95, 0.51, 1.24],
			[9.5, 0.92, 0.7, 1.48],
			[6.5, 0.93, 0.6, 1.2],
			[3, 0.98, 0.9, 0.9],
			[-1.5, 1.0, 3.2, 0.03]
		];
		const facing = triple(normal(face, 9.5, s * 0.92));
		const ridge = brow.map(([z, a, lift, r]) => knot(on(face, z, s * a, lift), r));
		const edge = brow.map(([z, a, lift, r]) =>
			knot(on(face, z, s * (a + 0.11), lift + 0.45), 0.06 + r * 0.17)
		);
		tube(b, hideLit, ridge, 13, 8, facing, 0.68);
		tube(b, alloys.gilt, edge, 11, 5, facing);
		for (let i = 0; i < 4; i++) {
			const z = 11.6 - 2.5 * i;
			const thorn = [
				knot(on(face, z, s * 0.86, 0.5), 0.72),
				knot(on(face, z - 1.1, s * 0.85, 1.6), 0.5),
				knot(on(face, z - 3, s * 0.87, 2.3 + 0.25 * i), 0.02)
			];
			tube(b, alloys.gilt, thorn, 5, 6, facing, 0.8);
		}

		// Gold-edged ear, cheek and jaw plates.
		const leaves: Knot[][] = [
			[
				[10.4, 3, 4, 1.1],
				[13.5, 5, 1, 2.4],
				[17, 7.5, -3, 1.7],
				[20.2, 11, -6.5, 0.03]
			],
			[
				[9.8, -1.5, 5.6, 0.9],
				[13, -1.6, 2, 2],
				[16.4, -1.8, -2.4, 1.4],
				[19.4, -0.3, -6, 0.03]
			],
			[
				[8.8, -5.2, 5.8, 0.8],
				[11.5, -6.6, 2.4, 1.7],
				[14, -8.2, -1.5, 1.2],
				[16.4, -8.8, -5, 0.03]
			],
			[
				[7.6, -9.8, 6.8, 0.6],
				[9.4, -11, 3.6, 1.2],
				[10.9, -11.8, 0.6, 0.8],
				[12.2, -11.6, -2.4, 0.03]
			]
		];
		const outward: V3 = [s * 0.7, 0.2, 0.68];
		for (const leaf of leaves) {
			const layer = (size: number, lift: number) =>
				leaf.map(([x, y, z, r]): Knot => [
					s * (x + lift * 0.7),
					y + lift * 0.2,
					z + lift * 0.68,
					r * size
				]);
			tube(b, alloys.gilt, layer(1, 0), 8, 6, outward, 0.24);
			tube(b, hide, layer(0.74, 0.3), 7, 6, outward, 0.32);
			tube(b, alloys.brassOld, layer(0.13, 0.85), 5, 4, outward);
		}
	}
}

function horns(b: Sculpt) {
	for (const s of sides) {
		const up: V3 = [s * 0.35, 0.8, 0.45];
		const main: Knot[] = [
			[s * 5, 9.5, 3.6, 3.1],
			[s * 6.2, 14.4, 0.2, 3.1],
			[s * 8, 18.2, -6, 2.85],
			[s * 10, 20, -14, 2.45],
			[s * 12.2, 19.4, -22, 1.95],
			[s * 14.5, 18, -28.4, 1.35],
			[s * 16.6, 19, -32.4, 0.75],
			[s * 18, 22.4, -33.8, 0.03]
		];
		tube(b, alloys.brassOld, main, HORN_ROWS, 10, up, 1, segmented);
		const collar: Knot[] = [
			[s * 5.15, 10.6, 3, 3.3],
			[s * 5.4, 11.7, 2.3, 3.75],
			[s * 5.7, 12.7, 1.6, 3.7],
			[s * 5.95, 13.5, 1, 3.05]
		];
		tube(b, alloys.bronze, collar, 7, 12, up);
		// Forked spur on the horn and a second spike springing from the temple.
		const spurs: Knot[][] = [
			[
				[8.2, 17.8, -5, 1.6],
				[11, 19.4, -7.5, 1.15],
				[13.4, 20.6, -11.5, 0.65],
				[14.6, 22.8, -15, 0.02]
			],
			[
				[9.4, 7, 1.6, 1.5],
				[13, 9.6, -2.5, 1.3],
				[16.4, 11.4, -8.5, 0.8],
				[18.6, 14.6, -13, 0.02]
			]
		];
		for (const spur of spurs)
			tube(
				b,
				alloys.gilt,
				spur.map(([x, y, z, r]): Knot => [s * x, y, z, r]),
				13,
				7,
				up,
				0.9,
				(t, a) => {
					const notch = Math.round(t * 12) % 3 === 0;
					return [notch ? 0.88 : 1.04, (notch ? 0.5 : 1.08) * (1 + 0.2 * Math.cos(a))];
				}
			);
	}
}

function mane(b: Sculpt) {
	b.loft(
		'#5a2017',
		[
			[-25, 2, 1.5, 0, -17, 0.5],
			[-18, 7, 4, 0, -14.5, 0.55],
			[-10, 11, 6, 0, -11, 0.6],
			[-3, 13, 8.5, 0, -7, 0.65],
			[4, 13, 9, 0, -5.5, 0.7],
			[10, 11, 8, 0, -5.5, 0.75],
			[14, 7, 5, 0, -6, 0.8],
			[15.8, 2.5, 2, 0, -6, 0.8]
		],
		16
	);
	// Height, width, depth, z, count, length, radius, fall and rearward sweep.
	const rear: number[][] = [
		[-7, 11.5, 6.5, -9.5, 6, 27, 2.9, -1, -0.22],
		[1, 13, 9, -5.5, 6, 27, 3.1, -0.9, -0.4],
		[8, 11, 8, -5, 6, 28, 3, -0.72, -0.62],
		[13.5, 6, 5, -5, 4, 27, 2.9, -0.5, -0.85]
	];
	rear.forEach(([y, w, d, z, count, length, r, fall, back], row) => {
		for (let j = 0; j < count; j++) {
			const f = ((j + 0.5) / count - 0.5) * 2.5,
				turn = (j + row) % 2 ? 1 : -1;
			curl(
				b,
				locks[(j * 2 + row) % 3],
				[w * Math.sin(f), y, z - d * Math.cos(f)],
				[0.4 * Math.sin(f), fall, back * (0.4 + 0.6 * Math.cos(f))],
				[Math.sin(f), 0.25, -Math.cos(f)],
				length * (1 - 0.06 * (j % 2)),
				r * 1.24,
				turn * 0.6,
				turn * 2.2,
				0.25
			);
		}
	});
	for (const s of sides) {
		for (let j = 0; j < 13; j++) {
			// The first seven frame the cheeks; the longer six fan out behind them.
			const near = j < 7,
				k = near ? j : j - 7,
				q = near ? 0.6 + 0.32 * k : 0.45 + 0.38 * k;
			const x = Math.sin(q),
				y = Math.cos(q),
				turn = s * (k % 2 ? 1 : -1);
			curl(
				b,
				locks[(j + (near ? 1 : 0)) % 3],
				near ? [s * 11.2 * x, 3.5 + 11 * y, 1.05] : [s * 12 * x, 3 + 11 * y, -6.5],
				near
					? [s * 0.8 * x, Math.max(0.7 * y, -0.3), -0.55]
					: [s * 0.62 * x, Math.max(0.55 * y, -0.4), -0.75],
				near ? [s * 0.4 * x, 0.3 * y, 0.85] : [s * 0.7 * x, 0.5 * y, 0.45],
				(near ? 16.5 : 22.1) - (k % 2) * 1.2,
				near ? 2.6 : 3.32,
				turn * 0.65,
				turn * 3.1,
				0.12
			);
		}
	}
	// Flame crest rising between the horns.
	for (let i = 0; i < 4; i++) {
		const x = [-2.3, 2.3, 0, 0][i],
			z = [-1.5, -1.5, 0.4, -4.5][i];
		curl(
			b,
			locks[i < 2 ? 0 : 1],
			[x, 12.8, z],
			[x * 0.09, 0.72, -0.6],
			[1, 0, 0],
			i === 2 ? 9 : 11,
			1.7,
			0.4,
			-1.5,
			0
		);
	}
}

/** Ezhdeha, the obsidian dragon: centimetres, front +Z, eyes at Y=1. */
export function head(): Sculpt {
	const b = new Sculpt();
	anatomy(b);
	maw(b);
	features(b);
	horns(b);
	mane(b);
	return b;
}
