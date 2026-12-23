import type { MeshPhongMaterial } from 'three';
import { palettes } from './costume';
import {
	Sculpt,
	alloys,
	band,
	jewel,
	ivory,
	gold,
	bronze,
	shine,
	dark,
	ink,
	sides,
	type V3
} from './sculpt';

/* Body sculpture: everything below the head.
 * Every exported function returns one Sculpt, so each part stays a single draw.
 * Lofts must list their rings from bottom to top to keep normals outward. */

type FighterId = 'rostam' | 'zahak' | 'gordafarid' | 'ibn-sina';
type Knot = [number, number, number, number];
/** Elevation, half width, half depth, z offset, baked light. */
type Station = [number, number, number, number?, number?];
/** Maps centimetres (or an azimuth) across and centimetres up onto a surface. */
type Place = (u: number, v: number) => V3;
/** A surface which can also be offset along its outward normal. */
type Skin = (u: number, v: number, lift?: number) => V3;
/** A sheet addressed by -1..1 across and 0..1 from hem to top. */
type Weave = (across: number, t: number, lift: number) => V3;
interface Cloth {
	/** Azimuth, height above the shaped hem, lift. */
	skin: Skin;
	/** Length of the cloth at an azimuth. */
	rise: (a: number) => number;
	pleat: (a: number) => number;
}

const leather = '#3f1f19',
	ruby = '#b50929',
	hide = '#6b3623',
	stitch = '#c48a4c',
	steelLit = alloys.steelLit,
	tawny = '#b8885b',
	cream = '#d4ba9a',
	spot = '#392922',
	crimson = '#8e0e27',
	wine = '#5b0c20',
	copper = alloys.copper,
	brass = alloys.brass,
	russet = '#83391f',
	teal = '#056b6b',
	tealDeep = '#034349',
	violet = '#3d2378',
	violetLit = '#5b3aa0',
	sapphire = '#153c9e',
	sapphireDeep = '#0c2566',
	brassOld = alloys.brassOld;

const dragon = [alloys.dragon, alloys.dragonMid, alloys.dragonLit];

// ---------------------------------------------------------------- helpers

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const knot = ([x, y, z]: V3, r: number): Knot => [x, y, z, r];

/** Refines proportions about a joint without moving the joint itself. */
class Fitted extends Sculpt {
	private fit: V3;
	constructor(fit: V3) {
		super();
		this.fit = fit;
	}
	override strip(...[dye, count, n, sample, capped]: Parameters<Sculpt['strip']>) {
		const [x, y, z] = this.fit;
		return super.strip(
			dye,
			count,
			n,
			(row, a, p) => {
				const shade = sample(row, a, p);
				p.set(p.x * x, p.y * y, p.z * z);
				return shade;
			},
			capped
		);
	}
}

function form(b: Sculpt, color: string, table: Station[], n = 16, x = 0) {
	b.loft(
		color,
		table.map(([y, w, d, z = 0, shade = 1]) => [y, w, d, x, z, shade]),
		n
	);
}

/** Half width, half depth, z offset and light of a lofted form at height y. */
function at(table: Station[], y: number): Knot {
	let i = 1;
	while (i < table.length - 1 && table[i][0] < y) i++;
	const p = table[i - 1],
		q = table[i];
	const t = clamp((y - p[0]) / (q[0] - p[0]), 0, 1);
	const mix = (a: number, c: number) => a + (c - a) * t;
	return [mix(p[1], q[1]), mix(p[2], q[2]), mix(p[3] ?? 0, q[3] ?? 0), mix(p[4] ?? 1, q[4] ?? 1)];
}

/** Point on a lofted surface at azimuth a (0 is front) and height y. */
function on(table: Station[], a: number, y: number, lift = 0): V3 {
	const [w, d, z] = at(table, y);
	return [(w + lift) * Math.sin(a), y, z + (d + lift) * Math.cos(a)];
}

/** Point on the front of a lofted surface, addressed by lateral position. */
function face(table: Station[], x: number, y: number, lift = 0): V3 {
	const [w] = at(table, y);
	return on(table, Math.asin(clamp(x / w, -0.97, 0.97)), y, lift);
}

const round =
	(table: Station[]): Skin =>
	(a, y, lift = 0) =>
		on(table, a, y, lift);

const front =
	(table: Station[]): Skin =>
	(x, y, lift = 0) =>
		face(table, x, y, lift);

const flat =
	([x, y, z]: V3): Skin =>
	(u, v, lift = 0) => [x + u, y + v, z + lift];

const wrapped =
	(table: Station[], a: number, y: number, lift = 0.35): Skin =>
	(u, v, l = 0) =>
		on(table, a + u / at(table, y)[0], y + v, lift + l);

/** A smooth curve through every control point, including its radius. */
function curve(path: V3[], steps: number) {
	const out: V3[] = [];
	for (let i = 0; i < path.length - 1; i++) {
		const p = path[Math.max(0, i - 1)],
			q = path[i],
			r = path[i + 1],
			s = path[Math.min(path.length - 1, i + 2)];
		const mix = (k: number, t: number) =>
			0.5 *
			(2 * q[k] +
				(r[k] - p[k]) * t +
				(2 * p[k] - 5 * q[k] + 4 * r[k] - s[k]) * t * t +
				(3 * q[k] - p[k] - 3 * r[k] + s[k]) * t * t * t);
		for (let j = 0; j < steps; j++) {
			const t = j / steps;
			out.push([mix(0, t), mix(1, t), Math.max(0.05, mix(2, t))]);
		}
	}
	out.push(path[path.length - 1]);
	return out;
}

/** Rounded piping that hugs the front of a surface: [x, y, radius]. */
function cord(
	b: Sculpt,
	table: Station[],
	color: string,
	path: V3[],
	lift = 0.5,
	n = 6,
	steps = 3
) {
	b.sweep(
		color,
		curve(path, steps).map(([x, y, r]) => knot(face(table, x, y, lift), r)),
		n
	);
}

/** A flat strap or woven braid lying on a surface: [across, up, half width]. */
function ribbon(b: Sculpt, place: Skin, color: string, path: V3[], lift = 0.4, thick = 0.5) {
	const line = curve(path, 3),
		last = line.length - 1;
	b.strip(color, line.length, 6, (i, a, p) => {
		const [x, y, r] = line[i],
			[x0, y0] = line[Math.max(0, i - 1)],
			[x1, y1] = line[Math.min(last, i + 1)];
		const length = Math.hypot(x1 - x0, y1 - y0) || 1,
			across = (r * Math.sin(a)) / length;
		p.set(...place(x + (y1 - y0) * across, y - (x1 - x0) * across, lift + thick * Math.cos(a)));
		return 0.92 + 0.14 * Math.cos(a);
	});
}

/** A crease or ridge running round a surface, pinched at both ends. */
function fold(
	b: Sculpt,
	table: Station[],
	color: string,
	a0: number,
	a1: number,
	y0: number,
	y1: number,
	r: number,
	lift = 0
) {
	const knots: Knot[] = [];
	for (let i = 0; i <= 5; i++) {
		const t = i / 5;
		const sag = Math.sin(Math.PI * t);
		knots.push(
			knot(on(table, a0 + (a1 - a0) * t, y0 + (y1 - y0) * t - sag * 1.4, lift), 0.12 + r * sag)
		);
	}
	b.sweep(color, knots, 5);
}

/** A pointed lock of fur, a tassel or a claw. */
function tuft(b: Sculpt, color: string, [x, y, z]: V3, [u, v, w]: V3, r: number) {
	b.sweep(
		color,
		[
			[x, y, z, r * 0.65],
			[x + (u - x) * 0.45, y + (v - y) * 0.4, z + (w - z) * 0.55, r],
			[u, v, w, 0.08]
		],
		4
	);
}

/** One thin lamella or keeled scale. It lies flat, with its lower tip proud. */
function scale(
	b: Sculpt,
	skin: Skin,
	color: string,
	a: number,
	y: number,
	h: number,
	r: number,
	pointed = true,
	lift = 0
) {
	const l = skin(a - 0.04, y),
		m = skin(a + 0.04, y);
	const run = Math.hypot(m[0] - l[0], m[2] - l[2]) || 1,
		tx = (m[0] - l[0]) / run,
		tz = (m[2] - l[2]) / run;
	const thick = r * (pointed ? 0.32 : 0.2);
	// Height, width, lift, light.
	const rows: Knot[] = [
		pointed ? [-1.12, 0.06, 0.72, 1.36] : [-0.88, 0.84, 0.72, 1.3],
		[-0.5, pointed ? 0.8 : 1, 0.62, 1.1],
		[0.35, 1, 0.2, 0.86],
		[1, 0.6, -0.4, 0.5]
	];
	b.strip(color, 4, 4, (i, q, p) => {
		const [v, w, out, shade] = rows[i];
		const c = skin(a, y + v * h, lift + out),
			across = r * w * Math.sin(q),
			proud = thick * Math.cos(q);
		p.set(c[0] + tx * across - tz * proud, c[1], c[2] + tz * across + tx * proud);
		return shade;
	});
}

// Stable variation across the two fighters, including during replays.
function fleck(seed: number) {
	const f = Math.sin(seed * 74.259 + 11.64) * 43758.5453;
	return f - Math.floor(f);
}

// ---------------------------------------------------------------- cloth

/** Profile of heavy cloth: a broad, rounded crest between two tight valleys. */
const crest = (q: number) => Math.cos(q - 0.42 * Math.sin(q));

/** Uneven pleats that still close perfectly around the body. */
const pleats = (a: number, waves: number) =>
	crest(waves * a + 0.7 * Math.sin(a) + 0.3 * Math.sin(2 * a + 0.6)) *
		(0.72 + 0.16 * Math.cos(3 * a + 1.1)) +
	0.12 * Math.cos((2 * waves + 1) * a + 1.1);

/** A soft window centred on y, for folds that gather and then die away. */
const swell = (y: number, center: number, spread: number) =>
	Math.exp(-(((y - center) / spread) ** 2));

/** Tulip hem: k * 2 rounded points, parted by narrow clefts. */
const petals =
	(base: number, drop: number, k: number, phase = 0) =>
	(a: number) =>
		base - drop * Math.abs(Math.cos(k * a + phase)) ** 0.7;

/** Hanging cloth whose pleats open from a fitted top to a shaped hem. */
function cloth(table: Station[], hem: (a: number) => number, waves: number, depth: number): Cloth {
	const top = table[table.length - 1][0];
	const rise = (a: number) => top - hem(a),
		pleat = (a: number) => pleats(a, waves);
	return {
		rise,
		pleat,
		skin: (a, v, lift = 0) =>
			on(table, a, hem(a) + v, lift + depth * pleat(a) * clamp(1 - v / rise(a), 0, 1) ** 1.2)
	};
}

const clothLight = (c: Cloth, a: number, t: number) =>
	(0.85 + 0.2 * t) * (1 + 0.27 * c.pleat(a) * (1 - 0.8 * t));

/** A fitted sleeve whose cloth drags in shallow spirals across the limb. */
function wrung(b: Sculpt, color: string, table: Station[], center: number, depth: number) {
	const low = table[0][0],
		high = table[table.length - 1][0],
		rows = 16;
	b.strip(color, rows + 1, 24, (i, a, p) => {
		const y = low + ((high - low) * i) / rows;
		const [w, d, z, shade] = at(table, y);
		const drag = swell(y, center, 9) * crest(2 * a + 0.55 * y + 0.5 * Math.sin(a));
		const r = depth * drag;
		p.set((w + r) * Math.sin(a), y, z + (d + r) * Math.cos(a));
		return shade * (1 + 0.2 * drag);
	});
}

/** A complete skirt or sleeve, turned in and lined at the hem. */
function drape(b: Sculpt, color: string, c: Cloth, n = 48, rows = 6) {
	b.strip(
		color,
		rows + 3,
		n,
		(i, a, p) => {
			const inside = i < 2,
				t = inside ? (i ? 0.02 : 0.45) : (i - 2) / rows;
			p.set(...c.skin(a, c.rise(a) * t, inside ? -0.9 : 0));
			return inside ? 0.34 : clothLight(c, a, t);
		},
		false
	);
}

/** A woven border which follows both the pleats and the shaped hem. */
function border(b: Sculpt, color: string, c: Cloth, v0: number, v1: number, n = 48, lift = 0.35) {
	b.strip(
		color,
		4,
		n,
		(i, a, p) => {
			p.set(...c.skin(a, i < 2 ? v0 : v1, i === 0 || i === 3 ? lift - 0.8 : lift));
			return i < 2 ? 0.84 : 1.16;
		},
		false
	);
}

/** Piping from the hem up towards the waist. */
function seam(b: Sculpt, color: string, c: Cloth, a: number, r: number) {
	const knots: Knot[] = [];
	for (let i = 0; i < 5; i++) knots.push(knot(c.skin(a, c.rise(a) * i * 0.22, 0.25), r));
	b.sweep(color, knots, 4);
}

/** A place for embroidery on cloth, in centimetres around (a, v). */
const patch =
	(c: Cloth, radius: number, a: number, v: number, lift = 0.35): Skin =>
	(u, w, l = 0) =>
		c.skin(a + u / radius, v + w, lift + l);

/** An open, lined sheet. Its two faces are pinched together at the hem. */
function sheet(
	b: Sculpt,
	color: string,
	rows: number,
	n: number,
	weave: Weave,
	light: (across: number, t: number) => number
) {
	b.strip(
		color,
		rows + 1,
		2 * (n + 1),
		(i, a, p) => {
			const j = Math.round((a * (n + 1)) / Math.PI),
				outer = j <= n;
			const u = (2 * (outer ? j : 2 * n + 1 - j)) / n - 1,
				t = i / rows;
			p.set(...weave(u, t, outer ? 0 : i === 0 || i === rows ? -0.08 : -0.8));
			return outer ? light(u, t) : 0.4;
		},
		false
	);
}

