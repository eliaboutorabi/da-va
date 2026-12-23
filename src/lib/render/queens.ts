import { Color, Vector3, type MeshPhongMaterial } from 'three';
import { Sculpt, band, sides, type V3 } from './sculpt';
import { Bust, Relief, across, flesh, on } from './heads';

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

const TAU = Math.PI * 2;
const SKIN = '#d7895d';
const PEARL = '#e6ddcb';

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
		robe: '#c4b08c',
		robeLit: '#ddcba8',
		robeDeep: '#8a7555',
		lining: '#1b5a60',
		liningDeep: '#0e353d',
		trim: '#a9823f',
		trimLit: '#dcbd7e',
		metal: '#7c8593',
		metalLit: '#bcc5cf',
		metalDeep: '#383f4d',
		veil: '#328681',
		veilLit: '#86c7bb',
		hose: '#988977',
		hoseDeep: '#65584b',
		boot: '#555d6b',
		sole: '#2c2a33',
		gem: '#2f8f93',
		tones: ['#17131c', '#211c29', '#2d2836'],
		tips: '#1f6f6e'
	},
	sudabeh: {
		robe: '#1b3a2a',
		robeLit: '#2b5540',
		robeDeep: '#0d2118',
		lining: '#671722',
		liningDeep: '#380b14',
		trim: '#a97729',
		trimLit: '#deb35c',
		metal: '#a07029',
		metalLit: '#e0b768',
		metalDeep: '#4c2e13',
		veil: '#8f1f33',
		veilLit: '#c75366',
		hose: '#2b2326',
		hoseDeep: '#171115',
		boot: '#49291d',
		sole: '#1d1113',
		gem: '#1c7d5a',
		tones: ['#1b1113', '#28191a', '#372322'],
		tips: '#4b2d25'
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

/** A sculpt which can also carry a colour per vertex, for dyed cloth and hair. */
class Atelier extends Bust {
	private total: number;
	private dyes: { start: number; tints: number[] }[] = [];
	constructor(...reliefs: Relief[]) {
		super(...reliefs);
		// Reliefs are lofted by Bust and own the leading vertices, caps included.
		this.total = 0;
		for (const r of reliefs) this.total += (r.rows + 2) * r.n;
	}
	override strip(
		ink: string,
		count: number,
		n: number,
		sample: (row: number, a: number, p: Vector3) => number,
		capped = true
	) {
		this.total += (count + (capped ? 2 : 0)) * n;
		return super.strip(ink, count, n, sample, capped);
	}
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
		const { color } = mesh.geometry.attributes;
		for (const { start, tints } of this.dyes)
			for (let i = 0; i < tints.length; i += 3)
				color.setXYZ(start + i / 3, tints[i], tints[i + 1], tints[i + 2]);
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
			reach = h * 0.21 * Math.sin(Math.PI * (0.2 + 0.72 * t));
		for (const s of sides)
			leaf(
				b,
				i % 2 ? look.trimLit : look.trim,
				at,
				[0, y],
				[s * reach, y + h * 0.17],
				h * 0.034,
				-s * 0.16
			);
	}
	leaf(b, look.trimLit, at, [0, h * 0.78], [0, h * 1.04], h * 0.036);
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

function pigment(look: Look, i: number, from = 0.45, to = 1): Pigment {
	const root = new Color(look.tones[i % look.tones.length]),
		tip = new Color(look.tips);
	return (t, c) => {
		// A soft sheen on the bend of each lock keeps dark hair legible.
		const sheen = 1 + 0.55 * Math.exp(-(((t - 0.3) / 0.13) ** 2));
		c.copy(root)
			.lerp(tip, ease((t - from) / (1 - from)) * to)
			.multiplyScalar(sheen);
	};
}

// ---------------------------------------------------------------- head

/** Anahita is long-faced and straight-browed; Sudabeh has a narrow jaw under
 * high, full cheekbones and a softer nose. */
function visage(id: QueenId) {
	const water = id === 'anahita';
	const { deep, shadow, flush, light } = flesh(SKIN);
	const jaw = water ? 1.03 : 0.96,
		cheek = water ? 1.05 : 1.5,
		nose = water ? 1.08 : 0.94;
	return new Relief(
		SKIN,
		[
			[-16.4, 2.3, 2.5, 7.8, 0.5],
			[-15.2, 4.2 * jaw, 4.3, 7, 0.78],
			[-12.8, 6.6 * jaw, 7.2, 4.9, 0.97],
			[-9.6, 8.7 * jaw, 9.6, 2.7],
			[-6, 10 * jaw, 11.2, 1.2],
			[-2, 10.9, 12.1, 0.4],
			[2, 11.2, 12.4, 0],
			[6, 11.3, 12.4, -0.2],
			[11, 10.3, 11.5, -0.8],
			[14.5, 7, 8, -1],
			[16, 1, 1, -1]
		],
		[
			// Orbital rim, a shallow glabella and the socket beneath.
			[4.9, 4.5, 3.8, 1.3, water ? 1 : 0.8],
			[0, 4, 1.6, 1.6, 0.45],
			[4.7, 1.2, 2.9, 1.9, -1.75],
			// Cheekbone over a mature hollow, angle of the jaw.
			[7.7, -1.9, 2.7, 1.6, cheek, 0.6],
			[7.5, -6.8, 2.5, 2.7, water ? -1.25 : -1.05, -0.5],
			[8.7, -10, 2, 2, 0.25, 0.55 * jaw],
			// Bridge, tip, wings and the base of the nose.
			[0, 0.4, 1.05, 2.9, 2.15 * nose],
			[0, -3.7, 1.15, 1.3, 2.75 * nose],
			[1.55, -4.45, 0.72, 0.8, 1.05],
			[0, -5.9, 2, 0.65, -0.75],
			// Philtrum, muzzle, the notch under the lip and the chin.
			[0, -6.9, 0.45, 0.8, -0.28],
			[0, -8.5, 3.1, 1.8, water ? 1 : 1.2],
			[0, -10.95, 2.5, 0.65, -0.65],
			[0, -13.5, 2.3, 1.6, 1.25]
		],
		[
			[4.8, 1.7, 2.9, 1.4, deep, water ? 0.42 : 0.6],
			[5.4, 2.9, 2.5, 0.9, water ? '#6d4a45' : '#5b2a20', water ? 0.4 : 0.6],
			[7.7, -6.1, 2.2, 2.3, shadow, 0.42],
			[10.6, 5, 1.6, 4, shadow, 0.45],
			[2, -0.4, 0.75, 2.3, shadow, 0.32],
			[7.3, -1.8, 2.3, 0.9, light, 0.5],
			[0, -0.8, 0.55, 3.2, light, 0.5],
			[0, 7, 5, 1.7, light, 0.28],
			[0, -13.4, 1.6, 0.9, light, 0.3],
			[6.8, -3.7, 2.1, 1.4, flush, water ? 0.2 : 0.36],
			[1.7, -4.2, 0.7, 0.8, flush, 0.3],
			[3.4, -5.9, 0.6, 1.5, shadow, 0.24],
			[0, -5.95, 1.7, 0.45, shadow, 0.55],
			[0, -10.9, 2, 0.45, shadow, 0.5],
			[0, -15.8, 6, 1.1, shadow, 0.6]
		],
		42,
		58
	);
}

/** Small almond eyes: the lids overlap the iris so the gaze stays level. */
function gaze(b: Sculpt, f: Relief, id: QueenId) {
	const water = id === 'anahita';
	const { lid, shadow } = flesh(SKIN);
	const cant = water ? 0 : 0.22;
	const kohl = '#1a1013',
		powder = water ? lid : '#7a4632';
	for (const s of sides) {
		b.sweep(
			'#d9cbb8',
			on(f, s, 0.15, [
				[2.45, 0.85, 0.08],
				[3.4, 1.02, 0.6],
				[4.6, 1.16, 0.8],
				[5.9, 1.26 + cant * 0.5, 0.62],
				[6.95, 1.4 + cant, 0.08]
			]),
			10
		);
		const x = s * 4.6;
		b.oval(water ? '#3f5a58' : '#4a2a16', f.at(x, 1.16, 0.5), 0.8, 0.8, 0.45, 0, 10);
		b.oval(water ? '#7d9c92' : '#83501f', f.at(x, 1.02, 0.56), 0.56, 0.54, 0.43, 0, 8);
		b.oval('#0d090c', f.at(x, 1.16, 0.76), 0.34, 0.36, 0.28, 0, 6);
		b.oval('#f4ece0', f.at(x - 0.24, 1.46, 0.93), 0.13, 0.13, 0.13, 0, 5);
		// Upper lid, its lash line, the crease above and a thin lower lid.
		b.sweep(
			powder,
			on(f, s, 0.5, [
				[2.25, 0.95, 0.12],
				[3.35, 1.86, 0.34],
				[4.6, 2.2, 0.42],
				[5.9, 2.12 + cant * 0.6, 0.36],
				[7.25, 1.5 + cant, 0.08]
			]),
			7
		);
		b.sweep(
			kohl,
			on(f, s, 0.82, [
				[2.3, 0.88, 0.06],
				[3.35, 1.62, 0.15],
				[4.6, 1.87, 0.19],
				[5.9, 1.79 + cant * 0.6, 0.2],
				[water ? 7.5 : 8.3, 1.62 + cant * 3, 0.04]
			]),
			5
		);
		b.sweep(
			shadow,
			on(f, s, -0.02, [
				[2.5, 2.05, 0.05],
				[4.5, 3.02, 0.17],
				[6.3, 2.95 + cant, 0.15],
				[7.8, 2.2 + cant, 0.04]
			]),
			5
		);
		b.sweep(
			lid,
			on(f, s, 0.42, [
				[2.35, 0.72, 0.07],
				[3.5, 0.32, 0.2],
				[4.7, 0.22, 0.22],
				[5.9, 0.5 + cant * 0.5, 0.2],
				[7.1, 1.28 + cant, 0.05]
			]),
			6
		);
		if (!water)
			b.sweep(
				kohl,
				on(f, s, 0.62, [
					[3.3, 0.46, 0.04],
					[4.9, 0.4, 0.09],
					[7.1, 1.45, 0.04]
				]),
				4
			);

		// Anahita's brow runs low and level; Sudabeh's climbs to an arch.
		const brow: V3[] = water
			? [
					[1.75, 3.45, 0.24],
					[3.4, 4.05, 0.5],
					[5.6, 4.75, 0.48],
					[7.6, 4.95, 0.3],
					[9.2, 4.35, 0.04]
				]
			: [
					[2, 3.75, 0.18],
					[3.6, 4.6, 0.4],
					[5.9, 5.75, 0.42],
					[7.6, 5.75, 0.24],
					[9.3, 4.7, 0.04]
				];
		b.sweep('#1f1416', on(f, s, -0.02, brow), 6);
		for (let i = 0; i < 4; i++) {
			const [x0, y0] = brow[i],
				[x1, y1] = brow[i + 1];
			b.sweep(
				'#35241f',
				on(f, s, 0.3, [
					[x0, y0 - 0.18, 0.05],
					[mix(x0, x1, 0.5), mix(y0, y1, 0.5) + 0.1, 0.2],
					[mix(x0, x1, 0.95), y1 + 0.34, 0.03]
				]),
				4
			);
		}
	}
}

function lips(b: Sculpt, f: Relief, id: QueenId) {
	const water = id === 'anahita';
	const full = water ? 0.9 : 1.14,
		upper = water ? '#8d4138' : '#7a1f29',
		lower = water ? '#a9574a' : '#9a3038';
	b.sweep(
		upper,
		across(f, 0.02, [
			[0, -8.02, 0.34 * full],
			[0.8, -7.84, 0.46 * full],
			[1.9, -8.12, 0.36 * full],
			[3.2, -8.74, 0.05]
		]),
		7
	);
	b.sweep(
		lower,
		across(f, 0.02, [
			[0, -9.28, 0.62 * full],
			[1.1, -9.24, 0.56 * full],
			[2.8, -8.92, 0.06]
		]),
		7
	);
	// The parting falls at Anahita's corners; Sudabeh lifts one of hers.
	const corner = water ? -8.98 : -8.8;
	b.sweep(
		'#3a1216',
		on(f, 1, 0.36, [
			[-3.45, corner, 0.04],
			[-1.7, -8.58, 0.13],
			[0, -8.68, 0.15],
			[1.7, -8.56, 0.13],
			[3.55, water ? corner : -8.38, 0.04]
		]),
		5
	);
	b.sweep(
		water ? '#c0786a' : '#bf5c5c',
		across(f, 0.5 * full, [
			[0, -9.18, 0.17],
			[1.1, -9.12, 0.03]
		]),
		4
	);
}

function features(b: Sculpt, f: Relief, id: QueenId) {
	const { deep, shadow, lid } = flesh(SKIN);
	gaze(b, f, id);
	lips(b, f, id);
	for (const s of sides) {
		b.oval(deep, f.at(s * 0.88, -5.02, -0.08), 0.42, 0.24, 0.42, s * 0.3, 6);
		// Alar crease and the first trace of a fold beside the mouth.
		b.sweep(
			shadow,
			on(f, s, -0.07, [
				[2.2, -3.7, 0.04],
				[2.5, -4.5, 0.14],
				[2.1, -5.2, 0.04]
			]),
			4
		);
		b.sweep(
			lid,
			on(f, s, -0.1, [
				[2.8, -5, 0.04],
				[3.8, -6.4, 0.15],
				[4.3, -7.8, 0.03]
			]),
			4
		);
		b.oval(SKIN, [s * 11.6, -1, -0.9], 0.95, 3, 1.9, -s * 0.1, 8);
		b.oval(shadow, [s * 12.2, -0.7, -0.6], 0.5, 1.6, 1, 0, 6);
		b.oval(SKIN, [s * 11.7, -4, -0.1], 0.75, 0.9, 0.8, 0, 6);
	}
	if (id === 'sudabeh') b.oval('#3a1a18', f.at(-4.5, -7.1, 0), 0.2, 0.2, 0.14, 0, 5);
}

/** Hair that stays with the skull. The loose length belongs to hair(). */
function coiffure(b: Atelier, look: Look, id: QueenId) {
	const water = id === 'anahita';
	b.oval(look.tones[0], [0, 2.8, -2.2], 12.2, 13.8, 11.8, 0, 14);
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
			[s * 9.4, 9.2, 6.8, 2.1],
			[s * 11.9, 3.4, 4.1, 1.8],
			[s * 12.7, -3, 1.4, 1.7],
			[s * 12.6, -9.5, -1.6, 1.5],
			[s * 12.2, -16, -6, 0.1]
		];
		lock(
			b,
			steps(11).map((t) => bend(fringe, t)),
			[s * 0.4, 0.8, 0.6],
			pigment(look, 1, 0.85, 0.4)
		);
		for (let i = 0; i < 6; i++) {
			const q = 0.92 + i * 0.36,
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
		// Loose tendril: a slack wave for the river, a tight curl for the court.
		const curl: Knot[] = steps(water ? 9 : 13).map((t) => {
			const q = t * (water ? 6 : 13);
			return [
				s * (11.7 + 0.9 * Math.sin(q) + t * 1.2),
				6.5 - t * (water ? 23 : 19),
				6 - t * 1.2 + 0.9 * Math.cos(q),
				0.72 * (1 - t ** 4) + 0.04
			];
		});
		lock(b, curl, [s, 0, 0.4], pigment(look, 2, 0.5, water ? 0.9 : 0.5), 6, 0.8);
	}
}

