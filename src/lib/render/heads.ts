import { Color, Vector3, Int8BufferAttribute, type MeshPhongMaterial } from 'three';
import type { FighterId } from '../game/types';
import { palettes } from './costume';
import {
	Sculpt,
	highlights,
	band,
	jewel,
	ivory,
	gold,
	bronze,
	shine,
	ink,
	sides,
	type V3
} from './sculpt';

// Dimensions in centimetres, front is +Z, up is +Y, matching the other parts.
type Knot = [number, number, number, number];
/** Elevation, lateral radius, depth, z offset and baked light. */
type Section = [number, number, number, number, number?];
/** |x|, y, lateral and vertical reach, push along +Z, push away from the midline. */
type Stroke = [number, number, number, number, number, number?];
/** |x|, y, lateral and vertical reach, pigment, opacity. */
type Stain = [number, number, number, number, string, number];
/** x, y and thickness of a line drawn over a carved surface. */
type Mark = [number, number, number];

const clamp = (n: number) => Math.min(1, Math.max(0, n));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const blend = (a: string, b: string, t: number) =>
	'#' + new Color(a).lerp(new Color(b), t).getHexString();

/** A loft whose front is carved and painted with soft, mirrored brushes.
 * The surface is analytic, so features can be anchored exactly on top of it. */
class Relief {
	readonly skin: string;
	readonly rows: number;
	readonly n: number;
	protected sections: Section[];
	private strokes: Stroke[];
	private stains: { at: Stain; tint: Color }[];
	private base: Color;
	protected box: number;
	constructor(
		skin: string,
		sections: Section[],
		strokes: Stroke[],
		stains: Stain[],
		rows = 38,
		n = 64,
		box = 0.84
	) {
		this.skin = skin;
		this.sections = sections;
		this.strokes = strokes;
		this.stains = [];
		this.stain(...stains);
		this.base = new Color(skin);
		this.rows = rows;
		this.n = n;
		this.box = box;
	}
	stain(...stains: Stain[]) {
		for (const at of stains) this.stains.push({ at, tint: new Color(at[4]) });
	}
	height(row: number) {
		const s = this.sections;
		return mix(s[0][0], s[s.length - 1][0], row / (this.rows - 1));
	}
	/** Width, depth, z offset and light at an elevation. */
	section(y: number): Knot {
		const s = this.sections;
		let i = 1;
		while (i < s.length - 1 && y > s[i][0]) i++;
		const a = s[i - 1],
			b = s[i],
			t = clamp((y - a[0]) / (b[0] - a[0]));
		return [
			mix(a[1], b[1], t),
			mix(a[2], b[2], t),
			mix(a[3], b[3], t),
			mix(a[4] ?? 1, b[4] ?? 1, t)
		];
	}
	/** Bearing of a column, crowded towards the face, where the detail is. */
	protected bearing(i: number) {
		const a = (2 * Math.PI * i) / this.n;
		return a - 0.35 * Math.sin(a);
	}
	protected press(x: number, y: number, front: number): [number, number] {
		const f = clamp(front * 2.5);
		let side = 0,
			out = 0;
		if (f > 0)
			for (const [cx, cy, rx, ry, push, spread = 0] of this.strokes) {
				const w = f * Math.exp(-(((Math.abs(x) - cx) / rx) ** 2) - ((y - cy) / ry) ** 2);
				out += push * w;
				side += spread * w;
			}
		return [side * Math.sign(x), out];
	}
	/** Surface point at a bearing: 0 faces front, PI is the nape. */
	around(q: number, y: number, lift = 0): V3 {
		const [w, d, cz] = this.section(y);
		const s = Math.sin(q),
			c = Math.cos(q);
		const x = w * Math.sign(s) * Math.abs(s) ** this.box;
		const [side, out] = this.press(x, y, c);
		return [
			x + side + lift * s,
			y,
			cz + d * Math.sign(c) * Math.abs(c) ** this.box + out + lift * c
		];
	}
	/** Point on the front surface directly ahead of (x, y). */
	at(x: number, y: number, lift = 0): V3 {
		const [w, d, cz] = this.section(y);
		const s = Math.min(0.999, Math.abs(x) / w) ** (1 / this.box);
		const c = Math.sqrt(1 - s * s);
		return [x, y, cz + d * c ** this.box + this.press(x, y, c)[1] + lift];
	}
	vertex(row: number, i: number, p: Vector3, color: Color) {
		const y = this.height(row),
			q = this.bearing(i);
		p.set(...this.around(q, y));
		const [w, , , light] = this.section(y);
		const s = Math.sin(q),
			x = w * Math.abs(s) ** this.box,
			f = clamp(Math.cos(q) * 2.5);
		color.copy(this.base);
		if (f > 0)
			for (const { at, tint } of this.stains)
				color.lerp(
					tint,
					clamp(at[5] * f * Math.exp(-(((x - at[0]) / at[2]) ** 2) - ((y - at[1]) / at[3]) ** 2))
				);
		color.multiplyScalar(light);
	}
}

/** Monotone cubic through rows of keys sorted by their first column: rounds a
 * profile without overshooting it. Reads column k; a missing value counts as 1. */
function spline(keys: readonly (readonly (number | undefined)[])[], x: number, k: number): number {
	const key = (i: number, c: number) => keys[i][c] ?? 1;
	const last = keys.length - 1;
	if (x <= key(0, 0)) return key(0, k);
	if (x >= key(last, 0)) return key(last, k);
	let i = 0;
	while (x > key(i + 1, 0)) i++;
	const slope = (j: number) => (key(j + 1, k) - key(j, k)) / (key(j + 1, 0) - key(j, 0));
	const tangent = (j: number) => {
		if (j === 0) return slope(0);
		if (j === last) return slope(last - 1);
		const a = slope(j - 1),
			c = slope(j);
		return a * c > 0 ? (2 * a * c) / (a + c) : 0;
	};
	const h = key(i + 1, 0) - key(i, 0),
		t = (x - key(i, 0)) / h,
		t2 = t * t,
		t3 = t2 * t;
	return (
		(2 * t3 - 3 * t2 + 1) * key(i, k) +
		(t3 - 2 * t2 + t) * h * tangent(i) +
		(3 * t2 - 2 * t3) * key(i + 1, k) +
		(t3 - t2) * h * tangent(i + 1)
	);
}

/** A relief whose sections flow into each other instead of meeting at a crease. */
class Smooth extends Relief {
	override section(y: number): Knot {
		const k = (i: number) => spline(this.sections, y, i);
		return [k(1), k(2), k(3), k(4)];
	}
}

/** Elevation, half-width and projection of the nose. */
type Bridge = [number, number, number];
/** Opening between the lids: centre, half-width, slant, rise, fall, eyeball front. */
interface Lids {
	x: number;
	y: number;
	reach: number;
	tilt: number;
	upper: number;
	lower: number;
	front: number;
}

/** A soft wrinkle pressed into the skin itself: |x|, y path, breadth, depth, pigment. */
interface Furrow {
	path: [number, number][];
	width: number;
	depth: number;
	tint: number;
	side?: -1 | 1;
	healed?: Color;
}
/** Influence of a wrinkle, fading at its ends unless it crosses the midline. */
function trace({ path, width, side }: Furrow, x: number, y: number) {
	if (side && x * side < 0) return 0;
	x = Math.abs(x);
	let most = 0;
	for (let i = 1; i < path.length; i++) {
		const [ax, ay] = path[i - 1],
			dx = path[i][0] - ax,
			dy = path[i][1] - ay;
		const k = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)),
			t = (i - 1 + k) / (path.length - 1);
		const d = (x - ax - k * dx) ** 2 + (y - ay - k * dy) ** 2;
		const fade = Math.min(1, 3.5 * (1 - t), path[0][0] === 0 ? 1 : 3.5 * t);
		most = Math.max(most, fade * Math.exp(-d / (width * width)));
	}
	return most;
}

/** A human face: smooth skull, continuous nose, and lids drawn over real eyeballs. */
export class Visage extends Smooth {
	// The shadow of the close-shaved hair follows the real beard line,
	// fading into the cheek instead of leaving a sharp geometric seam.
	growth?: { hair: Color; outline: Groom['top'] };
	readonly lids: Lids;
	private bridge: Bridge[];
	private furrows: Furrow[];
	private crease: Color;
	constructor(
		skin: string,
		sections: Section[],
		strokes: Stroke[],
		stains: Stain[],
		bridge: Bridge[],
		lids: Lids,
		furrows: Furrow[] = []
	) {
		super(skin, sections, strokes, stains, 60, 80);
		this.bridge = bridge;
		// Open, level almonds set back under the brow; portraits differ within
		// a natural range instead of squinting or slanting.
		this.lids = {
			...lids,
			tilt: 0.26 * lids.tilt,
			upper: 0.256 + 0.665 * lids.upper,
			lower: 1.045 * lids.lower,
			front: lids.front - 0.38
		};
		this.furrows = furrows;
		this.crease = new Color(blend(skin, '#4a1714', 0.68));
	}
	/** Finest rows across the eyes, sparse ones under beard and hat. */
	override height(row: number) {
		const s = this.sections;
		if (row <= 6) return mix(s[0][0], -11.2, row / 6);
		if (row <= 30) return mix(-11.2, -1, (row - 6) / 24);
		if (row <= 45) return mix(-1, 3.2, (row - 30) / 15);
		if (row <= 54) return mix(3.2, 6.4, (row - 45) / 9);
		return mix(6.4, s[s.length - 1][0], (row - 54) / 5);
	}
	/** Wrinkles are stained as well as carved; living skin is never one even tone. */
	override vertex(row: number, i: number, p: Vector3, color: Color) {
		super.vertex(row, i, p, color);
		const f = clamp(Math.cos(this.bearing(i)) * 2.5);
		if (f <= 0) return;
		const { x, y } = p;
		for (const w of this.furrows)
			color.lerp(w.healed ?? this.crease, clamp(f * w.tint * trace(w, x, y)));
		color.multiplyScalar(
			1 +
				f *
					(0.032 * Math.sin(x * 1.25 + y * 0.7) * Math.sin(y * 1.05 - x * 0.5) +
						0.014 * Math.sin(x * 2.3 + 2) * Math.sin(y * 2.1 + 0.6))
		);
		if (!this.growth || p.y > 3) return;
		const u = Math.abs(this.bearing(i)) / 1.36;
		if (u > 1) return;
		const edge = spline(this.growth.outline, u, 1);
		const k = clamp((edge + 3.5 - p.y) / 3.72);
		color.lerp(this.growth.hair, 0.88 * k * k * (3 - 2 * k));
	}
	/** Even columns across the features, however square the section. */
	protected override bearing(i: number) {
		const turn = (2 * i) / this.n,
			far = turn > 1;
		const a = Math.PI * (far ? 2 - turn : turn),
			q = a - 0.66 * Math.sin(a);
		const even = ((q * (Math.PI + 0.12)) / ((q + 0.12) * Math.PI)) ** 0.19;
		return (far ? -1 : 1) * q * even;
	}
	private facing(x: number, y: number) {
		const s = Math.min(0.999, Math.abs(x) / this.section(y)[0]) ** (1 / this.box);
		return Math.sqrt(1 - s * s);
	}
	private plane(x: number, y: number, c: number) {
		const [, d, cz] = this.section(y);
		const half = spline(this.bridge, y, 1),
			rise = spline(this.bridge, y, 2);
		let fold = 0;
		if (c > 0) for (const w of this.furrows) fold += w.depth * trace(w, x, y);
		// A slight bend in the bridge, one cheek a little fuller.
		const bend = 0.13 * Math.exp(-(((y + 0.8) / 2.2) ** 2));
		const uneven =
			0.13 * Math.sign(x) * Math.exp(-(((Math.abs(x) - 6.4) / 2.4) ** 2) - ((y + 2.8) / 2.6) ** 2);
		return (
			clamp(c * 2.5) * (uneven - fold) +
			cz +
			d * Math.sign(c) * Math.abs(c) ** this.box +
			this.press(x, y, c)[1] +
			clamp(c * 2.5) * rise * Math.exp(-(((x - bend) / half) ** 2))
		);
	}
	/** Front of the eyeball, or far behind the face where there is none. */
	globe(x: number, y: number) {
		const e = this.lids,
			u = Math.abs(x) - e.x;
		const k = 1 - (u / 2.9) ** 2 - ((y - e.y) / 2.5) ** 2;
		return k > 0 ? e.front - 2 + 2 * Math.sqrt(k) - 0.1 * u : -99;
	}
	/** Elevation of a lid margin; t runs from the inner (-1) to the outer corner. */
	edge(t: number, upper: boolean, side = 0) {
		const e = this.lids,
			arc = Math.max(0, 1 - t * t),
			mid = e.y + e.tilt * t;
		// A full arch peaks above the pupil; the lower lid is a shallower cradle.
		return upper
			? mid + (e.upper - 0.04 * side) * arc ** 0.64 * (1 - 0.16 * t)
			: mid - e.lower * arc ** 0.8 * (1 + 0.2 * t);
	}
	/** Point on the closed skin, ignoring the opening between the lids. */
	veil(x: number, y: number, lift = 0): V3 {
		return [x, y, this.shut(x, y, this.facing(x, y)) + lift];
	}
	/** Skin stretched over the eyeball, as if the eye were shut. */
	private shut(x: number, y: number, c: number) {
		const skin = this.plane(x, y, c);
		if (c <= 0) return skin;
		const lid = this.globe(x, y) + 0.24,
			h = clamp(0.5 + (skin - lid) / 0.8);
		return mix(lid, skin, h) + 0.4 * h * (1 - h);
	}
	private surface(x: number, y: number, c: number) {
		const skin = this.shut(x, y, c),
			ball = this.globe(x, y);
		if (c <= 0 || ball < -50) return skin;
		const t = (Math.abs(x) - this.lids.x) / this.lids.reach;
		const gap =
			Math.min(this.edge(t, true, Math.sign(x)) - y, y - this.edge(t, false)) -
			Math.max(0, Math.abs(t) - 1) * this.lids.reach;
		return mix(skin, ball - 0.6, clamp((gap + 0.15) * 2));
	}
	override around(q: number, y: number, lift = 0): V3 {
		const s = Math.sin(q),
			c = Math.cos(q);
		const x = this.section(y)[0] * Math.sign(s) * Math.abs(s) ** this.box;
		const spread = this.press(x, y, c)[0];
		return [x + spread + lift * s, y, this.surface(x, y, c) + lift * c];
	}
	override at(x: number, y: number, lift = 0): V3 {
		return [x, y, this.surface(x, y, this.facing(x, y)) + lift];
	}
	/** Point on a lid margin of the eye on side s. */
	margin(s: number, t: number, upper: boolean, lift = 0): V3 {
		const x = this.lids.x + t * this.lids.reach,
			y = this.edge(t, upper, s);
		return this.veil(s * x, y, lift);
	}
}