/** One gored panel of a skirt, with a bound hem. */
function panel(
	b: Sculpt,
	color: string,
	trim: string,
	c: Cloth,
	mid: number,
	half: number,
	n = 12
) {
	sheet(
		b,
		color,
		5,
		n,
		(u, t, lift) => {
			const a = mid + u * half;
			return c.skin(a, c.rise(a) * t, lift);
		},
		(u, t) => clothLight(c, mid + u * half, t)
	);
	const knots: Knot[] = [];
	for (let i = 0; i <= n; i++) {
		const a = mid + half * ((2 * i) / n - 1);
		knots.push(knot(c.skin(a, 0.7, 0.1), 0.8));
	}
	b.sweep(trim, knots, 4);
}

/** Half angle of a mantle's opening at the breastbone. */
const OPEN = 0.5;

/** Sloping shoulder line, from hem (t = 0) to neck (t = 1).
 * Rows are half width, front depth, back depth and side elevation. */
function yoke(rows: Knot[], dip: number, waves: number, depth: number): Skin {
	return (a, t, lift = 0) => {
		const q = clamp(t, 0, 1) * (rows.length - 1),
			i = Math.min(rows.length - 2, Math.floor(q)),
			f = q - i;
		const mix = (k: number) => rows[i][k] + (rows[i + 1][k] - rows[i][k]) * f;
		const c = Math.cos(a),
			r = lift + depth * (1 - t) * pleats(a, waves);
		return [
			(mix(0) + r) * Math.sin(a),
			mix(3) - dip * (1 - t) * c * c,
			(mix(c > 0 ? 1 : 2) + r) * c - 1
		];
	};
}

/** Drapes a yoke over both shoulders. One hidden column closes the strip
 * inside the chest, so no material has to be spent on an unseen lining. */
function mantle(
	b: Sculpt,
	color: string,
	place: Skin,
	rows: number,
	n: number,
	light: (a: number, t: number) => number
) {
	b.strip(
		color,
		rows + 2,
		n,
		(i, q, p) => {
			const j = Math.round((q * n) / (2 * Math.PI)),
				t = Math.max(0, i - 1) / rows;
			if (j === n - 1) {
				p.set(0, place(Math.PI / 2, t)[1] - 5, -2);
				return 0.4;
			}
			const a = OPEN + ((2 * Math.PI - 2 * OPEN) * j) / (n - 2);
			p.set(...place(a, t, i ? 0 : -2.4));
			return i ? light(a, t) : 0.35;
		},
		false
	);
}

// ---------------------------------------------------------------- fur

/** Broken rosettes dyed into the hide. The pattern wraps in whole cells. */
function leopard(a: number, v: number, cells: number) {
	const u = (a * cells) / (2 * Math.PI) + 0.23 * Math.sin(2.94 * v) + 0.45;
	const w = v + 0.11 * Math.cos(cells * a + v);
	const seed = Math.floor(w) * 23 + (Math.floor(u) % cells);
	const x = u - Math.floor(u) - 0.36 - 0.28 * fleck(seed),
		y = w - Math.floor(w) - 0.36 - 0.28 * fleck(seed + 105);
	const angle = Math.atan2(y, x) + seed;
	const r =
		Math.hypot(x, y * (0.87 + 0.35 * fleck(seed + 3))) +
		0.032 * Math.sin(3 * angle) +
		0.023 * Math.cos(5 * angle);
	const edge = clamp((r - 0.24 - 0.09 * fleck(seed + 45)) * 13, 0, 1);
	const heart =
		fleck(seed + 91) < 0.4 ? 0 : clamp((0.15 - r) * 7 + 0.29 * Math.sin(angle * 2), 0, 1);
	return (0.022 + 0.99 * Math.max(edge, 0.68 * heart)) * (0.8 + 0.3 * fleck(u * 31 + w * 11));
}

/** Two-sided, tapered ribbons. Share the direction of light across locks
 * of fur instead of giving every hair a separate metallic highlight. */
class Coat extends Sculpt {
	private fringe: (() => void)[] = [];
	private nap: number[] = [];
	lock(dye: string, [x, y, z]: V3, a: number, length: number, seed: number, sweep = 0, slope = 0) {
		this.fringe.push(() => {
			const nx = Math.sin(a),
				nz = Math.cos(a),
				width = 0.13 + 0.46 * fleck(seed + 1),
				curl = (fleck(seed + 7) - 0.5) * 0.85,
				lift = 0.07 + 0.16 * fleck(seed + 17),
				drift = sweep + 0.38 * (fleck(seed + 3) - 0.5),
				shade = 0.78 + 0.32 * fleck(seed + 21);
			this.strip(
				dye,
				3,
				2,
				(i, q, p) => {
					const t = 1 - i / 2,
						side = Math.cos(q);
					const across =
						side * width * (i === 0 ? 0.008 : i === 1 ? 1 : 0.27) +
						length * t * (drift + curl * (1 - t));
					const out = -0.2 + length * t * (lift + slope + 0.33 * (1 - t));
					p.set(x + nx * out + nz * across, y - length * t, z + nz * out - nx * across);
					const angle = a + side * 0.23 + drift * 0.55,
						incline = 0.28 - 0.39 * t + 0.18 * curl + Math.atan(slope) * 0.82;
					this.nap.push(
						Math.sin(angle) * Math.cos(incline),
						Math.sin(incline),
						Math.cos(angle) * Math.cos(incline)
					);
					return (0.92 + 0.25 * t + 0.1 * side) * shade;
				},
				false
			);
		});
	}
	override mesh(material: MeshPhongMaterial) {
		for (const make of this.fringe) make();
		this.fringe.length = 0;
		const mesh = super.mesh(material);
		// All ribbons were appended last, so their authored normals occupy a
		// contiguous suffix of the buffer computed by Sculpt.
		const normal = mesh.geometry.attributes.normal.array;
		normal.set(this.nap, normal.length - this.nap.length);
		return mesh;
	}
}

function spottedHide(
	b: Sculpt,
	place: Place,
	dye: string,
	cells: number,
	start: number,
	end: number,
	seed: number,
	back = false
) {
	// Spend more samples on the exposed face of the wrap.
	const rows = Math.ceil((end - start) / (back ? 4.3 : 1.43));
	b.strip(dye, rows + 1, cells * (back ? 3 : 6), (i, u, p) => {
		const a = u - 0.29 * Math.sin(u);
		const v = start + ((end - start) * i) / rows;
		p.set(...place(a, v));
		return leopard(a, v / 8.6 + seed, cells) * (0.84 + 0.16 * Math.min(1, i * 0.25));
	});
}

/** Undyed hair at the hem, darkened wherever it grows out of a rosette. */
const hair = (j: number, shadow: boolean) =>
	shadow ? '#483125' : fleck(j + 5) < 0.55 ? cream : fleck(j + 12) < 0.45 ? '#b1794b' : tawny;

function fringe(b: Coat, place: Place, cells: number, start: number, seed: number) {
	const count = 290;
	for (let i = 0; i < count; i++) {
		const j = i + seed * 117,
			u = (2 * Math.PI * (i + fleck(j))) / count,
			a = u - 0.44 * Math.sin(u),
			v = start + fleck(j + 4) * 5.2 + (i % 4) * 1.64;
		const dye = hair(j, leopard(a, v / 8.6 + seed, cells) < 0.24);
		b.lock(dye, place(a, v), a, 4.5 + fleck(j + 2) * 4.35, j, 0.25 * Math.sin(5 * a));
	}
}

// ---------------------------------------------------------------- ornament

/** A climbing vine: one sinuous stem with a curl springing from every turn. */
function tendril(
	b: Sculpt,
	place: Skin,
	color: string,
	y0: number,
	y1: number,
	sway: number,
	turns: number,
	thick = 0.4
) {
	const stem: Knot[] = [],
		steps = turns * 4;
	for (let i = 0; i <= steps; i++) {
		const t = i / steps;
		stem.push(
			knot(
				place(sway * Math.sin(Math.PI * turns * t), y0 + (y1 - y0) * t, 0.2),
				thick * (0.5 + 0.5 * Math.sin(Math.PI * t))
			)
		);
	}
	b.sweep(color, stem, 4);
	for (let i = 0; i < turns; i++) {
		const s = i % 2 ? -1 : 1,
			y = y0 + ((y1 - y0) * (i + 0.5)) / turns;
		scroll(
			b,
			(u, v) => place(s * sway * 0.2 + u, y + v, 0.2),
			color,
			sway * 0.8,
			s,
			thick * 0.85,
			s > 0 ? 0 : Math.PI
		);
	}
}

/** Hand-chased arabesque curl. */
function scroll(
	b: Sculpt,
	place: Place,
	color: string,
	r: number,
	dir: number,
	thick = 0.6,
	turn = 0
) {
	const knots: Knot[] = [];
	for (let i = 0; i < 10; i++) {
		const t = i / 9;
		const q = turn + dir * t * 8.2;
		const s = r * (1 - 0.76 * t);
		knots.push(knot(place(Math.cos(q) * s, Math.sin(q) * s), thick * (1 - 0.55 * t)));
	}
	b.sweep(color, knots, 4);
}

/** Lotus palmette in couched thread, opening along the angle q. */
function palmette(b: Sculpt, place: Place, color: string, size: number, q = 0) {
	for (let i = -2; i <= 2; i++) {
		const a = q + i * 0.62,
			s = size * (1 - 0.13 * Math.abs(i));
		const to = (r: number, w: number) =>
			knot(place(Math.sin(a) * s * r, Math.cos(a) * s * r), w * size);
		b.sweep(color, [to(0.12, 0.05), to(0.62, 0.15), to(1.05, 0.02)], 4);
	}
}

/** A palmette between two climbing tendrils. */
function arabesque(b: Sculpt, place: Place, color: string, size: number) {
	palmette(b, place, color, size);
	for (const s of sides)
		scroll(
			b,
			(u, v) => place(s * size * 0.98 + u, v - size * 0.12),
			color,
			size * 0.62,
			-s,
			size * 0.12,
			s > 0 ? Math.PI : 0
		);
}

/** Flat cloth or metal panel: [y, half width, x, z], bottom to top. */
function slab(
	b: Sculpt,
	color: string,
	rows: [number, number, number, number][],
	thick = 1,
	shade = 1
) {
	const k = Math.SQRT2;
	b.loft(
		color,
		rows.map(([y, w, x, z]) => [y, w * k, thick * k, x, z, shade]),
		4,
		Math.PI / 4
	);
}

/** Relief of a striding lion, or a gryphon when winged. */
function beast(b: Sculpt, place: Skin, s: number, color: string, winged = false, up = 1) {
	const p = (u: number, v: number, r: number, w = 0): Knot =>
		knot(place(u * s, v * s * up, w * s), r * s);
	const line = (...path: Knot[]) => b.sweep(color, path, 5);
	line(p(-4.4, 0.6, 0.8), p(-2.4, 0.3, 1.3), p(0.4, 0, 1), p(2.6, 0.9, 1.6), p(3.8, 2.8, 0.85));
	line(p(2.6, 3.1, 0.6), p(4.1, 3.7, 1.3, 0.3), p(5.8, 3, 0.55, 0.2));
	line(p(-3.8, 0, 0.9), p(-4.7, -2.3, 0.55), p(-3.8, -3.9, 0.34), p(-2.7, -4, 0.2));
	line(p(-2.2, -0.3, 0.8), p(-1, -2, 0.5), p(-1.8, -3.8, 0.32), p(-0.6, -4, 0.2));
	line(p(2, 0, 0.9), p(1.8, -2.1, 0.5), p(2.2, -3.9, 0.34), p(3.4, -4, 0.2));
	line(p(3.1, 0.6, 0.8), p(5, -0.6, 0.5), p(5.9, 0.4, 0.32), p(6.5, -0.3, 0.2));
	line(
		p(-4.3, 1, 0.42),
		p(-6.3, 2.2, 0.36),
		p(-5.8, 4.7, 0.32),
		p(-4.1, 5, 0.46),
		p(-4, 3.7, 0.15)
	);
	if (winged)
		for (let i = 0; i < 3; i++)
			line(
				p(1.4 - i * 0.7, 1.4, 0.7),
				p(0.3 - i * 1.3, 4.4 - i * 0.6, 0.62),
				p(-2.2 - i * 1.4, 6.4 - i * 1.25, 0.1)
			);
	else
		for (let i = 0; i < 4; i++)
			line(p(3.1 - i * 0.45, 3.5 - i * 0.6, 0.75), p(1 - i * 0.3, 4.2 - i * 1.25, 0.08));
}

/** Snarling lion boss. */
function lionFace(b: Sculpt, [x, y, z]: V3, r: number) {
	const p = (u: number, v: number, w: number): V3 => [x + u * r, y + v * r, z + w * r];
	b.oval(bronze, [x, y, z], r, r, 0.3 * r, 0, 14);
	for (let i = 0; i < 12; i++) {
		const a = (i * Math.PI) / 6;
		tuft(
			b,
			i % 2 ? gold : shine,
			p(Math.sin(a) * 0.5, Math.cos(a) * 0.5, 0.22),
			p(Math.sin(a + 0.22) * 1.03, Math.cos(a + 0.22) * 1.03, 0.2),
			r * 0.19
		);
	}
	b.oval(gold, p(0, 0, 0.25), 0.54 * r, 0.59 * r, 0.3 * r, 0, 10);
	for (const s of sides) {
		b.oval(ink, p(s * 0.22, 0.13, 0.52), 0.12 * r, 0.07 * r, 0.06 * r, s * 0.4, 6);
		b.sweep(
			shine,
			[
				knot(p(s * 0.05, 0.14, 0.57), 0.09 * r),
				knot(p(s * 0.25, 0.3, 0.55), 0.11 * r),
				knot(p(s * 0.48, 0.3, 0.38), 0.03 * r)
			],
			5
		);
		b.oval(shine, p(s * 0.14, -0.17, 0.54), 0.19 * r, 0.14 * r, 0.14 * r, 0, 7);
	}
	b.oval(ink, p(0, -0.37, 0.46), 0.22 * r, 0.12 * r, 0.1 * r, 0, 7);
}