/** Bearing, height above the brow line, distance out from the hair. */
const circlet: Skin = (a, h, out) => {
	const c = Math.cos(a);
	return [
		(14.5 + out) * Math.sin(a),
		8.6 + h + (1 - c) * 1.3,
		-1 + ((c > 0 ? 12.9 : 15) + out) * c
	];
};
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
	for (let i = -5; i <= 5; i++) {
		const a = i * 0.34,
			k = 1 - 0.07 * Math.abs(i),
			at = patch(circlet, a, 3, 14.5, 1, 0.1);
		if (i) {
			// Lotus merlons diminish towards the ears.
			leaf(b, look.metalLit, at, [0, -0.4], [0, 5.6 * k], 0.8 * k);
			for (const s of sides)
				leaf(b, look.metal, at, [s * 0.4, -0.2], [s * 1.9, 3.4 * k], 0.6 * k, -s * 0.22);
			pearl(b, circlet(a, 3 + 6.1 * k, 0.1), 0.62 * k);
		}
		if (i % 2) stone(b, look, circlet(a, 1.5, 0.3), 0.95);
		else if (i) pearl(b, circlet(a, 1.5, 0.45), 0.72);
	}
	const star: Place = (x, y) => [x, 19.6 + y, 11.9];
	for (let i = 0; i < 8; i++) {
		const q = (i * TAU) / 8,
			l = i % 2 ? 2.9 : i % 4 ? 4 : 6;
		b.sweep(
			i % 2 ? look.trimLit : '#e9e6dc',
			[knot(star(0, 0), 0.85), knot(star(Math.sin(q) * l, Math.cos(q) * l), 0.04)],
			4
		);
	}
	for (const s of sides)
		b.sweep(
			look.metalLit,
			[
				[s * 2.6, 10.9, 11.7, 0.5],
				[s * 1.9, 14, 12, 0.6],
				[0, 16.6, 11.9, 0.35]
			],
			5
		);
	stone(b, look, [0, 11.6, 12.2], 2.1, 1.25, PEARL);
	// Strings of pearls swing round the back of the hair.
	for (let i = 0; i <= 14; i++) {
		const t = i / 14,
			a = mix(1.75, TAU - 1.75, t);
		pearl(b, circlet(a, 0.6 - 4.6 * Math.sin(t * Math.PI), 1), 0.7, 5);
	}
	for (const s of sides) {
		b.sweep(
			look.metalLit,
			[
				[s * 12, -4.6, 0.2, 0.18],
				[s * 12.1, -6.6, 0.3, 0.18]
			],
			4
		);
		stone(b, look, [s * 12.1, -5.6, 0.5], 0.8);
		pearl(b, [s * 12.1, -7.6, 0.3], 1.05, 8);
	}
}

