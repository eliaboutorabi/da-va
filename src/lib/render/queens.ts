import { palettes } from './costume';
import { Color, Vector3, type MeshPhongMaterial } from 'three';
import { Sculpt, alloys, band, sides, type V3 } from './sculpt';
import { Bust, Relief, flesh, on, heroineFace, brow, gaze, auricle } from './heads';

/* Anahita, lady of the waters, and Sudabeh, queen of Kay Kavus.
 * Centimetres, front is +Z, up is +Y. Every export returns a single Sculpt.
 *
 * Limb parts keep +Z towards the camera and +X towards the opponent, so the
 * skirts are split on +X: a raised knee parts the cloth instead of piercing it. */

export type QueenId = 'anahita' | 'sudabeh';

type Knot = [number, number, number, number];
type Point = [number, number];
/** Elevation, half width, half depth, z offset, baked light. */
type Station = [number, number, number, number?, number?];
/** A surface with two coordinates and a distance above it. */
type Skin = (u: number, v: number, lift: number) => V3;
/** Centimetres across and up, mapped onto some surface. */
type Place = (x: number, y: number) => V3;
type Tint = (u: number, v: number, c: Color, front: boolean) => void;
type Pigment = (t: number, c: Color) => void;
/** Final proportioning of a finished part, about its joint. */
type Fit = (p: Vector3) => void;

const TAU = Math.PI * 2;
const SKIN = palettes.anahita.skin;
const PEARL = '#f1e9da';

interface Look {
	robe: string;
	robeLit: string;
	robeDeep: string;
	lining: string;
	liningDeep: string;
	trim: string;
	trimLit: string;
	metal: string;
	metalLit: string;
	metalDeep: string;
	veil: string;
	veilLit: string;
	hose: string;
	hoseDeep: string;
	boot: string;
	sole: string;
	gem: string;
	tones: string[];
	tips: string;
}
const looks: Record<QueenId, Look> = {
	anahita: {
		robe: '#dccaa7',
		robeLit: '#efe2c8',
		robeDeep: '#a48d69',
		lining: '#1c7f86',
		liningDeep: '#0f4b56',
		trim: '#b98d42',
		trimLit: '#efd293',
		metal: alloys.silver,
		metalLit: alloys.silverLit,
		metalDeep: alloys.silverDeep,
		veil: '#3aa79c',
		veilLit: '#a4e4d5',
		hose: '#c6b8a2',
		hoseDeep: '#91826e',
		boot: '#667081',
		sole: '#2c2a33',
		gem: '#37a9ab',
		tones: ['#1b1621', '#292130', '#393043'],
		tips: '#238a88'
	},
	sudabeh: {
		robe: '#1e4a34',
		robeLit: '#356d50',
		robeDeep: '#0f2c1f',
		lining: '#8b1d2e',
		liningDeep: '#4b101c',
		trim: '#c18a2f',
		trimLit: '#f2ca6d',
		metal: alloys.court,
		metalLit: alloys.courtLit,
		metalDeep: alloys.courtDeep,
		veil: '#b22b46',
		veilLit: '#ea7d8e',
		hose: '#342a2e',
		hoseDeep: '#1d1519',
		boot: '#5e3828',
		sole: '#1d1113',
		gem: '#1fa373',
		tones: ['#1f1416', '#2f1e1f', '#432b29'],
		tips: '#5d392d'
	}
};

const clamp = (n: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, n));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (n: number) => {
	const t = clamp(n);
	return t * t * (3 - 2 * t);
};
const knot = ([x, y, z]: V3, r: number): Knot => [x, y, z, r];
const steps = (n: number) => Array.from({ length: n + 1 }, (_, i) => i / n);
const slim =
	(x: number, y = 1, z = x): Fit =>
	(p) => {
		p.set(p.x * x, p.y * y, p.z * z);
	};
/** A small, long-oval head carried high on the neck. Head and hair share it. */
const poise: Fit = (p) => {
	p.set(p.x * 0.882, p.y * 0.873 + 3.2, p.z * 0.86);
};
/** Uneven, rolling folds between -1 and 1. Layers sharing a count nest exactly. */
const pleat = (a: number, folds: number) => {
	const p = a * folds + 0.8 * Math.sin(a * 2.3 + folds);
	return 0.8 * Math.sin(p + 0.45 * Math.sin(p)) + 0.2 * Math.sin(p * 0.5 + 1.7);
};

/** A sculpt which can also carry a colour per vertex, for dyed cloth and hair. */
class Atelier extends Bust {
	fit: Fit | null = null;
	private dyes: { start: number; tints: number[] }[] = [];
	/** An uncapped strip whose sampler also picks the colour. */
	dye(count: number, n: number, sample: (row: number, a: number, p: Vector3, c: Color) => void) {
		const start = this.total,
			tints: number[] = [],
			c = new Color();
		this.strip(
			'#ffffff',
			count,
			n,
			(row, a, p) => {
				sample(row, a, p, c);
				tints.push(c.r, c.g, c.b);
				return 1;
			},
			false
		);
		this.dyes.push({ start, tints });
	}
	override mesh(material: MeshPhongMaterial) {
		const mesh = super.mesh(material);
		const { color, position } = mesh.geometry.attributes;
		for (const { start, tints } of this.dyes)
			for (let i = 0; i < tints.length; i += 3)
				color.setXYZ(start + i / 3, tints[i], tints[i + 1], tints[i + 2]);
		if (this.fit) {
			const p = new Vector3();
			for (let i = 0; i < position.count; i++) {
				p.set(position.getX(i), position.getY(i), position.getZ(i));
				this.fit(p);
				position.setXYZ(i, p.x, p.y, p.z);
			}
			mesh.geometry.computeVertexNormals();
			mesh.geometry.computeBoundingSphere();
		}
		return mesh;
	}
}

// ---------------------------------------------------------------- surfaces