/** Beaded sunburst medallion with a cut stone. */
function medallion(b: Sculpt, [x, y, z]: V3, r: number, stone: string) {
	b.oval(bronze, [x, y, z], r, r, 0.3 * r, 0, 14);
	b.oval(gold, [x, y, z + 0.14 * r], 0.83 * r, 0.83 * r, 0.3 * r, 0, 12);
	for (let i = 0; i < 8; i++) {
		const a = (i * Math.PI) / 4;
		b.oval(
			shine,
			[x + Math.sin(a) * r * 0.69, y + Math.cos(a) * r * 0.69, z + 0.4 * r],
			0.14 * r,
			0.14 * r,
			0.12 * r,
			0,
			5
		);
	}
	b.oval(dark, [x, y, z + 0.38 * r], 0.45 * r, 0.45 * r, 0.18 * r, 0, 10);
	b.oval(stone, [x, y, z + 0.48 * r], 0.34 * r, 0.34 * r, 0.24 * r, 0, 8);
	b.oval(ivory, [x - 0.12 * r, y + 0.13 * r, z + 0.72 * r], 0.08 * r, 0.08 * r, 0.04 * r, 0, 5);
}

/** Small stone in a plain gold collet. */
function cabochon(b: Sculpt, [x, y, z]: V3, r: number, stone: string) {
	b.oval(gold, [x, y, z], r, r, 0.45 * r, 0, 10);
	b.oval(stone, [x, y, z + 0.3 * r], 0.62 * r, 0.62 * r, 0.42 * r, 0, 8);
}

// ---------------------------------------------------------------- torso

// The waist is the narrowest station and sits high, which lengthens the leg.
// Flanks stay inside the shoulder joints (26 cm) so hanging arms swing clear.
const trunks: Record<FighterId, Station[]> = {
	rostam: [
		[-10, 16, 12, 0, 0.6],
		[-3, 19, 13, 0, 0.8],
		[6, 16, 11.6, 0],
		[13, 15, 11, 0.3, 0.7],
		[22, 16.8, 12.1, 0.8, 0.85],
		[31, 20.4, 13.8, 1, 0.8],
		[39, 24, 16.4, 1.8, 1.08],
		[46, 25.6, 16, 1.3, 1.13],
		[53, 23.6, 13.6, 0, 1],
		[59, 15.6, 11, -1, 0.85],
		[62, 10.4, 9.6, -1, 0.65]
	],
	zahak: [
		[-10, 15.5, 11.8, 0, 0.6],
		[-3, 18, 12.6, 0, 0.8],
		[6, 15, 11, 0],
		[13, 14.2, 10.6, 0.2, 0.72],
		[22, 15.8, 11.5, 0.7, 0.86],
		[31, 19.2, 13, 1, 0.84],
		[39, 22.6, 15.2, 1.7, 1.08],
		[47, 24.2, 14.8, 1.1, 1.12],
		[53, 22, 12.6, 0, 1],
		[59, 14, 10, -1, 0.85],
		[62, 9.6, 9.2, -1, 0.65]
	],
	gordafarid: [
		[-10, 16, 11.8, 0, 0.6],
		[-3, 18.4, 12.6, 0, 0.8],
		[6, 13.8, 10.5, 0],
		[13, 12.6, 9.9, 0.2, 0.74],
		[22, 14.6, 10.9, 0.6, 0.9],
		[31, 17.8, 12.4, 1, 0.84],
		[38.5, 20.6, 15, 2, 1.1],
		[45, 21.6, 14, 1.2, 1.1],
		[53, 20.4, 11.6, 0, 1],
		[59, 12.5, 9.4, -1, 0.85],
		[62, 8.8, 8.4, -1, 0.65]
	],
	'ibn-sina': [
		[-10, 16, 12, 0, 0.6],
		[-3, 18, 12.8, 0, 0.8],
		[6, 14.9, 11.3, 0],
		[13, 14, 10.8, 0.2, 0.75],
		[24, 16.2, 11.9, 0.6, 0.9],
		[34, 19.6, 13.4, 1, 0.88],
		[43, 22.4, 14.6, 1.3, 1.1],
		[50, 22.8, 13.5, 0.6, 1.08],
		[55, 20.6, 11.8, 0, 1],
		[59, 13.6, 10, -1, 0.85],
		[62, 9.2, 8.8, -1, 0.65]
	]
};

/** The trunk under the costume: chest, flank and back carry the light, while
 * the breastbone and spine fall into shade. Cloth can also be drawn in long
 * diagonals from the shoulder to the belt, which die out at the centre line. */
function physique(b: Sculpt, color: string, table: Station[], power = 1, drawn = 0) {
	const low = table[0][0],
		high = table[table.length - 1][0],
		rows = 20;
	b.strip(color, rows + 1, 28, (i, a, p) => {
		const y = low + ((high - low) * i) / rows;
		const [w, d, z, light] = at(table, y);
		const lobe = (cy: number, spread: number, axis: number, focus: number) =>
			Math.exp(-(((y - cy) / spread) ** 2) + focus * (Math.cos(a - axis) - 1));
		const mass =
			power *
			(0.85 * (lobe(42, 6, 0.5, 7) + lobe(42, 6, -0.5, 7)) +
				0.6 * (lobe(35, 10, 1.45, 5) + lobe(35, 10, -1.45, 5)) +
				0.8 * (lobe(45, 8, Math.PI - 0.55, 6) + lobe(45, 8, Math.PI + 0.55, 6)) -
				0.8 * lobe(34, 22, 0, 26) -
				1.1 * lobe(28, 26, Math.PI, 22));
		const side = Math.min(a, 2 * Math.PI - a);
		const pull = drawn * Math.sin(side) * swell(y, 28, 14) * crest(0.42 * y - 3.2 * side);
		const r = mass + pull;
		p.set((w + r) * Math.sin(a), y, z + (d + r) * Math.cos(a));
		return light * (1 + 0.13 * mass + 0.2 * pull);
	});
}

function neck(b: Sculpt, id: FighterId) {
	const { skin } = palettes[id];
	const k = id === 'rostam' ? 1.1 : id === 'gordafarid' ? 0.86 : id === 'zahak' ? 0.98 : 0.92;
	const throat: Station[] = [
		[50, 11.6, 10.2, -1, 0.58],
		[57, 10.2, 9.5, -0.6, 0.74],
		[61, 9.1, 8.8, -0.1, 0.9],
		[65, 8.3, 8.5, 0.62, 1],
		[70, 8.1, 8.4, 1.53, 0.8],
		[76, 7.8, 8.2, 2, 0.5]
	];
	// Carve both sternocleidomastoids into one surface. Their insertions
	// vanish under the collar as the head turns past the shoulder.
	b.strip(skin, 17, 32, (row, a, p) => {
		const y = 50 + (26 * row) / 16;
		const [w, d, z, light] = at(throat, y);
		const side = Math.min(a, 2 * Math.PI - a);
		const t = clamp((y - 55) / 17, 0, 1);
		const tendon =
			0.91 * Math.sin(t * Math.PI) * Math.exp(-(((side - 0.15 - t * 1.23) / 0.31) ** 2));
		const larynx =
			(id === 'gordafarid' ? 0.19 : 0.69) *
			Math.exp(-((side / 0.22) ** 2) - ((y - 63.5) / 2.3) ** 2);
		const lift = (tendon + larynx) * k;
		p.set((w * k + lift) * Math.sin(a), y, z + (d * k + lift) * Math.cos(a));
		return light * (1 + 0.12 * lift);
	});
	for (const s of sides) {
		// Long trapezius line, covered by each fighter's own cloth or armour.
		b.sweep(
			id === 'rostam' ? skin : id === 'zahak' ? '#201d31' : id === 'gordafarid' ? wine : teal,
			[
				[s * 5.2, 70, -4, 3 * k],
				[s * 11 * k, 62, -3.6, 4.8 * k],
				[s * 20 * k, 55.4, -2.6, 4.6 * k]
			],
			8
		);
	}
}

// A turned neckline folds under the mantle at the shoulder and
// rises at the nape. A thin binding picks out the lip of the fabric.
function collar(b: Sculpt, id: FighterId) {
	const scholar = id === 'ibn-sina';
	const cloth = scholar
		? violet
		: id === 'gordafarid'
			? palettes.gordafarid.base
			: id === 'zahak'
				? crimson
				: sapphireDeep;
	const rim = scholar ? ivory : brassOld;
	const w = id === 'rostam' ? 10.55 : id === 'gordafarid' ? 8.5 : 9.45;
	const place = (a: number, y: number, r: number): V3 => {
		const t = (65 - y) / 6,
			dip = Math.max(0, Math.cos(a)) ** 2;
		const radius = w + t * t * 3.1 + r;
		return [
			radius * Math.sin(a),
			y - (scholar ? 2.6 : 1.25) * dip - 0.5 * t,
			0.75 + radius * Math.cos(a)
		];
	};
	b.strip(cloth, 6, 32, (row, a, p) => {
		const y = 59 + row * 1.25;
		p.set(...place(a, y, 0.23 * Math.sin(row * 2)));
		return [0.41, 0.82, 0.56, 0.92, 1.07, 0.89][row];
	});
	const piping = (y: number, r: number, color: string) => {
		const path: Knot[] = [];
		for (let i = 0; i <= 28; i++) path.push(knot(place((i / 28) * 2 * Math.PI, y, 0.1), r));
		b.sweep(color, path, 6);
	};
	piping(65, 0.36, rim);
	if (!scholar) piping(62, 0.22, bronze);
}