/** Low gold fillet of linked arches with an emerald drop. */
function coronet(b: Atelier, look: Look, f: Relief) {
	fillet(b, look, 0.3, 2.8, look.lining);
	for (let i = -8; i <= 8; i++) {
		const a = i * 0.24,
			at = patch(circlet, a, 2.7, 14.5, 1, 0.1),
			k = 1 + 0.9 * Math.exp(-((i / 2) ** 2));
		for (const s of sides) leaf(b, look.metal, at, [s * 1.6, -0.2], [0, 1.9 * k], 0.42, s * 0.22);
		b.oval(look.metalLit, circlet(a, 2.7 + 2 * k, 0.1), 0.42, 0.5, 0.42, 0, 5);
		if (i % 2) b.oval(look.metalLit, circlet(a, 1.55, 0.35), 0.62, 0.72, 0.5, 0, 5);
		else if (i) stone(b, look, circlet(a, 1.55, 0.2), 0.85);
	}
	stone(b, look, [0, 10.6, 12.1], 1.75, 1.2);
	b.sweep(
		look.metalLit,
		on(f, 1, 0.25, [
			[0, 8.7, 0.2],
			[0, 7.6, 0.2]
		]),
		4
	);
	stone(b, look, f.at(0, 6.6, 0.15), 0.85, 1.4);
	for (const s of sides) {
		b.sweep(
			look.metalLit,
			[
				[s * 12, -4.4, 0.2, 0.2],
				[s * 12.2, -6.4, 0.3, 0.2]
			],
			4
		);
		b.oval(look.metal, [s * 12.2, -7.8, 0.3], 0.7, 2, 1.7, 0, 8);
		b.oval(look.gem, [s * 12.6, -7.8, 0.4], 0.5, 1.2, 1, 0, 6);
		for (let i = -1; i <= 1; i++)
			b.oval(look.metalLit, [s * 12.2, -10.6 + Math.abs(i) * 0.5, 0.3 + i], 0.3, 0.75, 0.3, 0, 5);
	}
}

export function head(id: QueenId): Sculpt {
	const look = looks[id],
		f = visage(id),
		b = new Atelier(f);
	features(b, f, id);
	coiffure(b, look, id);
	if (id === 'anahita') diadem(b, look);
	else coronet(b, look, f);
	return b;
}