/** Catmull-Rom point along a path, t from 0 to 1. */
function bend(path: Knot[], t: number): Knot {
	const last = path.length - 1,
		k = clamp(t) * last,
		i = Math.min(Math.floor(k), last - 1),
		f = k - i;
	const a = path[Math.max(0, i - 1)],
		b = path[i],
		c = path[i + 1],
		d = path[Math.min(last, i + 2)];
	const g = (j: number) =>
		0.5 *
		(2 * b[j] +
			(c[j] - a[j]) * f +
			(2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * f * f +
			(3 * b[j] - a[j] - 3 * c[j] + d[j]) * f * f * f);
	return [g(0), g(1), g(2), g(3)];
}

function form(b: Sculpt, ink: string, table: Station[], n = 16) {
	b.loft(
		ink,
		table.map(([y, w, d, z = 0, shade = 1]) => [y, w, d, 0, z, shade]),
		n
	);
}

/** A form in soft cloth: a smooth profile with folds spiralling around it. */
function puff(b: Sculpt, ink: string, table: Station[], n: number, folds: number, depth: number) {
	const path = table.map(([y, w, d, , shade = 1]): Knot => [y, w, d, shade]),
		last = (table.length - 1) * 2;
	b.strip(ink, last + 1, n, (row, a, p) => {
		const t = row / last,
			[y, w, d, shade] = bend(path, t),
			fold = Math.sin(Math.PI * t) * Math.sin(folds * a + y * 0.17 + Math.sin(y * 0.3));
		p.set((w + depth * fold) * Math.sin(a), y, (d + depth * fold) * Math.cos(a));
		return shade * (1 + 0.2 * fold);
	});
}

/** A crest that is narrower than its valley, as in heavy cloth. */
const crease = (p: number) => Math.sin(p + 0.5 * Math.sin(p));

/** Trousers modelled as one surface: gathers above the knee, and drag lines
 * winding up the thigh. The folds die away inside the overskirt and the joint. */
function breeches(b: Sculpt, ink: string, table: Station[], gather: number, drag: number) {
	const path = table.map(([y, w, d, , shade = 1]): Knot => [y, w, d, shade]),
		rows = 22;
	b.strip(ink, rows + 1, 28, (row, a, p) => {
		const [y, w, d, shade] = bend(path, row / rows),
			knee = Math.exp(-(((y + 40) / 8) ** 2)),
			hang = ease(-y / 12) * ease((y + 52) / 9);
		const fold =
			hang *
			(gather * knee * crease(6 * a + 0.9 * Math.sin(y * 0.3)) +
				drag * (1 - 0.6 * knee) * crease(3 * a + y * 0.24 + 0.7 * Math.sin(a - y * 0.1)));
		p.set((w + fold) * Math.sin(a), y, (d + fold) * Math.cos(a));
		return shade * (1 + 0.3 * fold);
	});
}

/** Surface of a form, addressed by azimuth (0 is front) and elevation. */
function shell(table: Station[]): Skin {
	return (a, y, lift) => {
		let i = 1;
		while (i < table.length - 1 && table[i][0] < y) i++;
		const p = table[i - 1],
			q = table[i],
			t = clamp((y - p[0]) / (q[0] - p[0]));
		const w = mix(p[1], q[1], t) + lift,
			d = mix(p[2], q[2], t) + lift;
		return [w * Math.sin(a), y, mix(p[3] ?? 0, q[3] ?? 0, t) + d * Math.cos(a)];
	};
}

/** Any sheet with u from -1 to 1 and v from 0 (top) to 1 (hem). */
function drape(f: (u: number, v: number) => V3): Skin {
	const e = 0.004,
		du = new Vector3(),
		dv = new Vector3();
	return (u, v, lift) => {
		const w = clamp(v),
			p = f(u, w);
		if (!lift) return p;
		const a = f(u - e, w),
			b = f(u + e, w),
			c = f(u, Math.max(0, w - e)),
			d = f(u, Math.min(1, w + e));
		du.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
		dv.set(d[0] - c[0], d[1] - c[1], d[2] - c[2]);
		dv.cross(du).normalize();
		return [p[0] + dv.x * lift, p[1] + dv.y * lift, p[2] + dv.z * lift];
	};
}

/** Closed, double-faced cloth. There are 2 * m quads across each face. */
function sheet(b: Atelier, skin: Skin, m: number, vs: number[], thick: number, tint: Tint) {
	const last = vs.length - 1;
	b.dye(vs.length, m * 4, (row, a, p, c) => {
		const v = vs[last - row],
			u = Math.asin(clamp(Math.sin(a), -1, 1)) / (Math.PI / 2),
			side = clamp(Math.cos(a) * 8, -1, 1);
		p.set(...skin(u, v, row === 0 || row === last ? 0 : thick * side));
		tint(u, v, c, side > -0.01);
	});
}

function weave(outer: string, inner: string, light: (u: number, v: number) => number): Tint {
	const o = new Color(outer),
		i = new Color(inner);
	return (u, v, c, front) => {
		c.copy(front ? o : i).multiplyScalar(light(u, v));
	};
}

/** Gauze: the selvedge catches light while the folds stay saturated. */
function gauze(look: Look, waves: number): Tint {
	const deep = new Color(look.veil),
		lit = new Color(look.veilLit);
	return (u, v, c) => {
		const fold = 0.5 + 0.5 * Math.sin(u * 4.2 + v * waves);
		c.copy(deep)
			.lerp(lit, clamp(0.12 + 0.36 * fold * fold + 0.4 * Math.abs(u) ** 6))
			.multiplyScalar(0.78 + 0.26 * fold);
	};
}

/** A trailing length of silk about a spine of [x, y, z, half width]. */
function streamer(path: Knot[], wide: V3, swell: V3, ripple: number, waves: number): Skin {
	return drape((u, v) => {
		const [x, y, z, w] = bend(path, v);
		const s = ripple * Math.sin(u * 3.1 + v * waves) * (0.35 + 0.65 * v),
			k = Math.max(0.05, w) * u;
		return [
			x + wide[0] * k + swell[0] * s,
			y + wide[1] * k + swell[1] * s,
			z + wide[2] * k + swell[2] * s
		];
	});
}

/** Cord, seam or embroidery following a surface through [u, v, radius]. */
function sew(b: Sculpt, ink: string, skin: Skin, path: V3[], lift: number, n = 5, fine = 1) {
	const uv = path.map(([u, v, r]): Knot => [u, v, 0, r]),
		count = (path.length - 1) * fine;
	const knots: Knot[] = [];
	for (let i = 0; i <= count; i++) {
		const [u, v, , r] = bend(uv, i / count);
		knots.push(knot(skin(u, v, lift), Math.max(0.04, r)));
	}
	b.sweep(ink, knots, n);
}

/** Piping along a constant v. */
function hem(b: Sculpt, ink: string, skin: Skin, v: number, r: number, lift = 0, count = 26) {
	const knots: Knot[] = [];
	for (let i = 0; i <= count; i++) knots.push(knot(skin((2 * i) / count - 1, v, lift), r));
	b.sweep(ink, knots, 4);
}
/** Piping down a constant u. */
function edge(b: Sculpt, ink: string, skin: Skin, u: number, r: number, lift = 0, count = 8) {
	const knots: Knot[] = [];
	for (let i = 0; i <= count; i++) knots.push(knot(skin(u, i / count, lift), r));
	b.sweep(ink, knots, 4);
}

/** A line drawn in [x, y, radius] over the front of a relief, on side s. */
function carve(b: Sculpt, ink: string, f: Relief, s: number, lift: number, path: V3[], n = 5) {
	const flat = path.map(([x, y, r]): Knot => [x, y, 0, r]),
		count = (path.length - 1) * 3,
		marks: V3[] = [];
	for (let i = 0; i <= count; i++) {
		const [x, y, , r] = bend(flat, i / count);
		marks.push([x, y, Math.max(0.04, r)]);
	}
	b.sweep(ink, on(f, s, lift, marks), n);
}

/** Local centimetres about (u, v); su and sv are centimetres per unit. */
const patch =
	(skin: Skin, u: number, v: number, su: number, sv: number, lift: number): Place =>
	(x, y) =>
		skin(u + x / su, v + y / sv, lift);

// ---------------------------------------------------------------- ornament

function leaf(b: Sculpt, ink: string, at: Place, from: Point, to: Point, r: number, bow = 0) {
	const mx = (from[0] + to[0]) / 2 - (to[1] - from[1]) * bow,
		my = (from[1] + to[1]) / 2 + (to[0] - from[0]) * bow;
	b.sweep(ink, [knot(at(...from), r * 0.4), knot(at(mx, my), r), knot(at(...to), 0.05)], 4);
}

function scroll(b: Sculpt, ink: string, at: Place, r: number, dir: number, thick = 0.4, turn = 0) {
	const knots: Knot[] = [];
	for (let i = 0; i < 9; i++) {
		const t = i / 8,
			q = turn + dir * t * 7.2,
			s = r * (1 - 0.78 * t);
		knots.push(knot(at(Math.cos(q) * s, Math.sin(q) * s), thick * (1 - 0.5 * t)));
	}
	b.sweep(ink, knots, 4);
}

/** Achaemenid lotus palmette. */
function lotus(b: Sculpt, look: Look, at: Place, r: number) {
	for (let i = -2; i <= 2; i++) {
		const q = i * 0.52,
			l = r * (1.25 - 0.12 * Math.abs(i));
		leaf(
			b,
			i % 2 ? look.trim : look.trimLit,
			at,
			[Math.sin(q) * r * 0.15, 0],
			[Math.sin(q) * l, Math.cos(q) * l],
			r * 0.17
		);
	}
	for (const s of sides) {
		leaf(b, look.trim, at, [0, -r * 0.1], [s * r * 1.05, -r * 0.18], r * 0.12, -s * 0.25);
		leaf(b, look.trim, at, [0, -r * 0.9], [s * r * 0.7, -r * 0.45], r * 0.11, -s * 0.2);
	}
	leaf(b, look.trim, at, [0, -r * 1.5], [0, r * 0.1], r * 0.09);
}

/** The flame-like cypress (sarv), built of overlapping gold leaves. */
function cypress(b: Sculpt, look: Look, at: Place, h: number, tiers = 7) {
	leaf(b, look.trim, at, [0, -h * 0.18], [0, h * 0.9], h * 0.026);
	for (let i = 0; i < tiers; i++) {
		const t = i / tiers,
			y = h * (0.02 + 0.8 * t),
			reach = h * 0.235 * Math.sin(Math.PI * (0.2 + 0.72 * t));
		for (const s of sides)
			leaf(
				b,
				i % 2 ? look.trimLit : look.trim,
				at,
				[0, y],
				[s * reach, y + h * 0.17],
				h * 0.046,
				-s * 0.16
			);
	}
	leaf(b, look.trimLit, at, [0, h * 0.78], [0, h * 1.04], h * 0.045);
	for (const s of sides)
		scroll(b, look.trim, (x, y) => at(s * h * 0.17 + x, -h * 0.1 + y), h * 0.1, s, h * 0.018, 1.6);
}

function rosette(b: Sculpt, ink: string, heart: string, at: Place, r: number, petals = 6) {
	for (let i = 0; i < petals; i++) {
		const q = (i * TAU) / petals;
		leaf(b, ink, at, [0, 0], [Math.sin(q) * r, Math.cos(q) * r], r * 0.25);
	}
	b.oval(heart, at(0, 0), r * 0.3, r * 0.3, r * 0.3, 0, 5);
}

const pearl = (b: Sculpt, p: V3, r: number, n = 6) => b.oval(PEARL, p, r, r, r, 0, n);

/** A cabochon in a stepped bezel. */
function stone(b: Sculpt, look: Look, [x, y, z]: V3, r: number, tall = 1, ink = look.gem) {
	b.oval(look.metalDeep, [x, y, z], r, r * tall, r * 0.42, 0, 10);
	b.oval(look.metalLit, [x, y, z + 0.16 * r], 0.88 * r, 0.88 * r * tall, 0.38 * r, 0, 10);
	b.oval(ink, [x, y, z + 0.34 * r], 0.64 * r, 0.64 * r * tall, 0.4 * r, 0, 8);
}

/** A lamella that is broad at the shoulder and stands proud at its lower lip. */
function scale(b: Sculpt, ink: string, skin: Skin, a: number, y: number, h: number, r: number) {
	b.sweep(
		ink,
		[
			knot(skin(a, y + h, -1), r * 0.4),
			knot(skin(a, y + h * 0.3, -0.75), r),
			knot(skin(a, y - h * 0.5, -0.3), r * 0.86),
			knot(skin(a, y - h * 1.05, 0.15), 0.12)
		],
		4
	);
}

/** A flattened, striated lock of hair. Frames are carried along its length. */
function lock(b: Atelier, path: Knot[], out: V3, pigment: Pigment, n = 8, flat = 0.62) {
	const last = path.length - 1,
		o = new Vector3(...out),
		t = new Vector3();
	const frames = path.map((_, j) => {
		const p = path[Math.min(last, j + 1)],
			q = path[Math.max(0, j - 1)];
		t.set(p[0] - q[0], p[1] - q[1], p[2] - q[2]).normalize();
		o.addScaledVector(t, -o.dot(t));
		if (o.lengthSq() < 1e-4) o.set(t.y, -t.x, 0.01);
		o.normalize();
		return { right: new Vector3().crossVectors(t, o), out: o.clone() };
	});
	b.dye(path.length, n, (row, a, p, c) => {
		const [x, y, z, r] = path[row],
			f = frames[row],
			groove = Math.cos((a * n) / 2);
		p.set(x, y, z)
			.addScaledVector(f.right, r * Math.sin(a))
			.addScaledVector(f.out, r * flat * (1 + 0.16 * groove) * Math.cos(a));
		pigment(row / last, c);
		c.multiplyScalar((0.86 + 0.14 * Math.cos(a)) * (1 + 0.28 * groove));
	});
}

/** Narrow strands ride on the lit side of a lock and separate at its end.
 * Vary the phase across the part and let the ends trail with the main waves. */
function filaments(b: Atelier, path: Knot[], out: V3, look: Look, index: number, count: number) {
	const [ox, , oz] = out;
	for (let j = 0; j < count; j++) {
		const phase = 2.4 * index + 0.75 * j;
		const line = path.map(([x, y, z, r], k): Knot => {
			const t = k / (path.length - 1);
			const turn = 0.58 * Math.sin(t * 7 + phase) + (j - (count - 1) * 0.5) * 0.69;
			const span = Math.sin(turn) * r + (j ? 1 : -1) * 0.72 * ease((t - 0.69) / 0.31);
			const hi = r * (0.76 + 0.13 * Math.cos(t * 12 + phase)) * Math.cos(turn);
			return [
				x + ox * hi + oz * span,
				y + 0.46 * Math.sin(t * 8 + phase),
				z + oz * hi - ox * span,
				0.032 + 0.118 * Math.sin(Math.PI * t)
			];
		});
		lock(b, line, out, pigment(look, index + j + 2, 0.49, 0.88), 4, 0.72);
	}
}

function pigment(look: Look, i: number, from = 0.45, to = 1): Pigment {
	const root = new Color(look.tones[i % look.tones.length]),
		tip = new Color(look.tips);
	return (t, c) => {
		// A soft sheen on the bend of each lock keeps dark hair legible.
		const sheen = 1.15 + 0.87 * Math.exp(-(((t - 0.3) / 0.13) ** 2));
		c.copy(root)
			.lerp(tip, ease((t - from) / (1 - from)) * to)
			.multiplyScalar(sheen);
	};
}

// ---------------------------------------------------------------- head

/** A cupid's bow above a fuller lower lip. */
function lips(b: Atelier, f: Relief, id: QueenId) {
	const water = id === 'anahita';
	const wide = water ? 3.32 : 3.85,
		full = water ? 0.99 : 1.25;
	// Anahita rests level. One corner of Sudabeh's mouth climbs higher.
	const parting = (u: number) => -8.5 + u * u * (water ? -0.12 : u > 0 ? 0.63 : 0.2);
	const bow = (u: number) =>
		parting(u) +
		full * (1.05 * (1 - u * u) ** 0.85 - (water ? 0.27 : 0.32) * Math.exp(-((u / 0.14) ** 2))) +
		0.02;
	const pout = (u: number) => parting(u) - full * 1.16 * (1 - u * u) ** 0.7 - 0.02;
	for (const upper of [true, false]) {
		const base = new Color(upper ? (water ? '#a4544f' : '#771d26') : water ? '#bd6c66' : '#a62934'),
			sheen = new Color(water ? '#e3a7a0' : '#c8525c');
		b.dye(19, 12, (row, a, p, c) => {
			const u = row / 9 - 1,
				top = upper ? bow(u) : parting(u),
				low = upper ? parting(u) : pout(u),
				y = (top + low) / 2 - ((top - low) / 2) * Math.sin(a),
				front = Math.max(0, Math.cos(a)),
				swell = (upper ? 0.25 : 0.34) * Math.sqrt(1 - u * u);
			p.set(...f.at(u * wide, y, Math.cos(a) > 0 ? 0.02 + swell * front : -0.2));
			const gloss = upper
				? 0
				: Math.exp(-((u / 0.45) ** 2) - ((Math.sin(a) + 0.1) / 0.45) ** 2) * front;
			c.copy(base)
				.lerp(sheen, 0.55 * gloss)
				.multiplyScalar(0.86 + 0.18 * front);
		});
	}
	const seam: Knot[] = steps(12).map((t) => {
		const u = 2 * t - 1;
		return knot(f.at(u * (wide + 0.12), parting(u), 0.14), 0.025 + 0.07 * (1 - u * u));
	});
	b.sweep('#4a1a20', seam, 5);
}

/** Cool lilac over the water goddess's eyes, warm umber on the queen. */
function complexionQueen(f: Relief, id: QueenId) {
	const water = id === 'anahita',
		shadow = water ? '#583e54' : '#501d21',
		blush = water ? '#c4706c' : '#b5503f',
		glow = water ? '#f3d9cc' : '#edbe93';
	f.stain(
		[4.9, 2.55, 2.36, 0.95, shadow, water ? 0.64 : 0.72],
		[6.8, 1.7, 1.3, 0.8, shadow, 0.43],
		[1.65, -4.91, 0.63, 0.31, shadow, 0.36],
		[6.3, -2.9, 2.2, 1.6, blush, water ? 0.18 : 0.27],
		[6.6, -1, 2, 1, glow, water ? 0.3 : 0.18],
		[0, 7, 4, 2.2, glow, water ? 0.24 : 0.14],
		[0, -1.2, 0.6, 2.6, glow, 0.2]
	);
}

/** Hair swept from a centre parting over the temples, closing the bare skull. */
function hairline(b: Atelier, look: Look, f: Relief) {
	const edge: Knot[] = [
		[0, 9.45, 0, 0],
		[0.4, 9.65, 0, 0],
		[0.75, 8, 0, 0],
		[1.02, 5.2, 0, 0],
		[1.2, 2.55, 0, 0],
		[1.37, 0.15, 0, 0]
	];
	for (const s of sides) {
		const root = new Color(look.tones[0]),
			shine = new Color(look.tones[2]);
		b.dye(10, 12, (row, a, p, c) => {
			const t = row / 9,
				[q, low] = bend(edge, t),
				top = 13.8,
				// Mirrored sections keep both sides wound outwards.
				v = (1 - s * Math.sin(a)) / 2,
				y = mix(low, top, v),
				comb = Math.sin(v * 17 + t * 4);
			const lift =
				Math.cos(a) > 0 ? 0.12 + Math.cos(a) * (0.55 + 0.12 * comb) * (1 - 0.8 * t ** 3) : -0.15;
			p.set(...f.around(s * q, y, lift));
			c.copy(root).lerp(shine, clamp(0.35 + 0.45 * comb) * Math.sin(Math.PI * t));
		});
	}
}

function features(b: Atelier, face: ReturnType<typeof heroineFace>, id: QueenId) {
	const water = id === 'anahita';
	gaze(b, face, water ? '#4d97a6' : '#b8721f', true);
	// Fine brows, lifted at the inner end so neither face scowls.
	brow(
		b,
		face,
		water ? ['#3d282b', '#553d40', '#624241'] : looks[id].tones,
		water
			? [
					[1.55, 3.48, 0.19],
					[3.25, 3.97, 0.31],
					[5.2, 4.28, 0.29],
					[6.71, 4.15, 0.21],
					[8, 3.9, 0.02]
				]
			: [
					[1.48, 3.58, 0.2],
					[3.4, 4.1, 0.41],
					[5.4, 4.88, 0.34],
					[6.8, 4.95, 0.21],
					[8.2, 4.2, 0.02]
				]
	);
	const { deep } = flesh(SKIN);
	for (const s of sides) {
		b.oval(deep, face.at(s, -4.92, -0.12), 0.51, 0.259, 0.5, s * 0.29, 8);
		// Short curved lash clusters above the kohl, longest at the outer corner.
		for (let i = 0; i < 8; i++) {
			const t = i / 8;
			const [x, y, z] = face.margin(s, t, true);
			const sweep = 0.16 + t * (water ? 0.27 : 0.42);
			b.sweep(
				'#180b13',
				[
					[x, y, z, 0.12],
					[x + s * sweep * 0.4, y + 0.12, z + 0.25, 0.084],
					[x + s * sweep, y + 0.24 + 0.11 * t, z + 0.47, 0.012]
				],
				4
			);
		}
	}
	auricle(b, face);
	// The post bridges from the earlobe to the free-hanging ornament.
	for (const s of sides) {
		b.oval(looks[id].metalLit, [s * 12.23, -4, 1.68], 0.5, 0.52, 0.47, 0, 7);
		b.oval(looks[id].gem, [s * 12.49, -4, 1.86], 0.3, 0.35, 0.29, 0, 6);
	}
	lips(b, face, id);
	if (!water) b.oval('#3a1a18', face.at(-4.5, -7.1, 0), 0.17, 0.17, 0.12, 0, 5);
}

/** Sculpt the jaw and nose before applying the transform shared with the hair.
 * Keep the lips and eye centres anchored to the dialogue and blink shader. */
function portrait(id: QueenId): Fit {
	const water = id === 'anahita';
	return (p) => {
		if (p.z > 0 && p.y < 0 && Math.abs(p.x) < 9) {
			const front = ease(p.z / 11) * (1 - ease((Math.abs(p.x) - 4) / 5));
			const tip = Math.exp(-((p.x / 1.8) ** 2) - ((p.y + 3.9) / 1.7) ** 2) * front;
			p.y += (water ? 0.13 : 0.06) * tip;
			p.z -= (water ? 0.44 : 0.14) * tip;
			if (p.y < -9.6) {
				p.y += 0.115 * front * (-9.6 - p.y);
				p.z -= 0.34 * front * Math.exp(-((p.x / 3.4) ** 2) - ((p.y + 12.8) / 1.95) ** 2);
			}
		}
		poise(p);
	};
}

/** Hair that stays with the skull. The loose length belongs to hair(). */
function coiffure(b: Atelier, look: Look, id: QueenId) {
	const water = id === 'anahita';
	b.oval(look.tones[0], [0, 3.4, -2], 12.2, 13.8, 11.8, 0, 14);
	// Hairline, tucked behind the crown.
	b.oval(look.tones[0], [0, 14.2, 1.5], 8.5, 3.6, 7.6, 0, 12);
	const lobe = (q: number, e: number, r: number, out = 0): Knot => [
		(12.6 + out) * Math.cos(e) * Math.sin(q),
		3 + (14.2 + out) * Math.sin(e),
		-1.4 + (12.9 + out) * Math.cos(e) * Math.cos(q),
		r
	];
	for (const s of sides) {
		// A centre parting opens over the brow and frames the temples.
		const fringe: Knot[] = [
			[s * 0.5, 14.3, 7.4, 0.9],
			[s * 4.8, 13.1, 8.3, 1.9],
			[s * 9.4, 9.4, 6.6, 2.1],
			[s * 11.9, 3.6, 3.2, 1.8],
			[s * 12.7, -2, -1.4, 1.8],
			[s * 12.7, -8.5, -5, 1.6],
			[s * 12.8, -17, -9, 0.1]
		];
		lock(
			b,
			steps(11).map((t) => bend(fringe, t)),
			[s * 0.4, 0.8, 0.6],
			pigment(look, 1, 0.85, 0.4)
		);
		// Sweep fine strands from the part towards the ear.
		for (let j = 0; j < 3; j++) {
			const split: Knot[] = [
				[s * 2.8, 10.4, 9.8, 0.16],
				[s * (6.6 + 0.32 * j), 8.9 + 0.2 * j, 8.8, 0.38],
				[s * (9.48 + 0.37 * j), 5.2 + 0.35 * j, 6.8, 0.34],
				[s * (10.7 + 0.46 * j), 2.1, 4.2, 0.27],
				[s * (10.65 + 0.49 * j), -1.52 - j * 0.67, 3.2 + 0.27 * j, 0.04]
			];
			lock(
				b,
				steps(8).map((t) => bend(split, t)),
				[s * 0.72, 0.06, 0.69],
				pigment(look, j, 0.7, 0.1),
				5
			);
		}
		for (let i = 0; i < 6; i++) {
			// The first lock starts behind the temple, leaving the cheek clear.
			const q = 1.26 + i * 0.31,
				path: Knot[] = [
					[s * 0.4, 16.6 - 0.16 * i * i * 0.6, 5.4 - i * 2.5, 0.9],
					lobe(s * q, 0.9, 2, 0.6),
					lobe(s * (q + 0.1), 0.42, 2.6, 0.7),
					lobe(s * (q + 0.2), -0.05, 2.6, 0.8),
					lobe(s * (q + 0.24), -0.5, 1.9, 1),
					lobe(s * (q + 0.22), -0.85, 0.3, 2)
				];
			lock(
				b,
				steps(8).map((t) => bend(path, t)),
				[s * 0.2, 1, 0.1],
				pigment(look, i, 0.95, 0.2)
			);
		}
		// Long framing locks reach the collarbone: a slack wave for the river, a
		// tighter ringlet for the court.
		const wave = water ? 10.4 : 15.2,
			long = water ? 37 : 32;
		const curl: Knot[] = steps(water ? 23 : 26).map((t) => {
			const q = t * wave + s * 0.43;
			return [
				s * (11.8 + (0.89 + 0.87 * t) * Math.sin(q) - 2 * t - 4.2 * (1 - ease(t / 0.15))),
				10.8 - t * (long + 4),
				7.1 - 1.85 * t + (0.5 + 0.7 * t) * Math.cos(q),
				0.87 * (1 - t ** 2) + 0.04
			];
		});
		lock(b, curl, [s, 0, 0.4], pigment(look, 2, 0.5, water ? 0.9 : 0.5), 6, 0.8);
		filaments(b, curl, [0.24 * s, 0, 0.97], look, s + 1, 3);
	}
}

/** The crown sits on the hairline and dips a little towards the nape. */
const CROWN = 10.6;
/** Bearing, height above the hairline, distance out from the hair. */
const circlet: Skin = (a, h, out) => {
	const c = Math.cos(a);
	return [
		(14.5 + out) * Math.sin(a),
		CROWN + h - (1 - c) * 1.1,
		-1 + ((c > 0 ? 12.9 : 15) + out) * c
	];
};
/** A point on the rim from which goldwork rises, flaring gently outwards. */
const rim =
	(a: number, h: number): Place =>
	(x, y) =>
		circlet(a + x / 14.5, h + y, 0.1 + 0.16 * Math.max(0, y));
function fillet(b: Atelier, look: Look, low: number, high: number, wall: string) {
	const ring: Skin = (u, v, lift) => circlet(u * Math.PI, mix(high, low, v), lift);
	sheet(
		b,
		ring,
		12,
		[0, 0.5, 1],
		0.35,
		weave(wall, look.metalDeep, (_, v) => 0.8 + 0.3 * Math.sin(v * Math.PI))
	);
	hem(b, look.metal, ring, 1, 0.5, 0.1, 28);
	hem(b, look.metalLit, ring, 0, 0.42, 0.1, 28);
}

/** Star diadem: Anahita's Avestan crown is set with eight-rayed stars. */
function diadem(b: Atelier, look: Look) {
	fillet(b, look, 0, 3, look.metal);
	for (let i = -6; i <= 6; i++) {
		const a = i * 0.34,
			k = 0.55 + 0.5 * Math.exp(-((i / 3.4) ** 2)),
			at = rim(a, 3);
		if (i) {
			// Lotus merlons diminish towards the ears.
			leaf(b, look.metalLit, at, [0, -0.4], [0, 7.4 * k], 0.85 * k);
			for (const s of sides)
				leaf(b, look.metal, at, [s * 0.4, -0.2], [s * 2.2, 4.4 * k], 0.62 * k, -s * 0.22);
			pearl(b, at(0, 7.9 * k), 0.66 * k);
			pearl(b, rim(a - Math.sign(i) * 0.17, 3)(0, 1.1), 0.5, 5);
		}
		if (i % 2) stone(b, look, circlet(a, 1.5, 0.3), 0.95);
		else if (i) pearl(b, circlet(a, 1.5, 0.45), 0.72);
	}
	// The star stands clear of the crown and reads from the side as well.
	const star = (x: number, y: number, z = 0): V3 => [x, 23 + y, 13 + z];
	for (let i = 0; i < 8; i++) {
		const q = (i * TAU) / 8,
			l = i % 2 ? 3 : i % 4 ? 4.4 : 6.8;
		b.sweep(
			i % 2 ? look.trimLit : '#f6f3ea',
			[knot(star(0, 0), 0.9), knot(star(Math.sin(q) * l, Math.cos(q) * l), 0.04)],
			4
		);
	}
	for (const s of sides) {
		b.sweep('#f6f3ea', [knot(star(0, 0), 0.85), knot(star(0, 0, s * 4), 0.04)], 4);
		b.sweep(
			look.metalLit,
			[
				[s * 2.8, CROWN + 1.6, 12, 0.5],
				[s * 2.2, CROWN + 5, 12.6, 0.62],
				[0, CROWN + 8.6, 13, 0.35]
			],
			5
		);
	}
	stone(b, look, [0, CROWN + 1.8, 12.4], 2.2, 1.3, PEARL);
	stone(b, look, [0, CROWN + 5.6, 12.7], 0.95, 1.3);
	// Two strings of pearls and a drop swing round the back of the hair.
	for (const [count, sag] of [
		[13, 3.4],
		[15, 7.6]
	])
		for (let i = 0; i <= count; i++) {
			const t = i / count,
				a = mix(1.75, TAU - 1.75, t);
			pearl(b, circlet(a, 0.6 - sag * Math.sin(t * Math.PI), 1.5), 0.7, 5);
		}
	pearl(b, circlet(Math.PI, -9.2, 1.9), 1.3, 8);
	for (const s of sides) {
		b.sweep(
			look.metalLit,
			[
				[s * 11.26, -3.94, 0.32, 0.2],
				[s * 12.22, -4, 1.65, 0.18],
				[s * 13.1, -8.6, 1.7, 0.18]
			],
			4
		);
		stone(b, look, [s * 13, -6.2, 1.8], 0.85);
		pearl(b, [s * 13.1, -8.9, 1.7], 1.2, 8);
	}
}

/** Gold coronet of linked arches climbing to a palmette, with an emerald drop. */
function coronet(b: Atelier, look: Look, f: Relief) {
	fillet(b, look, 0, 3, look.lining);
	for (let i = -8; i <= 8; i++) {
		const a = i * 0.24,
			at = rim(a, 2.9),
			k = 1.05 + 1.25 * Math.exp(-((i / 2.6) ** 2));
		for (const s of sides) leaf(b, look.metal, at, [s * 1.7, -0.2], [0, 2.1 * k], 0.46, s * 0.22);
		if (i % 2 === 0) leaf(b, look.metalLit, at, [0, 0], [0, 1.7 * k], 0.4);
		b.oval(look.metalLit, at(0, 2.25 * k), 0.46, 0.56, 0.46, 0, 5);
		if (i % 2) b.oval(look.metalLit, circlet(a, 1.5, 0.35), 0.62, 0.72, 0.5, 0, 5);
		else if (i) stone(b, look, circlet(a, 1.5, 0.2), 0.95);
	}
	lotus(b, look, rim(0, 4.4), 2.7);
	stone(b, look, [0, CROWN + 1.9, 12.3], 2, 1.25);
	b.sweep(
		look.metalLit,
		on(f, 1, 0.25, [
			[0, 10.6, 0.2],
			[0, 8.4, 0.2]
		]),
		4
	);
	stone(b, look, f.at(0, 7.4, 0.15), 0.9, 1.45);
	// Openwork emerald earrings hang free of the hair.
	for (const s of sides) {
		b.sweep(
			look.metalLit,
			[
				[s * 11.26, -3.94, 0.32, 0.2],
				[s * 12.22, -4, 1.65, 0.2],
				[s * 13.2, -6.4, 1.8, 0.2]
			],
			4
		);
		b.oval(look.metal, [s * 13.2, -8, 1.8], 0.7, 2.1, 1.75, 0, 8);
		b.oval(look.gem, [s * 13.65, -8, 1.9], 0.5, 1.25, 1.05, 0, 6);
		for (let i = -1; i <= 1; i++)
			b.oval(look.metalLit, [s * 13.2, -11 + Math.abs(i) * 0.5, 1.8 + i], 0.3, 0.85, 0.3, 0, 5);
	}
}

export function head(id: QueenId): Sculpt {
	const look = looks[id],
		f = heroineFace(SKIN, id);
	// Almond openings about the shared eye centres: open and calm for the water,
	// longer, hooded and upswept for the court.
	Object.assign(
		f.lids,
		id === 'anahita'
			? { reach: 2.51, tilt: 0.065, upper: 0.9, lower: 0.61 }
			: { reach: 2.48, tilt: 0.24, upper: 0.76, lower: 0.59 }
	);
	complexionQueen(f, id);
	const b = new Atelier(f);
	b.hairTones = look.tones;
	features(b, f, id);
	b.hairTones = [...look.tones, '#ffffff'];
	coiffure(b, look, id);
	hairline(b, look, f);
	b.hairTones = [];
	if (id === 'anahita') diadem(b, look);
	else coronet(b, look, f);
	b.fit = portrait(id);
	return b;
}

/** The loose length, rooted inside the coiffure so it may swing about the head. */
export function hair(id: QueenId): Sculpt {
	const look = looks[id],
		b = new Atelier(),
		water = id === 'anahita';
	const length = water ? 92 : 78,
		turns = water ? 19 : 23,
		sway = water ? 2.9 : 2.5;
	b.fit = poise;
	b.oval(look.tones[0], [0, -11, -13], 11, 18, 5.6, 0, 12);
	b.oval(look.tones[0], [0, -length * 0.5, -26], 13, length * 0.32, 4.2, 0, 12);
	for (let layer = 0; layer < 2; layer++) {
		const count = layer ? 10 : 14;
		for (let i = 0; i < count; i++) {
			const q = mix(1.42, TAU - 1.42, (i + 0.5 * layer) / (count - 1 + layer)),
				x = Math.sin(q),
				z = Math.cos(q);
			const l = length * (0.86 + 0.14 * Math.sin(i * 2.3 + layer * 1.7)) * (layer ? 0.88 : 1),
				o = layer * 2.2,
				phase = i * 0.55 + layer * 2;
			// The mass falls behind the shoulders, fills out over the shawl and
			// gathers again at the ends. Neighbouring locks ripple together.
			const spine: Knot[] = [
				[10.8 * x, 5, -2 + 10.6 * z, 1.5],
				[(13.6 + o) * x, -8, -5.5 + (11.5 + o) * z, 2.9],
				[(16 + o) * x, -l * 0.27, -15 + (8 + o) * z, 3.3],
				[(20 + o) * x, -l * 0.47, -23 + (6 + o) * z, 3.5],
				[(21.5 + o) * x, -l * 0.72, -27 + (6.5 + o) * z, 3.1],
				[(18 + o) * x, -l * 0.9, -29 + (8 + o) * z, 2],
				[(20 + o) * x, -l, -34 + (11 + o) * z, 0.06]
			];
			const path = steps(18).map((t): Knot => {
				const [px, py, pz, r] = bend(spine, t),
					w = sway * ease(t * 2.2) * Math.sin(t * turns + phase),
					d = sway * 0.7 * ease(t * 2.2) * Math.cos(t * turns + phase);
				return [px + w * z + d * x, py, pz - w * x + d * z, Math.max(0.05, r)];
			});
			lock(b, path, [x, 0.1, z], pigment(look, i + layer, water ? 0.4 : 0.5, 0.95));
			if (layer) filaments(b, path, [x, 0, z], look, i, 1);
		}
	}
	// Flyaway strands feather the silhouette.
	for (let i = 0; i < 9; i++) {
		const q = mix(1.5, TAU - 1.5, i / 8),
			x = Math.sin(q),
			z = Math.cos(q),
			l = length * (0.72 + 0.09 * (i % 4));
		const path = steps(11).map((t): Knot => {
			const w = 3 * t * Math.sin(t * 13 + i * 2);
			return [
				(15 + 11 * t) * x + w * z,
				-6 - l * t,
				-8 - 30 * t + (13 + 4 * t) * z - w * x,
				0.5 * (1 - t ** 2) + 0.04
			];
		});
		lock(b, path, [x, 0, z], pigment(look, i + 1, 0.25, 1), 5, 0.8);
	}
	return b;
}

// ---------------------------------------------------------------- torso

function trunk(id: QueenId) {
	const look = looks[id],
		water = id === 'anahita';
	return new Relief(
		water ? look.metalDeep : look.robe,
		[
			[-12, 16, 12, -0.5, 0.5],
			[-4, 18.6, 13.2, -0.8, 0.8],
			[4, 16.4, 12, -0.4, 0.95],
			[11, 13.6, 10.3, 0, 0.9],
			[17, 12.4, 9.6, 0.2, 0.86],
			[24, 13.5, 10.2, 0.4, 0.95],
			[31, 15.8, 11.1, 0.6],
			[38, 17.9, 11.7, 0.6, 1.05],
			[45, 19.2, 11.3, 0, 1.08],
			[51, 19, 10.2, -0.8, 1.05],
			[56, 14, 8.8, -1.3, 0.95],
			[60, 8.6, 7.4, -1.3, 0.8],
			[63, 6.3, 6.3, -1, 0.65]
		],
		[
			// Bust, sternum, ribs and the long muscles of the abdomen.
			[7.4, 37.6, 5.1, 5.2, 3.9],
			[0, 38, 2, 7, -0.6],
			[8, 28.6, 6, 2.6, -0.7],
			[3.4, 19, 2.6, 6, 0.4],
			[9, 53.5, 6.5, 1.3, 0.8]
		],
		water
			? [[8, 40, 7, 5, look.metal, 0.4]]
			: [
					[7.6, 40.5, 5.5, 4.2, look.robeLit, 0.75],
					[7.8, 30, 6, 2.6, look.robeDeep, 0.8],
					[13, 18, 3, 9, look.robeDeep, 0.65],
					[0, 38, 2, 6, look.robeDeep, 0.4]
				],
		32,
		42,
		0.94
	);
}

function neck(b: Sculpt, look: Look) {
	const { shadow } = flesh(SKIN);
	b.loft(
		SKIN,
		[
			[54, 7.8, 6.6, 0, -1.4, 0.6],
			[60, 5.9, 5.8, 0, -0.8, 0.85],
			[66, 4.85, 5.15, 0, 0.6],
			[73, 4.7, 5.05, 0, 1.8, 0.9],
			[80, 4.85, 5.1, 0, 2.8, 0.6]
		],
		18
	);
	for (const s of sides) {
		b.sweep(
			SKIN,
			[
				[s * 4.1, 75, -0.2, 0.9],
				[s * 3.2, 66, 3.9, 0.9],
				[s * 1.1, 58.5, 5.4, 0.6]
			],
			7
		);
		// Trapezius running out beneath the shoulder cap.
		b.sweep(
			look.robe,
			[
				[s * 4.4, 63, -3.2, 2],
				[s * 11, 58, -2.8, 3.7],
				[s * 17.5, 54.2, -1.8, 4.6],
				[s * 24, 50.6, -0.6, 5.6]
			],
			10
		);
	}
	b.sweep(
		shadow,
		[
			[-1.1, 58.6, 5.1, 0.1],
			[0, 60, 5.2, 0.3],
			[1.1, 58.6, 5.1, 0.1]
		],
		4
	);
}

/** Short overskirt on the hips, covering the roots of both thigh skirts. */
function peplum(top: number, front: number, rear: number, out: number, gap: number): Skin {
	return drape((u, v) => {
		const a = Math.PI + u * (Math.PI - gap),
			turn = Math.sin(a / 2) ** 2,
			flute = pleat(a, 8) * v * v;
		// Narrow under the belt, then wide enough to clear both hips.
		const w = 14 + out + 12.5 * v ** 0.6 + flute * 1.9,
			d = 10.8 + out + 7 * v ** 0.6 + flute * 1.9;
		return [
			w * Math.sin(a),
			mix(top, mix(front, rear, turn), v) + 0.5 * v * v * pleat(a + 0.2, 8),
			-0.4 + d * Math.cos(a)
		];
	});
}
const pleated = (gap: number) => (u: number, v: number) =>
	0.84 + 0.12 * v + 0.28 * v * pleat(Math.PI + u * (Math.PI - gap), 8);

/** Cloth slung from the girdle over one hip and caught up behind. It follows the
 * flare of the outer peplum (out = 1) and stands clear of its deepest flutes. */
function hipSwag(s: number, front: number, rear: number, drop: number, plies: number): Skin {
	return drape((u, v) => {
		const k = (s * u + 1) / 2,
			a = s * mix(0.34, 2.7, k),
			sag = Math.sin(Math.PI * clamp(k)),
			y = mix(8.4 - 3 * sag, 5.6 - drop * sag, v);
		const hemline = mix(front, rear, Math.sin(a / 2) ** 2),
			fall = clamp((9.5 - y) / (9.5 - hemline)),
			ply = 0.55 * sag * (1 + crease(v * plies + 1.2 * k));
		const out = 0.8 + 1.9 * fall * fall + ply;
		return [
			(15 + out + 12.5 * fall ** 0.6) * Math.sin(a),
			y,
			-0.4 + (11.8 + out + 7 * fall ** 0.6) * Math.cos(a)
		];
	});
}
/** Light along the plies of a hip swag. */
const slung = (s: number, plies: number) => (u: number, v: number) =>
	0.94 + 0.17 * crease(v * plies + 0.6 * (s * u + 1));
function riverTorso(b: Atelier, t: Relief, look: Look) {
	const skin: Skin = (a, y, lift) => t.around(a, y, lift);
	const steel = [look.metal, '#7a8494', '#acb6c3'];
	for (let j = 0; j < 9; j++) {
		const y = 19 + j * 4,
			step = 4.5 / t.section(y)[0];
		for (let i = -8; i <= 8; i++) {
			const a = (i + 0.5 * (j % 2)) * step;
			if (Math.abs(a) < 1.85) scale(b, steel[(i * i + j) % 3], skin, a, y, 3, 2.15);
		}
	}
	const low = weave(look.robe, look.robeDeep, (u, v) => 0.92 + 0.12 * Math.sin(u * 7 + v * 2));
	for (const s of sides) {
		// Linen surcoat, cut away from the cuirass and bound in gold.
		// It sweeps back below the breast, so the mail draws the waist.
		const coat: Skin = (u, v, lift) => {
			const lead = mix(0.98, 1.42, ease(v * 1.4)),
				a = s > 0 ? mix(lead, 2.95, (u + 1) / 2) : mix(-2.95, -lead, (u + 1) / 2);
			return skin(a, mix(57.5, 17, v), 1 + lift + 0.4 * v * Math.sin(a * 8));
		};
		sheet(b, coat, 7, steps(8), 0.5, low);
		edge(b, look.trim, coat, -s, 0.75, 0.3, 10);
		edge(b, look.trimLit, coat, -s * 0.86, 0.26, 0.6, 10);
		for (const v of [0.4, 0.72])
			scroll(b, look.trim, patch(coat, -s * 0.5, v, 13, -40, 0.6), 2.6, s, 0.34);
		// Raised silver borders follow the breast and close over the ribs.
		carve(b, look.metalLit, t, s, 0.7, [
			[0, 47.5, 0.5],
			[6, 50.5, 0.6],
			[12.5, 53.5, 0.6]
		]);
		carve(b, look.metalLit, t, s, 0.4, [
			[0, 27.5, 0.6],
			[6, 30.4, 0.5],
			[13.5, 33, 0.3]
		]);
		carve(b, look.metal, t, s, 0.5, [
			[2.4, 15.5, 0.6],
			[4.4, 22, 0.55],
			[2.2, 28, 0.35]
		]);
	}
	stone(b, look, t.at(0, 46.6, 1), 1.9, 1.2);
	pearl(b, t.at(0, 43, 0.9), 0.9);
	pearl(b, t.at(0, 28, 0.8), 1);
	// Engraved gorget.
	const collar: Station[] = [
		[55, 10.8, 9, -1.1, 0.75],
		[58, 7.9, 7.6, -0.8],
		[61.5, 6.5, 6.7, 0, 1.1],
		[65, 6.4, 6.7, 0.7, 1.1]
	];
	form(b, look.metal, collar, 20);
	const gorget = shell(collar);
	band(b, 64.9, 6.8, 7.1, 0.9, look.metalLit, 0.7);
	band(b, 57.2, 9.1, 8.4, 0.9, look.metalLit, -0.8);
	for (const s of sides)
		for (const a of [0.46, 1.3])
			scroll(b, look.metalLit, patch(gorget, s * a, 60.9, 6.7, 1, 0.1), 1.5, s, 0.24);
	stone(b, look, gorget(0, 61, 0.1), 1.35, 1.2);

	const tier = peplum(9.5, -12, -22, 1, 0.5),
		under = peplum(8, -17, -28, 0, 0.42);
	sheet(b, under, 24, steps(5), 0.4, weave(look.lining, look.liningDeep, pleated(0.42)));
	sheet(b, tier, 24, steps(5), 0.4, weave(look.robe, look.robeDeep, pleated(0.5)));
	hem(b, look.trim, tier, 1, 0.6, 0, 48);
	hem(b, look.trim, under, 1, 0.45, 0, 48);
	for (const s of sides) {
		edge(b, look.trim, tier, s, 0.6, 0, 5);
		// Linen caught up over the hip in long sweeping folds.
		const swag = hipSwag(s, -12, -22, 15, 12);
		sheet(b, swag, 7, steps(8), 0.35, weave(look.robeLit, look.robeDeep, slung(s, 12)));
		hem(b, look.trimLit, swag, 1, 0.42, 0, 14);
	}
	// Plated belt with the great pearl.
	band(b, 11.4, 14.8, 11.4, 6.2, look.metal, 0);
	band(b, 14.4, 15, 11.6, 1.2, look.metalLit, 0);
	band(b, 8.4, 15.6, 12, 1.2, look.metalLit, 0);
	const belt = shell([
		[7, 14.9, 11.5],
		[15, 14.7, 11.3]
	]);
	for (let i = -4; i <= 4; i++)
		if (Math.abs(i) > 1) {
			const a = i * 0.36;
			scroll(b, look.metalLit, patch(belt, a, 11.4, 14.8, 1, 0.2), 1.8, i > 0 ? 1 : -1, 0.3);
		}
	rosette(b, look.metalLit, PEARL, (x, y) => [x, 11.2 + y, 12.1], 5.9, 12);
	stone(b, look, [0, 11.2, 12.2], 3.6, 1, PEARL);
}

function courtTorso(b: Atelier, t: Relief, look: Look) {
	const skin: Skin = (a, y, lift) => t.around(a, y, lift);
	// A narrow slashed neckline over the breastbone.
	carve(
		b,
		SKIN,
		t,
		1,
		-0.35,
		[
			[0, 61.5, 1.5],
			[0, 56, 1.15],
			[0, 50.5, 0.1]
		],
		8
	);
	for (const s of sides) {
		// Solid gold brocade down both sides of the opening.
		const placket: Skin = (u, v, lift) => {
			const y = mix(57, 16.5, v),
				inner = 0.9 + 0.11 * Math.max(0, y - 49),
				outer = 3 + 0.026 * (y - 16.5),
				k = (s * u + 1) / 2;
			return t.at(s * mix(inner, outer, k), y, 0.12 + lift);
		};
		sheet(
			b,
			placket,
			1,
			steps(8),
			0.14,
			weave(look.trim, look.trim, () => 0.82)
		);
		carve(b, look.trimLit, t, s, 0.3, [
			[1.9, 62, 0.45],
			[1.7, 56, 0.5],
			[0.9, 49, 0.5],
			[0.9, 36, 0.45],
			[0.9, 15, 0.45]
		]);
		carve(b, look.trim, t, s, 0.12, [
			[4.3, 61, 0.6],
			[3.9, 54, 0.65],
			[3.4, 44, 0.65],
			[3.2, 30, 0.6],
			[3, 15, 0.55]
		]);
		for (let i = 0; i < 9; i++) {
			const at: Place = (x, y) => t.at(s * 2.1 + x, 17.5 + i * 3.7 + y, 0.4);
			leaf(b, i % 2 ? look.trimLit : look.lining, at, [s * 0.8, -1.2], [-s * 0.6, 1.5], 0.46);
		}
		// Gold couching climbs from the ribs across breast and shoulder.
		const vine: V3[] = [
			[s * 0.42, 21, 0.18],
			[s * 0.72, 27, 0.32],
			[s * 0.52, 34, 0.32],
			[s * 0.68, 42, 0.36],
			[s * 0.5, 48, 0.34],
			[s * 0.86, 53, 0.1]
		];
		sew(b, look.trim, skin, vine, 0.25, 4, 3);
		scroll(b, look.trimLit, patch(skin, s * 0.76, 46.6, 20, 1, 0.3), 2.5, s, 0.34);
		scroll(b, look.trim, patch(skin, s * 0.4, 41, 20, 1, 0.3), 2.1, -s, 0.3);
		scroll(b, look.trim, patch(skin, s * 0.86, 36, 19, 1, 0.3), 2, s, 0.3);
		scroll(b, look.trimLit, patch(skin, s * 0.36, 26, 15, 1, 0.3), 1.6, -s, 0.28);
		for (let i = 0; i < 7; i++) {
			const [u, v] = bend(
				vine.map(([p, q]): Knot => [p, q, 0, 0]),
				(i + 0.6) / 7
			);
			const d = i % 2 ? 1 : -1;
			leaf(b, look.trimLit, patch(skin, u, v, 18, 1, 0.3), [0, 0], [d * 2.2, 1.9], 0.42, d * 0.2);
		}
		// Princess seam and tailoring creases into the belt.
		sew(
			b,
			look.robeDeep,
			skin,
			[
				[s * 1.0, 16, 0.3],
				[s * 1.12, 28, 0.35],
				[s * 1.2, 42, 0.1]
			],
			0,
			4,
			3
		);
		cypress(b, look, patch(skin, s * 2.45, 24, 16, 1, 0.3), 16, 5);
	}
	// Standing collar, open at the throat.
	const stand: Skin = (u, v, lift) => {
		const a = Math.PI + u * (Math.PI - 0.3),
			r = mix(6.7, 8.1, v) + lift;
		return [r * Math.sin(a), mix(65, 57.6, v), mix(0.5, -0.8, v) + (r - 0.1) * Math.cos(a)];
	};
	sheet(
		b,
		stand,
		9,
		steps(3),
		0.5,
		weave(look.robe, look.lining, () => 1)
	);
	hem(b, look.trimLit, stand, 0, 0.5, 0.1, 22);
	hem(b, look.trim, stand, 0.95, 0.42, 0.5, 22);
	for (const s of sides) {
		edge(b, look.trimLit, stand, s, 0.45, 0, 4);
		for (const u of [0.35, 0.6, 0.82])
			rosette(b, look.trim, look.trimLit, patch(stand, s * u, 0.48, 21, -7.4, 0.6), 1.2, 4);
	}
	// Necklace rests in the opening.
	for (const s of sides)
		b.sweep(
			look.metalLit,
			[
				knot(t.at(s * 3.4, 61, 0.7), 0.2),
				knot(t.at(s * 2, 58, 1.05), 0.26),
				knot(t.at(0, 55, 1.1), 0.26)
			],
			4
		);
	stone(b, look, t.at(0, 53.8, 1.1), 1.25, 1.3);

	const under = peplum(8, -17, -28, 0, 0.42),
		tier = peplum(9.5, -13, -23, 1, 0.5);
	// Both layers are robe velvet with quiet hems: the gown falls unbroken from the
	// belt, and the gold is saved for its opening and its lowest border.
	sheet(b, under, 24, steps(5), 0.4, weave(look.robe, look.lining, pleated(0.42)));
	sheet(b, tier, 24, steps(5), 0.4, weave(look.robe, look.lining, pleated(0.5)));
	hem(b, look.robeDeep, tier, 1, 0.45, 0, 48);
	hem(b, look.robeDeep, under, 1, 0.4, 0, 48);
	for (const s of sides) {
		edge(b, look.trimLit, tier, s, 0.6, 0, 5);
		// Wine silk slung low over the hip, sprigged with gold.
		const swag = hipSwag(s, -13, -23, 18, 14);
		sheet(b, swag, 7, steps(8), 0.3, weave(look.veil, look.veil, slung(s, 14)));
		hem(b, look.veilLit, swag, 1, 0.36, 0, 14);
		for (const u of [-0.45, 0, 0.45])
			rosette(b, look.trim, look.trimLit, patch(swag, u, 0.66, 27, -18, 0.4), 1.5, 4);
	}
	band(b, 11.4, 14.7, 11.3, 6.2, look.lining, 0);
	band(b, 14.5, 15, 11.6, 1.3, look.trimLit, 0);
	band(b, 8.3, 15.6, 12, 1.3, look.trimLit, 0);
	const belt = shell([
		[7, 14.9, 11.5],
		[15, 14.6, 11.2]
	]);
	for (let i = -5; i <= 5; i++)
		if (Math.abs(i) > 1) {
			const at = patch(belt, i * 0.31, 11.4, 14.7, 1, 0.1);
			rosette(b, i % 2 ? look.trim : look.trimLit, look.gem, at, 2, 4);
		}
	rosette(b, look.metal, look.metalLit, (x, y) => [x, 11.4 + y, 11.9], 5.2, 8);
	stone(b, look, [0, 11.4, 12.1], 3.1, 1.2);
}

export function torso(id: QueenId): Sculpt {
	const look = looks[id],
		t = trunk(id),
		b = new Atelier(t);
	neck(b, look);
	if (id === 'anahita') riverTorso(b, t, look);
	else courtTorso(b, t, look);
	return b;
}

/** Rear train and shawl. Torso origin, torso orientation. */
export function back(id: QueenId): Sculpt {
	const look = looks[id],
		b = new Atelier(),
		water = id === 'anahita';
	// u runs towards -X here, so the outer face looks backwards.
	const train = (drop: number, spread: number, set: number): Skin =>
		drape((u, v) => {
			// Hangs from the belt, rides over the overskirt, then trails away.
			const w = 12 + spread * v ** 0.9,
				fold = pleat(u * 1.5, 6);
			return [
				-u * w - 0.9 * v * fold,
				9 - drop * v + 5 * v * u * u,
				-12 - set - 5.5 * v ** 0.45 - 14 * v ** 1.3 + (5 + 5 * v) * u * u + 2.8 * v * fold
			];
		});
	const light = (u: number, v: number) => 0.94 - 0.24 * v * pleat(u * 1.5, 6);
	const outer = train(water ? 64 : 62, 14, 1.2),
		inner = train(69, 12, 0);
	sheet(b, inner, 12, steps(8), 0.4, weave(look.lining, look.liningDeep, light));
	hem(b, look.trim, inner, 1, 0.5, 0, 24);
	const dyed = weave(look.robe, water ? look.lining : look.liningDeep, light);
	sheet(b, outer, 12, steps(8), 0.5, dyed);
	hem(b, look.trimLit, outer, 1, 0.65, 0, 24);
	hem(b, look.trim, outer, water ? 0.92 : 0.89, 0.36, 0.6, 24);
	for (const s of sides) edge(b, look.trimLit, outer, s, 0.6, 0, 10);
	if (water) {
		// Teal brocade gore: lotus rising from the waves.
		const gore: Skin = (u, v, lift) => outer(u * mix(0.3, 0.46, v), v * 0.97, 0.7 + lift);
		sheet(b, gore, 5, steps(7), 0.3, weave(look.lining, look.lining, light));
		for (const s of sides) edge(b, look.trimLit, gore, s, 0.45, 0, 9);
		lotus(b, look, patch(outer, 0, 0.5, 20, -64, 1.1), 6.2);
		lotus(b, look, patch(outer, 0, 0.26, 17, -64, 1.1), 3.4);
		for (const s of sides) {
			for (let i = 0; i < 3; i++)
				scroll(
					b,
					look.trim,
					patch(outer, s * (0.12 + 0.03 * i), 0.7 + i * 0.09, 23, -64, 1.1),
					2.5,
					s,
					0.34
				);
			lotus(b, look, patch(outer, s * 0.74, 0.7, 24, -64, 0.7), 3.4);
		}
	} else {
		const border: Skin = (u, v, lift) => outer(u, mix(0.9, 0.98, v), 0.45 + lift);
		sheet(b, border, 12, [0, 0.5, 1], 0.2, weave(look.trim, look.trim, light));
		cypress(b, look, patch(outer, 0, 0.79, 23, -62, 0.7), 33, 9);
		for (const s of sides) {
			cypress(b, look, patch(outer, s * 0.62, 0.81, 24, -62, 0.7), 20, 6);
			scroll(b, look.trim, patch(outer, s * 0.32, 0.82, 24, -62, 0.7), 2.6, s, 0.32);
			// Two falls of silk meet at the back of the girdle and lie on the train.
			// Their bearing keeps the sign of the train's, and so its winding.
			const veil: Skin = (u, v, lift) => {
				const q = s > 0 ? mix(0.03, 0.98, (u + 1) / 2) : mix(-0.98, -0.03, (u + 1) / 2),
					sag = Math.sin(Math.PI * Math.abs(q) ** 0.85);
				return outer(
					q,
					mix(0.01 + 0.07 * sag, 0.06 + 0.34 * sag, v),
					1.2 + 0.5 * crease(v * 11 + sag) + lift
				);
			};
			sheet(
				b,
				veil,
				6,
				steps(8),
				0.2,
				weave(look.veil, look.veil, (_, v) => 0.96 + 0.18 * crease(v * 11 + 0.6))
			);
			hem(b, look.veilLit, veil, 1, 0.34, 0, 12);
		}
	}

	// Silk swag between the shoulder blades, then two long tails on the wind.
	const swag = drape((u, v) => {
		const sag = 1 - u * u,
			ply = crease(v * 13 + 1.4 * u * u) * 1.15;
		return [
			-u * 18.5,
			mix(55, 48, v) - sag * mix(13, 38, v),
			-9.5 - sag * mix(5, 7, v) - ply * (0.4 + sag)
		];
	});
	const silk = gauze(look, 12);
	sheet(b, swag, 9, steps(12), 0.3, silk);
	hem(b, look.veilLit, swag, 1, 0.32, 0, 18);
	for (const s of sides) {
		const path: Knot[] = [
			[s * 18, 54.5, -7.5, 2.2],
			[s * 24.5, 38, -16, 5.4],
			[s * 27, 15, -25, 8],
			[s * 34, -7, -32, 8.8],
			[s * 33, -26, -43, 7.4],
			[s * 41, -39, -54, 1.6]
		];
		// The silk passes over the shoulder to a brooch in front.
		b.sweep(
			look.veil,
			[
				[s * 15.6, 55, 2.6, 0.9],
				[s * 16.6, 59.4, -1.4, 1.7],
				[s * 18, 55.6, -7, 2.1]
			],
			8,
			0.2
		);
		const tail = streamer(path, [0.86, 0.1, 0.5], [0.4, 0.35, -0.85], 2.8, 8 + s);
		sheet(b, tail, 5, steps(15), 0.28, silk);
		for (const u of sides) edge(b, look.veilLit, tail, u, 0.3, 0, 16);
		for (let i = 0; i < 4; i++) {
			const at = patch(tail, i % 2 ? 0.4 : -0.4, 0.4 + i * 0.13, 7, -90, 0.4);
			if (water) scroll(b, look.veilLit, at, 1.9, s, 0.24);
			else rosette(b, look.trim, look.trimLit, at, 1.7, 4);
		}
		stone(b, look, [s * 15.6, 54.8, 3.4], 1.9);
	}
	return b;
}

// ---------------------------------------------------------------- sash

export function sash(id: QueenId): Sculpt {
	const look = looks[id],
		b = new Atelier(),
		water = id === 'anahita';
	const panel = (top: number, wide: number, tip: number, side: number, z: number): Skin =>
		drape((u, v) => [
			u * mix(wide * 0.72, wide, v),
			mix(top, mix(tip, side, Math.abs(u)), v),
			z + 4.6 * v - 1.8 * u * u + 0.7 * v * v * Math.sin(u * 7 + 0.8 * Math.sin(v * 3))
		]);
	const light = (u: number, v: number) =>
		0.92 + 0.1 * v + 0.16 * v * Math.sin(u * 7 + 0.8 * Math.sin(v * 3));
	// Sudabeh's gown is split to the belt: only the short ends of her girdle hang
	// here, so that the dark trousers and tooled boots show between the panels.
	const cloth = water ? panel(1.5, 9, -40, -32, 0) : panel(1.5, 5.4, -24, -17, 0);
	sheet(b, cloth, 6, steps(8), 0.45, weave(look.lining, look.liningDeep, light));
	hem(b, look.trimLit, cloth, 1, 0.55, 0, 12);
	for (const s of sides) {
		edge(b, look.trimLit, cloth, s, 0.6);
		edge(b, look.trim, cloth, s * 0.82, 0.26, 0.5);
	}
	if (water) {
		for (const s of sides) {
			lotus(b, look, patch(cloth, s * 0.62, 0.74, 8.5, -37, 0.5), 2.1);
			scroll(b, look.trim, patch(cloth, s * 0.64, 0.42, 7.5, -37, 0.5), 1.4, s, 0.24);
		}
		// Chased silver tasset ending in a point.
		const plate = panel(2, 4.6, -32, -23, 2);
		sheet(
			b,
			plate,
			4,
			steps(6),
			0.7,
			weave(look.metal, look.metalDeep, (u, v) => 1.12 - 0.3 * Math.abs(u) + 0.1 * v)
		);
		hem(b, look.metalLit, plate, 1, 0.45, 0, 8);
		for (const s of sides) edge(b, look.metalLit, plate, s, 0.45);
		edge(b, look.metalLit, plate, 0, 0.32, 0.6);
		for (const s of sides)
			for (const v of [0.32, 0.55, 0.76])
				scroll(b, look.metalLit, patch(plate, s * 0.46, v, 4.4, -30, 0.7), 1.25, s, 0.22);
		// Three pearls on a silver chain.
		b.sweep(
			look.metalLit,
			[
				[0, 1, 3.6, 0.22],
				[0, -7, 4.8, 0.22],
				[0, -16, 6.2, 0.22]
			],
			4
		);
		pearl(b, [0, -5, 5], 1.35, 8);
		pearl(b, [0, -9.4, 5.7], 1.1, 8);
		pearl(b, [0, -13.2, 6.2], 0.9, 8);
		b.oval(PEARL, [0, -17.4, 6.7], 1.15, 1.7, 1.15, 0, 8);
	} else {
		cypress(b, look, patch(cloth, 0, 0.78, 5.2, -25, 0.5), 11, 5);
		// Her bronze mirror, worn face inward, hangs from the girdle.
		const mx = 11.6,
			my = -13.5,
			mz = 4.6;
		b.sweep(
			look.metal,
			[
				[8, 3, 0.4, 0.4],
				[10.4, -3.6, 3.4, 0.36],
				[mx, my + 5.6, mz, 0.42]
			],
			5
		);
		b.oval(look.metalDeep, [mx, my, mz], 4.5, 5.9, 0.9, 0, 14);
		b.oval(look.metal, [mx, my, mz + 0.35], 3.7, 5, 0.9, 0, 14);
		b.sweep(
			look.metalLit,
			steps(16).map((t): Knot => [
				mx + 4.35 * Math.sin(t * TAU),
				my + 5.7 * Math.cos(t * TAU),
				mz + 0.35,
				0.42
			]),
			4
		);
		rosette(b, look.metalLit, look.gem, (x, y) => [mx + x, my + y * 1.3, mz + 1.15], 2.6, 8);
		const fringe: Place = (x, y) => [mx + x, my - 6.6 + y, mz];
		b.oval(look.metalLit, fringe(0, 0), 0.9, 0.9, 0.9, 0, 6);
		for (let i = -2; i <= 2; i++)
			leaf(b, i % 2 ? look.trim : look.trimLit, fringe, [i * 0.2, -0.4], [i * 0.62, -7], 0.42);
	}
	// Soft knot under the belt boss.
	b.oval(look.veil, [0, 0.4, 0], 6.4, 2, 2, 0, 10);
	for (const s of sides)
		b.sweep(
			look.veil,
			[
				[s * 6.6, 1.6, -1.4, 1],
				[s * 3, 0, 1.4, 1.5],
				[-s * 1.6, -2.4, 1.7, 0.3]
			],
			6,
			0.2
		);
	return b;
}

// ---------------------------------------------------------------- arms

/** Shawl wound above the elbow; the fall leaves on -X, below a forward reach. */
function shawl(b: Atelier, look: Look, water: boolean) {
	// One gathered cuff of silk with diagonal folds, tucked in at both ends.
	const r = water ? 8.55 : 6.84,
		deep = new Color(look.veil),
		lit = new Color(look.veilLit);
	b.dye(9, 24, (row, a, p, c) => {
		const t = row / 8,
			swell = Math.sin(t * Math.PI),
			fold = Math.sin(3 * a + t * 10),
			out = r - 0.24 + swell * (1.25 + 0.54 * fold);
		p.set(
			out * Math.sin(a),
			mix(-31, -18.5, t) + 1.7 * Math.sin(a + 0.6),
			(out + 0.2) * Math.cos(a)
		);
		c.copy(deep)
			.lerp(lit, 0.15 + 0.5 * swell * clamp(fold))
			.multiplyScalar(0.72 + 0.32 * swell + 0.1 * fold);
	});
	// Diagonal, so it hangs from a lowered arm and swags beneath a raised one.
	const fall: Knot[] = [
		[-5, -26, 2, 2.4],
		[-12, -32, 4.5, 5],
		[-19, -41, 2.5, 6.2],
		[-24, -51, 4.5, 6],
		[-31, -60, 1.5, 4.4],
		[-36, -68, -1, 0.7]
	];
	const tail = streamer(fall, [0.8, -0.52, 0.28], [0.1, -0.2, 0.95], 2, 9);
	sheet(b, tail, 4, steps(11), 0.26, gauze(look, 9));
	for (const s of sides) edge(b, look.veilLit, tail, s, 0.26, 0, 12);
	if (!water)
		for (let i = 0; i < 3; i++)
			for (const s of sides)
				rosette(
					b,
					look.trim,
					look.trimLit,
					patch(tail, i % 2 ? 0.3 : -0.3, 0.38 + 0.18 * i, 5.8, -52, s * 0.4),
					1.3,
					4
				);
}

export function upperArm(id: QueenId): Sculpt {
	const look = looks[id],
		b = new Atelier(),
		water = id === 'anahita';
	// One unbroken sleeve from shoulder to elbow. It closes in a dome about the
	// elbow joint, matched by the forearm, so the bend shows no seam.
	const sleeve: Station[] = water
		? [
				[-39.9, 0.5, 0.5, 0, 0.88],
				[-39.3, 3.1, 3.1, 0, 0.9],
				[-37.6, 5.2, 5.3, 0, 0.93],
				[-35, 6.2, 6.3, 0, 0.94],
				[-30, 7.2, 7.4],
				[-23, 7.6, 7.9, 0, 1.04],
				[-14, 7, 7.3],
				[-5, 7.2, 7.4, 0, 1.03],
				[2, 7, 7.2, 0, 1.06],
				[6, 5, 5.1, 0, 1.06],
				[8.2, 1, 1]
			]
		: [
				[-39.2, 0.5, 0.5, 0, 0.88],
				[-38.5, 3.1, 3.1, 0, 0.9],
				[-37, 4.8, 4.8, 0, 0.93],
				[-35, 5.3, 5.4, 0, 0.94],
				[-30, 5.6, 5.8],
				[-23, 6, 6.3, 0, 1.03],
				[-14, 6.4, 6.8, 0, 1.05],
				[-5, 7, 7.3, 0, 1.08],
				[2, 7.2, 7.4, 0, 1.08],
				[6.4, 5, 5.1, 0, 1.05],
				[8.6, 1, 1]
			];
	puff(b, look.robe, sleeve, 24, water ? 5 : 4, water ? 0.72 : 0.26);
	const cloth = shell(sleeve);
	if (water) {
		// Embroidered linen cap, edged in gold over a single silver lame.
		const lame: Station[] = [
			[-8.6, 9.2, 9.4, 0, 0.7],
			[-5, 8.9, 9.1],
			[1, 7.4, 7.6, 0, 1.1]
		];
		form(b, look.metal, lame, 20);
		band(b, -8.3, 9.5, 9.7, 0.9, look.metalLit);
		const cap: Station[] = [
			[-5.2, 9.9, 10.1, 0, 0.8],
			[-1, 9.2, 9.4],
			[3.4, 7.8, 8, 0, 1.05],
			[6.8, 5.1, 5.2, 0, 1.1],
			[9.2, 1, 1]
		];
		form(b, look.robeLit, cap, 22);
		band(b, -4.9, 10.2, 10.4, 1.2, look.trimLit);
		const top = shell(cap);
		for (const a of [-1.5, 0, 1.5]) {
			lotus(b, look, patch(top, a, 1, 8.6, 1, 0.15), 2.4);
			for (const s of sides)
				scroll(b, look.trim, patch(top, a + s * 0.43, -1.4, 9, 1, 0.15), 1.25, s, 0.22);
		}
	} else {
		// Gold sprays spill over the shoulder and down the velvet.
		for (const a of [-1.35, 0, 1.35]) {
			cypress(b, look, patch(cloth, a, -8, 7.2, 1, 0.25), 12, 5);
			for (const s of sides)
				leaf(
					b,
					look.trimLit,
					patch(cloth, a, -12, 6.8, 1, 0.25),
					[0, -4],
					[s * 1.9, 0],
					0.38,
					-s * 0.2
				);
		}
		for (const a of [-0.68, 0.68])
			scroll(b, look.trim, patch(cloth, a, -13, 6.8, 1, 0.25), 1.8, a > 0 ? 1 : -1, 0.28);
	}
	shawl(b, look, water);
	return b;
}

export function forearm(id: QueenId): Sculpt {
	const look = looks[id],
		b = new Atelier(),
		water = id === 'anahita';
	const arm: Station[] = [
		[-35, 2.8, 2.6, 0, 0.85],
		[-33, 4.1, 3.6],
		[-25, 5, 4.7],
		[-15, 5.8, 5.7],
		[-7, 6, 6],
		[0, 5.3, 5.4, 0, 0.85],
		[4.4, 2.4, 2.4, 0, 0.7]
	];
	form(b, SKIN, arm, 14);
	// Everything on the arm is slimmed together, so its layers stay nested.
	b.fit = slim(0.82);
	if (water) {
		// The blouse carries on round the elbow and gathers into the vambrace.
		puff(
			b,
			look.robe,
			[
				[-11.5, 7.2, 7.3, 0, 0.75],
				[-8, 7.9, 8.1],
				[-4, 7.8, 8, 0, 1.03],
				[0, 7.3, 7.4],
				[4, 5.2, 5.3, 0, 0.92],
				[6, 1.4, 1.4, 0, 0.86]
			],
			24,
			5,
			0.62
		);
		// Shaped vambrace, flared at the elbow and chased with running water.
		const guard: Station[] = [
			[-33.5, 5.3, 4.8, 0, 0.7],
			[-30, 5.4, 5],
			[-22, 6.7, 6.5],
			[-12, 8, 8],
			[-7, 8.9, 8.9, 0, 1.1]
		];
		form(b, look.metal, guard, 18);
		band(b, -33.2, 5.8, 5.3, 1.6, look.metalLit);
		band(b, -29.6, 5.9, 5.5, 0.7, look.metalLit);
		band(b, -7.4, 9.2, 9.2, 1.5, look.metalLit);
		const face = shell(guard);
		for (const a of [-1.3, 0, 1.3]) {
			sew(
				b,
				look.metalLit,
				face,
				[
					[a, -28, 0.1],
					[a, -20, 0.55],
					[a, -10, 0.1]
				],
				0.15,
				5,
				2
			);
			for (const s of sides) {
				scroll(b, look.metalLit, patch(face, a + s * 0.34, -14, 7.8, 1, 0.1), 1.9, s, 0.28);
				scroll(b, look.metalLit, patch(face, a + s * 0.32, -20.6, 6.9, 1, 0.1), 1.5, -s, 0.24, 2);
			}
		}
		stone(b, look, [0, -11.4, 8.3], 1.6, 1.2);
		return b;
	}
	const sleeve: Station[] = [
		[-31, 5.7, 5.3, 0, 0.6],
		[-26, 6.1, 5.9],
		[-16, 6.8, 6.7, 0, 1.05],
		[-7, 6.9, 7],
		[0, 6.2, 6.3, 0, 0.96],
		[3.6, 4.5, 4.6, 0, 0.88],
		[5.3, 1.4, 1.4, 0, 0.82]
	];
	puff(b, look.robe, sleeve, 22, 4, 0.18);
	const cloth = shell(sleeve);
	for (const a of [-1.3, 0, 1.3]) {
		sew(
			b,
			look.trim,
			cloth,
			[
				[a, -21, 0.14],
				[a + 0.2, -15, 0.28],
				[a - 0.1, -8, 0.26],
				[a + 0.1, -2, 0.06]
			],
			0.22,
			4,
			2
		);
		for (let i = 0; i < 4; i++) {
			const s = i % 2 ? 1 : -1;
			leaf(
				b,
				look.trimLit,
				patch(cloth, a + 0.06, -18 + i * 4, 7.2, 1, 0.15),
				[0, 0],
				[s * 2.1, 2.3],
				0.4,
				-s * 0.2
			);
		}
	}
	// Deep gold cuff, garnet inlay and a stack of bangles.
	const cuff: Station[] = [
		[-31.6, 6.6, 6.2, 0, 0.7],
		[-29, 6.9, 6.6],
		[-22, 7.4, 7.2, 0, 1.05]
	];
	form(b, look.metal, cuff, 18);
	band(b, -31.4, 7, 6.6, 1.2, look.metalLit);
	band(b, -22.2, 7.8, 7.6, 1.2, look.metalLit);
	const face = shell(cuff);
	for (let i = -3; i <= 3; i++) {
		const at = patch(face, i * 0.62, -26.8, 7, 1, 0.1);
		if (i % 2) scroll(b, look.metalLit, at, 1.8, i > 0 ? 1 : -1, 0.28);
		else rosette(b, look.metalLit, look.lining, at, 2.1, 6);
	}
	band(b, -33.6, 5.3, 4.9, 0.9, look.metalLit);
	band(b, -35, 4.9, 4.5, 0.8, look.metal);
	return b;
}

// ---------------------------------------------------------------- legs

/** Azimuths of a thigh skirt. It is open around +X, the way the knee travels. */
const OPEN = -4.43,
	CLOSE = 0.65;
const HALF = (CLOSE - OPEN) / 2;
/** The u coordinate of an azimuth; 0 is the camera side. */
const at = (a: number) => (a - OPEN) / HALF - 1;

interface Cut {
	/** Hem at the leading edge and at the rear. */
	front: number;
	rear: number;
	/** Distance outside the innermost layer. */
	out: number;
}
const TOP = 3,
	FOLDS = 6;
/** The profile depends only on the drop below the hip, and every layer shares
 * its folds, so stacked skirts keep an even gap and never cross. The tops are
 * drawn in close to the leg to sit inside the overskirt. */
function skirt({ front, rear, out }: Cut): Skin {
	return drape((u, v) => {
		const a = OPEN + (u + 1) * HALF,
			y = mix(TOP, mix(front, rear, ease((1 - u) / 0.8)), v),
			d = (TOP - y) / 50,
			r = 8 + out + 14 * d ** 1.08 + 3.2 * d * d * pleat(a, FOLDS);
		return [
			r * Math.sin(a) - 6 * d * d,
			y + 1.2 * d * d * pleat(a + 0.25, FOLDS),
			r * 0.96 * Math.cos(a)
		];
	});
}
const swing = (u: number, v: number) =>
	0.82 + 0.14 * v + 0.34 * v * pleat(OPEN + (u + 1) * HALF, FOLDS);

export function thigh(id: QueenId): Sculpt {
	const look = looks[id],
		b = new Atelier(),
		water = id === 'anahita';
	const leg: Station[] = water
		? [
				[-52, 2.5, 2.6, 0, 0.55],
				// Full river trousers, blousing over the top of the greave.
				[-48.6, 6, 6.2, 0, 0.75],
				[-44.5, 7.9, 8.1, 0, 0.88],
				[-40, 9.4, 8.9, 0, 1.05],
				[-34, 10.4, 10.1, 0, 1.03],
				[-25, 10.4, 10.4],
				[-13, 9.7, 9.8],
				[-3, 8.5, 8.5, 0, 0.9],
				[4, 6, 6, 0, 0.75],
				[8, 2.4, 2.4, 0, 0.7]
			]
		: [
				[-52, 2.4, 2.5, 0, 0.6],
				[-48.6, 4.9, 5.1, 0, 0.85],
				[-43, 6.4, 6.8, 0, 1.06],
				[-35, 7.3, 7.7],
				[-24, 8.8, 9.1],
				[-13, 9.2, 9.4],
				[-3, 8.4, 8.4, 0, 0.9],
				[4, 6, 6, 0, 0.75],
				[8, 2.4, 2.4, 0, 0.7]
			];
	breeches(b, look.hose, leg, water ? 0.5 : 0.3, water ? 0.6 : 0.3);
	if (water) {
		const under = skirt({ front: -41, rear: -48.5, out: 0 }),
			robe = skirt({ front: -34, rear: -45, out: 1 }),
			// Cut steeply, so the upper tier sweeps from the belt to the back of the knee.
			fold = skirt({ front: -12, rear: -33, out: 2 });
		sheet(b, under, 18, steps(7), 0.35, weave(look.lining, look.liningDeep, swing));
		sheet(b, robe, 18, steps(7), 0.4, weave(look.robe, look.robeDeep, swing));
		sheet(b, fold, 18, steps(5), 0.4, weave(look.robeLit, look.robeDeep, swing));
		for (const layer of [under, robe, fold]) {
			hem(b, look.trim, layer, 1, 0.52, 0, 36);
			edge(b, look.trimLit, layer, 1, 0.55, 0, 7);
		}
		// Teal facing down the leading edge, worked with lotus.
		const facing: Skin = (u, v, lift) =>
			robe(mix(0.69, 0.985, (u + 1) / 2), mix(0.3, 0.98, v), 0.75 + lift);
		sheet(
			b,
			facing,
			4,
			steps(6),
			0.25,
			weave(look.lining, look.lining, (_, v) => 0.95 + 0.15 * v)
		);
		edge(b, look.trimLit, facing, -1, 0.42);
		// A lotus stem climbs the facing towards the belt.
		sew(
			b,
			look.trim,
			facing,
			[
				[0, 0.06, 0.12],
				[0.3, 0.22, 0.3],
				[-0.3, 0.42, 0.3],
				[0, 0.6, 0.14]
			],
			0.3,
			4,
			3
		);
		for (let i = 0; i < 4; i++) {
			const s = i % 2 ? -1 : 1;
			leaf(
				b,
				look.trimLit,
				patch(facing, s * 0.12, 0.54 - i * 0.12, 6.5, -26, 0.3),
				[0, 0],
				[s * 2.7, 2.6],
				0.5,
				-s * 0.2
			);
		}
		lotus(b, look, patch(robe, at(0.2), 0.8, 44, -38, 1.1), 2.5);
		lotus(b, look, patch(robe, at(-0.75), 0.84, 46, -46, 0.6), 3.2);
		lotus(b, look, patch(robe, at(-1.75), 0.84, 47, -48, 0.6), 3.4);
		scroll(b, look.trim, patch(robe, at(-0.3), 0.8, 45, -42, 0.6), 2.1, 1, 0.3);
		scroll(b, look.trim, patch(robe, at(-1.25), 0.84, 46, -48, 0.6), 2.3, -1, 0.3);
		scroll(b, look.trim, patch(fold, at(-0.1), 0.68, 38, -26, 0.6), 2, 1, 0.28);
		scroll(b, look.trim, patch(fold, at(-0.95), 0.7, 40, -33, 0.6), 2.4, -1, 0.28);
	} else {
		const under = skirt({ front: -42, rear: -48.5, out: 0 }),
			robe = skirt({ front: -38, rear: -46, out: 1.2 });
		sheet(b, under, 18, steps(7), 0.35, weave(look.lining, look.liningDeep, swing));
		sheet(b, robe, 18, steps(8), 0.45, weave(look.robe, look.lining, swing));
		// A narrow cord only: the broad border belongs to the hem at the ankle, and
		// the velvet should read as one length from belt to floor.
		hem(b, look.robeDeep, under, 1, 0.4, 0, 36);
		hem(b, look.trim, robe, 1, 0.32, 0, 36);
		const facing: Skin = (u, v, lift) =>
			robe(mix(0.88, 0.98, (u + 1) / 2), mix(0.12, 0.98, v), 0.5 + lift);
		sheet(
			b,
			facing,
			1,
			steps(6),
			0.2,
			weave(look.trim, look.trim, () => 0.95)
		);
		edge(b, look.trimLit, robe, 1, 0.52);
		edge(b, look.trimLit, facing, -1, 0.28);
		cypress(b, look, patch(robe, at(-0.25), 0.8, 45, -44, 0.65), 22, 7);
		cypress(b, look, patch(robe, at(-1.3), 0.8, 47, -49, 0.65), 24, 7);
		for (const a of [-0.78, -1.86]) {
			scroll(b, look.trim, patch(robe, at(a), 0.76, 44, -48, 0.65), 2, a < -1 ? -1 : 1, 0.3);
			leaf(b, look.trimLit, patch(robe, at(a), 0.7, 44, -48, 0.65), [0, 0], [0.6, 8], 0.5, 0.1);
		}
	}
	return b;
}

/** Lower tiers of the gown, open over the front of the boot. They start inside
 * the thigh skirts and slide up beneath them as the knee bends. */
const TRAIL = 1.35;
const bearing = (u: number) => -1.9 + u * TRAIL;
function flounce(drop: number, out: number): Skin {
	return drape((u, v) => {
		const a = bearing(u),
			y = mix(4, drop * (1 - 0.18 * u * u), v),
			d = (4 - y) / 37,
			r = 8.8 + out + 14.5 * d ** 1.1 + 3.2 * d * d * pleat(a, FOLDS);
		return [
			r * Math.sin(a) - 3 * d * d,
			y + 1.2 * d * d * pleat(a + 0.25, FOLDS),
			r * 0.95 * Math.cos(a)
		];
	});
}
function gown(b: Atelier, look: Look, water: boolean) {
	const light = (u: number, v: number) => 0.8 + 0.16 * v + 0.34 * v * pleat(bearing(u), FOLDS);
	const under = flounce(-38, 0),
		over = flounce(water ? -29 : -30, 1.2);
	sheet(b, under, 13, steps(6), 0.35, weave(look.lining, look.liningDeep, light));
	sheet(b, over, 13, steps(6), 0.4, weave(look.robe, water ? look.robeDeep : look.lining, light));
	hem(b, look.trimLit, under, 1, 0.5, 0, 26);
	hem(b, look.trimLit, over, 1, 0.6, 0, 26);
	hem(b, look.trim, over, water ? 0.88 : 0.81, 0.34, 0.6, 26);
	if (!water) {
		// The broad couched border of the gown, turning up its leading edge.
		const border: Skin = (u, v, lift) => over(u, mix(0.82, 0.97, v), 0.45 + lift);
		sheet(b, border, 13, [0, 0.5, 1], 0.2, weave(look.trim, look.trim, light));
		for (let i = 0; i < 12; i++)
			leaf(
				b,
				i % 2 ? look.trimLit : look.lining,
				patch(over, -0.92 + i * 0.167, 0.895, 30, -34, 0.75),
				[-1.7, i % 2 ? -1.2 : 1.2],
				[1.7, i % 2 ? 1.2 : -1.2],
				0.5,
				0.15
			);
		const facing: Skin = (u, v, lift) =>
			over(mix(0.87, 0.97, (u + 1) / 2), mix(0.05, 0.83, v), 0.45 + lift);
		sheet(b, facing, 1, steps(6), 0.2, weave(look.trim, look.trim, light));
	}
	for (const s of sides) {
		edge(b, look.trimLit, under, s, 0.45, 0, 5);
		edge(b, look.trimLit, over, s, 0.5, 0, 4);
	}
	// Florals along the brocade, blossoms or cypresses on the robe above.
	for (const u of [-0.5, -0.08, 0.34, 0.76])
		rosette(b, look.trim, look.trimLit, patch(under, u, 0.9, 31, -42, 0.55), 1.9, 5);
	for (const u of [0.12, 0.62]) {
		const place = patch(over, u, water ? 0.7 : 0.72, 28, -34, 0.6);
		if (water) lotus(b, look, place, 2.9);
		else cypress(b, look, place, 14, 6);
	}
	scroll(b, look.trim, patch(over, 0.37, 0.7, 28, -34, 0.6), 1.9, 1, 0.28);
}

export function shin(id: QueenId): Sculpt {
	const look = looks[id],
		b = new Atelier(),
		water = id === 'anahita';
	b.fit = slim(0.86);
	gown(b, look, water);
	const shaft: Station[] = [
		[-51, 3.6, 3.8, 0, 0.6],
		[-49, 4.7, 4.9, 0, 0.65],
		[-44, 4.9, 5.2, 0, 0.9],
		[-36, 5.6, 6],
		[-27, 7.1, 7.6, -0.4, 1.06],
		[-18, 8, 8.5, -0.6, 1.06],
		[-9, 7.6, 8, -0.3],
		[-2, 7.3, 7.6, 0, 0.85],
		[3, 5.8, 6, 0, 0.7],
		[6, 2, 2, 0, 0.65]
	];
	form(b, look.boot, shaft, 18);
	if (water) {
		const plate: Station[] = [
			[-42, 5.5, 5.9, 0, 0.75],
			[-36, 6.2, 6.7],
			[-27, 7.7, 8.3, -0.4],
			[-18, 8.6, 9.2, -0.6, 1.08],
			[-8, 8.5, 9.1, -0.3, 1.1],
			[-5, 8.9, 9.5, -0.3, 1.1]
		];
		form(b, look.metal, plate, 20);
		const greave = shell(plate);
		band(b, -41.6, 5.9, 6.3, 1.4, look.metalLit);
		band(b, -5.2, 9.1, 9.7, 1.4, look.metalLit, -0.3);
		band(b, -10, 8.8, 9.4, 0.7, look.metalLit, -0.4);
		// A keeled front and currents curling away on either side.
		sew(
			b,
			look.metalLit,
			greave,
			[
				[0, -40, 0.2],
				[0, -26, 0.75],
				[0, -11, 0.3]
			],
			0.2,
			6,
			2
		);
		for (const s of sides) {
			sew(
				b,
				look.metalLit,
				greave,
				[
					[s * 0.2, -38, 0.12],
					[s * 0.72, -29, 0.36],
					[s * 0.42, -20, 0.36],
					[s * 0.95, -12, 0.12]
				],
				0.1,
				4,
				3
			);
			scroll(b, look.metalLit, patch(greave, s * 0.42, -15.6, 9, 1, 0.1), 2.2, s, 0.3);
			scroll(b, look.metalLit, patch(greave, s * 0.4, -25.6, 8, 1, 0.1), 1.9, -s, 0.28, 2);
			scroll(b, look.metalLit, patch(greave, s * 1.25, -22, 8.6, 1, 0.1), 2.3, s, 0.3);
		}
		// Winged poleyn over the knee.
		b.oval(look.metal, [0, 0.4, 3.4], 7.6, 6.2, 6.4, 0, 14);
		for (let i = -2; i <= 2; i++)
			b.sweep(
				i % 2 ? look.metal : look.metalLit,
				[
					[i * 1.1, -4.2, 8.6, 0.5],
					[i * 2.1, 0.6, 9.5 - i * i * 0.32, 0.95],
					[i * 2.9, 6.4 - Math.abs(i) * 0.7, 6.4 - i * i * 0.4, 0.06]
				],
				5
			);
		stone(b, look, [0, -2.2, 9.3], 1.5, 1.2);
		return b;
	}
	const boot = shell(shaft);
	// Tooled leather: a gold cypress stem with paired tendrils.
	band(b, -2.4, 7.8, 8.1, 1.3, look.trim);
	band(b, -6.6, 7.9, 8.3, 0.6, look.trimLit, -0.2);
	for (const a of [-1.2, 0, 1.2]) {
		cypress(b, look, patch(boot, a, -25, 7.6, 1, 0.1), 15, 6);
		sew(
			b,
			look.trim,
			boot,
			[
				[a, -40, 0.06],
				[a + 0.12, -33, 0.22],
				[a, -27, 0.2]
			],
			0.05,
			4,
			2
		);
	}
	for (let i = 0; i < 3; i++) {
		const y = -36.5 - i * 3.2;
		sew(
			b,
			i % 2 ? '#6a4130' : look.sole,
			boot,
			[
				[-1.6 + i * 0.3, y, 0.06],
				[-0.2, y - 1.5, 0.5],
				[1.3, y + 0.5, 0.06]
			],
			0,
			4,
			3
		);
	}
	band(b, -43.6, 5.4, 5.7, 1.1, look.trim);
	return b;
}

/** Heeled riding boot. Soles rest flat at y = -9, toes point to +Z. */
export function foot(id: QueenId): Sculpt {
	const look = looks[id],
		b = new Atelier(),
		water = id === 'anahita';
	b.fit = slim(0.86, 1, 0.97);
	const leather = water ? look.metal : look.boot;
	/** z, half width, top, underside. */
	const last: Knot[] = [
		[-8.6, 1.6, 3.4, -5.2],
		[-7.4, 4.1, 7.4, -7],
		[-3, 4.9, 10, -6.6],
		[2, 5, 10, -5.9],
		[6, 5, 7, -5.8],
		[10, 5.4, 3.4, -6.8],
		[14, 5.9, 0.6, -8],
		[18, 5.5, -1.7, -8.2],
		[21.6, 4, -3.6, -8.2],
		[24.2, 1.3, -5.4, -7.7]
	];
	/** Section across the shoe, a = 0 on top of the instep. */
	const across3 = ([z, w, top, low]: Knot, a: number, lift: number): V3 => {
		const s = Math.sin(a),
			c = Math.cos(a);
		return [
			-(w + lift) * Math.sign(s) * Math.abs(s) ** 0.8,
			(top + low) / 2 + ((top - low) / 2 + lift) * Math.sign(c) * Math.abs(c) ** 0.8,
			z
		];
	};
	b.strip(leather, last.length, 16, (row, a, p) => {
		p.set(...across3(last[row], a, 0));
		return 0.84 + 0.2 * Math.cos(a);
	});
	const upper: Skin = (a, z, lift) => {
		let i = 1;
		while (i < last.length - 1 && last[i][0] < z) i++;
		const p = last[i - 1],
			q = last[i],
			t = clamp((z - p[0]) / (q[0] - p[0]));
		return across3([z, mix(p[1], q[1], t), mix(p[2], q[2], t), mix(p[3], q[3], t)], a, lift);
	};
	b.oval(leather, [0, 3.4, -1], 5.4, 6, 5.8, 0, 12);
	// Forefoot sole, waisted shank and a stacked heel.
	b.loft(
		look.sole,
		[
			[-9, 5.4, 8.6, 0, 15, 0.75],
			[-8.2, 5.9, 9.2, 0, 15],
			[-7.5, 5.7, 9, 0, 15, 1.2]
		],
		16
	);
	b.sweep(
		look.sole,
		[
			[0, -6.8, -2, 2.4],
			[0, -6.9, 4, 1.9],
			[0, -8, 9, 1]
		],
		6
	);
	b.loft(
		look.sole,
		[
			[-9, 3.2, 3.3, 0, -4.4, 0.75],
			[-7.4, 3.2, 3.3, 0, -4.5],
			[-5, 4.4, 4.3, 0, -4, 1.15]
		],
		12
	);
	const arc = (ink: string, z: number, r: number, sweep: number, lift: number) =>
		sew(
			b,
			ink,
			upper,
			[
				[-1.45, z - sweep, r * 0.4],
				[-0.75, z - sweep * 0.3, r],
				[0, z, r],
				[0.75, z - sweep * 0.3, r],
				[1.45, z - sweep, r * 0.4]
			],
			lift,
			5,
			2
		);
	if (water) {
		// Articulated sabaton.
		for (let i = 0; i < 4; i++) {
			arc(look.metalDeep, 7 + i * 3.6, 0.4, 1.6, 0.05);
			arc(look.metalLit, 7.8 + i * 3.6, 0.5, 1.6, 0.1);
		}
		sew(
			b,
			look.metalLit,
			upper,
			[
				[0, 4, 0.2],
				[0, 12, 0.5],
				[0, 23, 0.12]
			],
			0.1,
			5,
			3
		);
	} else {
		arc(look.trim, 17, 0.32, 3.2, 0.05);
		arc(look.sole, 9, 0.42, 1.2, 0);
		arc('#6a4130', 10.6, 0.4, 1.2, 0.05);
		for (const s of sides)
			scroll(b, look.trim, (x, z) => upper(s * 0.75 + x / 5, 12.6 + z, 0.1), 1.6, s, 0.24);
		rosette(b, look.trim, look.trimLit, (x, z) => upper(x / 5, 13.4 + z, 0.1), 1.6, 6);
	}
	band(b, 7.2, 5.7, 6.2, 1.2, water ? look.metalLit : look.trim, -0.8);
	for (const s of sides) stone(b, look, [s * 5, 2.4, 0.6], 1.3);
	return b;
}