function heroTorso(b: Coat, t: Station[]) {
	const { gem } = palettes.rostam;
	const chest = front(t);
	physique(b, '#302938', t);
	// Close-linked mail, only where the open pelt reveals it.
	for (let j = 0; j < 10; j++) {
		const y = 18 + j * 3.6;
		for (let i = -4; i <= 4; i++) {
			const x = i * 3.4 + (j % 2 ? 1.7 : 0);
			if (Math.abs(x) > 12.4) continue;
			scale(b, chest, (i + j * 2) % 3 === 0 ? steelLit : '#514a63', x, y, 2.3, 1.75, true, -0.1);
		}
	}
	// The body of the pelt falls down the back, close to the waist.
	const pelt: Station[] = [
		[-4, 18.8, 12.4, -4],
		[10, 16.6, 11.8, -4],
		[24, 18.8, 12.4, -4.8],
		[36, 22.4, 14, -5],
		[47, 25, 15, -5],
		[55, 21.5, 12.6, -5]
	];
	spottedHide(b, (a, y) => on(pelt, a, y), '#9e6942', 12, -4, 54, 3, true);
	// One continuous hide slopes from the neck over both shoulders.
	const shoulders = yoke(
		[
			[38.6, 17, 19, 45],
			[38.2, 17.6, 19, 51],
			[35, 16.6, 18, 57.8],
			[25.6, 14.4, 16, 62.4],
			[16.4, 11.8, 13.4, 65.8],
			[9.8, 9.8, 10.8, 68.6]
		],
		6.5,
		7,
		0.8
	);
	mantle(
		b,
		'#c4935f',
		shoulders,
		17,
		104,
		(a, v) => leopard(a, v * 3.1 + 2.3, 18) * (0.86 + 0.14 * Math.min(1, v * 6))
	);
	const strand = (seed: number, a: number, v: number, length: number) => {
		const root = shoulders(a, v),
			below = shoulders(a, Math.max(0, v - 0.08));
		// Hair follows the slope of the shoulder rather than standing on it.
		const slope = Math.min(
			2,
			Math.hypot(below[0] - root[0], below[2] - root[2]) / Math.max(0.6, root[1] - below[1])
		);
		b.lock(
			hair(seed, leopard(a, v * 3.1 + 2.3, 18) < 0.26),
			root,
			Math.atan2(18 * Math.sin(a), 32 * Math.cos(a)),
			length / Math.hypot(1, slope),
			seed,
			0.2 * Math.sin(5 * a),
			slope
		);
	};
	const sweep = 2 * Math.PI - 2 * OPEN;
	for (let i = 0; i < 430; i++) {
		const j = i + 311;
		strand(
			j,
			OPEN + (sweep * (i + fleck(j))) / 430,
			fleck(j + 4) * 0.14 + (i % 4) * 0.04,
			4.4 + 4.2 * fleck(j + 2)
		);
	}
	for (let i = 0; i < 250; i++) {
		const j = i + 1571;
		strand(j, OPEN + sweep * fleck(j), 0.24 + 0.6 * fleck(j + 8), 3 + 3.4 * fleck(j + 11));
	}
	for (const s of sides) {
		// Pale underfur turns over in a long, tapering lapel which frames the mail.
		const lapel: Place = (a, y) => {
			const x = s * (9.8 + 6.2 * Math.sin(Math.PI * clamp((y - 13) / 53, 0, 1))),
				r = 1 + 3.5 * Math.sin(Math.PI * clamp((y - 10) / 66, 0, 1)) ** 0.8;
			const [cx, , cz] = face(t, x, y, 1.5);
			return [cx + r * Math.sin(a), y, cz + 0.56 * r * Math.cos(a)];
		};
		spottedHide(b, lapel, '#ead2ae', 4, 16, 63, s);
		for (let i = 0; i < 110; i++) {
			const j = i + 135 * s,
				y = 18 + fleck(j) * 43,
				a = 2 * Math.PI + 3.25 * (fleck(j + 99) - 0.5);
			const dye = leopard(a, y / 8.6 + s, 4) < 0.26 ? spot : fleck(j + 59) < 0.65 ? cream : tawny;
			b.lock(dye, lapel(a, y), a, 3 + fleck(j + 39) * 2.8, j, -0.25 * s);
		}
	}
	// A champion's baldric, buckled to a collar strap by two sun discs.
	const baldric: V3[] = [
		[8.6, 51, 2],
		[3, 41, 2.15],
		[-4, 31, 2.15],
		[-11.6, 17, 2]
	];
	ribbon(
		b,
		chest,
		hide,
		[
			[11.4, 43, 1.1],
			[5.6, 33.5, 1.25],
			[-1, 25, 1.25],
			[-6.6, 17, 1.1]
		],
		1.1,
		0.5
	);
	ribbon(b, chest, leather, baldric, 1.5, 0.7);
	ribbon(
		b,
		chest,
		leather,
		[
			[-9, 54.5, 1.6],
			[-1, 51, 1.7],
			[7.6, 50, 1.7]
		],
		1.4,
		0.6
	);
	for (const s of sides)
		cord(
			b,
			t,
			stitch,
			baldric.map(([x, y]) => [x + s * 1.3, y - s * 0.85, 0.2]),
			2.05,
			4
		);
	for (let i = 0; i < 5; i++)
		b.oval(gold, chest(4.4 - i * 3.5, 43.4 - i * 5.8, 2.2), 0.75, 0.75, 0.55, 0, 5);
	medallion(b, chest(-8.8, 54, 2), 3.4, gem);
	medallion(b, chest(8, 50, 2.2), 4.7, gem);
	// Lapis silk gathered beneath a fitted champion's belt.
	const hips: Station[] = [
		[-6, 19.4, 13.6, 0, 0.6],
		[-2, 19.5, 13.8, 0, 0.95],
		[2, 18.2, 13.3, 0, 1.1],
		[6, 16.6, 12.4, 0, 1.05]
	];
	form(b, sapphire, hips, 20);
	for (const s of sides)
		for (const [y, r, color] of [
			[4, 1.05, sapphire],
			[1.6, 0.65, sapphireDeep],
			[-0.8, 1.1, sapphire],
			[-3.4, 0.42, gold]
		] as const)
			cord(
				b,
				hips,
				color,
				[
					[s * 17.4, y, r * 0.6],
					[s * 10, y - 2, r],
					[s * 1.5, y - 5, r * 0.7]
				],
				0.25,
				5
			);
	band(b, 10, 16.9, 12.9, 8.6, leather, 0.3);
	band(b, 14.2, 17.2, 13.2, 1.6, gold, 0.3);
	band(b, 5.8, 17.8, 13.7, 1.6, gold, 0.3);
	for (let i = -4; i <= 4; i++)
		if (Math.abs(i) > 1)
			b.oval(
				brassOld,
				[16.9 * Math.sin(i * 0.38), 10, 0.3 + 12.9 * Math.cos(i * 0.38)],
				1.3,
				1.9,
				0.8,
				0,
				7
			);
	slab(
		b,
		gold,
		[
			[3.8, 7.8, 0, 12.6],
			[5, 9, 0, 12.7],
			[15, 9, 0, 12.7],
			[16.2, 7.8, 0, 12.6]
		],
		1.5
	);
	slab(
		b,
		'#5a2b17',
		[
			[5.8, 7.6, 0, 13.8],
			[14.2, 7.6, 0, 13.8]
		],
		0.6
	);
	beast(b, flat([-0.3, 9.8, 14.5]), 0.98, shine);
	for (const s of sides)
		for (const y of [5.4, 14.6]) b.oval(shine, [s * 8.2, y, 14.1], 0.6, 0.6, 0.5, 0, 6);
	// Rear skirt of the coat, cut from the same spotted hide.
	const rear = cloth(
		[
			[-34, 20.5, 17.5, -1],
			[-16, 19.4, 15.2, 0],
			[5, 16, 12, 0]
		],
		(a) => -29 - 4 * Math.cos(a) ** 2,
		7,
		1
	);
	sheet(
		b,
		'#b98352',
		10,
		22,
		(u, v, lift) => {
			const a = Math.PI + u;
			return rear.skin(a, rear.rise(a) * v, lift);
		},
		(u, v) => leopard(Math.PI + u, v * 4 + 5, 12)
	);
	// The lapis sash is knotted behind him, and falls clear of the fur.
	const length = rear.rise(Math.PI);
	const silk: Weave = (u, t, lift) =>
		rear.skin(Math.PI + u * (0.27 - 0.08 * t), -6 + (length + 4) * t, 2.3 + lift);
	sheet(
		b,
		sapphire,
		7,
		8,
		silk,
		(u, t) => (0.84 + 0.2 * t) * (1 + 0.18 * Math.sin(5 * u + 1.4 * t))
	);
	for (const s of sides) {
		const selvedge: Knot[] = [];
		for (let i = 0; i <= 7; i++) selvedge.push(knot(silk(s * 0.94, i / 7, 0.3), 0.5));
		b.sweep(gold, selvedge, 4);
	}
	const hem: Knot[] = [];
	for (let i = 0; i <= 8; i++) hem.push(knot(silk(i / 4 - 1, 0.03, 0.3), 0.55));
	b.sweep(gold, hem, 4);
	for (let i = 0; i < 7; i++) {
		const u = i / 3 - 1;
		tuft(b, i % 2 ? gold : shine, silk(u, 0.01, 0.1), silk(u * 1.06, -0.13, 0.4), 0.95);
	}
	const sewn: Skin = (u, v, lift = 0) => rear.skin(Math.PI + u / 19, v, 2.7 + lift);
	for (let i = 0; i < 4; i++) {
		palmette(b, (u, v) => sewn(u, 1 + i * 7.6 + v), shine, 3 - i * 0.25);
		palmette(b, (u, v) => sewn(u, 1 + i * 7.6 + v), gold, 1.9 - i * 0.15, Math.PI);
	}
	for (let i = 0; i < 64; i++) {
		const a = Math.PI + 2 * ((i + fleck(i)) / 64 - 0.5);
		b.lock(hair(i, false), rear.skin(a, 3.5 * fleck(i + 40), 0.2), a, 4 + 5 * fleck(i + 6), i);
	}
}

function kingTorso(b: Sculpt, t: Station[]) {
	const { gem } = palettes.zahak;
	const chest = front(t),
		body = round(t);
	physique(b, '#1c1a2d', t);
	// Overlapping dragon-scale hauberk, close to the body.
	for (let j = 0; j < 8; j++) {
		const y = 18.6 + j * 4.3;
		const step = 4.7 / at(t, y)[0];
		for (let i = -9; i <= 8; i++) {
			const a = i * step + (j % 2) * step * 0.5;
			if (a < -1.95 || a > 1.65) continue;
			scale(b, body, dragon[Math.floor(3 * fleck(i * 7 + j * 31))], a, y, 3.1, 2.45);
		}
	}
	// Royal mantle: gathered at two lion clasps, then thrown over the shoulders.
	const waves = 9;
	const robe = yoke(
		[
			[36.4, 16.4, 18.6, 45.5],
			[35.8, 17, 18.6, 51.6],
			[31.8, 16, 17.2, 58.4],
			[23, 13.8, 15, 62.8],
			[14.4, 11, 12.4, 65.8],
			[9, 9, 9.8, 68]
		],
		5,
		waves,
		1.9
	);
	mantle(
		b,
		crimson,
		robe,
		9,
		92,
		(a, v) => (0.86 + 0.2 * v) * (1 + 0.32 * pleats(a, waves) * (1 - 0.7 * v))
	);
	const hem: Knot[] = [];
	for (let i = 0; i <= 90; i++)
		hem.push(knot(robe(OPEN + ((2 * Math.PI - 2 * OPEN) * i) / 90, 0.03, 0.2), 0.7));
	b.sweep(gold, hem, 4);
	for (const s of sides) {
		const edge = s > 0 ? OPEN : 2 * Math.PI - OPEN;
		const rim: Knot[] = [],
			braid: Knot[] = [];
		for (let i = 0; i <= 8; i++) {
			rim.push(knot(robe(edge, i / 8, 0.3), 0.85));
			braid.push(knot(robe(edge + s * 0.13, i / 8, 0.25), 0.36));
		}
		b.sweep(gold, rim, 5);
		b.sweep(brassOld, braid, 4);
		const clasp = robe(edge, 0.47, 0.8);
		lionFace(b, [clasp[0], clasp[1], clasp[2] + 0.4], 4.5);
		// Hardened roots where the serpents break through the silk.
		b.oval('#2b1830', [s * 18.6, 61, -1.5], 7, 4.4, 6.8, -s * 0.4, 12);
		for (let i = 0; i < 5; i++) {
			const q = (i - 2) * 0.62;
			tuft(
				b,
				i % 2 ? gold : bronze,
				[s * 18.6 + 6.4 * Math.sin(q), 61.4 - s * 2.4 * Math.sin(q), 4.8 * Math.cos(q)],
				[s * 18.6 + 8 * Math.sin(q), 67.4 - s * 2.6 * Math.sin(q), 5.4 * Math.cos(q)],
				1.3
			);
		}
		// Chased flank lines draw the eye into a narrow, severe waist.
		for (let i = 0; i < 2; i++)
			fold(b, t, gold, s * 0.74, s * 1.6, 18.5 - i, 25 + i * 5, 0.45, 1.1);
	}
	const collar: V3[] = [
		[-10.4, 59, 1.5],
		[-6.6, 53.4, 1.7],
		[0, 50.8, 1.8],
		[6.6, 53.4, 1.7],
		[10.4, 59, 1.5]
	];
	ribbon(b, chest, gold, collar, 1.2, 0.6);
	cord(
		b,
		t,
		crimson,
		collar.map(([x, y]) => [x, y, 0.5]),
		1.8,
		5
	);
	for (let i = -3; i <= 3; i++)
		if (i) {
			const x = i * 2.9,
				y = 49.4 + Math.abs(i) * 1.5;
			tuft(b, shine, chest(x, y, 1.6), chest(x * 1.05, y - 4.2, 1.3), 0.85);
		}
	jewel(b, chest(0, 46.6, 1.6), 2.7, gem);
	// Belt and the first tier of the tassets.
	const tier = cloth(
		[
			[-10, 21.8, 16.2],
			[-2, 19.3, 14.1],
			[5, 16, 12]
		],
		petals(-4.5, 3.6, 2),
		8,
		0.3
	);
	drape(b, '#211e32', tier, 48, 3);
	for (let i = -7; i <= 6; i++)
		scale(b, tier.skin, dragon[Math.abs(i) % 3], (i + 0.5) * 0.28, 4, 3.4, 2.5);
	border(b, gold, tier, -0.2, 1.2);
	band(b, 10, 15.9, 12.2, 8.4, '#8c5c25', 0.3);
	band(b, 14, 16.2, 12.5, 1.6, gold, 0.3);
	band(b, 10, 16.2, 12.5, 0.8, dark, 0.3);
	band(b, 6, 16.8, 12.9, 1.6, gold, 0.3);
	for (let i = -4; i <= 4; i++)
		if (Math.abs(i) > 1) {
			const a = i * 0.38;
			b.oval(shine, [16.2 * Math.sin(a), 10, 0.3 + 12.5 * Math.cos(a)], 1.1, 1.3, 0.8, 0, 6);
		}
	lionFace(b, [0, 9.8, 13], 6.6);
	const tail = cloth(
		[
			[-36, 20, 16.5, -1],
			[-14, 18.4, 14.4],
			[4, 15.4, 11.4]
		],
		() => -34,
		7,
		1.1
	);
	panel(b, wine, gold, tail, Math.PI, 0.95);
}