/** The loose length, rooted inside the coiffure so it may swing about the head. */
export function hair(id: QueenId): Sculpt {
	const look = looks[id],
		b = new Atelier(),
		water = id === 'anahita';
	const length = water ? 74 : 55,
		turns = water ? 11 : 15,
		sway = water ? 2.1 : 2.5;
	b.oval(look.tones[0], [0, -10, -11], 11, 17, 5.5, 0, 12);
	b.oval(look.tones[0], [0, -length * 0.45, -18], 10.5, length * 0.27, 4.5, 0, 12);
	for (let layer = 0; layer < 2; layer++) {
		const count = layer ? 10 : 14;
		for (let i = 0; i < count; i++) {
			const q = mix(1.42, TAU - 1.42, (i + 0.5 * layer) / (count - 1 + layer)),
				x = Math.sin(q),
				z = Math.cos(q);
			const l = length * (0.86 + 0.14 * Math.sin(i * 2.3 + layer * 1.7)) * (layer ? 0.88 : 1),
				o = layer * 2.2,
				phase = i * 1.35 + layer * 2;
			const spine: Knot[] = [
				[10.8 * x, 5, -2 + 10.6 * z, 1.5],
				[(13.4 + o) * x, -8, -4.5 + (12.6 + o) * z, 2.9],
				[(16.4 + o) * x, -l * 0.34, -13 + (10.5 + o) * z, 3.2],
				[(18.4 + o) * x, -l * 0.66, -20 + (9.5 + o) * z, 2.7],
				[(17 + o) * x, -l * 0.88, -28 + (10 + o) * z, 1.7],
				[(20 + o) * x, -l, -35 + (12 + o) * z, 0.06]
			];
			const path = steps(14).map((t): Knot => {
				const [px, py, pz, r] = bend(spine, t),
					w = sway * ease(t * 2.2) * Math.sin(t * turns + phase),
					d = sway * 0.7 * ease(t * 2.2) * Math.cos(t * turns + phase);
				return [px + w * z + d * x, py, pz - w * x + d * z, Math.max(0.05, r)];
			});
			lock(b, path, [x, 0.1, z], pigment(look, i + layer, 0.36, 0.95));
		}
	}
	// Flyaway strands feather the silhouette.
	for (let i = 0; i < 9; i++) {
		const q = mix(1.5, TAU - 1.5, i / 8),
			x = Math.sin(q),
			z = Math.cos(q),
			l = length * (0.72 + 0.09 * (i % 4));
		const path = steps(11).map((t): Knot => {
			const w = 2.6 * t * Math.sin(t * (turns + 2) + i * 2);
			return [
				(15 + 9 * t) * x + w * z,
				-6 - l * t,
				-6 - 24 * t + (14 + 4 * t) * z - w * x,
				0.85 * (1 - t ** 3) + 0.04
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
			[-12, 16.5, 12.4, -0.5, 0.5],
			[-4, 19.4, 13.6, -0.8, 0.8],
			[4, 17.2, 12.4, -0.4, 0.95],
			[11, 14.7, 10.8, 0, 0.9],
			[17, 13.6, 10.1, 0.2, 0.86],
			[24, 14.9, 10.8, 0.4, 0.95],
			[31, 17.2, 11.8, 0.6],
			[38, 19.4, 12.5, 0.6, 1.05],
			[45, 20.8, 12.1, 0, 1.08],
			[51, 20.3, 10.8, -0.8, 1.05],
			[56, 15, 9.2, -1.3, 0.95],
			[60, 9.4, 7.9, -1.3, 0.8],
			[63, 7, 6.8, -1, 0.65]
		],
		[
			// Bust, sternum, ribs and the long muscles of the abdomen.
			[7.9, 37.2, 5.6, 5.6, 4],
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
			[54, 8.6, 7.2, 0, -1.4, 0.6],
			[60, 6.8, 6.5, 0, -0.8, 0.82],
			[66, 5.9, 6, 0, 0.6],
			[73, 5.7, 5.9, 0, 2, 0.84],
			[78, 5.6, 5.7, 0, 2.8, 0.55]
		],
		16
	);
	for (const s of sides) {
		b.sweep(
			SKIN,
			[
				[s * 5.2, 74, -0.6, 1.4],
				[s * 3.9, 66, 4.4, 1.5],
				[s * 1.2, 58.5, 6, 0.8]
			],
			7
		);
		// Trapezius running out beneath the shoulder cap.
		b.sweep(
			look.robe,
			[
				[s * 5, 63.5, -3.4, 2.4],
				[s * 12, 58.4, -3, 4.2],
				[s * 21, 53, -1.6, 5]
			],
			9
		);
	}
	b.sweep(
		shadow,
		[
			[-1.2, 58.6, 5.9, 0.1],
			[0, 60.2, 6.1, 0.4],
			[1.2, 58.6, 5.9, 0.1]
		],
		4
	);
}

/** Short overskirt on the hips, covering the roots of both thigh skirts. */
function peplum(top: number, front: number, rear: number, out: number, gap: number): Skin {
	return drape((u, v) => {
		const a = Math.PI + u * (Math.PI - gap),
			turn = Math.sin(a / 2) ** 2,
			flute = Math.sin(a * 9) * v * v;
		const w = 15.2 + out + 8.4 * v ** 0.72 + flute * 1.1,
			d = 11.8 + out + 6 * v ** 0.72 + flute * 1.1;
		return [w * Math.sin(a), mix(top, mix(front, rear, turn), v), -0.4 + d * Math.cos(a)];
	});
}
const pleated = (gap: number) => (u: number, v: number) =>
	0.84 + 0.12 * v + 0.24 * v * Math.sin((Math.PI + u * (Math.PI - gap)) * 9);

function riverTorso(b: Atelier, t: Relief, look: Look) {
	const skin: Skin = (a, y, lift) => t.around(a, y, lift);
	const steel = [look.metal, '#69727f', '#949daa'];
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
		const near = s > 0 ? 0.92 : -2.95,
			far = s > 0 ? 2.95 : -0.92;
		const coat: Skin = (u, v, lift) => {
			const a = mix(near, far, (u + 1) / 2);
			return skin(a, mix(57.5, 17, v), 1 + lift + 0.4 * v * Math.sin(a * 8));
		};
		sheet(b, coat, 7, steps(8), 0.5, low);
		edge(b, look.trim, coat, -s, 0.75, 0.3, 10);
		edge(b, look.trimLit, coat, -s * 0.86, 0.26, 0.6, 10);
		for (const v of [0.4, 0.72])
			scroll(b, look.trim, patch(coat, -s * 0.5, v, 18, -40, 0.6), 2.6, s, 0.34);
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
		[55, 11.4, 9.4, -1.1, 0.75],
		[58, 8.6, 8, -0.8],
		[61.5, 7.4, 7.3, -0.2, 1.1],
		[64.6, 7.6, 7.6, 0.5, 1.1]
	];
	form(b, look.metal, collar, 20);
	const gorget = shell(collar);
	band(b, 64.4, 7.9, 7.9, 1, look.metalLit, 0.5);
	band(b, 57.2, 9.7, 8.7, 0.9, look.metalLit, -0.8);
	for (const s of sides)
		for (const a of [0.42, 1.2])
			scroll(b, look.metalLit, patch(gorget, s * a, 60.8, 7.6, 1, 0.1), 1.6, s, 0.25);
	stone(b, look, gorget(0, 61, 0.1), 1.35, 1.2);

	const tier = peplum(9.5, -10, -19, 1, 0.5),
		under = peplum(8, -14, -24, 0, 0.42);
	sheet(b, under, 16, steps(5), 0.4, weave(look.lining, look.liningDeep, pleated(0.42)));
	sheet(b, tier, 16, steps(5), 0.4, weave(look.robe, look.robeDeep, pleated(0.5)));
	hem(b, look.trim, tier, 1, 0.6, 0, 40);
	hem(b, look.trim, under, 1, 0.45, 0, 40);
	for (const s of sides) {
		edge(b, look.trim, tier, s, 0.6, 0, 5);
		lotus(b, look, patch(tier, s * 0.72, 0.62, 58, -22, 0.6), 3);
		scroll(b, look.trim, patch(tier, s * 0.48, 0.6, 58, -22, 0.6), 2.6, s, 0.32);
	}
	// Plated belt with the great pearl.
	band(b, 11.4, 15.9, 12.2, 6.6, look.metal, 0);
	band(b, 14.6, 16.1, 12.4, 1.2, look.metalLit, 0);
	band(b, 8.2, 16.7, 12.8, 1.2, look.metalLit, 0);
	const belt = shell([
		[7, 16.2, 12.4],
		[15, 15.8, 12.1]
	]);
	for (let i = -4; i <= 4; i++)
		if (Math.abs(i) > 1) {
			const a = i * 0.36;
			scroll(b, look.metalLit, patch(belt, a, 11.4, 15.9, 1, 0.2), 1.8, i > 0 ? 1 : -1, 0.3);
		}
	rosette(b, look.metalLit, PEARL, (x, y) => [x, 11.2 + y, 12.9], 6.2, 12);
	stone(b, look, [0, 11.2, 13], 3.9, 1, PEARL);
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
			const at: Place = (x, y) => t.at(s * 2.1 + x, 17.5 + i * 3.7 + y, 0.2);
			leaf(b, i % 2 ? look.trimLit : look.trim, at, [s * 0.8, -1.2], [-s * 0.6, 1.5], 0.46);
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
			r = mix(7.5, 8.8, v) + lift;
		return [r * Math.sin(a), mix(65, 58, v), mix(0.5, -0.8, v) + (r - 0.1) * Math.cos(a)];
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
			rosette(b, look.trim, look.trimLit, patch(stand, s * u, 0.48, 23, -7, 0.6), 1.3, 4);
	}
	// Necklace rests in the opening.
	for (const s of sides)
		b.sweep(
			look.metalLit,
			[
				[s * 5.4, 62, 4.6, 0.2],
				[s * 3, 58.8, 7.1, 0.26],
				[0, 55.4, 8.9, 0.26]
			],
			4
		);
	stone(b, look, [0, 54.4, 9.3], 1.25, 1.3);

	const under = peplum(8, -15, -25, 0, 0.42),
		tier = peplum(9.5, -12, -21, 1, 0.5);
	sheet(b, under, 16, steps(5), 0.4, weave(look.lining, look.liningDeep, pleated(0.42)));
	sheet(b, tier, 16, steps(5), 0.4, weave(look.robe, look.lining, pleated(0.5)));
	hem(b, look.trimLit, tier, 1, 0.55, 0, 40);
	hem(b, look.trim, tier, 0.8, 0.36, 0.5, 40);
	hem(b, look.trim, under, 1, 0.4, 0, 40);
	for (const s of sides) {
		edge(b, look.trimLit, tier, s, 0.6, 0, 5);
		lotus(b, look, patch(tier, s * 0.72, 0.5, 58, -24, 0.6), 2.8);
		scroll(b, look.trim, patch(tier, s * 0.5, 0.5, 58, -24, 0.6), 2.4, s, 0.3);
		// Wine silk knotted low on the hip.
		b.sweep(
			look.veil,
			steps(8).map((k): Knot => {
				const a = s * mix(0.35, 2.6, k);
				return [
					18.6 * Math.sin(a),
					7.4 - 9 * Math.sin(k * Math.PI),
					16 * Math.cos(a) - 0.4,
					0.6 + 1.5 * Math.sin(k * Math.PI)
				];
			}),
			8,
			0.22
		);
	}
	band(b, 11.4, 15.8, 12.1, 6.4, look.lining, 0);
	band(b, 14.7, 16.1, 12.4, 1.3, look.trimLit, 0);
	band(b, 8.1, 16.7, 12.8, 1.3, look.trimLit, 0);
	const belt = shell([
		[7, 16.2, 12.4],
		[15, 15.8, 12.1]
	]);
	for (let i = -5; i <= 5; i++)
		if (Math.abs(i) > 1) {
			const at = patch(belt, i * 0.31, 11.4, 15.9, 1, 0.1);
			rosette(b, i % 2 ? look.trim : look.trimLit, look.gem, at, 2.1, 4);
		}
	rosette(b, look.metal, look.metalLit, (x, y) => [x, 11.4 + y, 12.6], 5.4, 8);
	stone(b, look, [0, 11.4, 12.8], 3.3, 1.2);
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
			const w = 12.5 + spread * v ** 0.9,
				fold = Math.sin(u * 8.5 + 0.8);
			return [
				-u * w - 0.8 * v * fold,
				5 - drop * v + 2.4 * v * u * u,
				-12.6 - set - 17 * v ** 1.2 + (5 + 5 * v) * u * u + 1.7 * v * fold
			];
		});
	const light = (u: number, v: number) => 0.94 - 0.2 * v * Math.sin(u * 8.5 + 0.8);
	const outer = train(water ? 49 : 47, 11.5, 1.6),
		inner = train(54, 9.5, 0);
	sheet(b, inner, 9, steps(8), 0.4, weave(look.lining, look.liningDeep, light));
	hem(b, look.trim, inner, 1, 0.5, 0, 24);
	const dyed = weave(look.robe, water ? look.lining : look.liningDeep, light);
	sheet(b, outer, 9, steps(8), 0.5, dyed);
	hem(b, look.trimLit, outer, 1, 0.65, 0, 24);
	hem(b, look.trim, outer, 0.92, 0.36, 0.6, 24);
	for (const s of sides) edge(b, look.trimLit, outer, s, 0.6, 0, 10);
	if (water) {
		// Teal brocade gore: lotus rising from the waves.
		const gore: Skin = (u, v, lift) => outer(u * mix(0.3, 0.46, v), v * 0.97, 0.7 + lift);
		sheet(b, gore, 5, steps(7), 0.3, weave(look.lining, look.lining, light));
		for (const s of sides) edge(b, look.trimLit, gore, s, 0.45, 0, 9);
		lotus(b, look, patch(outer, 0, 0.5, 19, -50, 1.1), 5);
		lotus(b, look, patch(outer, 0, 0.24, 16, -50, 1.1), 3);
		for (const s of sides) {
			for (let i = 0; i < 3; i++)
				scroll(
					b,
					look.trim,
					patch(outer, s * (0.12 + 0.03 * i), 0.7 + i * 0.09, 21, -50, 1.1),
					2.5,
					s,
					0.34
				);
			lotus(b, look, patch(outer, s * 0.74, 0.7, 22, -50, 0.7), 3.2);
		}
	} else {
		cypress(b, look, patch(outer, 0, 0.8, 21, -48, 0.7), 27, 9);
		for (const s of sides) {
			cypress(b, look, patch(outer, s * 0.62, 0.84, 22, -48, 0.7), 16, 6);
			scroll(b, look.trim, patch(outer, s * 0.32, 0.84, 22, -48, 0.7), 2.4, s, 0.32);
		}
	}

	// Silk swag between the shoulder blades, then two long tails on the wind.
	const swag = drape((u, v) => {
		const sag = 1 - u * u,
			ply = Math.sin(v * 11) * 0.8;
		return [
			-u * 19.5,
			mix(55, 48, v) - sag * mix(12, 34, v),
			-9.5 - sag * mix(5, 8.5, v) - ply * (0.4 + sag)
		];
	});
	const silk = gauze(look, 12);
	sheet(b, swag, 7, steps(9), 0.3, silk);
	hem(b, look.veilLit, swag, 1, 0.32, 0, 18);
	for (const s of sides) {
		const path: Knot[] = [
			[s * 18.5, 54, -7, 2.2],
			[s * 24, 38, -15, 5.2],
			[s * 26, 16, -25, 7.6],
			[s * 33, -4, -33, 8.2],
			[s * 32, -20, -45, 7],
			[s * 39, -30, -57, 2.4]
		];
		const tail = streamer(path, [0.86, 0.1, 0.5], [0.4, 0.35, -0.85], 2.8, 8 + s);
		sheet(b, tail, 5, steps(15), 0.28, silk);
		for (const u of sides) edge(b, look.veilLit, tail, u, 0.3, 0, 16);
		for (let i = 0; i < 4; i++) {
			const at = patch(tail, i % 2 ? 0.4 : -0.4, 0.4 + i * 0.13, 7, -90, 0.4);
			if (water) scroll(b, look.veilLit, at, 1.9, s, 0.24);
			else rosette(b, look.trim, look.trimLit, at, 1.7, 4);
		}
		stone(b, look, [s * 18, 54.5, -4.6], 2.1);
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
			z + 4.6 * v - 1.8 * u * u + 0.5 * v * Math.sin(u * 7)
		]);
	const light = (u: number, v: number) => 0.92 + 0.1 * v + 0.12 * v * Math.sin(u * 7);
	const cloth = panel(1.5, water ? 9.2 : 8.4, -32, water ? -25 : -28, 0);
	sheet(b, cloth, 6, steps(8), 0.45, weave(look.lining, look.liningDeep, light));
	hem(b, look.trimLit, cloth, 1, 0.55, 0, 12);
	for (const s of sides) {
		edge(b, look.trimLit, cloth, s, 0.6);
		edge(b, look.trim, cloth, s * 0.82, 0.26, 0.5);
	}
	if (water) {
		for (const s of sides) {
			lotus(b, look, patch(cloth, s * 0.62, 0.72, 8.5, -30, 0.5), 1.9);
			scroll(b, look.trim, patch(cloth, s * 0.62, 0.42, 7.5, -30, 0.5), 1.4, s, 0.24);
		}
		// Chased silver tasset ending in a point.
		const plate = panel(2, 4.8, -27, -20, 1.7);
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
				scroll(b, look.metalLit, patch(plate, s * 0.46, v, 4.6, -26, 0.7), 1.25, s, 0.22);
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
		cypress(b, look, patch(cloth, 0, 0.78, 8, -31, 0.5), 14, 6);
		for (const s of sides)
			scroll(b, look.trim, patch(cloth, s * 0.4, 0.17, 6.5, -31, 0.5), 1.4, s, 0.24);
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
	for (let i = 0; i < 3; i++) {
		const path = steps(12).map((t): Knot => {
			const a = t * TAU + 1.2;
			return [
				8.3 * Math.sin(a),
				-24.5 - i * 2.6 + 1.9 * Math.sin(a + i),
				8.3 * Math.cos(a),
				1.75 + 0.35 * Math.sin(a * 2 + i)
			];
		});
		b.sweep(i === 1 ? look.veilLit : look.veil, path, 6, 0.14);
	}
	const fall: Knot[] = [
		[-6, -27, 3, 2.6],
		[-14, -29, 5, 5],
		[-23, -26.5, 2.5, 6],
		[-31, -30, 4, 5.4],
		[-39, -27, 1.5, 1.6]
	];
	const tail = streamer(fall, [0.1, 0.97, 0.2], [0.1, -0.2, 0.95], 1.8, 9);
	sheet(b, tail, 4, steps(11), 0.26, gauze(look, 9));
	for (const s of sides) edge(b, look.veilLit, tail, s, 0.26, 0, 12);
	if (!water)
		for (let i = 0; i < 3; i++)
			for (const s of sides)
				rosette(
					b,
					look.trim,
					look.trimLit,
					patch(tail, i % 2 ? 0.3 : -0.3, 0.38 + 0.18 * i, 5.5, -34, s * 0.4),
					1.3,
					4
				);
}