/** Reliefs are lofted first, so they own the leading vertices of the merged part.
 * A loft holds rows * n vertices followed by its two n-sided caps. */
class Bust extends Sculpt {
	private reliefs: Relief[];
	protected total = 0;
	hairTones: readonly string[] = [];
	private irises: [number, number][] = [];
	private locks: { start: number; rows: number; n: number }[] = [];
	iris(draw: () => void) {
		const start = this.total;
		draw();
		this.irises.push([start, this.total]);
	}
	override strip(
		ink: string,
		count: number,
		n: number,
		sample: (row: number, a: number, p: Vector3) => number,
		capped = true
	) {
		if (this.hairTones.includes(ink)) this.locks.push({ start: this.total, rows: count, n });
		this.total += (count + (capped ? 2 : 0)) * n;
		return super.strip(ink, count, n, sample, capped);
	}
	constructor(...reliefs: Relief[]) {
		super();
		this.reliefs = reliefs;
		for (const r of reliefs) {
			const rings: [number, number][] = [];
			for (let row = 0; row < r.rows; row++)
				rings.push([r.height(row), r.section(r.height(row))[0]]);
			this.loft(r.skin, rings, r.n);
		}
	}
	override mesh(material: MeshPhongMaterial) {
		const mesh = super.mesh(material);
		const { position, color } = mesh.geometry.attributes;
		// Two signed bytes wrap continuously around each swept lock. Keeping
		// the same direction down a column makes fibres follow every curl.
		if (this.locks.length || this.irises.length) {
			const detail = new Int8Array(position.count * 3);
			for (const { start, rows, n } of this.locks) {
				const radius = Math.min(127, n * 5);
				for (let i = 0; i < n; i++) {
					const a = (i * 2 * Math.PI) / n + start;
					const u = Math.round(radius * Math.sin(a)),
						v = Math.round(radius * Math.cos(a));
					for (let j = start + i; j < start + n * rows; j += n) {
						detail[3 * j] = u;
						detail[3 * j + 1] = v;
					}
				}
			}
			// The third component keeps the two corneal glints on their irises.
			for (const [start, end] of this.irises)
				for (let i = start; i < end; i++) detail[3 * i + 2] = 127;
			mesh.geometry.setAttribute('detail', new Int8BufferAttribute(detail, 3, true));
		}
		const p = new Vector3(),
			c = new Color();
		let k = 0;
		for (const r of this.reliefs)
			for (let j = 0; j < r.rows + 2; j++) {
				const row = j < r.rows ? j : j === r.rows ? 0 : r.rows - 1;
				for (let i = 0; i < r.n; i++, k++) {
					r.vertex(row, i, p, c);
					position.setXYZ(k, p.x, p.y, p.z);
					color.setXYZ(k, c.r, c.g, c.b);
				}
			}
		mesh.geometry.computeVertexNormals();
		mesh.geometry.computeBoundingSphere();
		return mesh;
	}
}

// Drawing aids ---------------------------------------------------------------