function wardenTorso(b: Sculpt, t: Station[]) {
	const { gem, base } = palettes.gordafarid;
	const chest = front(t),
		body = round(t);
	physique(b, wine, t, 0.8);
	// Laced lamellar cuirass; the crimson cords show between its rows.
	for (let j = 0; j < 6; j++) {
		const y = 18.6 + j * 5.6;
		const [w, d, z] = at(t, y - 3.2);
		band(b, y - 3.1, w + 0.5, d + 0.5, 1.2, base, z);
		const step = 4 / at(t, y)[0];
		for (let i = -11; i <= 10; i++) {
			const a = i * step + (j % 2) * step * 0.5;
			if (a < -2.1 || a > 1.75) continue;
			const tone = fleck(i * 5 + j * 17);
			scale(
				b,
				body,
				tone < 0.3 ? russet : tone < 0.75 ? copper : '#a5682f',
				a,
				y,
				2.9,
				1.95,
				false,
				0.25
			);
			if (j % 2 && i % 2 === 0) b.oval(shine, on(t, a, y + 0.9, 0.95), 0.5, 0.5, 0.4, 0, 5);
		}
	}
	// Lamellar saddles carry the line of the armour from neck to pauldron.
	const saddle = yoke(
		[
			[26.6, 13.4, 14.4, 55],
			[21.6, 12.8, 13.8, 60.4],
			[15.4, 11, 12, 63.8],
			[10.6, 9.6, 10.2, 66.2]
		],
		14,
		1,
		0
	);
	const across: Skin = (a, v, lift = 0) => saddle(a, v / 21, lift);
	for (const s of sides) {
		const crown = (s * Math.PI) / 2,
			spread = 0.74;
		sheet(
			b,
			leather,
			4,
			10,
			(u, t, lift) => saddle(crown + u * spread, t, lift),
			(u, t) => 0.72 + 0.2 * t - 0.12 * u * u
		);
		for (let j = 0; j < 3; j++) {
			const y = 4.2 + j * 5.8,
				count = 6 - j;
			for (let i = 0; i < count; i++)
				scale(
					b,
					across,
					(i + j) % 3 ? copper : '#995024',
					crown + ((2 * (i + 0.5)) / count - 1) * (spread - 0.06),
					y,
					3.5,
					2.35,
					false,
					0.3
				);
		}
		const edge: Knot[] = [];
		for (let i = 0; i <= 5; i++) edge.push(knot(saddle(crown - spread, i / 5, 0.2), 0.6));
		for (let i = 1; i <= 6; i++) edge.push(knot(saddle(crown + spread * (i / 3 - 1), 1, 0.2), 0.6));
		for (let i = 1; i <= 5; i++) edge.push(knot(saddle(crown + spread, 1 - i / 5, 0.2), 0.6));
		b.sweep(gold, edge, 5);
		ribbon(
			b,
			chest,
			leather,
			[
				[s * 10.6, 59.6, 1.8],
				[s * 13.6, 54, 1.9],
				[s * 13.8, 46.5, 1.7]
			],
			1.4,
			0.6
		);
		cabochon(b, chest(s * 13.8, 49, 2.3), 2, ruby);
		// Fine gilt contour below the breastplate.
		cord(
			b,
			t,
			gold,
			[
				[0, 35.8, 0.3],
				[s * 8, 33.2, 0.55],
				[s * 16, 37, 0.3]
			],
			1.1,
			5
		);
		scroll(b, wrapped(t, s * 0.36, 43, 1.1), shine, 2.4, -s, 0.32, s > 0 ? Math.PI : 0);
	}
	ribbon(
		b,
		chest,
		gold,
		[
			[-14.4, 54.6, 0.9],
			[-7.6, 51, 1.05],
			[0, 49.8, 1.1],
			[7.6, 51, 1.05],
			[14.4, 54.6, 0.9]
		],
		0.9,
		0.6
	);
	ribbon(
		b,
		chest,
		base,
		[
			[-8, 60, 0.9],
			[0, 55, 1.1],
			[8, 60, 0.9]
		],
		0.7,
		0.6
	);
	palmette(b, wrapped(t, 0, 41, 1.1), shine, 3.4);
	// First tier of the tassets flares away from a clean waist.
	const tier: Station[] = [
		[-6, 21.2, 15.8, 0, 0.5],
		[-2, 19.2, 14],
		[5, 14.8, 11.2, 0, 0.8]
	];
	form(b, leather, tier, 22);
	for (let i = -8; i <= 7; i++)
		scale(
			b,
			round(tier),
			i % 3 ? copper : '#995024',
			(i + 0.5) * 0.26,
			-1.4,
			4.4,
			2.3,
			false,
			0.35
		);
	band(b, -6, 21.8, 16.4, 1.3, gold);
	band(b, 10, 14, 11.2, 7.4, leather, 0.2);
	band(b, 13.6, 14.3, 11.5, 1.3, gold, 0.2);
	band(b, 6.4, 14.9, 11.8, 1.3, gold, 0.2);
	for (let i = -4; i <= 4; i++)
		if (Math.abs(i) > 1)
			b.oval(
				brassOld,
				[14 * Math.sin(i * 0.4), 10, 0.2 + 11.2 * Math.cos(i * 0.4)],
				1.3,
				1.3,
				0.7,
				0,
				6
			);
	medallion(b, [0, 9.8, 11.5], 5.6, gem);
	const tail = cloth(
		[
			[-38, 20.4, 17, -1],
			[-14, 18.4, 14.4],
			[4, 14.4, 10.8]
		],
		(a) => -33 - 3.5 * Math.cos(a) ** 2,
		7,
		1
	);
	panel(b, crimson, gold, tail, Math.PI, 1.05, 24);
	// Two gryphons confront one another across a gilt tree of life.
	const field = patch(tail, 19, Math.PI, 0);
	for (const v of [3, 4.6]) {
		const line: Knot[] = [];
		for (let i = -6; i <= 6; i++) line.push(knot(field(i * 3.1, v, 0.1), v > 4 ? 0.34 : 0.55));
		b.sweep(gold, line, 4);
	}
	for (const s of sides) {
		beast(b, (u, v, l = 0) => field(s * 9.4 - s * u, 14 + v, 0.2 + l), 0.98, gold, true);
		for (const x of [2.6, 17.6]) {
			const line: Knot[] = [];
			for (let i = 0; i <= 5; i++) line.push(knot(field(s * x, 5 + i * 4.6, 0.1), 0.4));
			b.sweep(x > 9 ? gold : brassOld, line, 4);
		}
	}
	tendril(b, field, gold, 6, 27, 1.35, 4, 0.36);
}

function scholarTorso(b: Sculpt, t: Station[]) {
	const { gem, pants } = palettes['ibn-sina'];
	const chest = front(t);
	physique(b, teal, t, 0.7, 0.95);
	// Crossed under-robe, curved with the chest.
	const rows = [14, 22, 30, 38, 46, 53, 59, 62];
	const half = [6.8, 7.2, 7.8, 8.6, 9.2, 8.8, 6.6, 5];
	b.loft(
		violet,
		rows.map((y, i) => [
			y,
			half[i],
			3,
			0,
			face(t, 0, y)[2] - 1.9,
			i === 0 ? 0.65 : i === 3 ? 0.88 : 1
		]),
		14
	);
	const lapel = (path: V3[], lift: number) => {
		ribbon(b, chest, violetLit, path, lift, 0.6);
		cord(
			b,
			t,
			gold,
			path.map(([x, y, r]) => [x + r * 0.62, y + r * 0.62, 0.32]),
			lift + 0.5,
			5
		);
	};
	lapel(
		[
			[5.6, 61, 1.5],
			[3.4, 51, 1.7],
			[0.4, 43, 1.3]
		],
		1.3
	);
	lapel(
		[
			[-5.6, 61, 1.5],
			[-2.6, 49, 1.9],
			[2.4, 35, 1.9],
			[6, 21, 1.6]
		],
		1.8
	);
	cord(
		b,
		t,
		pants,
		[
			[-3.6, 61, 0.6],
			[0, 52.6, 1],
			[3.6, 61, 0.6]
		],
		1.7
	);
	for (const s of sides) {
		// Embroidered facing of the open coat: a vine between two gilt cords.
		const facing: V3[] = [
			[s * 8.2, 61, 2],
			[s * 12, 51, 2.4],
			[s * 11.6, 38, 2.3],
			[s * 9.6, 25, 2.1],
			[s * 9.4, 14.5, 2]
		];
		ribbon(b, chest, tealDeep, facing, 1.1, 0.7);
		for (const e of sides)
			cord(
				b,
				t,
				gold,
				facing.map(([x, y, r]) => [x + e * r * 0.95, y, 0.36]),
				1.3,
				4
			);
		const vine: V3[] = [];
		for (let i = 0; i <= 8; i++) {
			const y = 59 - i * 5.4,
				x = y > 51 ? 12 - (y - 51) * 0.36 : y > 38 ? 11.7 : 9.6 + clamp((y - 25) / 13, 0, 1) * 2;
			vine.push([s * x + (i % 2 ? 0.95 : -0.95), y, 0.24]);
		}
		cord(b, t, brassOld, vine, 1.9, 4, 2);
		for (let i = 0; i < 5; i++) {
			const [x, y] = vine[i * 2];
			palmette(b, (u, v) => chest(x + u, y - 1.4 + v, 1.95), shine, 1.75);
		}
		scroll(b, wrapped(t, s * 0.98, 42, 1.1), gold, 3.6, s, 0.42);
	}
	// The yoke embroidery tapers to a point between the shoulder blades.
	arabesque(b, wrapped(t, Math.PI, 47, 0.9), gold, 6);
	palmette(b, wrapped(t, Math.PI, 41, 0.6), gold, 4.6, Math.PI);
	palmette(b, wrapped(t, Math.PI, 34, 0.4), brassOld, 2.6, Math.PI);
	band(b, 10.4, 15.3, 12.3, 8.6, hide, 0.2);
	band(b, 14.4, 15.5, 12.5, 0.9, stitch, 0.2);
	band(b, 9.4, 16, 13, 2.8, leather, 0.2);
	band(b, 4.6, 17, 13.5, 2.4, leather, 0.2);
	for (const [y, x, z] of [
		[9.4, 0, 13.4],
		[4.6, -8.5, 12]
	]) {
		b.oval(gold, [x, y, z], 3, 2.7, 1.1, 0, 10);
		b.oval(leather, [x, y, z + 0.8], 1.8, 1.4, 0.6, 0, 8);
		b.oval(shine, [x, y, z + 1.3], 0.4, 2.1, 0.4, 0, 5);
	}
	for (let i = -4; i <= 4; i++)
		b.oval(
			brassOld,
			[16.1 * Math.sin(i * 0.36 + 0.18), 9.4, 0.2 + 13.1 * Math.cos(i * 0.36 + 0.18)],
			0.6,
			0.6,
			0.6,
			0,
			5
		);
	// Physician's satchel.
	slab(
		b,
		hide,
		[
			[-9, 3.9, -14.8, 11.4],
			[-7.6, 4.8, -14.8, 11.4],
			[2.4, 4.5, -14.4, 11]
		],
		2.6
	);
	slab(
		b,
		leather,
		[
			[-3, 3.4, -14.6, 14.1],
			[2.8, 4.9, -14.4, 13.4]
		],
		0.7
	);
	b.oval(gold, [-14.6, -2.5, 15], 1, 1.2, 0.7, 0, 6);
	// Corked phials.
	for (const [x, y, color, glow] of [
		[-7.6, -4.5, '#11a878', '#8affc6'],
		[-1.8, -5.6, '#8c2fc0', '#e89bff']
	] as const) {
		b.sweep(
			leather,
			[
				[x, 4.6, 13.2, 0.45],
				[x, y + 6, 17.2, 0.45]
			],
			5
		);
		b.loft(
			color,
			[
				[y - 4, 1.5, 1.5, x, 17.4, 0.55],
				[y - 2.8, 2.6, 2.6, x, 17.4, 0.85],
				[y - 0.4, 2.5, 2.5, x, 17.4, 1.1],
				[y + 2.4, 0.95, 0.95, x, 17.4, 1.2],
				[y + 5, 0.95, 0.95, x, 17.4, 1.3]
			],
			10
		);
		band(b, y + 3.4, 1.7, 1.7, 0.9, gold, 17.4, x);
		b.oval(stitch, [x, y + 5.6, 17.4], 1.1, 1, 1.1, 0, 7);
		b.oval(glow, [x - 0.9, y - 1, 19.6], 0.42, 1.4, 0.35, 0, 6);
	}
	// Brass astrolabe on its chain.
	const ax = 10.6,
		ay = -6,
		az = 17;
	b.sweep(
		gold,
		[
			[9.6, 4, 12.4, 0.45],
			[ax, ay + 5.8, az, 0.45]
		],
		5
	);
	for (const [r, th] of [
		[5.7, 0.8],
		[3.2, 0.4]
	]) {
		const rim: Knot[] = [];
		for (let i = 0; i <= 16; i++) {
			const a = (i * Math.PI) / 8;
			rim.push([ax + Math.sin(a) * r, ay + Math.cos(a) * r, az, th]);
		}
		b.sweep(r > 5 ? gold : shine, rim, 5);
	}
	for (let i = 0; i < 4; i++) {
		const a = (i * Math.PI) / 4;
		b.sweep(
			brassOld,
			[
				[ax - Math.sin(a) * 5.4, ay - Math.cos(a) * 5.4, az, 0.34],
				[ax + Math.sin(a) * 5.4, ay + Math.cos(a) * 5.4, az, 0.34]
			],
			4
		);
	}
	jewel(b, [ax, ay, az + 0.3], 1.6, gem);
	// Coat tails, in two gores around a riding vent.
	const tail = cloth(
		[
			[-40, 21.4, 18.6, -1],
			[-18, 18.6, 15, 0],
			[4, 15, 11.6, 0]
		],
		(a) => -35 - 3 * Math.abs(Math.cos(a)),
		7,
		1.2
	);
	for (const s of sides) {
		panel(b, teal, gold, tail, Math.PI + s * 0.55, 0.5, 14);
		// Gilt facing up the vent, and a broad lotus in the corner of each gore.
		const edge: Knot[] = [];
		for (let i = 0; i <= 6; i++)
			edge.push(knot(tail.skin(Math.PI + s * 0.06, 0.7 + tail.rise(Math.PI) * i * 0.15, 0.2), 0.6));
		b.sweep(gold, edge, 4);
		tendril(b, patch(tail, 19, Math.PI + s * 0.2, 0, 0.3), gold, 4, 33, 1.7, 5, 0.42);
		arabesque(b, patch(tail, 20, Math.PI + s * 0.68, 8.4, 0.4), gold, 5.2);
	}
}

export function torso(id: FighterId) {
	const b = new Coat(),
		t = trunks[id];
	neck(b, id);
	collar(b, id);
	if (id === 'rostam') heroTorso(b, t);
	else if (id === 'zahak') kingTorso(b, t);
	else if (id === 'gordafarid') wardenTorso(b, t);
	else scholarTorso(b, t);
	return b;
}

// ---------------------------------------------------------------- sash