export function upperArm(id: QueenId): Sculpt {
	const look = looks[id],
		b = new Atelier(),
		water = id === 'anahita';
	form(
		b,
		SKIN,
		[
			[-39, 3.4, 3.4, 0, 0.7],
			[-35, 5.6, 5.7, 0, 0.85],
			[-28, 6, 6.2],
			[-20, 6.6, 6.8]
		],
		12
	);
	const sleeve: Station[] = water
		? [
				[-34, 7.4, 7.6, 0, 0.55],
				[-31, 8.6, 8.8, 0, 0.95],
				[-24, 8.9, 9.1],
				[-14, 8.1, 8.4, 0, 0.92],
				[-4, 8.8, 9],
				[3, 8.6, 8.6, 0, 1.05],
				[8, 5.6, 5.6],
				[10, 1.5, 1.5]
			]
		: [
				[-37, 6, 6.1, 0, 0.6],
				[-32, 6.7, 6.9, 0, 0.9],
				[-24, 7, 7.3],
				[-14, 7.6, 8, 0, 1.05],
				[-4, 8.6, 8.8, 0, 1.08],
				[3, 8.8, 8.8],
				[8, 6, 6, 0, 1.05],
				[10.5, 1.5, 1.5]
			];
	form(b, look.robe, sleeve, 18);
	const cloth = shell(sleeve);
	for (let i = 0; i < 5; i++) {
		const a = -1.8 + i * 0.75,
			y = -30 + (i % 3) * 2.6;
		sew(
			b,
			look.robeDeep,
			cloth,
			[
				[a, y, 0.08],
				[a + 0.4, y + 5, 0.5],
				[a + 0.95, y + (water ? 13 : 9), 0.08]
			],
			0,
			4,
			2
		);
		sew(
			b,
			look.robeLit,
			cloth,
			[
				[a + 0.18, y, 0.08],
				[a + 0.6, y + 5, 0.42],
				[a + 1.1, y + (water ? 12 : 8), 0.08]
			],
			0,
			4,
			2
		);
	}
	if (water) {
		// Embroidered linen cap over two silver lames.
		for (let i = 1; i >= 0; i--) {
			const y = -5 - i * 4.4,
				r = 10.2 - i * 0.5;
			form(
				b,
				i ? look.metal : '#8a93a0',
				[
					[y - 3.2, r, r, 0, 0.7],
					[y, r - 0.3, r - 0.3],
					[y + 5, r - 1.8, r - 1.8, 0, 1.1]
				],
				18
			);
			band(b, y - 3, r + 0.3, r + 0.3, 0.9, look.metalLit);
		}
		const cap: Station[] = [
			[-4.6, 10.9, 10.9, 0, 0.75],
			[-1, 10.6, 10.6],
			[5, 9, 9, 0, 1.05],
			[9.4, 5.2, 5.2, 0, 1.1],
			[11.2, 1, 1]
		];
		form(b, look.robeLit, cap, 20);
		band(b, -4.2, 11.2, 11.2, 1.4, look.trim);
		const top = shell(cap);
		for (const a of [-1.5, 0, 1.5]) {
			lotus(b, look, patch(top, a, 1.6, 10, 1, 0.15), 2.7);
			for (const s of sides)
				scroll(b, look.trim, patch(top, a + s * 0.42, -0.6, 10.5, 1, 0.15), 1.4, s, 0.24);
		}
	} else {
		// Gold sprays spill over the shoulder and down the velvet.
		for (const a of [-1.35, 0, 1.35]) {
			cypress(b, look, patch(cloth, a, -8, 8.6, 1, 0.15), 13, 5);
			for (const s of sides)
				leaf(b, look.trimLit, patch(cloth, a, -12, 8, 1, 0.15), [0, -4], [s * 2, 0], 0.4, -s * 0.2);
		}
		for (const a of [-0.68, 0.68])
			scroll(b, look.trim, patch(cloth, a, -13, 8, 1, 0.15), 2, a > 0 ? 1 : -1, 0.3);
		band(b, 7.2, 7.2, 7.2, 0.9, look.trim);
	}
	shawl(b, look, water);
	return b;
}