/** Catmull-Rom refinement, for hair and cloth that must not look jointed. */
function curve(path: Knot[], steps = 2): Knot[] {
	const out: Knot[] = [],
		last = path.length - 1;
	for (let i = 0; i < last; i++) {
		const a = path[Math.max(0, i - 1)],
			b = path[i],
			c = path[i + 1],
			d = path[Math.min(last, i + 2)];
		for (let j = 0; j < steps; j++) {
			const t = j / steps;
			const f = (k: number) =>
				0.5 *
				(2 * b[k] +
					(c[k] - a[k]) * t +
					(2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t +
					(3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t);
			out.push([f(0), f(1), f(2), Math.max(0.03, f(3))]);
		}
	}
	out.push(path[last]);
	return out;
}
/** Project a line onto a relief, on side s of the face. */
function on(f: Relief, s: number, lift: number, path: Mark[]): Knot[] {
	return path.map(([x, y, r]): Knot => {
		const p = f.at(s * x, y, lift);
		return [p[0], p[1], p[2], r];
	});
}
/** As above, continued symmetrically across the midline. half[0] has x = 0. */
function across(f: Relief, lift: number, half: Mark[]): Knot[] {
	const left = half
		.slice(1)
		.reverse()
		.map(([x, y, r]): Mark => [-x, y, r]);
	return on(f, 1, lift, [...left, ...half]);
}

/** A thin blade with a bright central rib: crown tines, quills and gilt leaves.
 * The last value of each knot is its half-width; `face` is where the flat looks. */
function leaf(b: Sculpt, color: string, path: Knot[], face: V3, thick: number, n = 6) {
	const spine = path.map(([x, y, z]) => new Vector3(x, y, z)),
		last = path.length - 1,
		widest = Math.max(...path.map((k) => k[3]));
	const along = new Vector3(),
		right = new Vector3(),
		out = new Vector3();
	b.strip(color, path.length, n, (j, a, p) => {
		if (a === 0) {
			along.subVectors(spine[Math.min(last, j + 1)], spine[Math.max(0, j - 1)]).normalize();
			right.crossVectors(along, out.set(...face)).normalize();
			out.crossVectors(right, along);
		}
		const w = path[j][3];
		p.copy(spine[j])
			.addScaledVector(right, w * Math.sin(a))
			.addScaledVector(out, thick * (w / widest) * Math.cos(a));
		return 0.7 + (0.18 * j) / last + 0.36 * Math.max(0, Math.cos(a));
	});
}

/** A domed, ragged patch laid on any surface: one leopard spot. */
function spot(
	b: Sculpt,
	color: string,
	place: (dx: number, dy: number, lift: number) => V3,
	r: number,
	seed: number,
	low: number,
	high: number
) {
	b.strip(
		color,
		2,
		7,
		(row, a, p) => {
			const k = row * r * (1 + 0.2 * Math.sin(a * 3 + seed) + 0.13 * Math.sin(a * 5 + seed * 2));
			p.set(...place(k * Math.sin(a), 1.2 * k * Math.cos(a), row ? low : high));
			return row ? 0.86 : 1.12;
		},
		false
	);
}

/** A round, finely divided circlet, for metal that sits tight on a dome. */
function hoop(b: Sculpt, y: number, w: number, d: number, h: number, color: string, z: number) {
	b.loft(
		color,
		[
			[y - h / 2, w - 0.6, d - 0.6, 0, z, 0.46],
			[y - h * 0.27, w, d, 0, z, 0.94],
			[y + h * 0.28, w, d, 0, z, 1.26],
			[y + h / 2, w - 0.5, d - 0.5, 0, z, 1.05]
		],
		26
	);
}

// Anatomy --------------------------------------------------------------------

function flesh(skin: string) {
	return {
		deep: blend(skin, '#1c0a18', 0.84),
		shadow: blend(skin, '#2a0f22', 0.62),
		lid: blend(skin, '#3a1420', 0.4),
		flush: blend(skin, '#9c2a20', 0.48),
		light: blend(skin, '#ffd9a0', 0.45)
	};
}

interface Build {
	jaw: number;
	hollow: number;
	ridge: number;
	nose: number;
}
function manFace(skin: string, { jaw, hollow, ridge, nose }: Build, beard: string) {
	const { deep, shadow, flush, light } = flesh(skin);
	return new Smooth(
		skin,
		[
			[-17, 3 * jaw, 3.5, 7.5, 0.5],
			[-15.5, 5.8 * jaw, 5.6, 6.5, 0.72],
			[-13.5, 7.8 * jaw, 7.5, 5, 0.95],
			[-11, 9.5 * jaw, 9.6, 3],
			[-8, 10.6 * jaw, 11.3, 1.5],
			[-4, 11.4, 12.3, 0.6],
			[0, 11.9, 12.9, 0],
			[4, 12.1, 13, 0],
			[8, 12, 12.9, -0.4],
			[12, 10.6, 11.6, -1],
			[15, 7, 8, -1.3],
			[16.5, 1, 1.2, -1.5]
		],
		[
			// Brow shelf, knotted glabella, deep sockets.
			[4.6, 4.5, 4.2, 1.5, 1.1 * ridge],
			[0, 4, 1.8, 1.6, 0.8 * ridge],
			[4.7, 1.2, 2.9, 2.35, -1.35],
			[10.6, 5.6, 2.2, 3, -0.5, -0.8],
			// Cheekbone over a hollow cheek, squared jaw.
			[8, -2.1, 3.2, 2.1, 1, 0.5],
			[8, -7.2, 2.9, 3.2, -0.95 * hollow, -0.42 * hollow],
			[10, -10.2, 2.4, 2.4, 0.4, 1.1 * jaw],
			// A high-bridged nose with a clean underside.
			[0, -0.5, 1.65, 3.3, 2.4 * nose],
			[0, -3.6, 1.95, 1.85, 3.35 * nose],
			[2, -4.4, 0.95, 1, 1.6 * nose],
			[0, -5.8, 2.7, 0.75, -1.1],
			// Mouth, chin and the notch between.
			[0, -8, 4, 2.4, 1.1],
			[0, -10.8, 3.1, 0.8, -0.8],
			[0, -13.2, 3.2, 1.9, 1.5]
		],
		[
			[4.7, 1.7, 3.1, 1.7, deep, 0.56],
			[0, 2.8, 1.5, 1.5, shadow, 0.5],
			[7.8, -6.8, 2.6, 2.9, shadow, 0.65],
			[10.8, 5.5, 1.8, 4, shadow, 0.5],
			[2.4, -0.8, 0.85, 2.3, shadow, 0.5],
			[7.6, -1.9, 2.5, 1, light, 0.6],
			[0, -1, 0.75, 3.2, light, 0.6],
			[0, 7.6, 5, 1.7, light, 0.35],
			[5.6, -3.7, 2.2, 1.4, flush, 0.35],
			[2.3, -3.8, 0.9, 1.3, flush, 0.55],
			[0, -3.8, 1.2, 0.9, flush, 0.35],
			[0, -5.9, 2.2, 0.55, deep, 0.65],
			// Shaved shadow blends the beard into the skin.
			[0, -6.8, 3.8, 0.9, beard, 0.75],
			[8.8, -10, 3, 4, beard, 0.95],
			[0, -14, 6.5, 2.7, beard, 0.98],
			[4.7, -12.2, 3.8, 2.1, beard, 0.95],
			[11.3, -3, 1.4, 5.5, beard, 0.85]
		]
	);
}

/** Frown lines, nostrils and, on the men, folds beside the mouth. */
function creases(b: Sculpt, f: Relief, woman = false) {
	const { shadow, deep } = flesh(f.skin);
	for (const s of sides) {
		b.oval(deep, f.at(s * (woman ? 0.95 : 1.25), -4.95, 0.02), 0.5, 0.34, 0.5, 0, 6);
		b.sweep(
			shadow,
			on(f, s, -0.06, [
				[0.8, 3, 0.1],
				[0.95, 4.2, woman ? 0.15 : 0.25],
				[0.55, 5.5, 0.04]
			]),
			5
		);
		if (!woman)
			b.sweep(
				shadow,
				on(f, s, -0.06, [
					[2.9, -4.2, 0.08],
					[4.3, -5.6, 0.3],
					[5.3, -7.6, 0.05]
				]),
				5
			);
	}
}

function ears(b: Sculpt, skin: string, ring = '') {
	const { lid, deep } = flesh(skin);
	for (const s of sides) {
		b.oval(lid, [s * 12, -0.8, -0.9], 1.2, 3.4, 2.2, -s * 0.1, 8);
		b.oval(deep, [s * 12.8, -0.6, -0.6], 0.6, 1.8, 1.2, 0, 6);
		b.sweep(
			skin,
			[
				[s * 12.2, 0.9, 1.3, 0.3],
				[s * 12.8, 2.8, -0.4, 0.62],
				[s * 13.1, 2, -2.6, 0.66],
				[s * 12.9, -0.8, -2.9, 0.6],
				[s * 12.5, -3.2, -1.3, 0.72],
				[s * 12, -4, 0.3, 0.35]
			],
			6
		);
		if (!ring) continue;
		const hoop: Knot[] = [];
		for (let i = 0; i <= 8; i++) {
			const a = (i * Math.PI) / 4;
			hoop.push([s * 12.8, -6 + 1.9 * Math.cos(a), -0.6 + 1.7 * Math.sin(a), 0.38]);
		}
		b.sweep(gold, hoop, 5);
		b.oval(ring, [s * 12.8, -8.6, -0.6], 0.8, 1.3, 0.8, 0, 6);
	}
}

// Portraits ------------------------------------------------------------------

/** Warm, living tones: shadows on skin stay red rather than turning grey. */
function complexion(skin: string) {
	return {
		dusk: blend(skin, '#3b1218', 0.62),
		fold: blend(skin, '#4a1a16', 0.5),
		flush: blend(skin, '#b0382a', 0.42),
		lit: blend(skin, '#ffd3a0', 0.36),
		lip: blend(skin, '#8a3535', 0.56),
		dark: blend(skin, '#1a070d', 0.88)
	};
}

interface Portrait {
	jaw: number;
	hollow: number;
	ridge: number;
	nose: number;
	/** Aquiline rise at the top of the bridge. */
	hump: number;
	/** Projection of the cheekbone, droop of the nose tip, and weathering (0..1). */
	cheek: number;
	droop: number;
	age: number;
	lids: Partial<Lids>;
	furrows?: Furrow[];
}
function heroFace(skin: string, o: Portrait, beard: string) {
	const { jaw, hollow, ridge, nose, hump, cheek, droop, age } = o;
	const { dusk, flush, lit, dark, lip } = complexion(skin);
	// Broader planes for the champion, deeper hollows for the king.
	const broad = clamp((jaw - 0.9) / 0.25),
		gaunt = clamp((hollow - 0.7) / 0.9);
	return new Visage(
		skin,
		[
			[-17, 3.4 * jaw, 3.6, 6.8, 0.45],
			[-15.8, 5.2 * jaw, 5, 6.9, 0.65],
			[-14.4, 6.5 * jaw, 6.4, 6.2, 0.88],
			[-12.8, 7.6 * jaw, 7.7, 5.2],
			[-11, 8.8 * jaw, 9, 4],
			[-9, 9.8 * jaw, 10.4, 2.6],
			[-6.5, mix(10.3, 10.3 * jaw, 0.6) - 0.5 * gaunt, 11.4, 1.5],
			[-3.5, 10.8 + 0.2 * broad - 0.2 * gaunt, 12, 0.7],
			[-1, 11.1, 12.3, 0.3],
			[1.5, 11, 12.3, 0.1],
			[4.5, 10.7, 12.5, 0],
			[8, 11.1, 12.7, -0.3],
			[11, 10.6, 12.1, -0.9],
			[13.5, 8.6, 10, -1.3],
			[15.4, 5.4, 6.4, -1.5],
			[16.5, 0.8, 0.9, -1.6]
		],
		[
			// Brow shelf over deep sockets, then the outer rim of the orbit.
			[3.4, 4.2, 3.2, 1.2, 1.1 * ridge],
			[0, 4.2, 1.6, 1.4, 0.6 * ridge],
			[3.6, 1.4, 2.5, 2.1, -1.72],
			[2.9, 2.5, 1, 0.9, -0.32],
			[7.3, 3.2, 1.5, 1.7, 0.6 * ridge],
			// Tear trough, cheekbone and its arch, then the plane falling away.
			[4.6, -0.18, 1.67, 0.5, 0.12 + 0.24 * age],
			[3.5, -1.5, 0.9, 1.1, -0.24 - 0.16 * gaunt],
			[6.7, -1.9, 2.2, 1.35, 1.09 * cheek],
			[8.9, -0.9, 1.5, 1.1, 0.42 * cheek, 0.12 * cheek],
			[4.6, -3.5, 1.3, 1.4, 0.5 + 0.16 * broad],
			[6.9, -5.9, 2, 2.4, -1.02 * hollow],
			[8.8, -9.2, 1.7, 1.8, 0.35, 0.35 * broad],
			[9.7, 4.3, 1.5, 2.6, -0.45],
			// Rounded tip between full, clearly separate wings.
			[0, -4.17, 1.12, 0.78, 0.34 * nose],
			[1.95, -4.35, 0.77, 0.75, 1.45 * nose],
			// Muzzle, philtrum, lips, tucked corners, chin.
			[0, -8, 3.5, 2.5, 0.95],
			[0, -6.6, 0.45, 0.7, -0.2],
			[0.9, -7.8, 1.3, 0.55, 0.25],
			[0, -8.5, 2.8, 0.36, -0.28],
			[3.6, -8.7, 0.7, 0.8, -0.3],
			[0, -9.2, 1.8, 0.6, 0.35],
			[0, -10.7, 2.4, 0.8, -0.8],
			[0, -12.9, (2.7 - 0.6 * gaunt) * jaw, 1.6, 1.25 + 0.35 * gaunt]
		],
		[
			[4.4, 2.4, 3, 1.4, dusk, 0.62 + 0.13 * gaunt],
			[2.8, 1.2, 0.9, 1.6, dusk, 0.4],
			// Colour bleeds past the lips, so they belong to the skin.
			[0, -8.6, 3.3, 1.15, lip, 0.5],
			[4.5, -0.3, 1.9, 0.6, '#6a2f38', 0.24 + 0.18 * age],
			[6.7, -6, 2.3, 2.4, dusk, 0.31 * hollow],
			[10.2, 4.5, 1.7, 3.4, dusk, 0.42],
			[1.95, -1, 0.7, 2.5, dusk, 0.4],
			[6.7, -1.5, 2, 0.8, lit, 0.5],
			[0, -0.6, 0.55, 2.8, lit, 0.45],
			[0, 5.2, 4.2, 1.7, lit, 0.24],
			[0, -4, 1.4, 0.9, flush, 0.5],
			[2, -4.2, 0.7, 0.7, flush, 0.4],
			[5.4, -3.2, 2.1, 1.4, flush, 0.42],
			[0, -5.6, 1.7, 0.42, dusk, 0.6],
			[0, -8.5, 2.9, 0.26, dark, 0.7],
			[3.5, -8.65, 0.6, 0.5, dusk, 0.5],
			[0, -10.3, 1.7, 0.45, dusk, 0.4],
			// Stubble carries the beard into the skin.
			[1.8, -6.7, 1.9, 0.87, beard, 0.74],
			[3.4, -7.89, 1.2, 0.96, beard, 0.64],
			[0, -13, 6, 2.2, beard, 0.88],
			[7.6, -9.8, 2.6, 2.7, beard, 0.78],
			[10, -4, 1.4, 4.4, beard, 0.75]
		],
		[
			[-6.7, 1.3, 0],
			[-5.9, 1.5, 0.54 * nose],
			[-5.3, 1.55, 1.5 * nose + droop],
			[-4.7, 1.75, 3.3 * nose + droop * 0.7],
			[-3.9, 1.7, 3.82 * nose],
			[-2.8, 1.48 + 0.16 * broad, 3.3 * nose + hump * 0.45],
			[-1.2, 1.36 + 0.2 * broad, 2.72 * nose + hump * 1.3],
			[0.6, 1.3 + 0.2 * broad, 1.88 * nose + hump * 1.2],
			[2.2, 1.24 + 0.12 * broad, 0.98 + hump * 0.55],
			[4, 1.5, 0]
		],
		{
			x: 4.52,
			y: 1,
			reach: 2.28,
			tilt: 0.23,
			upper: 0.9,
			lower: 0.52,
			front: 11.15,
			...o.lids
		},
		[
			...wings(1),
			// From the nostril around the muzzle, then the hollow under the eye.
			{
				path: [
					[2.9, -4],
					[4, -5.4],
					[4.8, -7.1],
					[5, -8.8]
				],
				width: 0.64,
				depth: 0.22 + 0.26 * age,
				tint: 0.14 + 0.2 * age
			},
			{
				path: [
					[2.7, 0.1],
					[3.6, -0.75],
					[5, -1],
					[6.7, -0.45]
				],
				width: 0.42,
				depth: 0.1 + 0.17 * age,
				tint: 0.28 + 0.42 * age
			},
			{
				path: [
					[0.7, 2.5],
					[1, 3.6],
					[0.75, 5]
				],
				width: 0.44,
				depth: 0.2 + 0.12 * age,
				tint: 0.2 + 0.14 * age
			},
			...(o.furrows ?? [])
		]
	);
}

/** The crease that seats each wing of the nose in the cheek. */
function wings(wide: number): Furrow[] {
	return [
		{
			path: [
				[2.2 * wide, -2.9],
				[2.95 * wide, -3.8],
				[2.85 * wide, -4.8],
				[2.2 * wide, -5.4]
			],
			width: 0.44,
			depth: 0.32,
			tint: 0.34
		}
	];
}
/** Lines fanning from the outer corner of the eye. */
function crowsFeet(age: number): Furrow[] {
	return [
		[
			[7.1, 1.6],
			[8, 2.1],
			[9.1, 2.8]
		],
		[
			[7.1, 0.8],
			[8.1, 0.4],
			[9.2, -0.3]
		]
	].map((path) => ({
		path: path as [number, number][],
		width: 0.34,
		depth: 0.22 * age,
		tint: 0.56 * age
	}));
}
/** One long line of thought across the forehead. */
function worry(y: number, tint: number): Furrow {
	return {
		path: [
			[0, y],
			[2.4, y + 0.3],
			[5, y + 0.1]
		],
		width: 0.36,
		depth: 0.15,
		tint
	};
}

export function heroineFace(skin: string, id: 'anahita' | 'sudabeh' | 'gordafarid' = 'gordafarid') {
	const water = id === 'anahita',
		queen = id === 'sudabeh',
		warrior = id === 'gordafarid';
	// Anahita is oval and serene, Sudabeh fine-boned and aquiline, Gordafarid
	// strong in the cheek and jaw with a proud, high bridge.
	const jaw = water ? 0.965 : queen ? 0.864 : 1.034;
	const bridge = water ? 0.88 : queen ? 0.99 : 1.04;
	const hump = water ? 0.08 : queen ? 0.3 : 0.4;
	const cheek = water ? 0.84 : queen ? 1.02 : 0.92;
	const seam = warrior ? -8.5 : -8.38;
	const { dusk, flush, lit, dark, lip } = complexion(skin);
	return new Visage(
		skin,
		[
			[water ? -15.6 : -16.4, queen ? 2.14 : 2.8, 3, 7.4, 0.5],
			[-15.2, 4.2 * jaw, 4.4, 7.2, 0.75],
			[-13.8, 5 * jaw, 5.8, 6.6, 0.95],
			[-12, 6.2 * jaw, 7.3, 5.4],
			[-10, 7.6 * jaw, 8.9, 3.9],
			[-7.5, 9 * jaw, 10.4, 2.3],
			[-4.5, 9.9, 11.4, 1.1],
			[-1.5, 10.4, 11.9, 0.5],
			[1.5, 10.4, 12, 0.2],
			[5, 10.3, 12.2, 0],
			[8.5, 10.5, 12.2, -0.4],
			[11.5, 9.8, 11.3, -0.9],
			[13.8, 7.6, 8.8, -1.1],
			[15.4, 4.4, 5, -1.2],
			[16, 0.8, 0.8, -1.2]
		],
		[
			[3.6, 4.6, 3, 1.2, 0.52],
			[0, 4.4, 1.5, 1.5, 0.3],
			[3.35, 1.55, 2.2, 2, -1.55],
			[2.8, 2.6, 0.9, 0.9, -0.24],
			[7, 3.2, 1.4, 1.5, 0.36],
			// High cheekbone and arch over a soft hollow, then the jaw's turn.
			[3.4, -1.4, 0.9, 1, -0.2],
			[6.3, -1.8, 2.1, 1.4, cheek],
			[8.4, -0.8, 1.5, 1.1, 0.24 * cheek, 0.1 * cheek],
			[4.6, -3.6, 1.4, 1.5, water ? 0.52 : 0.4],
			[6.6, -6, 2, 2.3, queen ? -0.78 : warrior ? -0.7 : -0.48],
			[7.8, -9.2, 1.6, 1.7, 0.28, warrior ? 0.19 : 0.08],
			[0, -4, 0.85, 0.81, 0.12],
			[water ? 1.44 : 1.67, -4.35, 0.66, 0.7, 1.15],
			[0, -8.1, 3.1, 2.2, 0.9],
			[0, -6.5, 0.4, 0.7, -0.2],
			[0.8, -7.7, 1.2, 0.55, 0.3],
			[0, seam, 2.6, 0.36, -0.3],
			[3.4, seam - 0.15, 0.7, 0.75, -0.26],
			[0, -9.15, 1.6, 0.65, 0.5],
			[0, -10.8, 2.45, 0.78, -0.35],
			[0, -12.65, queen ? 1.91 : 2.74, 1.65, queen ? 1.22 : 0.94]
		],
		[
			[0, seam - 0.05, 3.2, 1.05, lip, 0.4],
			[4.3, 2.32, 2.95, 1.36, water ? '#42384b' : '#442029', warrior ? 0.53 : 0.6],
			[6.4, 1.8, 1.6, 1.1, '#5a1c28', warrior ? 0.34 : 0.5],
			[2.7, 1.1, 0.7, 1.4, dusk, 0.36],
			[4.4, -0.3, 1.8, 0.55, '#7a3540', 0.18],
			[6.8, -6, 2.2, 2.3, dusk, warrior ? 0.34 : 0.26],
			// Sun-warmed skin across the nose and cheeks.
			[2.4, -2.4, 3, 1.1, flush, warrior ? 0.24 : 0.12],
			[3.4, seam - 0.15, 0.55, 0.45, dusk, 0.4],
			[9.9, 4.8, 1.5, 3.6, dusk, 0.36],
			[1.7, -0.8, 0.65, 2.3, dusk, 0.22],
			[2.3, -4.3, 0.4, 0.7, dusk, 0.34],
			[6.2, -1.5, 2.2, 0.9, lit, 0.55],
			[0, -1, 0.5, 3, lit, 0.45],
			[0, -12.8, 1.6, 0.9, lit, 0.3],
			[6.3, -3.4, 2, 1.3, flush, 0.36],
			[0, -3.9, 1.1, 0.8, flush, 0.28],
			[0, -5.5, 1.3, 0.35, dusk, 0.45],
			[0, -10.7, 1.7, 0.45, dusk, 0.3],
			[0, seam, 2.7, 0.26, dark, 0.6]
		],
		[
			[-6.5, 1.1, 0],
			[-5.7, 1.25, 0.35],
			[-5.1, 1.35, 1.4],
			[-4.5, 1.58, 2.93 * bridge],
			[-3.8, 1.65, 3.22 * bridge],
			[-2.8, 1.4, 2.72 * bridge + 0.35 * hump],
			[-1, 1.24, 2.06 * bridge + hump],
			[0.8, 1.16, 1.42 * bridge + 0.9 * hump],
			[2.6, 1.08, 0.6 + 0.4 * hump],
			[4.2, 1.4, 0]
		],
		{
			x: 4.4,
			y: 1.15,
			reach: 2.43,
			tilt: water ? 0.15 : queen ? 0.31 : 0.25,
			upper: water ? 1.04 : queen ? 0.98 : 0.94,
			lower: 0.58,
			front: 11.09
		},
		[
			...wings(0.82),
			// A healed cut on Gordafarid's cheek follows the angle of the helmet.
			...(warrior
				? [
						{
							path: [
								[8.18, 0.87],
								[7.39, -0.79],
								[6.36, -2.72],
								[5.08, -4.81]
							] as [number, number][],
							side: -1 as const,
							width: 0.19,
							depth: 0.16,
							tint: 0.48,
							healed: new Color('#faad8e')
						}
					]
				: []),
			{
				path: [
					[2.5, -4.2],
					[3.6, -5.5],
					[4.4, -7.2]
				],
				width: 0.55,
				depth: 0.12,
				tint: 0.17
			},
			{
				path: [
					[2.6, 0.2],
					[3.5, -0.65],
					[4.9, -0.9],
					[6.4, -0.4]
				],
				width: 0.42,
				depth: 0.1,
				tint: 0.15
			},
			{
				path: [
					[0.7, 2.8],
					[0.9, 3.8],
					[0.7, 4.9]
				],
				width: 0.36,
				depth: warrior ? 0.13 : 0.06,
				tint: warrior ? 0.26 : 0.1
			}
		]
	);
}

/** Wet, recessed eyes. Sclera and iris are painted on the globe itself, so the
 * carved lids crop them naturally and nothing bulges out of the face. */
export function gaze(b: Bust, f: Visage, iris: string, woman = false) {
	const e = f.lids;
	const lash = woman ? '#160c12' : '#2a171a',
		rim = blend(f.skin, '#a75c55', 0.31);
	// Dark, warm irises; only supernatural eyes keep their full radiance.
	if (!Object.values(highlights).includes(iris)) iris = blend(iris, '#2a120a', 0.34);
	// Radius and light of the pupil, iris, limbal ring.
	const rings = [
		[0, 0.04],
		[0.44, 0.019],
		[0.53, 0.36],
		[0.77, 1.2],
		[0.91, 1.02],
		[1.015, 0.38],
		[1.095, 0.14]
	];
	// Section through the upper lid: share of the way from lashes to crease,
	// lift off the skin, light. The orbital fold rolls over the crease.
	const heavy = clamp((0.98 - e.upper) * 5);
	const folds = [
		[-0.06, -0.3, 0.42],
		[0, 0.05, 0.68],
		[0.3, 0.13, 0.92],
		[0.68, 0.12, 0.89],
		[0.93, 0.012, 0.21],
		[1.21, 0.063 + 0.08 * heavy, 0.45],
		[1.5, 0.01 + 0.045 * heavy, 0.66],
		[1.8, -0.16, 0.74]
	];
	const span = 13;
	for (const s of sides) {
		const cx = s * e.x;
		b.strip(
			'#c3b6a7',
			5,
			16,
			(row, a, p) => {
				const r = row / 4,
					x = cx + r * (e.reach + 0.25) * Math.sin(a),
					y = e.y + 0.15 + r * 1.35 * Math.cos(a);
				p.set(x, y, f.globe(x, y));
				// The upper lid shades the ball, which turns away at both corners.
				return 0.81 - 0.48 * r * Math.max(0, Math.cos(a)) - 0.34 * r * r;
			},
			false
		);
		// Both eyes converge slightly on the opponent.
		const ix = cx - s * 0.06,
			iy = e.y + 0.17;
		b.iris(() => {
			b.strip(
				iris,
				rings.length,
				16,
				(row, a, p) => {
					const [r, light] = rings[row],
						x = ix + r * Math.sin(a),
						y = iy + r * Math.cos(a);
					p.set(x, y, f.globe(x, y) + 0.08);
					return light * (1 - 0.42 * Math.cos(a)) * (1 + 0.1 * Math.sin(a * 5 + s));
				},
				false
			);
			b.oval(
				highlights.glint,
				[ix - 0.26, iy + 0.195, f.globe(ix - 0.26, iy + 0.195) + 0.145],
				0.16,
				0.16,
				0.1,
				0,
				7
			);
		});
		const lashes = (path: [number, number][]) =>
			path.map(([t, r]): Knot => [...f.margin(s, t, true, 0.02), r]);
		// Moist inner corner, sunk between the lids.
		const tx = e.x - 0.88 * e.reach,
			ty = e.y - 0.88 * e.tilt;
		b.oval('#a85a50', [s * tx, ty, f.globe(tx, ty) + 0.02], 0.27, 0.15, 0.13, 0, 6);
		// One continuous upper lid: wet edge, domed plate, crease, orbital fold.
		b.strip(
			f.skin,
			span,
			folds.length,
			(row, a, p) => {
				const [k, lift, light] = folds[Math.round((a * folds.length) / (2 * Math.PI))];
				// Rows run towards -X on both eyes, so the surface faces out.
				const t = -s * 1.05 * ((2 * row) / (span - 1) - 1),
					arc = Math.max(0, 1 - (t / 1.06) ** 2),
					fade = Math.sqrt(arc);
				const plate = 0.2 + (woman ? 0.46 : 0.4) * arc ** 0.7;
				p.set(
					...f.veil(
						s * (e.x + t * e.reach),
						f.edge(t, true, s) + k * plate,
						lift * fade - 0.05 * (1 - fade)
					)
				);
				return mix(0.7, light, fade);
			},
			false
		);
		// Lashes thicken outwards and taper off along the curve of the lid.
		b.sweep(
			lash,
			lashes([
				[-0.97, 0.02],
				[-0.75, 0.05],
				[-0.4, 0.08],
				[0, woman ? 0.12 : 0.09],
				[0.4, woman ? 0.18 : 0.11],
				[0.78, woman ? 0.14 : 0.09],
				[woman ? 1.1 : 1.02, 0.015]
			]),
			5
		);
		// The lower lid forms a crescent below the moist edge, tapering into the cheek.
		const roll = [
			[-0.08, -0.16, 0.66],
			[0.08, 0.06, 1.01],
			[0.21, 0.085, 0.88],
			[0.48, 0.018, 0.79],
			[0.68, -0.064, 0.72],
			[0.84, -0.19, 0.65]
		];
		b.strip(
			rim,
			span,
			roll.length,
			(row, a, p) => {
				const t = s * ((2 * row) / (span - 1) - 1),
					arc = 1 - t * t;
				const [k, lift, light] = roll[Math.round((a * roll.length) / (2 * Math.PI))];
				const x = s * (e.x + t * e.reach),
					y = f.edge(t, false) - k * (woman ? 0.61 : 0.84) * arc;
				p.set(...f.veil(x, y, lift * arc - 0.045 * (1 - arc)));
				return light * (0.84 + 0.16 * arc);
			},
			false
		);
	}
}

/** A low ridge of brow overlaid with individual hairs that sweep to the temple. */
export function brow(b: Sculpt, f: Visage, tones: string[], path: Mark[], arch = 0) {
	const [inner, , archPoint, , tail] = path;
	f.stain(
		[inner[0] + 0.92, inner[1] + 0.06, 1.52, 0.86, '#37191b', 0.43],
		[archPoint[0] + 0.15, archPoint[1] - 0.22, 1.96, 0.85, '#29111b', 0.5],
		[tail[0] - 1.18, tail[1] - 0.15, 1.64, 0.98, '#37191b', 0.34]
	);
	for (const s of sides) {
		const shape = path.map(([x, y, r]): Mark => [
			x,
			y - 0.16 * (1 - clamp((x - 1.2) / 3)) + arch * s * Math.sin((Math.PI * x) / 9),
			r * (f.lids.reach >= 2.34 ? 0.93 : 1.29)
		]);
		const track = curve(on(f, s, 0, shape), 3).map(([x, y, , r]): Knot => [...f.at(x, y, 0.02), r]),
			last = track.length - 1;
		b.sweep(
			tones[0],
			track.map(([x, y, z, r]): Knot => [x, y, z - 0.63 * r, r * 0.94]),
			6
		);
		const hairs = 24;
		for (let i = 0; i < hairs; i++) {
			const j = Math.round((i * (last - 1)) / (hairs - 1)),
				p = track[j],
				q = track[Math.min(last, j + 2)],
				rise = mix(0.46, 0.08, i / (hairs - 1)) + 0.12 * Math.sin(i * 2.7 + s);
			b.sweep(
				tones[i % tones.length],
				[
					[p[0], p[1] - p[3] * 0.7, p[2] + p[3] * 0.25, 0.05],
					[(p[0] + q[0]) / 2, (p[1] + q[1]) / 2 + 0.08, (p[2] + q[2]) / 2 + p[3] * 0.43, 0.057],
					[q[0], q[1] + q[3] * 0.6 + rise * 0.4, q[2] + 0.06, 0.02]
				],
				4
			);
		}
	}
}

/** Nostrils tucked under the tip. Every crease around them is part of the skin. */
export function modelling(b: Sculpt, f: Visage, woman = false) {
	const { dark, dusk, lit } = complexion(f.skin);
	const wide = woman ? 0.82 : 1;
	f.stain([0.13, -4.03, 0.55, 0.44, lit, 0.49], [1.43 * wide, -4.83, 0.85, 0.38, dusk, 0.61]);
	for (const s of sides)
		b.oval(dark, f.at(s * 1.28 * wide, -4.91, -0.06), 0.54 * wide, 0.21, 0.53, s * 0.29, 8);
}

/** Lips with a cupid's bow, a drawn-in seam at the hinge of the jaw and a full
 * lower roll. `sneer` lifts one corner. */
function lips(b: Sculpt, f: Visage, upper: string, lower: string, full = 1, sneer = 0) {
	const half = 3.65,
		count = 17;
	const crest = [
		[0, 0.66],
		[0.24, 0.84],
		[0.6, 0.52],
		[1, 0.02]
	];
	const seam = [
		[0, -8.54],
		[0.3, -8.48],
		[0.7, -8.52],
		[1, -8.66]
	];
	const belly = [
		[0, 1.02],
		[0.38, 0.95],
		[0.72, 0.55],
		[1, 0.02]
	];
	const line = (u: number) => spline(seam, Math.abs(u), 1) + sneer * Math.max(0, u) ** 2;
	const roll = (color: string, top: boolean) =>
		b.strip(
			color,
			count,
			12,
			(row, a, p) => {
				const u = (2 * row) / (count - 1) - 1,
					e = Math.abs(u),
					c = Math.cos(a),
					down = 0.5 + 0.5 * Math.sin(a);
				const y0 = line(u),
					tall = full * spline(top ? crest : belly, e, 1);
				const y = top ? y0 + tall * (1 - down) : y0 - tall * down;
				const swell = (top ? 0.3 : 0.42) * full * Math.sqrt(Math.max(0, 1 - e * e));
				// Full at the seam, but melting into the skin at the outer border.
				const outer = top ? 1 - down : down;
				const lift = c > 0 ? swell * c ** mix(0.7, 1.9, outer) - 0.04 : 0.4 * c - 0.04;
				p.set(...f.at(u * half, y, lift));
				// The upper lip turns under into shade; the lower one faces the sky.
				const light = top ? 1.01 - 0.36 * down : 1.04 - 0.47 * Math.abs(down - 0.39);
				return light * (1 + 0.045 * (row % 2 ? 1 : -1)) * (1 - 0.2 * e ** 3);
			},
			false
		);
	roll(upper, true);
	roll(lower, false);
	b.sweep(
		complexion(f.skin).dark,
		[-1.05, -0.8, -0.5, -0.25, 0, 0.25, 0.5, 0.8, 1.05].map((u): Knot => [
			...f.at(u * half, line(u), 0.03),
			0.078 - 0.056 * Math.abs(u) ** 3
		]),
		5
	);
}

/** One continuous ear: hollow concha, inner fold, rolled rim and soft lobe. */
export function auricle(b: Sculpt, f: Visage, gem = '') {
	const [w, , cz] = f.section(-0.5);
	// Reach from the canal, height off the skull, light.
	const rings = [
		[0, 0.1, 0.4],
		[0.42, 0.15, 0.52],
		[0.6, 1, 0.96],
		[0.77, 0.7, 0.68],
		[0.92, 1.45, 1.12],
		[1, 1, 0.95],
		[0.86, -0.3, 0.6]
	];
	for (const s of sides) {
		b.strip(
			f.skin,
			rings.length,
			14,
			(row, a, p) => {
				const [r, h, light] = rings[row];
				const up = Math.cos(a),
					back = s * Math.sin(a),
					flare = 0.5 + 0.5 * back;
				const tall = 4.2 * r * up,
					deep = 2.3 * r * back * (1 + 0.2 * up);
				p.set(
					s * (w + 0.05 + h * (0.35 + 0.5 * flare) + 0.5 * flare * r),
					-0.4 + tall,
					cz - 1.4 - deep - 0.22 * tall
				);
				return light;
			},
			false
		);
		if (!gem) continue;
		const ring: Knot[] = [];
		for (let i = 0; i <= 10; i++) {
			const a = (i * Math.PI) / 5;
			ring.push([
				s * (w + 0.95),
				-6 + 1.6 * Math.cos(a),
				cz - 0.4 + 1.45 * Math.sin(a),
				0.24 - 0.08 * Math.cos(a)
			]);
		}
		b.sweep(gold, ring, 5);
		b.oval(shine, [s * (w + 0.95), -7.9, cz - 0.4], 0.42, 0.42, 0.42, 0, 5);
		b.oval(gem, [s * (w + 0.95), -8.95, cz - 0.4], 0.55, 0.95, 0.55, 0, 6);
	}
}

type Groom = {
	top: [number, number][];
	girth: number;
	locks: number;
	wave: number;
} & (
	| { style?: undefined; hem: [number, number][]; tuck: number; jut: number }
	/** Distance along jaw, elevation, half-width and forward projection of the lower edge. */
	| { style: 'champion' | 'king' | 'tyrant'; hem: Knot[] }
);

/** Locks swept back under the crown, over the ear and into the mantle of hair. */
export function templeWaves(b: Sculpt, face: Visage, tones: string[], silver = false) {
	for (const side of sides) {
		// The roots disappear into the hairline and feed into the sideburn.
		for (let i = 0; i < 3; i++) {
			b.sweep(
				tones[i % 2],
				curve([
					[...face.around(side * (0.92 + 0.03 * i), 7.56, -0.2), 0.08],
					[...face.around(side * (1.04 + 0.063 * i), 5.37, 0.1), 0.65],
					[...face.around(side * (1.19 + 0.065 * i), 3.85, 0.57), 0.74],
					[...face.around(side * (1.23 + 0.09 * i), 2.33, 0.42), 0.51],
					[...face.around(side * (1.28 + 0.07 * i), 0.32, 0.19), 0.05]
				]),
				5
			);
		}
		for (let i = 0; i < 4; i++) {
			const t = i / 3,
				turn = Math.sin(i * 4.1 + side * 0.3);
			const ends: Knot[] = silver
				? [
						[13.54 + t * 1.33, 2.82 - t * 2.1 + turn, -4.5 - t * 2.8, 2.16],
						[14.94 + t * 1.84 + turn, 0.52 - t * 3.65 + turn, -7.74 - t * 3, 1.69],
						[15.36 + t * 1.16, -3.74 - t * 3.31 + turn, -6.13 - t * 3.72, 1.45],
						[13.87 + t * 2.2, -6.42 - t * 4.96, -9.26 - t * 3.05, 0.79],
						[13.21 + t * 2.3, -7.33 - t * 5.75, -13.3 - t * 3, 0.04]
					]
				: [
						[14.05 + t * 1.25, 3.1 - t * 3.44 + turn, -4.5 - t * 2.8, 1.84],
						[14.11 + t * 2 + turn, 2.14 - t * 4.63 + turn, -9 - t * 3, 1.38],
						[13.13 + t * 2, 2.3 - t * 8.25 + turn * 1.82, -13 - t * 3.72, 1.12],
						[11.2 + t * 3, 2.1 - t * 6.1 + turn * 2.81, -16 - t * 2.82, 0.65],
						[10 + t * 3, -1.21 - t * 6.2 + turn * 1.4, -17 - t * 5, 0.03]
					];
			const lock = curve(
				[
					[...face.around(0.79 + t * 0.29, 8.38 - t * 4.06, -0.32), 0.07],
					[...face.around(0.91 + t * 0.28, 7.39 - t * 3.81 + 0.31 * turn, 0.04), 0.82],
					[...face.around(1.16 + t * 0.17, 6.42 - t * 3.07 + 0.56 * turn, 0.42 + t * 0.32), 1.38],
					[12.1 + t * 0.66, 7.06 - t * 3.65 + 0.78 * turn, 2.48 - t * 2, 1.62],
					[12.96 + t * 1.75, 6.38 - t * 4.6 + 0.49 * turn, -1.3 - t * 1.56, 1.72],
					...ends
				],
				3
			);
			const line = (offset: number) =>
				lock.map(([x, y, z, r], j): Knot => [
					side * (x + Math.abs(offset) * r * 0.91),
					y + offset * r * (0.26 + 0.16 * Math.sin(j + i)),
					z,
					offset ? r * (silver ? 0.16 : 0.1) : r
				]);
			b.sweep(tones[i % 2], line(0), 6);
			b.sweep(tones[silver && i % 2 === 1 ? 2 : 1], line(1), 3);
			if (i === 2) b.sweep(tones[silver ? 3 : 2], line(-1), 3);
		}
	}
}
/** A beard with one combed volume that hugs the jaw and hangs clear of the
 * throat, broken up by overlapping locks and fine hairs along its edges. */
function beard(b: Sculpt, f: Visage, tones: string[], g: Groom) {
	f.growth = { hair: new Color(tones[0]), outline: g.top };

	const place = (u: number, v: number, lift: number): V3 => {
		const e = Math.abs(u);
		// Uneven growth along the hem, dying out before it reaches the cheek.
		const ragged = (0.29 * Math.sin(u * 17 + 1) + 0.24 * Math.sin(u * 31)) * clamp(1 - v * 2.5);
		const y = mix(spline(g.hem, e, 1), spline(g.top, e, 1), v) + ragged * (g.style ? 0.3 : 1);
		if (g.style) {
			// Blend the cheek into a free-standing profile below the jaw.
			const q = u * (1.4 + (0.13 + 0.15 * clamp(-y / 8)) * e ** 3);
			const [x, , z] = f.around(q, Math.max(y, -13.3));
			const t = (1 - clamp(v)) ** 1.55;
			const endX = Math.sign(u) * spline(g.hem, e, 2);
			const endZ = spline(g.hem, e, 3);
			return [
				mix(x, endX, t) + Math.sin(q) * lift + g.wave * t * 0.32 * Math.sin(9 * u + y),
				y,
				mix(z, endZ, t) + Math.cos(q) * lift
			];
		}
		const brink = -12.4,
			k = clamp((brink - y) / (brink - g.hem[0][1]));
		const p = f.around(u * 1.36, Math.max(y, brink), lift);
		return [
			p[0] * (1 - g.tuck * k ** 1.4) + g.wave * k * Math.sin(y * 0.9 + u * 9),
			y,
			5.2 + (p[2] - 5.2) * (1 - 0.32 * k * k) + g.jut * k
		];
	};
	const depth = (u: number, v: number) =>
		g.girth *
		(0.55 + 0.45 * Math.cos(u * (g.girth > 2 ? 1.01 : 1.4))) *
		Math.max(0, 4 * v * (1 - v)) ** 0.45;

	// Quiet undercoat: the ring runs over the outside, then returns within.
	const n = 52,
		outer = 41,
		rows = 15,
		fold = g.style ? 4 : 0;
	b.strip(
		tones[0],
		rows + fold,
		n,
		(row, a, p) => {
			const i = Math.round((a * n) / (2 * Math.PI)),
				v = Math.max(0, row - fold) / (rows - 1),
				inner = i >= outer,
				u = inner ? 1 - (2 * (i - outer + 1)) / (n - outer + 1) : (2 * i) / (outer - 1) - 1;
			if (row < fold) {
				// Roll the bottom edge back under the chin to meet the neck.
				const [x, y, z] = place(u, 0, inner ? -0.5 : 0);
				const t = 1 - row / fold,
					profile = 1 - Math.abs(u);
				p.set(
					x * (1 - 0.51 * t),
					mix(y, -13.8 + 4.3 * Math.abs(u), t ** (g.style === 'tyrant' ? 2.32 : 1.72)),
					mix(z, 1.2, t) - 0.82 * profile * Math.sin(t * Math.PI)
				);
				return 0.46 + 0.36 * (1 - t);
			}
			if (inner) {
				p.set(...place(u, v, -0.5));
				return 0.5;
			}
			const flow = Math.sin(u * 39 + v * 5 + 1.4 * Math.sin(12 * v + u * 18));
			p.set(...place(u, v, depth(u, v) + 0.18 * flow * Math.min(1, 6 * v * (1 - v))));
			return 0.82 + 0.12 * flow + 0.08 * Math.sin(v * 9 + u * 7);
		},
		false
	);
	// Overlapping curls under the longer beards bridge the jaw into the chin.
	if (g.girth > 2) {
		for (const side of sides)
			for (let i = 0; i < 5; i++) {
				const root = 0.14 + i * 0.143;
				const phase = 1.42 * i + side;
				b.sweep(
					tones[i % 2],
					Array.from({ length: 12 }, (_, j): Knot => {
						const t = j / 11;
						const u = side * (root * (1 - 0.31 * t) + 0.039 * Math.sin(7.35 * t + phase));
						const v = 0.94 - 0.93 * t;
						const lift = depth(u, Math.max(0.05, v)) + 0.16 * Math.sin(t * Math.PI);
						return [...place(u, v, lift), 0.06 + 0.51 * Math.sin(t * Math.PI) ** 0.73];
					}),
					5
				);
			}
	}
	// Fine overlapping strands, rooted in the undercoat and swept towards the chin.
	const count = g.locks * 8;
	for (let i = 0; i < count; i++) {
		const u0 = ((i * 0.618034) % 1) * 1.92 - 0.96,
			from = 0.12 + (0.86 * (i + 0.5)) / count,
			to = Math.max(g.style ? 0.015 : -0.1, from - 0.34 - 0.13 * Math.sin(i * 2.9));
		const r = (g.girth > 2 ? 0.26 : 0.14) + 0.07 * Math.sin(i * 4.3);
		let tone = i % 3 === 0 ? 1 : 0;
		if (i % 11 === 5) tone = 2;
		if (tones.length > 3 && i % 4 === 1) tone = g.style === 'king' ? 3 : 2;
		b.sweep(
			tones[tone],
			[0, 0.24, 0.5, 0.76, 1].map((t, j): Knot => {
				const v = mix(from, to, t),
					u = u0 * (1 - 0.12 * t) + 0.035 * Math.sin(i * 2.3 + t * 7.5) * t;
				const lift =
					depth(u, Math.max(g.style ? 0.015 : 0.07, v)) + [-0.084, 0.08, 0.16, 0.13, 0.06][j];
				return [...place(u, v, lift), r * [0.2, 1, 0.85, 0.5, 0.04][j]];
			}),
			3
		);
	}

	if (g.style === 'king') {
		for (const side of sides) {
			for (let i = 0; i < 16; i++) {
				const root = (i < 8 ? 0.16 : 0.7) + 0.024 * (i % 8);
				const phase = i * 0.31 + side;
				b.sweep(
					tones[i % 3 === 0 ? 3 : 2],
					Array.from({ length: 13 }, (_, j): Knot => {
						const t = j / 12;
						const u = side * (root - 0.37 * t * root + 0.037 * Math.sin(7.2 * t + phase));
						const v = 0.86 - 0.81 * t + 0.043 * Math.sin(phase);
						return [
							...place(u, v, depth(u, v) + 0.58 * Math.sin(t * Math.PI)),
							0.016 + 0.204 * Math.sin(t * Math.PI)
						];
					}),
					4
				);
			}
		}
	}
	// Sparse, uneven growth feathers the cheek line into the skin.
	for (const s of sides)
		for (let i = 0; i < 21; i++) {
			const u = s * mix(0.18, 0.98, i / 20),
				r = 0.075 + 0.03 * Math.sin(i * 4.7);
			b.sweep(
				tones[i % 4 === 1 ? 1 : 0],
				[
					[...place(u, 1.054 + 0.055 * Math.sin(i * 2.7), 0.035), 0.01],
					[...place(u * 0.98, 0.95, depth(u, 0.95) + 0.04), r],
					[...place(u * 0.95, 0.84, depth(u, 0.84) + 0.14), r * 0.8],
					[...place(u * 0.91, 0.7, depth(u, 0.7) + 0.08), 0.01]
				],
				3
			);
		}
	// Wisps interrupt the sideburn silhouette between the ear and jaw.
	for (const side of sides) {
		for (let i = 0; i < 12; i++) {
			const q = 1.16 + i * 0.019,
				root = 1.6 - 0.13 * i + 0.61 * Math.sin(1.23 * i);
			b.sweep(
				tones[i % 5 === 1 ? 2 : i % 2],
				[
					[...f.around(side * q, root, -0.09), 0.023],
					[...f.around(side * (q + 0.02), root - 1.48, 0.09), 0.058],
					[...f.around(side * (q - 0.05), root - 3.56, 0.31), 0.09],
					[...f.around(side * (q - 0.13), root - 5.1, 0.57), 0.018]
				],
				3
			);
		}
	}
}

/** Fine locks combed outwards from the philtrum, tapering into the beard. */
function moustache(b: Sculpt, f: Visage, tones: string[], path: Mark[], height = 0.5) {
	for (const s of sides) {
		const track = curve(on(f, s, -0.015, path), 4);
		const end = track.length - 1;
		// k runs across the growth, from the lip (-1) to under the nose (1).
		const tuft = (k: number, j: number): [number, number, number, number] => {
			const [x, y, z, r] = track[j];
			const t = j / end,
				// Held shallow below, so the lower edge follows the lip.
				drape = (k < 0 ? 0.83 : 0.98) * k * r;
			return [
				x + s * (drape * 0.42 * t - 0.12 * (1 - t) ** 3),
				y + drape - 0.17,
				z +
					(height - 0.5) * Math.min(1, t * 1.84) +
					r * (0.04 + height * Math.max(0, 1 - k * k) ** 0.5),
				r
			];
		};
		b.strip(tones[0], track.length, 12, (j, a, p) => {
			const k = -s * Math.sin(a);
			const [x, y, z, r] = tuft(k * 0.97, j);
			p.set(x, y, z - (Math.cos(a) < 0 ? r : 0.08));
			return 0.63 + 0.26 * k;
		});
		// Short hairs leave the philtrum in turn, each sweeping down and outwards.
		for (let i = 0; i < 27; i++) {
			const start = Math.round((i / 27) * (end - 5)),
				span = Math.min(end - start, 5 + (i % 4)),
				k0 = 0.95 - ((i * 0.618034 + (s + 1) * 0.17) % 1) * 1.01;
			b.sweep(
				tones[i % 7 === 3 ? 2 : i % 2],
				[0, 0.2, 0.4, 0.6, 0.8, 1].map((t, n): Knot => {
					const [x, y, z, r] = tuft(
						k0 - 0.24 * t - (0.69 + 0.13 * Math.sin(i * 2 + s)) * t * t,
						start + Math.round(t * span)
					);
					const wide = (0.046 + 0.043 * r) * [0.3, 1, 0.95, 0.72, 0.42, 0.06][n];
					return [
						x - s * (1 - t) * 0.2,
						y + 0.12 * Math.sin(t * 3 + i),
						z + 0.07 * Math.sin(t * Math.PI) - 0.13 * (1 - t),
						wide
					];
				}),
				3
			);
		}
	}
}

// Rostam ---------------------------------------------------------------------

const SPOT = '#3a1f1a';
const TAWNY = '#9a6238';
const FUR = ['#e3c79c', '#c99b67', '#f0dcb8', '#b58354'];

/** The beast's scalp: a low, wide brow and a muzzle that shades the hero's eyes. */
function leopard() {
	return new Smooth(
		'#e2c08c',
		[
			[6.4, 11.8, 13, 0.2, 0.42],
			[7.6, 13.2, 15, 0.4, 0.85],
			[9.5, 14.1, 16, 0.2],
			[12, 14.5, 16.2, 0],
			[15, 14.3, 15.7, -0.4],
			[18, 13.2, 14.4, -1],
			[20.8, 10.9, 12, -1.7],
			[23, 7.3, 8.2, -2.3],
			[24.4, 1.8, 2, -2.6]
		],
		[
			// Boxed muzzle, split pads and a broad nose.
			[0, 10, 4.1, 2.7, 5.1],
			[2.3, 9.1, 1.7, 1.5, 1.5],
			[0, 8.6, 0.55, 1.6, -1.2],
			[0, 12.1, 1.6, 1, 1.5],
			// Long bridge, sunken eyes, knotted brow.
			[0, 15.4, 1.9, 3.2, 2.2],
			[5.5, 14.5, 2.1, 1.6, -1.9],
			[5.2, 17.2, 2.8, 1.2, 1.5],
			[0, 20, 1, 2.6, -0.6],
			// Cheekbones and ruff.
			[7.4, 11.4, 2.2, 1.9, 0.9],
			[10.6, 11, 2.6, 2.8, 0.9, 0.9]
		],
		[
			[0, 21, 7, 3, '#c08a51', 0.5],
			[0, 16, 1.4, 3, '#c08a51', 0.6],
			[9.8, 11, 3, 2.6, '#fff0d2', 0.6],
			[0, 9.1, 4.7, 2.2, '#fff5e0', 0.92],
			[5.2, 17.3, 2.5, 0.8, '#fff0d4', 0.7],
			[5.7, 14.6, 2.4, 1.4, SPOT, 0.88],
			[3.1, 12.4, 0.6, 1.7, '#5b2c20', 0.7],
			[0, 8.4, 0.45, 1.5, SPOT, 0.7],
			[0, 6.4, 14, 0.7, '#3a1016', 0.85]
		],
		24,
		48
	);
}

/** Hide draped from the scalp over the shoulders: one furred, spotted skin with
 * loose locks only where its silhouette needs them. */
function pelt(b: Sculpt) {
	// Elevation, half-width, depth and z offset of the falling hide.
	const hang = [
		[-31, 23, 18.4, -6.2],
		[-24, 21.8, 17.4, -5.2],
		[-16, 19.2, 16, -4.6],
		[-8, 16.4, 14.8, -3.8],
		[0, 15, 14.4, -2.6],
		[8, 14.4, 14.6, -1.4],
		[15, 13.4, 13.6, -1.4]
	];
	// Bearing at which it parts to frame the face.
	const parting = [
		[-30, 0.92],
		[-12, 1],
		[0, 1.02],
		[8, 0.92],
		[15, 0.85]
	];
	const hem = [
		[0, -29.5],
		[0.5, -22.5],
		[1, -26]
	];
	const drape = (q: number, y: number, lift: number): V3 => [
		(spline(hang, y, 1) + lift) * Math.sin(q),
		y,
		spline(hang, y, 3) + (spline(hang, y, 2) + lift) * Math.cos(q)
	];
	const level = (u: number, v: number) => mix(spline(hem, Math.abs(u), 1), 15, v);
	const bearing = (u: number, y: number) => Math.PI + u * (Math.PI - spline(parting, y, 1));
	const place = (u: number, v: number, lift: number) => {
		const y = level(u, v);
		return drape(bearing(u, y), y, lift);
	};
	const n = 64,
		outer = 55,
		rows = 21;
	b.strip(
		FUR[0],
		rows,
		n,
		(row, a, p) => {
			const i = Math.round((a * n) / (2 * Math.PI)),
				v = row / (rows - 1);
			if (i >= outer) {
				p.set(...place(1 - (2 * (i - outer + 1)) / (n - outer + 1), v, -1));
				return 0.34;
			}
			// Overlapping coats: each thickens downwards, then steps back in.
			const coat = ((1 - v) * 5.5 + 0.6 + 0.35 * Math.sin(i * 2.4) + 0.2 * Math.sin(i * 5.7)) % 1;
			p.set(...place((2 * i) / (outer - 1) - 1, v, 0.2 + coat));
			return 0.76 + 0.26 * coat + 0.1 * Math.sin(i * 3.7 + row * 1.9);
		},
		false
	);
	const lock = (
		tone: string,
		u: number,
		v: number,
		fall: number,
		r: number,
		lift: number,
		sway: number,
		n = 5
	) =>
		b.sweep(
			tone,
			[0, 0.35, 0.7, 1].map((t, j): Knot => [
				...place(u + sway * t, v - fall * t, lift * [0.1, 1, 1.1, 0.6][j]),
				r * [0.3, 1, 0.74, 0.03][j]
			]),
			n,
			n % 2 ? 0 : 0.14
		);
	for (let ring = 0; ring < 4; ring++)
		for (let i = 0; i < 14; i++) {
			const k = i * 2.7 + ring * 1.9;
			lock(
				FUR[(i * 3 + ring) % 4],
				((i + 0.5 * (ring % 2)) / 13.5) * 1.88 - 0.94,
				0.88 - ring * 0.2 + 0.03 * Math.sin(k),
				0.2 + 0.03 * Math.sin(k * 2.1),
				0.95,
				0.5,
				0.03 * Math.sin(k),
				4
			);
		}
	for (let i = 0; i < 27; i++) {
		const u = (i / 26) * 1.94 - 0.97,
			long = 0.05 * Math.sin(i * 4.3);
		lock(FUR[(i * 3 + 2) % 4], u, 0.17, 0.27 + long, 1.45, 0.6, 0.025 * Math.sin(i * 2.7));
		const s = i % 2 ? 1 : -1;
		lock(FUR[(i + 1) % 4], u + s * 0.022, 0.13, 0.2 - long + 0.03 * s, 0.6, 1.7, s * 0.02, 4);
	}
	// The open edges curl softly in towards the cheeks and chest.
	for (const s of sides)
		for (let i = 0; i < 10; i++)
			lock(
				FUR[i % 2 ? 0 : 2],
				s * 0.95,
				0.93 - i * 0.085,
				0.17 + 0.025 * Math.sin(i * 3.1),
				1.15,
				0.8,
				s * (0.07 + 0.03 * Math.sin(i * 2.2))
			);
	for (let j = 0; j < 7; j++)
		for (let i = 0; i < 9; i++) {
			const u = (((i + 0.5 * (j % 2)) / 8.5) * 2 - 1) * 0.88 + 0.025 * Math.sin(i * 3.3 + j * 5),
				y = level(u, 0.89 - j * 0.115 + 0.018 * Math.sin(i * 4.1 + j)),
				q = bearing(u, y),
				seed = i * 1.7 + j * 2.9,
				r = 1.6 + 0.34 * Math.sin(seed) + 0.05 * j;
			const lay = (dx: number, dy: number, lift: number) =>
				drape(q + dx / spline(hang, y, 1), y + dy, lift);
			spot(b, SPOT, lay, r, seed, 0.75, 1.75);
			if ((i + j) % 2) spot(b, TAWNY, lay, r * 0.46, seed + 1, 1.35, 1.95);
		}
}

function rostamHead(skin: string) {
	const hair = '#1b1419',
		tones = [hair, '#2b2026', '#3a2c31'];
	const face = heroFace(
		skin,
		{
			// Broad, weathered and steady: heavy brow, strong nose, solid cheeks.
			jaw: 1.1,
			hollow: 0.65,
			ridge: 1.28,
			nose: 0.98,
			hump: 0.25,
			cheek: 0.95,
			droop: 0,
			age: 0.5,
			lids: { tilt: 0.18, upper: 0.79, lower: 0.54 },
			furrows: [
				...crowsFeet(0.5),
				// A healed cut across Rostam's right cheekbone.
				{
					path: [
						[7.98, 1.14],
						[7.15, -1.12],
						[6.56, -2.24],
						[5.33, -4.86]
					],
					side: -1,
					width: 0.34,
					depth: 0.28,
					tint: 0.83,
					healed: new Color('#e4a581')
				}
			]
		},
		hair
	);
	const cat = leopard();
	const b = new Bust(face, cat);
	b.hairTones = tones;
	const { lip, flush } = complexion(skin);

	gaze(b, face, '#794529');
	brow(
		b,
		face,
		tones,
		[
			[1.4, 3.05, 0.4],
			[2.8, 3.44, 0.59],
			[4.7, 3.92, 0.59],
			[6.7, 4.15, 0.44],
			[8.5, 3.3, 0.05]
		],
		-0.13
	);
	modelling(b, face);
	lips(b, face, lip, blend(lip, flush, 0.5), 0.78, -0.09);

	// Dark hair fills the hood and falls behind the cheekbones.
	b.oval(hair, [0, 2, -2.4], 11.6, 12.4, 11, 0, 14);
	for (const s of sides)
		for (let i = 0; i < 3; i++)
			b.sweep(
				tones[i],
				curve([
					[s * 10.6, 7, 3.4 - i * 2, 0.8],
					[s * (11.5 + i * 0.3), 1.5, 2 - i * 2, 1.35],
					[s * (11.3 + i * 0.4), -5, 2.2 - i * 2, 1.25],
					[s * (12 - i * 0.5), -11, 2 - i * 1.4, 0.85],
					[s * (11 + i * 0.4), -16.5 - i, 3 - i, 0.04]
				]),
				6,
				0.3
			);

	// A dense, square-cut warrior's beard.
	beard(b, face, tones, {
		top: [
			[0, -9.38],
			[0.078, -9.85],
			[0.15, -10.04],
			[0.23, -8.1],
			[0.36, -6.23],
			[0.55, -4.6],
			[0.75, -2.51],
			[0.87, 1.58],
			[1, 5.7]
		],
		hem: [
			[0, -20.43, 0, 15.84],
			[0.22, -20.12, 4.48, 15.23],
			[0.42, -19.1, 7.24, 12.18],
			[0.65, -15.4, 9.26, 7.11],
			[0.88, -12.7, 10.54, 2.7],
			[1, -8.76, 10.66, -0.68]
		],
		girth: 2.84,
		style: 'champion',
		locks: 17,
		wave: 0.41
	});
	moustache(
		b,
		face,
		tones,
		[
			[0.06, -6.78, 1.24],
			[1.9, -6.95, 1.78],
			[3.38, -7.37, 1.92],
			[5.25, -8.17, 1.83],
			[6.84, -9.4, 1.14],
			[8.04, -10.43, 0.04]
		],
		1.32
	);

	pelt(b);

	// Coat of the scalp: short tufts, then spots that follow the skull.
	for (let j = 0; j < 3; j++) {
		const y = [21.6, 18.2, 13.6][j],
			count = [9, 12, 11][j];
		for (let i = 0; i < count; i++) {
			const q = 0.95 + ((2 * Math.PI - 1.9) * i) / (count - 1),
				turn = 0.06 * Math.sin(i * 3.1 + j);
			b.sweep(
				FUR[(i * 3 + j) % 4],
				[
					[...cat.around(q, y + 1.6, -0.3), 0.3],
					[...cat.around(q + turn * 0.4, y, 0.1), 0.85],
					[...cat.around(q + turn, y - 2, 0.35), 0.6],
					[...cat.around(q + turn * 1.6, y - 3.8, 0.5), 0.03]
				],
				4
			);
		}
	}
	for (let j = 0; j < 3; j++) {
		const y = [13.2, 17, 20.6][j],
			count = [7, 7, 5][j];
		for (let i = 0; i < count; i++) {
			const q = 1.05 + ((2 * Math.PI - 2.1) * (i + 0.25 * (j % 2))) / (count - 1 + 0.5 * (j % 2)),
				girth = cat.section(y)[0],
				seed = i * 1.7 + j;
			const lay = (dx: number, dy: number, lift: number) =>
				cat.around(q + dx / girth, y + dy, lift);
			spot(b, SPOT, lay, [1.55, 1.4, 1.1][j], seed, 0.3, 0.95);
			if (i % 2) spot(b, TAWNY, lay, 0.62, seed + 1, 0.75, 1.15);
		}
	}
	for (const s of sides) {
		// Ink flecks run back from the brow.
		[
			[1.4, 18.7, 0.42],
			[3.6, 19.5, 0.55],
			[1.7, 21.3, 0.48],
			[5.9, 19.8, 0.6],
			[8.3, 18, 0.62]
		].forEach(([x, y, r], i) =>
			spot(
				b,
				SPOT,
				(dx, dy, lift) => cat.at(s * x + dx, y + dy, lift),
				r * 1.25,
				i * 2.1 + s,
				0.04,
				0.26
			)
		);
		// Small round ears, laid back and lined with pale down.
		b.oval(TAWNY, [s * 9.7, 21.6, -2], 3.1, 3.7, 1.6, -s * 0.42, 12);
		b.oval('#4a2822', [s * 9.75, 21.6, -0.9], 2.1, 2.7, 0.95, -s * 0.42);
		for (let i = 0; i < 4; i++)
			b.sweep(
				FUR[i % 2 ? 0 : 2],
				[
					[s * (7.7 + i * 1), 19.2 - i * 0.45, 0.1, 0.4],
					[s * (8.6 + i * 0.95), 21 - i * 0.4, 0.7, 0.42],
					[s * (9.4 + i * 0.95), 23.2 - i * 0.6, 0.2, 0.03]
				],
				5
			);
		// Narrow amber eyes beneath a heavy, scowling ridge.
		b.sweep(
			ink,
			on(cat, s, -0.1, [
				[3.4, 13.6, 0.1],
				[4.6, 14.1, 0.78],
				[5.9, 14.7, 0.98],
				[7.2, 15.35, 0.72],
				[8.9, 16.2, 0.05]
			])
		);
		b.sweep(
			'#f0a01e',
			on(cat, s, 0.46, [
				[4.2, 13.98, 0.06],
				[5, 14.3, 0.48],
				[5.9, 14.7, 0.66],
				[6.8, 15.15, 0.45],
				[7.7, 15.6, 0.05]
			])
		);
		b.oval(ink, cat.at(s * 5.8, 14.65, 1.02), 0.2, 0.58, 0.2, 0, 6);
		b.oval(ivory, cat.at(s * 5.8 - 0.32, 14.92, 1), 0.14, 0.15, 0.14, 0, 5);
		b.sweep(
			FUR[1],
			on(cat, s, 0.15, [
				[1.9, 14.9, 0.35],
				[3.9, 16.2, 0.92],
				[6.5, 17.2, 1.02],
				[9.9, 18.2, 0.06]
			]),
			8,
			0.16
		);
		// Snarl lines gather beside the nose.
		for (let i = 0; i < 3; i++)
			b.sweep(
				'#7a432b',
				on(cat, s, -0.06, [
					[1.3, 13.9 + i, 0.05],
					[2.5, 13 + i * 0.85, 0.2],
					[4, 11.6 + i * 0.65, 0.03]
				]),
				5
			);
		for (let i = 0; i < 6; i++)
			b.oval(
				SPOT,
				cat.at(s * (1.7 + (i % 3) * 1.05), 8.6 + 1.1 * Math.floor(i / 3), 0),
				0.22,
				0.22,
				0.18,
				0,
				4
			);
		for (let i = 0; i < 3; i++) {
			const [x, y, z] = cat.at(s * 3.6, 8.7 + i * 0.55);
			b.sweep(
				ivory,
				[
					[x, y, z, 0.1],
					[x + s * 3.8, y + i * 0.5, z + 0.3, 0.08],
					[x + s * 7.2, y - 1.6 + i, z - 2, 0.02]
				],
				4
			);
		}
		// Curved canines flank the hero's forehead without masking the eyes.
		const [fx, , fz] = cat.at(s * 4.2, 8);
		b.sweep(
			'#fbeccb',
			curve([
				[fx, 8, fz - 0.8, 1],
				[fx + s * 0.3, 6.3, fz - 0.2, 0.78],
				[fx + s * 0.1, 4.3, fz - 0.8, 0.04]
			]),
			8
		);
		for (const [x, size] of [
			[0.7, 1],
			[1.9, 1.15],
			[6.5, 1.8],
			[8.3, 1.4]
		]) {
			const p = cat.at(s * x, 7.4, -0.25);
			b.sweep(
				'#fbeccb',
				[
					[p[0], 7.6, p[2], 0.52],
					[p[0], 7.3 - size, p[2] - 0.1, 0.04]
				],
				6
			);
		}
		// Lay the fringe back along the pelt so it clears the brow.
		for (let i = 0; i < 7; i++) {
			const p = cat.around(0.82 + i * 0.11, 8.4, 0.1);
			b.sweep(
				FUR[(i * 3) % 4],
				[
					[s * (p[0] - 0.3), 9.6, p[2] - 0.7, 0.8],
					[s * (p[0] + 0.3), 7.5 + 0.27 * Math.sin(i * 2.1), p[2], 1.21],
					[s * (p[0] + 1.13), 6.31 - i * 0.16 + 0.44 * Math.sin(i * 2.1), p[2] - 1.2, 0.84],
					[s * (p[0] + 1.1), 5.8 - (i % 2) * 0.65, p[2] - 2.75, 0.03]
				],
				5
			);
		}
	}
	b.sweep(
		'#7a2730',
		across(cat, -0.28, [
			[0, 7.25, 0.55],
			[3, 7, 0.62],
			[6, 7.2, 0.62],
			[9, 7.9, 0.48],
			[11.4, 8.8, 0.05]
		]),
		6
	);
	b.oval('#7a3a3c', cat.at(0, 12.2, -0.2), 1.9, 1, 0.95, 0, 10);
	b.oval('#341420', cat.at(0, 11.4, -0.05), 1.05, 0.6, 0.7, 0, 8);
	for (const s of sides) b.oval(ink, cat.at(s * 0.95, 11.95, 0.45), 0.42, 0.28, 0.34, 0, 6);
	return b;
}

// Zahak ----------------------------------------------------------------------

function zahakHead(skin: string, gem: string) {
	const hair = '#17131d',
		tones = [hair, '#241d2d', '#372c40'],
		ruby = '#c30c2e';
	const face = heroFace(
		skin,
		{
			// Gaunt and sleepless: blade cheekbones, hooked nose, hooded slanting eyes.
			jaw: 0.92,
			hollow: 1.6,
			ridge: 1.25,
			nose: 1.02,
			hump: 0.51,
			cheek: 1.25,
			droop: 0.55,
			age: 0.85,
			lids: { tilt: 0.36, upper: 0.79, lower: 0.47 },
			furrows: [worry(5.5, 0.4), ...crowsFeet(0.45)]
		},
		hair
	);
	const b = new Bust(face);
	b.hairTones = tones;
	const { lip } = complexion(skin);

	gaze(b, face, '#aaa536');
	brow(
		b,
		face,
		tones,
		[
			[1.2, 2.97, 0.26],
			[2.6, 3.51, 0.45],
			[4.6, 4.5, 0.42],
			[6.6, 5.2, 0.27],
			[8.5, 4.75, 0.03]
		],
		0.24
	);
	modelling(b, face);
	lips(b, face, lip, blend(lip, '#8c2a34', 0.3), 0.81, 0.3);
	auricle(b, face, ruby);

	// A razor-trimmed jawline drawn out to a dagger point.
	beard(b, face, tones, {
		top: [
			[0, -9.45],
			[0.123, -10.1],
			[0.23, -11.6],
			[0.42, -10.0],
			[0.63, -7.4],
			[0.8, -5],
			[0.87, 1.5],
			[0.94, 3.45],
			[1, 4.35]
		],
		hem: [
			[0, -21.18, 0, 18.06],
			[0.065, -19.68, 0.82, 16.52],
			[0.24, -16.84, 3.76, 13.45],
			[0.48, -14.94, 6.92, 9.52],
			[0.79, -11.62, 9.13, 4.16],
			[1, -8.04, 10.14, -0.3]
		],
		girth: 1.57,
		style: 'tyrant',
		locks: 15,
		wave: 0.28
	});
	moustache(
		b,
		face,
		tones,
		[
			[0.11, -7, 0.63],
			[1.67, -7.11, 1.18],
			[3.54, -7.75, 1.23],
			[4.72, -8.57, 1.04],
			[6.47, -8.29, 0.57],
			[7.45, -7.26, 0.32],
			[7.67, -5.86, 0.03]
		],
		1.27
	);

	// Heavy waves fall past the shoulders and lift at the ends.
	b.oval(hair, [0, 4.5, -3], 11.8, 12.6, 11.2, 0, 16);
	const tress = (
		q: number,
		o: number,
		len: number,
		seed: number,
		w: number,
		tone: string,
		n = 7
	) => {
		const x = Math.sin(q),
			z = Math.cos(q),
			wx = 1.6 * Math.sin(seed * 2.1),
			wz = 1.3 * Math.cos(seed * 1.7);
		b.sweep(
			tone,
			curve(
				[
					[11.2 * x, 6.5, -2.6 + 10 * z, w * 0.5],
					[(12.9 + o) * x, 1, -4 + (11.6 + o) * z, w],
					[(13.8 + o) * x + wx, 1 - 10 * len, -5.76 + (13.4 + o) * z + wz, w * 1.05],
					[(15 + o) * x - wx, 1 - 19 * len, -6.16 + (16 + o) * z - wz, w * 0.9],
					[(15.8 + o) * x + wx, 1 - 27 * len, -12.2 + (18.5 + o) * z, w * 0.58],
					[15 * x - wx * 0.8, 1 - 35 * len, -21 + (20 + o) * z, 0.04]
				],
				n > 4 ? 3 : 2
			),
			n,
			n % 2 ? 0 : 0.3
		);
	};
	for (let layer = 0; layer < 2; layer++) {
		const count = layer ? 8 : 11;
		for (let i = 0; i < count; i++)
			tress(
				1.56 + ((2 * Math.PI - 3.12) * (i + 0.5 * layer)) / (count - 1 + layer),
				layer * 1.2,
				(layer ? 0.78 : 1) * (0.94 + 0.08 * Math.sin(i * 2.9)),
				i + layer * 0.7,
				2.76 - layer * 0.24,
				tones[(i + layer * 2) % 3],
				8
			);
	}
	// Finer strands ride over the waves and catch the light.
	for (let i = 0; i < 15; i++)
		tress(
			1.6 + ((2 * Math.PI - 3.2) * i) / 14,
			2.7,
			0.7 + 0.24 * Math.sin(i * 5.3),
			i * 0.71 + 0.4,
			0.55,
			tones[1 + (i % 2)],
			4
		);
	templeWaves(b, face, tones);
	for (const s of sides) {
		for (let i = 0; i < 3; i++) {
			b.sweep(
				tones[i % 2],
				curve(
					[
						[s * 11.17, 4, -3 - i * 1.42, 0.32],
						[s * (11.86 + i), -0.37, -5.26 - i * 1.64, 1.86],
						[s * (12.81 + i * 1.35), -4.11 + i * 0.58, -6.66 - 2 * i, 1.91],
						[s * (13.24 + i * 1.55), -5.8 + i, -10.6 - 2 * i, 1.87],
						[s * (14.75 + i * 1.63), -7 + i * 1.85, -15.21 - i * 2.6, 1.47],
						[s * (13.94 + i * 1.52), -11 + i, -18.5 - i * 2.8, 0.83],
						[s * (13.5 + i * 1.16), -11.7 + i, -21.75 - i * 2.8, 0.05]
					],
					3
				),
				6,
				0.12
			);
		}
	}

	// Crown: a chased circlet rising without a break into tall, tapering tines.
	b.loft(
		hair,
		[
			[9.5, 12, 12.6, 0, -0.9, 0.6],
			[13, 11.4, 11.8, 0, -0.9],
			[16.5, 7.5, 7.8, 0, -1.2],
			[18, 1.2, 1.2, 0, -1.4]
		],
		18
	);
	b.loft(
		'#b9731f',
		[
			[6.9, 12.7, 13.6, 0, -0.4, 0.6],
			[9, 13, 13.9, 0, -0.4, 0.9],
			[12.4, 13.2, 14.1, 0, -0.4, 1.1],
			[12.5, 12.5, 13.4, 0, -0.4, 0.55]
		],
		32
	);
	hoop(b, 7.1, 13.3, 14.2, 1.3, gold, -0.4);
	hoop(b, 10.7, 13.6, 14.5, 0.9, gold, -0.4);
	for (let i = 0; i < 12; i++) {
		const a = (i * Math.PI) / 6,
			x = Math.sin(a),
			z = Math.cos(a),
			tall = i % 2 === 0;
		const top = i === 0 ? 26.5 : tall ? 23.4 : 17.4,
			w = tall ? 3.45 : 2.9;
		const at = (y: number, k: number, r: number): Knot => [
			13.35 * k * x,
			y,
			-0.4 + 14.25 * k * z,
			r
		];
		leaf(
			b,
			tall ? gold : bronze,
			[
				at(10.9, 0.985, w * 0.94),
				at(12.6, 1, w),
				at(mix(12.6, top, 0.28), 1.02, w * 0.56),
				at(mix(12.6, top, 0.62), 1.055, w * 0.27),
				at(top, 1.11, 0.04)
			],
			[x, 0.08, z],
			0.55
		);
		// Dark enamel follows the inner curve on either side of each rib.
		for (const side of sides) {
			b.sweep(
				bronze,
				[0, 0.22, 0.53, 0.84].map((h): Knot => {
					const [u, y, v] = at(12.25 + (top - 12.25) * h, 1.059 + h * 0.064, 0);
					const across = side * w * (0.62 - 0.54 * h);
					return [u + z * across, y, v - x * across, 0.24 - 0.17 * h];
				}),
				4
			);
		}
		if (tall) {
			// Raised spine, with a cabochon at each root.
			b.sweep(
				shine,
				[
					at(12.4, 1.05, 0.12),
					at(mix(12.6, top, 0.3), 1.062, 0.3),
					at(mix(12.6, top, 0.75), 1.09, 0.04)
				],
				5
			);
			if (i) {
				const [gx, , gz] = at(8.9, 1, 0);
				b.oval(shine, [gx, 8.9, gz], 1.25, 1.35, 1.25, 0, 8);
				b.oval(i % 4 ? ruby : gem, [gx * 1.06, 8.9, gz * 1.06], 0.88, 0.98, 0.88, 0, 6);
			}
		} else {
			const tip = at(top, 1.11, 0);
			b.oval(shine, [tip[0], tip[1], tip[2]], 0.52, 0.6, 0.52, 0, 6);
			const [gx, , gz] = at(8.9, 1, 0);
			b.oval(gold, [gx, 8.9, gz], 0.8, 1, 0.8, 0.4, 6);
		}
		// Beading between the settings.
		for (const t of [-0.17, 0.17]) {
			const m = a + Math.PI / 12 + t * 0.6;
			b.oval(gold, [13.2 * Math.sin(m), 8.9, -0.4 + 14.1 * Math.cos(m)], 0.42, 0.46, 0.42, 0, 5);
		}
	}
	jewel(b, [0, 9.4, 14.3], 2.5, gem);
	return b;
}

// Gordafarid -----------------------------------------------------------------

function gordafaridHead(skin: string, gem: string) {
	const hair = '#1b131c',
		tones = [hair, '#2a1d2b', '#3f2c39'];
	const face = heroineFace(skin);
	const helm = new Smooth(
		'#5b4664',
		[
			[6.2, 12.2, 13.6, -0.9, 0.6],
			[8.5, 12.6, 14, -0.9, 0.88],
			[12, 12.2, 13.6, -0.9],
			[15.5, 10.6, 11.9, -0.9, 1.08],
			[18.5, 7.9, 9, -0.9, 1.2],
			[20.6, 4.8, 5.5, -0.9, 1.28],
			[21.9, 1, 1.2, -0.9, 1.3]
		],
		[
			[0, 13, 1.6, 6, 0.6],
			[5.6, 13, 2, 4, -0.25]
		],
		[
			[5.6, 12.5, 2.6, 4, '#2a1b36', 0.6],
			[3, 16.5, 1.3, 3, '#a78ca6', 0.5]
		],
		18,
		44,
		1
	);
	const b = new Bust(face, helm);
	b.hairTones = tones;

	gaze(b, face, '#634029', true);
	brow(
		b,
		face,
		tones,
		[
			[1.3, 3.1, 0.33],
			[2.75, 3.6, 0.48],
			[4.6, 4.1, 0.43],
			[6.5, 4.7, 0.21],
			[8.2, 3.95, 0.03]
		],
		-0.19
	);
	modelling(b, face, true);
	lips(b, face, blend(skin, '#8a2c36', 0.66), blend(skin, '#ad4146', 0.66), 0.99, 0.1);
	auricle(b, face, gem);

	// Hair swept off the temples, over the ears and into the braid.
	b.oval(hair, [0, 1.5, -4], 11.2, 12.4, 10.6, 0, 14);
	for (const s of sides) {
		for (let i = 0; i < 4; i++) {
			b.sweep(
				tones[i % 3],
				curve([
					[s * (10.6 + i * 0.25), 7, 3.8 - i * 2.4, 1],
					[s * (11.5 + i * 0.3), 2.4 - i * 0.6, 0.2 - i * 2.4, 1.6],
					[s * (11 - i * 0.4), -4.6 - i * 0.7, -5 - i * 1.6, 1.95],
					[s * (6.2 - i), -6 + i * 2.4, -12 - i * 0.5, 1.3]
				]),
				8,
				0.3
			);
			b.sweep(
				tones[1 + (i % 2)],
				curve([
					[s * (11.3 + i * 0.25), 6.6, 2.8 - i * 2.4, 0.25],
					[s * (12.6 + i * 0.3), 1.6 - i * 0.6, -1 - i * 2.4, 0.4],
					[s * (12.4 - i * 0.4), -4.4 - i * 0.7, -6 - i * 1.6, 0.4],
					[s * (6.8 - i), -5.4 + i * 2.4, -13.2 - i * 0.5, 0.2]
				]),
				4
			);
		}
		// Loose strands soften the cheek and jaw.
		for (let i = 0; i < 2; i++)
			b.sweep(
				tones[2 - i],
				curve([
					[s * 10.1, 6.8, 5 - i, 0.32],
					[s * (10.9 + i * 0.3), 1.8, 4 - i * 1.2, 0.55 - i * 0.14],
					[s * (10.6 + i * 0.4), -4.2, 4 - i * 1.2, 0.5 - i * 0.12],
					[s * (9.5 + i * 0.9), -9.4, 5.2 - i * 1.4, 0.34],
					[s * (10.7 + i * 0.5), -14.4 + i * 2, 4.6 - i, 0.03]
				]),
				6,
				0.25
			);
	}

	// Helmet: crimson enamel between chased bands, under a ribbed steel bowl.
	b.loft(
		'#8a1632',
		[
			[7, 12.75, 14.15, 0, -0.9, 0.75],
			[10.4, 12.75, 14.15, 0, -0.9]
		],
		32
	);
	hoop(b, 7, 13.15, 14.55, 1.4, gold, -0.9);
	hoop(b, 10.4, 13, 14.4, 1.1, gold, -0.9);
	for (let i = 0; i < 12; i++) {
		const a = ((i + 0.5) * Math.PI) / 6;
		b.oval(
			i % 2 ? shine : gold,
			[12.8 * Math.sin(a), 8.7, -0.9 + 14.2 * Math.cos(a)],
			0.68,
			0.95,
			0.68,
			0,
			5
		);
	}
	const crest = [10.8, 14, 17, 19.8].map((y): Knot => [...helm.around(0, y, 0.05), 0.85]);
	const nape = [19.4, 16, 11.5].map((y): Knot => [...helm.around(Math.PI, y, 0.05), 0.7]);
	b.sweep(gold, curve([...crest, [0, 21.9, -0.9, 0.9], ...nape]), 7, 0.1);
	for (const s of sides) {
		for (const q of [0.78, 2.35])
			b.sweep(
				bronze,
				[11, 14.2, 17.4, 20.4].map((y, i): Knot => [...helm.around(s * q, y), 0.62 - i * 0.12]),
				6
			);
		const scroll: Mark[] = [];
		for (let i = 0; i <= 9; i++) {
			const a = -1.9 + i * 0.95,
				r = 2 - i * 0.18;
			scroll.push([4.1 + r * Math.cos(a), 13.8 + r * 1.15 * Math.sin(a), 0.28 - i * 0.015]);
		}
		b.sweep(shine, on(helm, s, 0.05, scroll), 5);
		// Gilt leaves open either side of the central finial.
		const spray = on(helm, s, 0.45, [
			[0.7, 10.6, 0.7],
			[2, 12.4, 1.05],
			[3.1, 14.2, 0.8],
			[3.8, 16.2, 0.04]
		]);
		leaf(b, gold, spray, [s * 0.25, 0.25, 1], 0.45);
		// The brow plate follows the brows down to a point.
		b.sweep(
			gold,
			[
				[0, 5.5, 13.75, 0.22],
				[s * 1.6, 6.3, 13.75, 0.42],
				[s * 4.8, 6.7, 13, 0.42],
				[s * 9.4, 6.7, 9.6, 0.3]
			],
			6
		);
	}
	leaf(
		b,
		gold,
		[
			[0, 7.4, 13.75, 1.5],
			[0, 6.1, 13.7, 1.05],
			[0, 4.5, 13.45, 0.05]
		],
		[0, 0, 1],
		0.4
	);
	leaf(
		b,
		shine,
		[
			[0, 10.2, 14, 1],
			[0, 12.8, 14.1, 1.45],
			[0, 15.4, 12.6, 0.85],
			[0, 18.6, 9.6, 0.04]
		],
		[0, 0.3, 1],
		0.5
	);
	jewel(b, [0, 9, 14], 2.2, gem);
	b.loft(
		gold,
		[
			[21.2, 1.5, 1.5, 0, -0.9, 0.7],
			[22, 1.75, 1.75, 0, -0.9],
			[22.8, 0.75, 0.75, 0, -0.9, 0.8],
			[23.5, 0.95, 0.95, 0, -0.9, 1.05],
			[25.6, 0.05, 0.05, 0, -0.9, 1.2]
		],
		10
	);

	// Falcon wings: long upswept primaries under two rows of coverts.
	for (const s of sides) {
		const rows = [
			{ count: 7, long: 19, short: 9, w: 1.55, out: 0, tones: [gold, '#d9912b'] },
			{ count: 6, long: 12.8, short: 6.6, w: 1.4, out: 0.75, tones: [shine, gold] },
			{ count: 5, long: 7.6, short: 4.6, w: 1.25, out: 1.45, tones: [gold, '#c67a25'] }
		];
		for (const row of rows)
			for (let i = 0; i < row.count; i++) {
				const k = i / (row.count - 1),
					lean = mix(0.02, 1.35, k),
					length = mix(row.long, row.short, k);
				const quill = (t: number, r: number): Knot => {
					// Each quill leaves the boss leaning back, then curls upwards.
					const a = lean + 0.5 * (1 - t),
						d = length * t;
					return [
						s * (13.1 + row.out + i * 0.09 + d * 0.33 * t),
						7.8 + d * Math.cos(a),
						1.2 - d * Math.sin(a),
						r
					];
				};
				leaf(
					b,
					row.tones[i % 2],
					[
						quill(0.03, row.w * 0.5),
						quill(0.32, row.w),
						quill(0.66, row.w * 0.96),
						quill(0.89, row.w * 0.6),
						quill(1, 0.04)
					],
					[s, 0.05, 0.3],
					0.36
				);
			}
		b.oval(bronze, [s * 14, 8, 1.4], 1.4, 3, 3, 0, 12);
		b.oval(shine, [s * 14.8, 8, 1.5], 1.15, 2.2, 2.2, 0, 10);
		b.oval(gem, [s * 15.5, 8, 1.6], 0.95, 1.25, 1.25, 0, 8);
	}
	return b;
}

// Ibn Sina -------------------------------------------------------------------

function ibnSinaHead(skin: string, gem: string) {
	const hair = '#393238',
		tones = [hair, '#61595d', '#867f7b', '#453d3e'];
	const face = heroFace(
		skin,
		{
			// Lean and thoughtful: long fine nose, open eyes, the lines of a reader.
			jaw: 0.95,
			hollow: 1.1,
			ridge: 0.88,
			nose: 0.94,
			hump: 0.41,
			cheek: 0.9,
			droop: 0.25,
			age: 0.8,
			lids: { tilt: 0.12, upper: 0.9, lower: 0.52 },
			furrows: [worry(4.9, 0.32), ...crowsFeet(1)]
		},
		hair
	);
	const b = new Bust(face);
	b.hairTones = tones;
	const { lip, flush } = complexion(skin);

	gaze(b, face, '#623923');
	brow(
		b,
		face,
		['#3a2c26', '#625652', '#766967'],
		[
			[1.5, 3.55, 0.23],
			[2.8, 3.9, 0.42],
			[4.6, 4.25, 0.34],
			[6.5, 4.15, 0.3],
			[8.2, 3.2, 0.04]
		],
		0.16
	);
	modelling(b, face);
	lips(b, face, lip, blend(lip, flush, 0.45), 0.82);
	auricle(b, face);
	b.oval(hair, [0, 1.5, -3.6], 11.3, 11.4, 10.4, 0, 12);
	for (const s of sides)
		for (let i = 0; i < 4; i++)
			b.sweep(
				tones[(i + 1) % 4],
				curve([
					[s * 10.8, 5.6, 3.4 - i * 2.9, 0.5],
					[s * (11 + i * 0.2), 1.6 - i, 2.9 - i * 3.3, 0.72 + i * 0.12],
					[s * (10.8 + i * 0.1), -4.4 - i * 0.7, 2.8 - i * 3.5, 0.66 + i * 0.12],
					[s * (10.2 - i * 0.4), -9 - i * 0.6, 3 - i * 3.5, 0.03]
				]),
				6,
				0.28
			);

	// Close-cut scholar's beard, silver running through it.
	b.oval(hair, [0, -13.6, 6.4], 5.6, 3.6, 5, 0, 10);
	beard(b, face, tones, {
		top: [
			[0, -9.55],
			[0.115, -10.09],
			[0.25, -8.2],
			[0.42, -6.9],
			[0.5, -7],
			[0.75, -4],
			[1, 1.5]
		],
		hem: [
			[0, -17.5],
			[0.32, -17.05],
			[0.62, -15.3],
			[0.8, -11],
			[1, -6]
		],
		girth: 1.25,
		tuck: 0.21,
		jut: 0.23,
		locks: 15,
		wave: 0.15
	});
	moustache(b, face, tones, [
		[0.12, -6.92, 0.8],
		[1.8, -7.17, 1.17],
		[3.36, -8.16, 1.22],
		[4.55, -9.7, 0.77],
		[5.1, -11.4, 0.03]
	]);

	// Turban: broad folds of pleated linen laid across a rounded form.
	const dome: [number, number, number][] = [
		[5, 12.2, 13.2],
		[8, 13, 13.9],
		[12, 13.3, 14.2],
		[16, 12, 12.8],
		[19.5, 8.8, 9.4],
		[22, 5, 5.4],
		[23.2, 0.6, 0.6]
	];
	b.loft(
		'#cdb48d',
		dome.map(([y, w, d]): [number, number, number, number, number] => [
			y,
			w - 0.3,
			d - 0.3,
			0,
			-0.6
		]),
		24
	);
	/** Point on a fold that climbs `roll` from one temple to the other. */
	const lay = (q: number, y0: number, roll: number, out: number): V3 => {
		const y = y0 + 13 * roll * Math.sin(q) + 0.8 * Math.cos(q);
		return [
			(spline(dome, y, 1) + out) * Math.sin(q),
			y,
			-0.6 + (spline(dome, y, 2) + out) * Math.cos(q)
		];
	};
	const wrap = (
		y0: number,
		half: number,
		thick: number,
		roll: number,
		color: string,
		n = 12,
		rows = 27
	) => {
		const center = new Vector3(),
			along = new Vector3(),
			right = new Vector3(),
			out = new Vector3();
		b.strip(color, rows, n, (row, a, p) => {
			if (a === 0) {
				// The ends overlap under the knot at the nape.
				const q = Math.PI * (0.97 + (2.06 * row) / (rows - 1));
				center.set(...lay(q, y0, roll, 0));
				along
					.set(...lay(q + 0.04, y0, roll, 0))
					.sub(out.set(...lay(q - 0.04, y0, roll, 0)))
					.normalize();
				const slope = spline(dome, center.y + 0.5, 1) - spline(dome, center.y - 0.5, 1);
				out.set(Math.sin(q), -slope, Math.cos(q)).normalize();
				right.crossVectors(along, out).normalize();
				out.crossVectors(right, along);
			}
			const i = Math.round((a * n) / (2 * Math.PI)),
				pleat = i % 2 ? -1 : 1;
			p.copy(center)
				.addScaledVector(right, half * Math.sin(a))
				.addScaledVector(out, thick * Math.cos(a) + 0.17 * pleat);
			return 0.82 + 0.16 * Math.cos(a) + 0.07 * pleat + 0.03 * Math.sin(row * 1.3 + y0);
		});
	};
	wrap(8.9, 2.6, 1.7, 0.02, '#dcc4a0');
	wrap(11, 2.9, 1.9, 0.2, '#f0dfc3');
	wrap(12.6, 2.9, 1.9, -0.2, '#fbeedb');
	wrap(15.6, 2.8, 1.9, 0.2, '#ead5b4');
	wrap(18.2, 2.6, 1.7, -0.14, '#f7e8cf');
	// An embroidered violet sash crosses the linen between corded edges.
	wrap(16.6, 1.3, 2.35, -0.26, '#4f2c86', 8);
	for (const side of [-1.25, 1.25]) {
		const cord: Knot[] = [];
		for (let i = 0; i <= 22; i++)
			cord.push([...lay(Math.PI * (1 + i / 11), 16.6 + side, -0.26, 2), 0.26]);
		b.sweep(gold, cord, 4);
	}
	for (let i = 0; i < 14; i++) {
		const q = ((i + 0.5) * Math.PI) / 7,
			p = lay(q, 16.6, -0.26, 2.15);
		b.oval(i % 2 ? shine : gold, p, 0.52, 0.5, 0.52, 0, 5);
	}
	// The violet cap rises through the last fold.
	b.loft(
		'#4f2c86',
		[
			[20.2, 7.6, 8.1, 0, -0.6, 0.6],
			[21.6, 7, 7.4, 0, -0.6, 0.9],
			[23.2, 5.1, 5.4, 0, -0.6, 1.1],
			[24.3, 2.5, 2.6, 0, -0.6, 1.25],
			[24.8, 0.2, 0.2, 0, -0.6, 1.3]
		],
		20
	);
	band(b, 21.3, 7.35, 7.75, 0.8, gold, -0.6);
	for (let i = 0; i < 8; i++) {
		const x = Math.sin((i * Math.PI) / 4),
			z = Math.cos((i * Math.PI) / 4);
		b.sweep(
			i % 2 ? gold : '#c97f2c',
			[
				[7 * x, 21.7, -0.6 + 7.4 * z, 0.15],
				[5.2 * x, 23.2, -0.6 + 5.5 * z, 0.36],
				[1.6 * x, 24.6, -0.6 + 1.6 * z, 0.06]
			],
			5
		);
	}
	b.oval(shine, [0, 24.9, -0.6], 0.85, 0.75, 0.85, 0, 8);
	// Brooch pinning the crossed folds, with a spray of gilt leaves.
	const pin = lay(0, 11.2, 0, 2.35);
	for (const s of sides)
		leaf(
			b,
			gold,
			[
				[s * 0.8, pin[1] + 0.4, pin[2] - 0.1, 0.55],
				[s * 2.6, pin[1] + 1.3, pin[2] - 0.05, 0.95],
				[s * 4.2, pin[1] + 2.7, pin[2] - 0.7, 0.62],
				[s * 5.2, pin[1] + 4.3, pin[2] - 1.7, 0.04]
			],
			[s * 0.2, 0.1, 1],
			0.4
		);
	leaf(
		b,
		shine,
		[
			[0, pin[1] + 0.8, pin[2], 0.6],
			[0, pin[1] + 2.8, pin[2] + 0.05, 1.1],
			[0, pin[1] + 4.8, pin[2] - 0.5, 0.66],
			[0, pin[1] + 7.2, pin[2] - 1.5, 0.04]
		],
		[0, 0.15, 1],
		0.45
	);
	jewel(b, [pin[0], pin[1], pin[2] + 0.1], 2.1, gem);
	return b;
}

/** Heads share anatomy but each is carved, groomed and dressed individually. */
export function head(id: FighterId): Sculpt {
	const { skin, gem } = palettes[id];
	switch (id) {
		case 'rostam':
			return rostamHead(skin);
		case 'zahak':
			return zahakHead(skin, gem);
		case 'gordafarid':
			return gordafaridHead(skin, gem);
		default:
			return ibnSinaHead(skin, gem);
	}
}

export {
	Bust,
	manFace,
	curve,
	ears,
	creases,
	Relief,
	across,
	flesh,
	on,
	heroFace,
	lips,
	beard,
	moustache
};