export function sash(id: FighterId) {
	const b = new Sculpt();
	// Each belt has its own depth. Seat the silk directly beneath it.
	const seat = id === 'rostam' ? -1.2 : id === 'zahak' ? -1.9 : id === 'gordafarid' ? -2.6 : -2;
	/** Silk leaves the belt in a long curve and bends softly round the body. */
	const hang: Skin = (x, y, lift = 0) => [
		x,
		y,
		seat +
			7.4 * (1 - Math.exp(y / 20)) -
			0.011 * x * x +
			0.85 * crest(0.85 * x + 0.06 * y - 1.2) * clamp(-y / 24, 0, 1) +
			lift
	];
	/** One tapering length. Tip is the hem at its centre, side at its corners. */
	const fall = (
		color: string,
		[top, side, tip]: V3,
		[narrow, wide]: [number, number],
		x = 0,
		layer = 0
	): Weave => {
		const weave: Weave = (u, t, lift) => {
			const low = side + (tip - side) * (1 - Math.abs(u));
			return hang(x + u * (wide + (narrow - wide) * t), low + (top - low) * t, layer + lift);
		};
		sheet(
			b,
			color,
			6,
			10,
			weave,
			(u, t) => (0.86 + 0.18 * t) * (1 + 0.2 * Math.sin(5 * u + 1.4 * t))
		);
		return weave;
	};
	/** A continuous cord down both selvedges and across the hem. */
	const bind = (weave: Weave, color: string, r: number, inset: number) => {
		const e = 1 - inset,
			low = inset * 0.4;
		const knots: Knot[] = [];
		for (let i = 0; i <= 4; i++) knots.push(knot(weave(-e, 0.96 + ((low - 0.96) * i) / 4, 0.3), r));
		for (let i = 1; i <= 5; i++) knots.push(knot(weave(e * (i / 3 - 1), low, 0.3), r));
		for (let i = 0; i <= 4; i++) knots.push(knot(weave(e, low + ((0.96 - low) * i) / 4, 0.3), r));
		b.sweep(color, knots, 4);
	};
	const motif =
		(x: number, y: number, lift: number): Skin =>
		(u, v, l = 0) =>
			hang(x + u, y + v, lift + l);
	const tassels = (x: number, y: number, w: number, count: number, lift: number) => {
		for (let i = 0; i < count; i++) {
			const u = (2 * i) / (count - 1) - 1;
			tuft(
				b,
				i % 2 ? gold : shine,
				hang(x + u * w, y + 0.4, lift),
				hang(x + u * w * 1.06, y - 5.4 - (i % 2) * 0.7, lift + 0.3),
				0.95
			);
		}
	};

	if (id === 'rostam') {
		// Two lengths of lapis silk, the longer one hanging behind.
		bind(fall(sapphireDeep, [-1, -43, -43], [3.4, 5], -4, -1.3), gold, 0.5, 0.08);
		tassels(-4, -43, 4.6, 6, -1.2);
		palmette(b, motif(-4.4, -38.5, -0.9), brassOld, 2.6);
		const over = fall(sapphire, [0, -34, -34], [5, 7], 1.4, 0.4);
		bind(over, gold, 0.55, 0.05);
		bind(over, brassOld, 0.26, 0.22);
		tassels(1.4, -34, 6.6, 8, 0.6);
		for (const [y, size] of [
			[-11, 2.3],
			[-18.4, 2.9],
			[-26.6, 3.5]
		]) {
			palmette(b, motif(1.4, y, 0.75), shine, size);
			palmette(b, motif(1.4, y, 0.75), gold, size * 0.62, Math.PI);
		}
		for (const s of sides)
			for (const y of [-14.8, -22.6])
				scroll(b, motif(1.4 + s * 2.7, y, 0.7), brassOld, 1.35, -s, 0.24, s > 0 ? Math.PI : 0);
		// Gathered knot, kept low so the belt buckle above stays readable.
		b.oval(sapphire, [0.6, -3, 0.2], 4.4, 2.5, 2.3, 0.12, 12);
		for (const s of sides)
			b.sweep(
				s > 0 ? sapphire : sapphireDeep,
				[
					[s * 7.4, 0, -1.2, 0.8],
					[s * 3, -2.6, 1.4, 1.5],
					[-s * 1.6, -6.4, 1.9, 0.3]
				],
				6
			);
	} else if (id === 'zahak') {
		// A pointed royal pendant emerges beneath the armoured tongue.
		const silk = fall(crimson, [0, -33, -46], [6.4, 9], 0, -0.7);
		bind(silk, gold, 0.6, 0.05);
		bind(silk, brassOld, 0.28, 0.2);
		beast(b, motif(0, -32.4, -0.3), 0.72, gold, true);
		palmette(b, motif(0, -41, -0.35), gold, 2.2, Math.PI);
		const tongue = fall('#211e32', [1.5, -19, -25], [5.6, 7.4], 0, 0.6);
		for (let j = 0; j < 4; j++)
			for (let i = -2; i <= 2; i++) {
				const x = (i + (j % 2 ? 0.5 : 0)) * 2.9;
				if (Math.abs(x) > 6.2) continue;
				scale(b, motif(0, 0, 0.7), dragon[(i + j + 6) % 3], x, -18 + j * 4.7, 3.1, 1.75);
			}
		bind(tongue, gold, 0.75, 0.03);
	} else if (id === 'gordafarid') {
		const silk = fall(palettes[id].base, [0, -34, -45], [6.4, 10], 0, -0.6);
		bind(silk, gold, 0.65, 0.04);
		bind(silk, brassOld, 0.3, 0.18);
		beast(b, motif(-0.4, -29.6, -0.2), 0.96, gold, true);
		palmette(b, motif(0, -39.4, -0.25), gold, 2.4, Math.PI);
		// Lamellar tongue between the two tassets.
		const tongue = fall(leather, [1.5, -17.5, -17.5], [5.6, 6.8], 0, 0.5);
		for (let j = 0; j < 3; j++)
			for (let i = -2; i <= 2; i++)
				scale(
					b,
					motif(0, 0, 0.65),
					(i + j) % 2 ? copper : '#995024',
					i * 2.55,
					-13.2 + j * 5.2,
					2.9,
					1.25,
					false
				);
		bind(tongue, gold, 0.6, 0.02);
	} else {
		// Skirt of the under-robe, wrapped left over right.
		const robe = fall(violet, [0, -41, -41], [6.6, 10.6]);
		bind(robe, gold, 0.55, 0.03);
		for (const [x, r] of [
			[1.6, 0.4],
			[5.4, 0.4]
		])
			ribbon(
				b,
				hang,
				gold,
				[
					[x * 0.75, -1, r],
					[x * 0.9, -18, r],
					[x, -34.4, r]
				],
				0.35,
				0.3
			);
		ribbon(
			b,
			hang,
			gold,
			[
				[-9.6, -34.4, 0.4],
				[0, -34.4, 0.4],
				[9.6, -34.4, 0.4]
			],
			0.35,
			0.3
		);
		for (let i = -3; i <= 3; i++) palmette(b, motif(i * 2.85, -38.2, 0.35), brassOld, 1.7);
		for (let i = 0; i < 5; i++)
			palmette(b, motif(2.9 + i * 0.12, -9 - i * 5.4, 0.35), brassOld, 1.5, i % 2 ? Math.PI : 0);
		b.oval(violet, [0, -2, -0.8], 6, 2.2, 1.8, 0, 12);
	}
	return b;
}

// ---------------------------------------------------------------- arms

// Both parts close on a hemisphere in world space. Account for the
// fighter's shoulder width and the different longitudinal scale of each
// segment, so a bent elbow does not split into two offset points.
function armMuscle(b: Sculpt, id: FighterId, k: number, core: Station[], upper: boolean) {
	const { skin, build } = palettes[id];
	// Rostam's arms are the thickest in the roster, so cut them more deeply.
	const power = id === 'rostam' ? 1.36 : id === 'zahak' ? 1.05 : 1;
	const joint = upper ? -35 : 0,
		cap = 6,
		radius = k * 6.45;
	const depth = (radius * (0.9 * build) * 35) / (upper ? 35.5 : 32.5);
	const steps = upper ? 21 : 17;
	b.strip(skin, steps + cap + 1, 24, (i, a, p) => {
		const ring = upper ? i - cap : i;
		if (upper ? ring <= 0 : ring >= steps) {
			const angle = ((upper ? ring : ring - steps) * Math.PI) / (2 * cap);
			const r = radius * Math.cos(angle);
			p.set(r * Math.sin(a), joint + depth * Math.sin(angle), r * Math.cos(a));
			return 0.87;
		}
		const y = upper ? joint + (45 * ring) / steps : -35.5 * (1 - ring / steps);
		const [w, d, z] = at(core, y);
		const fade = clamp(Math.abs(y - joint) / 6, 0, 1);
		const lobe = (center: number, spread: number, axis: number, focus: number) =>
			Math.exp(-(((y - center) / spread) ** 2) + focus * (Math.cos(a - axis) - 1));
		const mass =
			power *
			(upper
				? 1.85 * lobe(-19.5, 7.6, 0.88, 3.5) +
					1.45 * lobe(-15, 9.6, -1.26, 2.8) +
					1.25 * lobe(-4.5, 7, -0.25, 2) +
					0.6 * lobe(-27, 5, -0.21, 4.2) -
					0.85 * lobe(-18.5, 8, 0.04 + 0.033 * (y + 18), 12) -
					0.5 * lobe(-10.5, 2.6, 0.9, 3)
				: 1.05 * lobe(-9.5, 7, 1.18 + y * 0.031, 4) +
					0.75 * lobe(-6.5, 7, -0.95, 3) -
					0.42 * lobe(-10, 5, 0.09 + y * 0.025, 12));
		p.set(k * (w + mass * fade) * Math.sin(a), y, k * (z + (d + mass * fade) * Math.cos(a)));
		return 0.87 + fade * (0.064 + 0.12 * mass + 0.045 * Math.cos(a));
	});
}

export function upperArm(id: FighterId) {
	const b = new Coat(),
		{ base } = palettes[id];
	const k = id === 'rostam' ? 1.14 : id === 'gordafarid' ? 0.88 : id === 'zahak' ? 1 : 0.94;
	if (id === 'ibn-sina') {
		const sleeve: Station[] = [
			[-33, 3, 3, 0, 0.5],
			[-28, 7.2, 7.4, 0, 0.75],
			[-26, 8.2, 8.4],
			[-16, 9, 9.3, 0, 0.92],
			[-7, 9.9, 10.1],
			[0, 10.3, 10.4, 0, 1.08],
			[5, 8.7, 8.8],
			[8.5, 5.4, 5.4],
			[10, 2, 2]
		];
		wrung(b, teal, sleeve, -10, 0.85);
		// Wide outer sleeve, open above the elbow.
		const bell = cloth(
			[
				[-36, 13.2, 13.4],
				[-28, 11.6, 11.8],
				[-19, 10.2, 10.4],
				[-11, 9.2, 9.4]
			],
			(a) => -32 - 1.2 * Math.cos(a),
			6,
			1
		);
		drape(b, teal, bell, 48, 5);
		border(b, gold, bell, -0.2, 1.1, 48);
		border(b, gold, bell, 5.4, 6.1, 48);
		for (let i = 0; i < 8; i++)
			palmette(b, patch(bell, 12.4, (i * Math.PI) / 4, 2.2), i % 2 ? brassOld : gold, 2.5);
		arabesque(b, wrapped(sleeve, 0, -4.4, 0.9), brassOld, 3.2);
		return b;
	}
	const core: Station[] = [
		[-35, 6.45, 6.45],
		[-32, 6.45, 6.5],
		[-29, 6.75, 6.9],
		[-25, 7.4, 7.7],
		[-21, 8, 8.35],
		[-17, 8.15, 8.55],
		[-13, 8.05, 8.45],
		[-9, 8.45, 8.85],
		[-4, 9.4, 9.5],
		[0, 9.55, 9.6],
		[4, 8.75, 8.9],
		[7, 7.1, 7.3],
		[9, 4.7, 4.7],
		[10, 1.8, 1.8]
	];
	armMuscle(b, id, k, core, true);
	if (id === 'rostam') {
		// Turn the spotted hide over the shoulder joint so the deltoid stays
		// covered even when his shoulder protracts in a full cross.
		const ruff: Station[] = [
			[-13, 13, 13.1],
			[-8, 14.5, 14.7],
			[0, 15.2, 15.4],
			[6, 13.4, 13.5],
			[10, 9.8, 9.9],
			[12.4, 5.2, 5.4],
			[13.1, 1.4, 1.5]
		];
		const surface = (a: number, y: number) => on(ruff, a, y);
		spottedHide(b, surface, '#c78b52', 10, -13, 13, 9);
		for (let i = 0; i < 184; i++) {
			const a = (Math.PI * 2 * (i + fleck(i))) / 184;
			const y = -13 + fleck(i + 300) * 8;
			b.lock(
				hair(i, leopard(a, y / 8.6 + 9, 10) < 0.26),
				surface(a, y),
				a,
				5 + fleck(589 + i) * 4,
				i,
				0.11 * Math.sin(a * 5)
			);
		}
		return b;
	}
	if (id === 'gordafarid') {
		const cuff = cloth(
			[
				[-22, 11.6, 12],
				[-14, 10.2, 10.6],
				[-6, 8.6, 8.9]
			],
			(a) => -20 - 0.8 * Math.cos(a),
			5,
			0.8
		);
		drape(b, base, cuff, 40, 3);
		border(b, gold, cuff, -0.2, 0.9, 40);
		// Three laced lames spread like eaves from the point of the shoulder.
		for (let tier = 2; tier >= 0; tier--) {
			const y = 1.6 - tier * 5.2,
				r = 13.3 - tier * 0.55;
			const plate: Station[] = [
				[y - 4.2, r + 1, r + 1, 0, 0.5],
				[y - 0.6, r - 0.3, r - 0.3],
				[y + 3.4, r - 2.4, r - 2.4, 0, 1.05],
				[y + 6.8, tier ? 8.2 : 5.6, tier ? 8.2 : 5.6],
				[y + 8.4, tier ? 6.4 : 1.4, tier ? 6.4 : 1.4]
			];
			form(b, leather, plate, 20);
			// The lames are laced all the way round, as either face may lead.
			for (let i = 0; i < 16; i++)
				scale(
					b,
					round(plate),
					(i + tier) % 3 ? copper : '#995024',
					((i + (tier % 2) / 2) * Math.PI) / 8,
					y - 0.8,
					3.3,
					2.45,
					false,
					0.3
				);
			band(b, y - 4.2, r + 1.45, r + 1.45, 1);
		}
		cabochon(b, [0, 5.2, 10.9], 1.7, ruby);
		return b;
	}
	// Zahak: a fitted scale sleeve below the mantle, bound in gold.
	const sleeve: Station[] = [
		[-18, 10.4, 10.7, 0, 0.6],
		[-13, 10.3, 10.7],
		[-4, 10.9, 11],
		[4, 9.7, 9.8],
		[8, 6, 6],
		[10.2, 2, 2]
	];
	form(b, '#201d31', sleeve, 18);
	for (let j = 0; j < 4; j++)
		for (let i = -5; i <= 5; i++)
			scale(
				b,
				round(sleeve),
				dragon[Math.floor(3 * fleck(i * 11 + j * 29))],
				i * 0.4 + (j % 2) * 0.2,
				-12 + j * 4.3,
				3,
				2.2
			);
	band(b, -17, 11.1, 11.4, 2.6);
	band(b, -19.2, 10.5, 10.8, 1.2, crimson);
	for (let i = -3; i <= 3; i++)
		b.oval(dark, [11.2 * Math.sin(i * 0.46), -17, 11.5 * Math.cos(i * 0.46)], 0.7, 0.7, 0.4, 0, 5);
	return b;
}