export function forearm(id: QueenId): Sculpt {
	const look = looks[id],
		b = new Atelier(),
		water = id === 'anahita';
	const arm: Station[] = [
		[-38, 3.7, 3.3, 0, 0.85],
		[-33, 4.1, 3.6],
		[-25, 5, 4.7],
		[-15, 6.5, 6.4],
		[-7, 6.9, 6.9],
		[0, 6.2, 6.4, 0, 0.85],
		[5, 3, 3, 0, 0.7]
	];
	form(b, SKIN, arm, 14);
	if (water) {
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
		[-26, 6.2, 6],
		[-16, 7.1, 7, 0, 1.05],
		[-7, 7.5, 7.5],
		[0, 6.9, 7],
		[5, 3.6, 3.6, 0, 0.8]
	];
	form(b, look.robe, sleeve, 18);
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
			0.12,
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

// ---------------------------------------------------------------- hands

/** Closed hand. Fingers run down -Y, thumb on -X, like armor.ts. */
export function fist(id: QueenId): Sculpt {
	const look = looks[id],
		b = new Atelier();
	const { shadow, light } = flesh(SKIN);
	form(
		b,
		SKIN,
		[
			[-9.2, 5.6, 2.9, -0.3],
			[-7, 6.2, 3.9, 0.1],
			[-3, 5.6, 3.9, 0.1],
			[1.5, 4.2, 3.5, 0, 0.88],
			[5, 3.7, 3.3, 0, 0.8]
		],
		12
	);
	for (let i = 0; i < 4; i++) {
		const x = i * 2.95 - 4.4,
			q = i === 3 ? 0.84 : i === 0 ? 0.95 : 1;
		b.sweep(
			SKIN,
			[
				[x * 0.9, -3.6, -1.7, 1.4 * q],
				[x, -8.7, -1.3, 1.72 * q],
				[x, -10.7, 1.9, 1.46 * q],
				[x, -9.8, 4.6, 1.42 * q],
				[x, -6.9, 5.1, 1.2 * q],
				[x * 0.94, -5.4, 3.5, 0.85 * q]
			],
			7
		);
		b.oval(light, [x, -9.1, -1.7], 1.2 * q, 1.3 * q, 1.2 * q, 0, 6);
		b.sweep(
			shadow,
			[
				[x * 0.4, 0, -3.5, 0.06],
				[x * 0.7, -3.8, -3.75, 0.24],
				[x * 0.95, -7.4, -2.9, 0.06]
			],
			4
		);
	}
	b.oval(SKIN, [-3.7, -3.2, 2.9], 2.7, 4.2, 2.8, -0.42, 9);
	b.sweep(
		SKIN,
		[
			[-4.1, -0.4, 1.8, 2.2],
			[-5.6, -4.4, 4, 2.05],
			[-4.4, -7, 6, 1.65],
			[-1.6, -8, 6.9, 1.5],
			[0.8, -8.2, 6.7, 0.8]
		],
		8
	);
	b.oval(id === 'sudabeh' ? '#7a1f29' : light, [-0.2, -8, 7.9], 1.1, 0.72, 0.42, 0, 6);
	if (id === 'sudabeh') stone(b, look, [1.5, -11, 3.3], 1.15);
	return b;
}

/** Open, composed hand. Fingers rise along +Y, palm faces +Z, thumb on -X. */
export function palm(id: QueenId): Sculpt {
	const look = looks[id],
		b = new Atelier();
	const { shadow, light } = flesh(SKIN);
	const nail = id === 'sudabeh' ? '#7a1f29' : light;
	form(
		b,
		SKIN,
		[
			[-4, 3.8, 3.3, 0, 0.78],
			[0.5, 4.1, 2.9],
			[4.5, 5.3, 2.5],
			[8.6, 5.6, 2],
			[10.4, 4.4, 1.1]
		],
		12
	);
	for (let i = 0; i < 4; i++) {
		// The middle fingers relax together while the outer two lift away.
		const x = i * 2.72 - 4.1,
			long = [16.8, 18.3, 17.6, 14.8][i],
			curl = [0.5, 1.7, 2.1, 0.7][i],
			r = i === 3 ? 0.86 : 1;
		b.sweep(
			SKIN,
			[
				[x, 7.6, -0.1, 1.4 * r],
				[x * 1.1, 10.6, 0, 1.38 * r],
				[x * 1.2, mix(10.6, long, 0.4), 0.2 + curl * 0.3, 1.08 * r],
				[x * 1.26, mix(10.6, long, 0.62), 0.4 + curl * 0.7, 1.14 * r],
				[x * 1.33, mix(10.6, long, 0.86), 0.5 + curl * 1.2, 0.88 * r],
				[x * 1.37, long, 0.5 + curl * 1.6, 0.5 * r]
			],
			7
		);
		b.oval(
			nail,
			[x * 1.35, mix(10.6, long, 0.94), -0.2 + curl * 1.35],
			0.55 * r,
			0.95 * r,
			0.32,
			0,
			6
		);
	}
	b.oval(SKIN, [-3, 2.8, 1.3], 2.2, 4, 1.9, 0.35, 9);
	b.sweep(
		SKIN,
		[
			[-2.4, 1, 0.6, 2.2],
			[-5.6, 4.4, 1.4, 1.9],
			[-7.2, 7.4, 2, 1.35],
			[-8.5, 9.8, 2.4, 1.2],
			[-9.2, 12, 2.8, 0.55]
		],
		8
	);
	b.sweep(
		shadow,
		[
			[-2.4, 1.4, 2.95, 0.06],
			[-1.4, 5, 2.4, 0.26],
			[2, 7.6, 1.95, 0.24],
			[4.4, 7.8, 1.5, 0.05]
		],
		4
	);
	if (id === 'sudabeh') band(b, 11.4, 1.75, 1.65, 0.7, look.metalLit, 0.05, 1.5);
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
	waist: number;
	flare: number;
	folds: number;
	flute: number;
}
const TOP = 5;
function skirt({ front, rear, waist, flare, folds, flute }: Cut): Skin {
	return drape((u, v) => {
		const a = OPEN + (u + 1) * HALF,
			wave = flute * v * v,
			low = mix(front, rear, ease((1 - u) / 1.3)),
			r = waist + flare * v ** 1.25 + wave * Math.sin(a * folds);
		return [
			r * Math.sin(a) - 6 * v * v,
			mix(TOP, low, v) + wave * 0.45 * Math.cos(a * folds),
			r * 0.96 * Math.cos(a)
		];
	});
}
const swing = (folds: number) => (u: number, v: number) =>
	0.82 + 0.14 * v + 0.26 * v * Math.sin((OPEN + (u + 1) * HALF) * folds);

export function thigh(id: QueenId): Sculpt {
	const look = looks[id],
		b = new Atelier(),
		water = id === 'anahita';
	const leg: Station[] = water
		? [
				[-51, 5.4, 5.6, 0, 0.55],
				[-47, 8.2, 8.4, 0, 0.75],
				[-42, 9.8, 10, 0, 1.05],
				[-35, 9.2, 9.5, 0, 0.92],
				[-25, 10.8, 11],
				[-13, 12, 12.1],
				[-3, 12, 12, 0, 0.9],
				[5, 9.6, 9.6, 0, 0.75],
				[9, 4, 4, 0, 0.7]
			]
		: [
				[-51, 5.2, 5.4, 0, 0.6],
				[-46, 7, 7.3, 0, 0.9],
				[-41, 7.3, 7.7, 0, 1.08],
				[-34, 8.1, 8.4],
				[-24, 9.9, 10.1],
				[-13, 11.4, 11.5],
				[-3, 11.7, 11.7, 0, 0.9],
				[5, 9.4, 9.4, 0, 0.75],
				[9, 4, 4, 0, 0.7]
			];
	form(b, look.hose, leg, 18);
	const hose = shell(leg);
	for (let i = 0; i < 6; i++) {
		// Drag lines gather towards the knee and the leading side of the leg.
		const a = -1.2 + i * 0.62,
			y = -43 + (i % 3) * 3;
		sew(
			b,
			i % 2 ? look.hoseDeep : look.hose,
			hose,
			[
				[a, y, 0.08],
				[a + 0.35, y + 3.5, water ? 0.75 : 0.45],
				[a + 0.75, y + 11, 0.08]
			],
			0,
			5,
			2
		);
	}
	if (water) {
		const under = skirt({ front: -35, rear: -47, waist: 12.8, flare: 9, folds: 7, flute: 2 }),
			robe = skirt({ front: -27, rear: -41, waist: 13.7, flare: 8.6, folds: 6, flute: 1.9 }),
			fold = skirt({ front: -13, rear: -26, waist: 14.6, flare: 6.4, folds: 6, flute: 1.5 });
		sheet(b, under, 14, steps(7), 0.35, weave(look.lining, look.liningDeep, swing(7)));
		sheet(b, robe, 14, steps(7), 0.45, weave(look.robe, look.robeDeep, swing(6)));
		sheet(b, fold, 12, steps(5), 0.45, weave(look.robeLit, look.robeDeep, swing(6)));
		for (const layer of [under, robe, fold]) {
			hem(b, look.trim, layer, 1, 0.52, 0, 32);
			edge(b, look.trimLit, layer, 1, 0.55, 0, 7);
		}
		// Teal facing down the leading edge, worked with lotus.
		const facing: Skin = (u, v, lift) =>
			robe(mix(0.76, 0.985, (u + 1) / 2), mix(0.42, 0.98, v), 0.75 + lift);
		sheet(
			b,
			facing,
			3,
			steps(5),
			0.25,
			weave(look.lining, look.lining, (_, v) => 0.95 + 0.15 * v)
		);
		edge(b, look.trimLit, facing, -1, 0.36);
		lotus(b, look, patch(robe, at(0.2), 0.8, 48, -33, 1.1), 2.5);
		lotus(b, look, patch(robe, at(-0.75), 0.84, 48, -38, 0.6), 3);
		lotus(b, look, patch(robe, at(-1.75), 0.84, 50, -43, 0.6), 3.2);
		scroll(b, look.trim, patch(robe, at(-0.35), 0.8, 48, -35, 0.6), 2, 1, 0.3);
		scroll(b, look.trim, patch(robe, at(-1.25), 0.82, 48, -40, 0.6), 2.2, -1, 0.3);
		scroll(b, look.trim, patch(fold, at(-0.1), 0.66, 48, -22, 0.6), 2, 1, 0.28);
		scroll(b, look.trim, patch(fold, at(-0.95), 0.68, 48, -26, 0.6), 2.3, -1, 0.28);
	} else {
		const under = skirt({ front: -37, rear: -48, waist: 12.6, flare: 8.6, folds: 7, flute: 2 }),
			robe = skirt({ front: -33, rear: -44, waist: 13.6, flare: 9.4, folds: 5, flute: 1.5 });
		sheet(b, under, 14, steps(7), 0.35, weave(look.lining, look.liningDeep, swing(7)));
		sheet(b, robe, 14, steps(8), 0.5, weave(look.robe, look.lining, swing(5)));
		hem(b, look.trim, under, 1, 0.42, 0, 32);
		// Broad couched border turning up the leading edge.
		const border: Skin = (u, v, lift) => robe(u, mix(0.87, 0.97, v), 0.5 + lift);
		sheet(b, border, 13, [0, 0.5, 1], 0.2, weave(look.trim, look.trim, swing(5)));
		hem(b, look.trimLit, robe, 1, 0.5, 0, 32);
		hem(b, look.trimLit, robe, 0.86, 0.3, 0.7, 32);
		const facing: Skin = (u, v, lift) =>
			robe(mix(0.9, 0.98, (u + 1) / 2), mix(0.15, 0.88, v), 0.5 + lift);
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
		cypress(b, look, patch(robe, at(-0.25), 0.76, 48, -41, 0.65), 17, 7);
		cypress(b, look, patch(robe, at(-1.3), 0.76, 50, -47, 0.65), 19, 7);
		for (const a of [-0.78, -1.86]) {
			scroll(b, look.trim, patch(robe, at(a), 0.76, 48, -45, 0.65), 2, a < -1 ? -1 : 1, 0.3);
			leaf(b, look.trimLit, patch(robe, at(a), 0.7, 48, -45, 0.65), [0, 0], [0.6, 7], 0.5, 0.1);
		}
	}
	return b;
}

export function shin(id: QueenId): Sculpt {
	const look = looks[id],
		b = new Atelier(),
		water = id === 'anahita';
	const shaft: Station[] = [
		[-49, 4.7, 4.9, 0, 0.65],
		[-44, 4.9, 5.2, 0, 0.9],
		[-36, 5.6, 6],
		[-27, 7.1, 7.6, -0.4, 1.06],
		[-18, 8, 8.5, -0.6, 1.06],
		[-9, 7.6, 8, -0.3],
		[-2, 7.3, 7.6, 0, 0.85],
		[3, 6, 6.2, 0, 0.7]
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