export function forearm(id: FighterId) {
	const b = new Sculpt(),
		{ pants } = palettes[id];
	const hero = id === 'rostam',
		king = id === 'zahak',
		scholar = id === 'ibn-sina';
	const k = hero ? 1.14 : id === 'gordafarid' ? 0.88 : king ? 1 : 0.93;
	const core: Station[] = [
		[-35.5, 2.65, 2.55],
		[-33, 4.35, 3.85],
		[-25, 5.2, 5],
		[-15, 6.9, 6.8],
		[-11, 7.35, 7.2],
		[-8, 7.5, 7.35],
		[-5, 7.25, 7.15],
		[-2, 6.7, 6.6],
		[0, 6.45, 6.45]
	];
	armMuscle(b, id, k, core, false);
	// Bound wrist bridges the rolled hand and the rigid vambrace.
	band(b, -34.5, 4.65 * k, 4.45 * k, 3.8, king ? bronze : hide);
	band(b, -35.6, 4.85 * k, 4.65 * k, 0.65, king ? shine : brassOld);
	if (scholar) {
		// The violet robe continues through the elbow and opens at the wrist.
		const bell = cloth(
			[
				[-29, 15.8, 16],
				[-22, 13, 13.2],
				[-14, 10.2, 10.4],
				[-5, 8.4, 8.5],
				[0, 7.6, 7.6],
				[3, 6.9, 6.9],
				[5.4, 4.8, 4.8],
				[6.7, 0.8, 0.8]
			],
			(a) => -24.6 - 1.8 * Math.cos(a),
			6,
			1.25
		);
		drape(b, violet, bell, 48, 11);
		border(b, gold, bell, -0.2, 1.2, 48);
		border(b, gold, bell, 6, 6.8, 48);
		for (let i = 0; i < 10; i++)
			palmette(b, patch(bell, 14, (i * Math.PI) / 5, 2.6), i % 2 ? gold : brassOld, 2.7);
		// Linen under-sleeve and a bound wrist.
		form(
			b,
			pants,
			[
				[-30.6, 5.4, 5, 0, 0.62],
				[-28.5, 6.6, 6.2, 0, 0.9],
				[-20, 7.4, 7.2, 0, 0.7]
			],
			16
		);
		band(b, -31.4, 5.2, 4.8, 1.8, hide);
		return b;
	}
	const r = k * (hero ? 1.15 : id === 'gordafarid' ? 1.06 : 1);
	const bracer: Station[] = [
		[-33, 5.4 * r, 5 * r, 0, 0.75],
		[-29, 5.9 * r, 5.6 * r],
		[-21, 7.5 * r, 7.4 * r],
		[-15, 8.8 * r, 8.7 * r, 0, 1.1],
		[-13, 9.2 * r, 9.1 * r, 0, 1.1]
	];
	form(b, hero ? '#4d2a20' : king ? brass : leather, bracer, 22);
	// Rostam's cuffs are heavy castings with a proud, rolled lip.
	const lip = hero ? 1.05 : 0.6;
	for (const [y, h, color] of [
		[-32.6, hero ? 2.6 : 1.9, gold],
		[-30.2, 0.7, brassOld],
		[-16.6, 0.7, brassOld],
		[-13.8, hero ? 3 : 2.1, gold]
	] as const) {
		const [w, d] = at(bracer, y);
		band(b, y, w + lip, d + lip, h, color);
	}
	for (let i = -3; i <= 3; i++) {
		const a = i * 0.46;
		b.oval(shine, on(bracer, a, -13.8, lip + 0.1), 0.55, 0.55, 0.5, 0, 5);
		b.oval(shine, on(bracer, a, -32.6, lip + 0.1), 0.45, 0.45, 0.4, 0, 5);
	}
	if (hero) {
		// Rostam's lion is worked directly into the curved leather. It is
		// inverted here, as up runs towards the wrist in guard.
		beast(b, wrapped(bracer, 0, -23.2, 0.4), 0.96, shine, false, -1);
		for (const s of sides) {
			fold(b, bracer, gold, s * 0.86, s * 1.08, -29.6, -17.2, 0.5, 0.25);
			scroll(b, wrapped(bracer, s * 1.62, -20.4, 0.3), gold, 2.5, s, 0.42);
			scroll(b, wrapped(bracer, s * 1.62, -26.2, 0.3), gold, 1.9, -s, 0.36, 3);
		}
	} else {
		const metal = king ? shine : gold;
		cord(
			b,
			bracer,
			metal,
			[
				[0, -30, 0.2],
				[0, -26, 0.8],
				[0, -17.4, 0.25]
			],
			0.35,
			5
		);
		for (const s of sides) {
			scroll(b, wrapped(bracer, s * 0.5, -19.8, 0.3), metal, 2.6, s, 0.46, 1);
			scroll(b, wrapped(bracer, s * 0.46, -25.8, 0.3), gold, 1.9, -s, 0.4, 4);
			fold(b, bracer, king ? dark : brassOld, s * 0.98, s * 1.45, -29.6, -17, 0.55, 0.1);
			// A small flared wing protects the elbow.
			tuft(b, gold, on(bracer, s * 1.57, -14.6, 0), [s * 10.4 * r, -8, 0], 1.3);
		}
		cabochon(b, on(bracer, 0, -22.8, 0.4), 1.7, palettes[id].gem);
	}
	return b;
}

// ---------------------------------------------------------------- legs

/** Radius of each fighter's sharovar at the thigh, and where it billows. */
const sharovar: Record<FighterId, [number, number]> = {
	rostam: [13, 14.6],
	zahak: [11.9, 12.6],
	gordafarid: [12.3, 15.2],
	'ibn-sina': [12, 14.2]
};

/** Full trousers which billow over the knee and are drawn into the boot.
 * Every crease is carved into the one surface: diagonals dragged from the
 * hip, slack swags above the knee, then tight gathers at the boot. */
function trousers(b: Sculpt, id: FighterId) {
	const [t, k] = sharovar[id];
	const leg: Station[] = [
		[-56, 2.5, 2.5, 0, 0.42],
		[-53, 0.56 * k, 0.58 * k, 0, 0.55],
		[-49.5, 0.84 * k, 0.86 * k, 0, 0.78],
		[-45, 0.98 * k, k, 0, 1],
		[-39.5, k, 1.03 * k, 0, 1.1],
		[-33, 0.6 * k + 0.4 * t, 0.62 * k + 0.4 * t, 0, 0.98],
		[-25, 0.98 * t, 1.01 * t, 0, 0.96],
		[-15, t, 1.02 * t],
		[-6, 0.98 * t, 0.99 * t],
		[1, 0.83 * t, 0.83 * t, 0, 0.85],
		[7, 0.48 * t, 0.48 * t, 0, 0.7]
	];
	const rows = 21;
	b.strip(palettes[id].pants, rows + 1, 54, (i, a, p) => {
		const y = -56 + (63 * i) / rows;
		const [w, d, z, shade] = at(leg, y);
		const gather = swell(y, -48, 6) * crest(9 * a + 0.5 * Math.sin(2 * a)),
			drag = swell(y, -26, 11) * crest(3 * a + 0.2 * y),
			swag = swell(y, -38, 7) * crest(0.5 * (y + 4 * Math.cos(a - 0.5))),
			quad = swell(y, -19, 11) * Math.exp(2 * (Math.cos(a - 0.35) - 1));
		const r = 0.95 * gather + 0.7 * drag + 0.6 * swag + 0.8 * quad;
		p.set((w + r) * Math.sin(a), y, z + (d + r) * Math.cos(a));
		return shade * (1 + 0.2 * gather + 0.15 * drag + 0.12 * swag);
	});
}

export function thigh(id: FighterId) {
	const b = new Coat();
	trousers(b, id);
	if (id === 'rostam') {
		// The coat hugs the hip, then opens into a shallow bell.
		const coat: Station[] = [
			[-30, 18.6, 18.8],
			[-22, 17.2, 17.4],
			[-12, 15.5, 15.7],
			[-3, 13.2, 13.2],
			[5, 7.6, 7.6]
		];
		const skirt: Place = (a, y) => {
			const open = clamp((4 - y) / 34, 0, 1);
			return on(
				coat,
				a,
				y + open * (0.9 * Math.sin(6 * a) + 0.34 * Math.sin(13 * a)),
				open * (1.15 * crest(a * 7 + y * 0.07) + 0.3 * Math.sin(13 * a))
			);
		};
		spottedHide(b, skirt, '#b47b48', 10, -30, 5, 6);
		fringe(b, skirt, 10, -30.6, 6);
	} else if (id === 'zahak') {
		// Crimson lappets show through the clefts of the scale tassets.
		const silk = cloth(
			[
				[-38, 16.6, 16.8],
				[-24, 14.8, 15],
				[-8, 13.2, 13.4],
				[3, 8.4, 8.4]
			],
			petals(-28.5, 5.5, 2, Math.PI / 2),
			8,
			0.75
		);
		drape(b, crimson, silk, 64, 4);
		border(b, gold, silk, -0.2, 0.9, 64);
		const tasset = cloth(
			[
				[-32, 18.4, 18.6],
				[-20, 16.4, 16.6],
				[-8, 14.2, 14.4],
				[0, 11.6, 11.6],
				[4, 7.8, 7.8]
			],
			petals(-18.5, 8.5, 2),
			8,
			0.3
		);
		drape(b, '#211e32', tasset, 48, 5);
		for (let j = 0; j < 4; j++)
			for (let i = -5; i <= 4; i++)
				scale(
					b,
					tasset.skin,
					dragon[Math.floor(3 * fleck(i * 13 + j * 37))],
					i * 0.34 + (j % 2) * 0.17,
					5.4 + j * 4.5,
					3.4,
					2.8
				);
		border(b, gold, tasset, -0.2, 1.9);
		for (const s of sides) seam(b, gold, tasset, (s * Math.PI) / 4, 0.5);
	} else if (id === 'gordafarid') {
		// Four parted silk lappets with a gryphon facing outwards.
		const silk = cloth(
			[
				[-38, 18.4, 18.6],
				[-26, 16.2, 16.4],
				[-12, 14.2, 14.4],
				[-2, 11.8, 11.8],
				[4, 7.6, 7.6]
			],
			petals(-29.5, 7, 2),
			8,
			0.6
		);
		drape(b, crimson, silk, 64, 6);
		border(b, gold, silk, -0.2, 1.3, 64);
		border(b, gold, silk, 2.9, 3.5, 64);
		for (let i = 0; i < 4; i++) seam(b, gold, silk, Math.PI / 4 + (i * Math.PI) / 2, 0.45);
		beast(b, patch(silk, 15, 0, 11.2, 0.2), 0.74, gold, true);
		for (const s of sides) palmette(b, patch(silk, 15, (s * Math.PI) / 2, 6), gold, 4);
		for (const [y, r] of [
			[-14, 15.4],
			[-7.4, 14.4]
		]) {
			const plate: Station[] = [
				[y - 4, r + 1.5, r + 1.6, 0, 0.5],
				[y, r, r + 0.1],
				[y + 6, r - 2.4, r - 2.4, 0, 0.8]
			];
			form(b, leather, plate, 24);
			for (let i = -7; i <= 6; i++)
				scale(
					b,
					round(plate),
					i % 3 ? copper : '#995024',
					(i + (y < -10 ? 0.5 : 0)) * 0.32,
					y - 0.5,
					3.4,
					2.5,
					false,
					0.3
				);
			band(b, y - 4, r + 2, r + 2.1, 1.1);
		}
	} else {
		// Long riding coat. Broad front and back gores part at the side vents.
		const coat = cloth(
			[
				[-40, 19.2, 19.6],
				[-30, 17, 17.3],
				[-18, 14.9, 15.1],
				[-6, 13.1, 13.2],
				[1, 10.4, 10.4],
				[5, 6.8, 6.8]
			],
			petals(-32, 5.5, 1),
			7,
			1.35
		);
		drape(b, teal, coat, 64, 8);
		border(b, gold, coat, -0.2, 1.3, 64);
		border(b, gold, coat, 5.6, 6.3, 64);
		for (let i = -3; i <= 3; i++) palmette(b, patch(coat, 18, i * 0.38, 2.4), brassOld, 2.6);
		arabesque(b, patch(coat, 16, 0, 12.6), gold, 6.4);
		tendril(b, patch(coat, 15, 0, 0), gold, 19, 32, 1.7, 3, 0.42);
		for (const s of sides) {
			arabesque(b, patch(coat, 16, s * 1.02, 11), gold, 4.6);
			seam(b, gold, coat, (s * Math.PI) / 2, 0.75);
		}
	}
	return b;
}

interface Boot {
	/** Width of the whole boot, and depth of the creases at the ankle. */
	girth: number;
	slouch: number;
	upper: string;
	turn: string;
	rim: string;
	tooling: string;
}
const boots: Record<FighterId, Boot> = {
	rostam: {
		girth: 1.2,
		slouch: 0.95,
		upper: '#4a261c',
		turn: hide,
		rim: gold,
		tooling: stitch
	},
	zahak: { girth: 1, slouch: 0.2, upper: leather, turn: leather, rim: gold, tooling: shine },
	gordafarid: { girth: 1.12, slouch: 0.45, upper: leather, turn: hide, rim: gold, tooling: gold },
	'ibn-sina': {
		girth: 1.06,
		slouch: 0.9,
		upper: '#54291b',
		turn: '#744029',
		rim: '#8f5733',
		tooling: '#a5683f'
	}
};

/** Boot leather: a full calf above creases which have settled at the ankle. */
function shaftOf(b: Sculpt, color: string, table: Station[], slouch: number) {
	b.strip(color, 21, 28, (i, a, p) => {
		// Two thirds of the rows go to the creases.
		const y = i < 14 ? -49 + 1.5 * i : -28 + ((i - 14) * 26) / 6;
		const [w, d, z, shade] = at(table, y);
		const calf = swell(y, -17, 8) * Math.exp(-2.4 * (1 + Math.cos(a))),
			crush =
				swell(y, -37.5, 6.5) * crest(0.9 * y + 1.9 * Math.cos(a - 0.5) + 0.7 * Math.sin(2 * a));
		const r = 0.8 * calf + slouch * crush;
		p.set((w + r) * Math.sin(a), y, z + (d + r) * Math.cos(a));
		return shade * (1 + 0.24 * slouch * crush);
	});
}

/** Zahak's greave: one keeled plate that rises to a point below the knee. */
function greave(b: Sculpt) {
	const plate: Station[] = [
		[-43.5, 6.6, 7.6, 0, 0.5],
		[-41.5, 7.2, 8.4, 0, 0.85],
		[-36, 6.7, 7.9, 0, 0.8],
		[-29, 7.6, 8.8, -0.4, 0.84],
		[-21, 9.2, 10.3, -0.9, 0.92],
		[-14, 9.5, 10.5, -0.9, 0.86],
		[-8, 9.7, 10.5, -0.6, 0.92],
		[-4.5, 10.6, 11.2, -0.4, 1.05],
		[-3.6, 8.6, 9.2, -0.4, 0.45]
	];
	const last = plate.length - 1;
	const peak = (a: number) => 3.2 * Math.exp(3 * (Math.cos(a) - 1));
	const keel = (a: number) => Math.exp(9 * (Math.cos(a) - 1));
	b.strip(brass, plate.length, 28, (i, a, p) => {
		const [y, w, d, z = 0, shade = 1] = plate[i];
		const r = 0.9 * keel(a);
		p.set(
			(w + r) * Math.sin(a),
			y + (i >= last - 1 ? peak(a) : i === last - 2 ? 0.4 * peak(a) : 0),
			z + (d + r) * Math.cos(a)
		);
		return shade * (1 + 0.16 * keel(a));
	});
	const rim: Knot[] = [];
	for (let i = 0; i <= 28; i++) {
		const a = (i * Math.PI) / 14,
			r = 0.2 + 0.9 * keel(a);
		rim.push([(10.6 + r) * Math.sin(a), -4.5 + peak(a), -0.4 + (11.2 + r) * Math.cos(a), 0.85]);
	}
	b.sweep(gold, rim, 5);
	band(b, -10.6, 10.3, 11.7, 1.2, gold, -0.6);
	band(b, -38.4, 7.4, 9.1, 0.9, gold);
	band(b, -41.8, 7.9, 9.5, 1.9, gold);
	b.sweep(
		shine,
		[
			[0, -37.5, 8.7, 0.2],
			[0, -29, 9.5, 0.5],
			[0, -20.5, 10.6, 0.6],
			[0, -12, 10.9, 0.25]
		],
		5
	);
	for (const s of sides) {
		tendril(b, wrapped(plate, s * 0.62, 0, 0.4), gold, -36, -12.6, 2.2, 4, 0.5);
		tendril(b, wrapped(plate, s * 1.75, 0, 0.1), gold, -35, -12.6, 2.4, 3, 0.45);
	}
	palmette(b, wrapped(plate, 0, -8.4, 1.1), shine, 3);
}

/** Boots are cut for each fighter. Without one, returns the plain pattern. */
export function shin(id?: FighterId) {
	if (!id) return splintedShin();
	const b = new Sculpt(),
		{ girth: k, slouch, upper, turn, rim, tooling } = boots[id];
	const fit = (table: Station[]) =>
		table.map(([y, w, d, z = 0, shade = 1]): Station => [y, w * k, d * k, z, shade]);
	const calf = fit([
		[-49, 5.2, 5.8, 0, 0.6],
		[-44, 5.6, 6.4, 0, 0.9],
		[-39, 5.8, 6.7, 0, 0.9],
		[-32, 6.5, 7.3, -0.3],
		[-24, 8, 8.9, -0.9, 1.1],
		[-16, 8.7, 9.5, -1],
		[-9, 8.3, 9, -0.5, 0.85],
		[-2, 7, 7.2, 0, 0.55]
	]);
	shaftOf(b, upper, calf, slouch);
	if (id === 'zahak') {
		greave(b);
		return b;
	}
	// The top of the boot is turned down over the calf and bound at both edges.
	const cuff = fit([
		[-17.4, 8.9, 9.7, -0.9, 0.45],
		[-15.6, 9.6, 10.4, -0.8, 0.92],
		[-8, 10.5, 11.1, -0.5, 1.12],
		[-5.6, 8.8, 9.4, -0.5, 0.45]
	]);
	form(b, turn, cuff, 26);
	for (const y of [-15.8, -7.2]) {
		const [w, d, z] = at(cuff, y);
		band(b, y, w + 0.5, d + 0.5, 1.7, rim, z);
	}
	for (let i = 0; i < 8; i++)
		scroll(
			b,
			wrapped(cuff, (i * Math.PI) / 4, -11.5, 0.25),
			i % 2 ? tooling : rim,
			2.4,
			i % 2 ? -1 : 1,
			0.44
		);
	if (id === 'gordafarid') {
		// Gilt vines climb the shin and both flanks from a slim ankle ring.
		tendril(b, wrapped(calf, 0, 0, 0.4), gold, -37, -18.6, 2, 4, 0.45);
		for (const s of sides)
			tendril(b, wrapped(calf, s * 1.5, 0, 0.35), gold, -33, -18.6, 2.1, 2, 0.42);
		const [w, d, z] = at(calf, -38.6);
		band(b, -38.6, w + 0.9, d + 0.9, 1.1, gold, z);
	} else {
		// Low relief worked into the leather, clear of the creases.
		for (const s of sides)
			tendril(b, wrapped(calf, s * 1.05, 0, 0.1), tooling, -30, -18.8, 2.2, 2, 0.42);
	}
	if (id === 'rostam') {
		const [w, d, z] = at(calf, -30.6);
		band(b, -30.6, w + 0.7, d + 0.7, 2.3, hide, z);
		b.oval(gold, face(calf, -3.4, -30.6, 1), 1.9, 1.8, 0.8, 0, 8);
		b.oval(leather, face(calf, -3.4, -30.6, 1.6), 0.95, 0.85, 0.45, 0, 6);
	}
	return b;
}

function splintedShin() {
	const b = new Sculpt();
	const shaft: Station[] = [
		[-49, 5.2, 5.8, 0, 0.65],
		[-44, 5.5, 6.3],
		[-39, 5.8, 6.7, 0, 0.8],
		[-32, 6.5, 7.3, -0.3],
		[-24, 8, 8.9, -0.9, 1.1],
		[-16, 8.7, 9.5, -1],
		[-9, 8.3, 9, -0.5, 0.85],
		[-2, 7, 7.2, 0, 0.55]
	];
	form(b, leather, shaft, 18);
	// Close-fitting turned cuff with a chased border.
	const cuff: Station[] = [
		[-17, 9.1, 9.9, -0.9, 0.45],
		[-14.8, 9.7, 10.5, -0.8],
		[-8, 10.4, 11, -0.5, 1.1],
		[-6, 8.8, 9.4, -0.5, 0.45]
	];
	form(b, hide, cuff, 20);
	band(b, -15.4, 10, 10.8, 1.5, gold, -0.8);
	band(b, -7.6, 10.7, 11.3, 1.5, gold, -0.5);
	for (let i = -3; i <= 3; i++)
		scroll(b, wrapped(cuff, i * 0.56, -11.4, 0.2), i % 2 ? stitch : gold, 2, i % 2 ? -1 : 1, 0.4);
	// Slender greave splint rising to a point over the shin.
	b.loft(
		'#8a5321',
		[
			[-40, 0.7, 0.8, 0, 5.8, 0.7],
			[-33, 2.6, 1.5, 0, 5.8],
			[-25, 4.6, 2, 0, 6.5, 1.1],
			[-19, 4.1, 1.8, 0, 7.4],
			[-16.4, 2.2, 1.2, 0, 8]
		],
		10
	);
	for (const s of sides) {
		cord(
			b,
			shaft,
			gold,
			[
				[0, -40.5, 0.3],
				[s * 2.7, -32.5, 0.5],
				[s * 4.8, -24.5, 0.65],
				[s * 3.8, -17, 0.5]
			],
			0.6,
			5
		);
		scroll(
			b,
			(u, v) => [s * 1.9 + u, -24 + v, 8.5 - (s * 1.9 + u) ** 2 * 0.07],
			shine,
			1.9,
			s,
			0.38
		);
		fold(b, shaft, stitch, s * 1.25, s * 1.75, -40, -18, 0.32, 0.1);
	}
	b.sweep(
		shine,
		[
			[0, -38.5, 6.6, 0.2],
			[0, -28, 7.9, 0.6],
			[0, -17, 9.1, 0.25]
		],
		5
	);
	// Creased leather above the ankle.
	for (let i = 0; i < 3; i++) {
		const y = -36.5 - i * 3.4;
		fold(b, shaft, '#1d0d10', -2.3 + i * 0.4, 1.1 + i * 0.3, y + (i % 2 ? 2 : -1), y, 0.65);
		fold(
			b,
			shaft,
			hide,
			-2 + i * 0.4,
			0.9 + i * 0.3,
			y - 1.5 + (i % 2 ? 2 : -1),
			y - 1.5,
			0.55,
			0.1
		);
	}
	// Buckled calf strap.
	band(b, -30.6, 7.3, 8.2, 1.9, hide, -0.4);
	b.oval(gold, [-3, -30.6, 7.4], 1.7, 1.6, 0.8, 0, 8);
	b.oval(leather, [-3, -30.6, 8], 0.85, 0.75, 0.45, 0, 6);
	return b;
}

/** Width and length of the last. Sole height and ankle never change. */
const lasts: Record<FighterId, V3> = {
	rostam: [0.94, 1, 0.97],
	zahak: [0.8, 1, 0.93],
	gordafarid: [0.86, 1, 0.96],
	'ibn-sina': [0.84, 1, 0.95]
};

export function foot(id?: FighterId) {
	// A narrower last keeps the same sole height and planted ankle.
	const b = new Fitted(id ? lasts[id] : [0.79, 1, 0.92]);
	const plated = id === 'zahak',
		// Rostam and Ibn Sina wear plain, soft boots without gilding.
		gilded = !id || plated || id === 'gordafarid',
		vamp = plated ? brass : id === 'ibn-sina' ? '#744029' : hide;
	// Ground contact is the flat outsole at y = -9.
	b.loft(
		'#1b1017',
		[
			[-9, 9.2, 17.2, 0, 8, 0.7],
			[-8, 9.9, 17.8, 0, 8],
			[-6.8, 9.8, 17.7, 0, 8, 1.2]
		],
		18
	);
	b.loft(
		stitch,
		[
			[-6.8, 9.9, 17.8, 0, 8, 0.7],
			[-6.2, 9.7, 17.6, 0, 8]
		],
		18
	);
	const upper: Station[] = [
		[-6.4, 9.2, 17, 8, 0.65],
		[-3.6, 9.3, 17.1, 8],
		[-0.8, 8.5, 14.6, 6, 1.1],
		[2, 7.5, 10.6, 2.5, 0.85],
		[5, 7.1, 8.5, 0.6],
		[10, 7.4, 7.8, 0, 0.7]
	];
	form(b, id ? boots[id].upper : leather, upper, 18);
	// Toe cap, heel counter and instep.
	b.oval(vamp, [0, -3.4, 18], 8.3, 3.4, 7.7, 0, 16);
	b.oval(vamp, [0, -1.8, -3.6], 8, 4.8, 6.2, 0, 12);
	b.sweep(
		vamp,
		[
			[0, 5.5, 7.6, 2.5],
			[0, 1.2, 12.6, 3.3],
			[0, -1.2, 18, 2.8],
			[0, -2.8, 23, 1.4]
		],
		10
	);
	// Toe seam and creases where the boot flexes.
	const seamLine: Knot[] = [];
	for (let i = -5; i <= 5; i++) {
		const a = i * 0.29;
		seamLine.push([8.5 * Math.sin(a), -3.2 + 2.5 * Math.cos(a), 16.2 - 1.6 * Math.cos(a), 0.45]);
	}
	b.sweep(gilded ? gold : '#1d0d10', seamLine, 5);
	// On Zahak the flex creases become the lames of a gilded sabaton.
	const lame = plated ? 1.75 : 1;
	for (let i = 0; i < (plated ? 3 : 2); i++) {
		const z = 9.5 + i * 3.4,
			y = 3 - i * 1.9;
		b.sweep(
			plated ? (i % 2 ? gold : brassOld) : '#1d0d10',
			[
				[-7.4, -2.6, z - 1, 0.2],
				[-4.4, y - 0.6, z + 0.7, 0.6 * lame],
				[0, y + 0.5, z, 0.5 * lame],
				[4.4, y - 0.6, z + 0.7, 0.6 * lame],
				[7.4, -2.6, z - 1, 0.2]
			],
			5
		);
	}
	for (const s of sides) {
		b.sweep(
			brassOld,
			[
				[s * 7.7, -3.6, -4.5, 0.3],
				[s * 9.6, -4.4, 4, 0.5],
				[s * 9.2, -4.7, 13, 0.45],
				[s * 7, -4.7, 20, 0.2]
			],
			5
		);
		b.sweep(
			hide,
			[
				[s * 7.7, -3.5, 6, 1.3],
				[s * 6, 2.4, 5.5, 1.25],
				[0, 4.4, 8.4, 1.15]
			],
			6
		);
		if (gilded) b.oval(gold, [s * 7.9, 0.2, 6], 1.3, 1.3, 1.3, 0, 8);
	}
	// Ankle roll. Only the plain pattern keeps its curled Persian toe.
	band(b, 4.4, 8, 9.1, 2, hide, 0.6);
	if (gilded) band(b, 7.6, 8, 8.5, 1.2, gold);
	if (!id)
		b.sweep(
			gold,
			[
				[0, -5.2, 23.8, 1.4],
				[0, -3.2, 25.8, 0.95],
				[0, -0.2, 26.2, 0.2]
			],
			6
		);
	return b;
}
