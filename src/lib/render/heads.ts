import { Color, Vector3, type MeshPhongMaterial } from 'three';
import type { FighterId } from '../game/types';
import { palettes } from './costume';
import { Sculpt, band, jewel, ivory, gold, bronze, shine, ink, sides, type V3 } from './sculpt';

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
	private sections: Section[];
	private strokes: Stroke[];
	private stains: { at: Stain; tint: Color }[];
	private base: Color;
	private box: number;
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
		this.stains = stains.map((at) => ({ at, tint: new Color(at[4]) }));
		this.base = new Color(skin);
		this.rows = rows;
		this.n = n;
		this.box = box;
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
	private press(x: number, y: number, front: number): [number, number] {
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
		const a = (2 * Math.PI * i) / this.n,
			y = this.height(row);
		// Crowd the columns towards the face, where the detail is.
		const q = a - 0.35 * Math.sin(a);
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

/** Reliefs are lofted first, so they own the leading vertices of the merged part.
 * A loft holds rows * n vertices followed by its two n-sided caps. */
class Bust extends Sculpt {
	private reliefs: Relief[];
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
	return new Relief(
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
			[4.6, 4.5, 4.2, 1.5, 1.7 * ridge],
			[0, 4, 1.8, 1.6, 1.1 * ridge],
			[4.7, 1.2, 2.9, 2.1, -2.4],
			[10.6, 5.6, 2.2, 3, -0.5, -0.8],
			// Cheekbone over a hollow cheek, squared jaw.
			[8, -2.1, 3, 1.8, 1.4, 0.9],
			[8, -7.2, 2.7, 2.6, -1.7 * hollow, -0.8 * hollow],
			[10, -10.2, 2.4, 2.4, 0.4, 1.1 * jaw],
			// A high-bridged nose with a clean underside.
			[0, -0.2, 1.35, 3.1, 2.7 * nose],
			[0, -3.6, 1.6, 1.5, 3.4 * nose],
			[2, -4.4, 0.95, 1, 1.6 * nose],
			[0, -5.8, 2.7, 0.75, -1.1],
			// Mouth, chin and the notch between.
			[0, -8, 4, 2.4, 1.1],
			[0, -10.8, 3.1, 0.8, -0.8],
			[0, -13.2, 3.2, 1.9, 1.5]
		],
		[
			[4.7, 1.7, 3.1, 1.7, deep, 0.86],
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

function womanFace(skin: string) {
	const { deep, shadow, flush, light } = flesh(skin);
	return new Relief(
		skin,
		[
			[-16.2, 2.2, 2.6, 8, 0.55],
			[-15, 4.3, 4.3, 7.1, 0.8],
			[-12.5, 6.8, 7.2, 4.9],
			[-9.5, 8.8, 9.6, 2.7],
			[-6, 10.1, 11.2, 1.2],
			[-2, 11, 12.1, 0.4],
			[2, 11.3, 12.4, 0],
			[6, 11.4, 12.4, -0.2],
			[11, 10.4, 11.5, -0.8],
			[14.5, 7, 8, -1],
			[16, 1, 1, -1]
		],
		[
			[4.8, 4.6, 3.8, 1.4, 0.9],
			[0, 4, 1.5, 1.6, 0.45],
			[4.7, 1.2, 2.9, 2.1, -1.9],
			[8, -1.9, 2.7, 1.7, 1.3, 0.6],
			[7.6, -6.6, 2.5, 2.6, -1.1, -0.55],
			[8.8, -9.8, 2, 2, 0.2, 0.5],
			[0, 0, 1.15, 3, 2.2],
			[0, -3.7, 1.25, 1.3, 2.9],
			[1.6, -4.4, 0.8, 0.85, 1.1],
			[0, -5.8, 2.1, 0.7, -0.8],
			[0, -8.4, 3.2, 1.8, 1.1],
			[0, -10.9, 2.6, 0.7, -0.6],
			[0, -13.4, 2.5, 1.7, 1.2]
		],
		[
			[4.8, 1.9, 3.1, 1.6, deep, 0.74],
			[7.5, 2.4, 1.6, 1.1, '#5a1830', 0.5],
			[7.8, -5.9, 2.2, 2.2, shadow, 0.45],
			[10.6, 5, 1.6, 4, shadow, 0.45],
			[2.1, -0.6, 0.8, 2.3, shadow, 0.38],
			[7.5, -1.7, 2.4, 1, light, 0.65],
			[0, -1, 0.65, 3.2, light, 0.6],
			[0, 7, 5, 1.7, light, 0.35],
			[0, -13.2, 1.7, 1, light, 0.4],
			[6.8, -3.6, 2.1, 1.3, flush, 0.45],
			[1.8, -4, 0.7, 0.9, flush, 0.4],
			[0, -5.9, 1.8, 0.5, shadow, 0.6],
			[0, -10.8, 2.2, 0.5, shadow, 0.6]
		]
	);
}

/** Almond eyes that wrap the skull, sunk beneath a heavy, slanted lid. */
function eyes(b: Sculpt, f: Relief, iris: string, woman = false) {
	const { lid, shadow } = flesh(f.skin);
	const o = woman ? 1.12 : 1;
	for (const s of sides) {
		b.sweep(
			'#f6e8d2',
			on(f, s, 0.35, [
				[2.5, 0.75, 0.1],
				[3.5, 1, 0.8 * o],
				[4.7, 1.2, o],
				[5.9, 1.5, 0.78 * o],
				[7.1, 1.9, 0.08]
			]),
			10
		);
		const x = s * 4.5,
			front = 0.05 + o;
		b.oval(ink, f.at(x, 1.15, front), 1.08 * o, 1.12 * o, 0.42);
		b.oval(iris, f.at(x, 1.1, front + 0.16), 0.82 * o, 0.88 * o, 0.4);
		b.oval(ink, f.at(x, 1.15, front + 0.38), 0.4 * o, 0.46 * o, 0.26, 0, 6);
		b.oval(ivory, f.at(x - 0.32, 1.48, front + 0.5), 0.23, 0.25, 0.2, 0, 5);
		// Lash line, folded upper lid, lower lid, tired crease.
		b.sweep(
			ink,
			on(f, s, 0.25 + o, [
				[2.1, 0.75, 0.12],
				[3.4, 1.62 * o, 0.4],
				[4.7, 1.98 * o, 0.46],
				[6, 2.25 * o, woman ? 0.52 : 0.42],
				[woman ? 8.7 : 7.7, woman ? 3.5 : 2.65, 0.05]
			]),
			7
		);
		b.sweep(
			lid,
			on(f, s, 0.3, [
				[2.2, 1.95, 0.25],
				[3.6, 2.7, 0.66],
				[5, 3.05, 0.78],
				[6.6, 3.15, 0.62],
				[8.1, 2.9, 0.08]
			]),
			7
		);
		b.sweep(
			lid,
			on(f, s, 0.4, [
				[2.3, 0.4, 0.1],
				[3.6, -0.02, 0.32],
				[4.9, 0.08, 0.36],
				[6.2, 0.62, 0.3],
				[7.4, 1.5, 0.05]
			]),
			6
		);
		if (!woman)
			b.sweep(
				shadow,
				on(f, s, -0.04, [
					[2.8, -0.95, 0.05],
					[4.8, -1.35, 0.2],
					[6.9, -0.4, 0.04]
				]),
				5
			);
	}
}

/** Brows built from overlapping hairs, drawn down into a scowl. */
function brows(b: Sculpt, f: Relief, hair: string, streak: string, bulk: number) {
	for (const s of sides) {
		b.sweep(
			hair,
			on(f, s, 0.12, [
				[1.2, 2.95, 0.42 * bulk],
				[2.6, 3.3, 0.84 * bulk],
				[4.8, 4.5, 0.95 * bulk],
				[7.2, 5.45, 0.7 * bulk],
				[9.5, 5.1, 0.05]
			]),
			7
		);
		for (let i = 0; i < 6; i++) {
			const x = 1.3 + i * 1.1,
				y = 3.1 + Math.max(0, x - 2.4) * 0.45;
			b.sweep(
				i % 2 ? streak : hair,
				on(f, s, 0.55 * bulk, [
					[x, y - 0.45, 0.24 * bulk],
					[x + 0.9, y + 0.3, 0.4 * bulk],
					[x + 2.1, y + 0.7, 0.04]
				]),
				5
			);
		}
	}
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

/** Elevation, length, half-angle, number of locks, thickness. Lowest tier first. */
type Tier = [number, number, number, number, number];
function beard(b: Sculpt, f: Relief, tones: string[], tiers: Tier[], rise: number, tuck: number) {
	tiers.forEach(([y0, drop, spread, count, r], tier) => {
		for (let i = 0; i < count; i++) {
			const u = (2 * i) / (count - 1) - 1;
			const [x, y, z] = f.around(u * spread, y0 + rise * u * u, 0.3);
			const fall = drop * (1 - 0.45 * u * u) * (i % 2 ? 1 : 0.88);
			const sway = 0.58 * Math.sin(i * 2.4 + tier * 1.7);
			for (const side of sides) {
				const dx = side * r * 0.47;
				b.sweep(
					tones[(i + tier + side + 1) % tones.length],
					[
						[x + dx, y, z + 0.3, 0.12],
						[x * 1.03 + sway + dx, y - fall * 0.32, z + 0.61 + r, 0.31],
						[x * (1 - tuck * 0.45) - sway + dx, y - fall * 0.71, z + 0.47 + r * 0.8, 0.23],
						[x * (1 - tuck) + sway * 0.55 + dx, y - fall * 1.12, z + 0.45, 0.025]
					],
					4
				);
			}
			b.sweep(
				tones[(i * 2 + tier) % tones.length],
				curve([
					[x, y, z, r * 0.5],
					[x * 1.03 + sway, y - fall * 0.3, z + 0.75, r],
					[x * (1 - tuck * 0.45) - sway, y - fall * 0.68, z + 0.6, r * 0.78],
					[x * (1 - tuck) + sway * 0.5, y - fall, z + 0.2, 0.05]
				]),
				6,
				0.32
			);
		}
	});
}
function moustache(b: Sculpt, f: Relief, tones: string[], strands: Mark[][]) {
	for (const s of sides)
		strands.forEach((path, i) =>
			b.sweep(tones[i % tones.length], curve(on(f, s, 0.45 + i * 0.22, path)), 6, 0.3)
		);
}

/** Set, downturned mouth: a dark parting above a full lower lip. */
function mouth(b: Sculpt, f: Relief) {
	const { deep, flush } = flesh(f.skin);
	b.sweep(
		blend(flush, '#5a1822', 0.35),
		across(f, 0.02, [
			[0, -9.45, 0.72],
			[1.6, -9.4, 0.6],
			[3.3, -9.35, 0.08]
		]),
		7
	);
	b.sweep(
		deep,
		across(f, 0.22, [
			[0, -8.45, 0.42],
			[2, -8.5, 0.36],
			[4.3, -9.2, 0.06]
		]),
		6
	);
}

// Rostam ---------------------------------------------------------------------

const SPOT = '#351a1e';
const FUR = ['#ddb581', '#bd854e', '#e4c393', '#af7e54'];

function leopard() {
	return new Relief(
		'#e4b87d',
		[
			[6.2, 13.8, 14.2, 0, 0.42],
			[7.6, 15.4, 16.6, 0.3, 0.85],
			[9.5, 16.3, 17.8, 0.2],
			[12, 16.7, 18, 0],
			[15, 16.4, 17.2, -0.5],
			[18, 15.2, 15.8, -1.2],
			[21, 12.6, 13.2, -2],
			[23.7, 8.4, 9, -2.8],
			[25.5, 2, 2, -3.3]
		],
		[
			// Broad muzzle, split pads, flared nose.
			[0, 10.2, 5, 3, 5.4],
			[2.7, 8.9, 2.1, 1.8, 1.5],
			[0, 8.4, 0.75, 1.7, -1.4],
			[0, 12.6, 1.9, 1.2, 1.4],
			// Bridge between hooded eyes, cheek ruffs.
			[0, 16, 2.4, 3, 2.1],
			[6.7, 14.8, 2.7, 1.8, -2.3],
			[6.4, 18, 3.6, 1.4, 1.7],
			[0, 20.5, 1.2, 2.6, -0.7],
			[12, 11, 2.8, 2.8, 0.9, 1.1]
		],
		[
			[0, 22, 8, 3.2, '#bf7d3e', 0.6],
			[0, 16.5, 1.7, 3, '#bf7d3e', 0.6],
			[11.5, 11, 3.2, 2.8, '#fff0d2', 0.65],
			[0, 9.3, 5.4, 2.4, '#fff5e0', 0.95],
			[6.4, 18.2, 3, 0.9, '#fff3da', 0.8],
			[6.7, 14.9, 2.9, 1.8, SPOT, 0.88],
			[3.8, 12.6, 0.8, 1.5, '#55251f', 0.75],
			[0, 8.2, 0.6, 1.5, SPOT, 0.7],
			[0, 6.3, 16, 0.8, '#3a1016', 0.85]
		],
		26
	);
}

/** Broken rosette: three brush marks that follow the pelt. */
function rosette(b: Sculpt, f: Relief, q: number, y: number, r: number, turn: number) {
	const girth = f.section(y)[0] + 2;
	for (let j = 0; j < 3; j++) {
		const arc = [0, 0.7, 1.4].map((t, k): Knot => {
			const a = turn + j * 2.1 + t;
			const p = f.around(q + (r * 1.1 * Math.cos(a)) / girth, y + r * Math.sin(a), -0.12);
			return [p[0], p[1], p[2], k === 1 ? 0.8 : 0.25];
		});
		b.sweep(SPOT, arc, 5);
	}
}

function rostamHead(skin: string) {
	const hair = '#1a1320',
		tones = [hair, '#2b1f2d', '#3b2b38'];
	const face = manFace(skin, { jaw: 1.08, hollow: 0.8, ridge: 1.15, nose: 1.05 }, hair);
	const cat = leopard();
	const b = new Bust(face, cat);

	eyes(b, face, '#c47a22');
	brows(b, face, hair, '#33252f', 1.18);
	creases(b, face);
	b.oval(hair, [0, 2, -2.5], 12.7, 12.5, 11, 0, 14);
	for (const s of sides)
		for (let i = 0; i < 2; i++)
			b.sweep(
				tones[i],
				[
					[s * 11.4, 6.5, 4.5 - i * 3, 1.8],
					[s * 12.2, 0, 4 - i * 3, 2.3],
					[s * 11.8, -6, 4.2 - i * 3, 2.2],
					[s * 10.6, -13, 4 - i * 2, 0.1]
				],
				7,
				0.3
			);

	// Bared teeth inside a dense, square beard.
	b.sweep(
		'#2a0a14',
		across(face, 0.15, [
			[0, -8.9, 0.95],
			[2.2, -8.9, 0.9],
			[4.4, -9.3, 0.1]
		]),
		8
	);
	b.sweep(
		'#f3e3c4',
		across(face, 0.78, [
			[0, -8.75, 0.5],
			[2, -8.8, 0.46],
			[3.6, -9.1, 0.08]
		]),
		6
	);
	b.sweep(
		'#8e3f35',
		across(face, 0.3, [
			[0, -10.15, 0.62],
			[1.8, -10.1, 0.52],
			[3.6, -9.8, 0.08]
		]),
		6
	);
	b.oval(hair, [0, -15.5, 6.5], 8.8, 6.6, 6.8, 0, 12);
	beard(
		b,
		face,
		tones,
		[
			[-14.6, 9.6, 1.1, 9, 2.05],
			[-12.8, 8.2, 1.28, 11, 1.95],
			[-11.3, 6.2, 1.4, 11, 1.6]
		],
		7,
		0.3
	);
	moustache(b, face, tones, [
		[
			[0.4, -6.3, 0.7],
			[2.8, -6.9, 1.2],
			[5.4, -8.7, 1.15],
			[6.7, -12, 0.08]
		],
		[
			[0.7, -6.1, 0.4],
			[3.4, -6.5, 0.85],
			[6.2, -8.2, 0.7],
			[7.8, -10.7, 0.06]
		]
	]);

	// The pelt: three shingled tiers of fur falling over the shoulders.
	b.oval('#b98450', [0, -4, -9], 15.5, 20.5, 11, 0, 14);
	const tiers = [
		[-2, 26, 15.5, 22.3, 12, 3.6],
		[7, 22, 16.6, 21.4, 11, 3.7],
		[14, 17, 16.4, 20.4, 12, 3.3]
	];
	tiers.forEach(([y0, drop, r0, r1, count, w], tier) => {
		for (let i = 0; i < count; i++) {
			const q = 1.04 + ((2 * Math.PI - 2.08) * i) / (count - 1);
			const len = drop * (0.88 + 0.12 * Math.sin(i * 5.1 + tier * 2));
			const sway = 0.127 * Math.sin(i * 2.7 + tier);
			const place = (t: number, bulge: number, r: number, turn = 0): Knot => {
				const R = mix(r0, r1, t) + bulge,
					a = q + sway * t + turn;
				return [R * Math.sin(a), y0 - len * t, -4 + 0.86 * R * Math.cos(a), r];
			};
			const tone = FUR[(i * 3 + tier) % 4];
			b.sweep(
				tone,
				curve([
					place(0, -1.2, w * 0.55),
					place(0.33, 1.3, w),
					place(0.7, 0.9, w * 0.72),
					place(1, 0.4, 0.05)
				]),
				6,
				0.16
			);
			// Split the outer coat into finer, uneven locks near the jawline.
			for (let j = 0; j < 6; j++) {
				const angle = (j - 2.5) * 0.057;
				const shade = Math.sin((j + 1) * 7.15 + i * 2.2 + tier);
				const c = shade > 0.57 ? SPOT : FUR[(i + j + tier) % 4];
				b.sweep(
					c,
					[
						place(0.15, 2.3, 0.15, angle),
						place(0.42, 4.43, 0.42 + shade * 0.19, angle + 0.023),
						place(0.69, 3.4, 0.45, angle + 0.012 + shade * 0.03),
						place(0.96 + 0.14 * shade, 1.4 + shade, 0.028, angle + 0.07 * shade)
					],
					4
				);
			}
			// A stray tuft breaks up each silhouette.
			b.sweep(
				FUR[(i * 3 + tier + 2) % 4],
				[
					place(0.4, 2.2, w * 0.5, 0.1),
					place(0.68, 2.4, w * 0.46, 0.15),
					place(0.92, 2.1, 0.04, 0.2)
				],
				5
			);
			if ((i + tier) % 2 === 0)
				b.sweep(
					SPOT,
					[
						place(0.16, 0.2 + w * 0.5, w * 0.12, -0.04),
						place(0.31, 1.3 + w * 0.66, w * 0.46, -0.03),
						place(0.47, 1.4 + w * 0.5, w * 0.1, -0.02)
					],
					6
				);
		}
	});
	for (let j = 0; j < 3; j++) {
		const y = [15.8, 19.2, 22.3][j],
			count = [6, 6, 4][j];
		for (let i = 0; i < count; i++) {
			const q = 1 + ((2 * Math.PI - 2) * (i + 0.5 * (j % 2))) / (count - 1 + (j % 2));
			rosette(b, cat, q, y, [1.9, 1.7, 1.15][j], i * 1.7 + j);
		}
	}
	for (const s of sides) {
		// Forehead flecks.
		for (const [x, y] of [
			[1.7, 19.4],
			[4.3, 20.7],
			[2, 22.4],
			[8.6, 20]
		])
			b.sweep(
				SPOT,
				on(cat, s, -0.1, [
					[x, y - 0.7, 0.18],
					[x + 0.25, y, 0.62],
					[x + 0.7, y + 0.7, 0.12]
				]),
				5
			);
		// Rounded ears with a pale tuft.
		b.oval('#a86a37', [s * 11.6, 23.2, -2.4], 4.3, 5.2, 2.5, -s * 0.38, 12);
		b.oval('#3f1d20', [s * 11.6, 23, -0.6], 2.9, 3.7, 1.5, -s * 0.38);
		for (let i = 0; i < 3; i++)
			b.sweep(
				FUR[i === 1 ? 0 : 2],
				[
					[s * (8.8 + i * 1.5), 19.4 - i * 0.5, 0.8, 0.8],
					[s * (10 + i * 1.3), 22 - i * 0.5, 1.5, 0.7],
					[s * (11.4 + i * 1.3), 25 - i, 0.9, 0.04]
				],
				5
			);
		// Slit amber eyes under a scowling ridge.
		b.sweep(
			ink,
			on(cat, s, 0.1, [
				[3.8, 13.3, 0.12],
				[5.3, 14.1, 1.25],
				[6.8, 14.9, 1.55],
				[8.3, 15.7, 1.15],
				[10.2, 16.7, 0.08]
			])
		);
		b.sweep(
			'#ffb21f',
			on(cat, s, 0.85, [
				[4.6, 13.8, 0.1],
				[5.7, 14.3, 0.85],
				[6.8, 14.8, 1.08],
				[7.9, 15.4, 0.8],
				[9, 16, 0.06]
			])
		);
		b.oval(ink, cat.at(s * 6.5, 14.65, 1.85), 0.32, 0.95, 0.3, 0, 6);
		b.oval(ivory, cat.at(s * 6.5 - 0.5, 15.05, 1.85), 0.24, 0.26, 0.2, 0, 5);
		b.sweep(
			FUR[1],
			on(cat, s, 0.45, [
				[2.3, 14.7, 0.4],
				[4.6, 16.6, 1.35],
				[7.7, 18, 1.4],
				[11.4, 19.2, 0.08]
			]),
			7,
			0.2
		);
		// Snarl wrinkles gather beside the nose.
		for (let i = 0; i < 3; i++)
			b.sweep(
				'#6a3324',
				on(cat, s, -0.02, [
					[1.5, 14.2 + i * 1.1, 0.08],
					[2.9, 13.3 + i * 0.95, 0.3],
					[4.7, 11.7 + i * 0.7, 0.05]
				]),
				5
			);
		for (let i = 0; i < 6; i++)
			b.oval(
				SPOT,
				cat.at(s * (1.9 + (i % 3) * 1.25), 8.6 + 1.25 * Math.floor(i / 3), 0.02),
				0.34,
				0.32,
				0.3,
				0,
				5
			);
		for (let i = 0; i < 3; i++) {
			const [x, y, z] = cat.at(s * 4, 8.7 + i * 0.6);
			b.sweep(
				ivory,
				[
					[x, y, z, 0.17],
					[x + s * 5, y + i * 0.7, z + 0.5, 0.13],
					[x + s * 9.5, y - 2 + i * 1.3, z - 2.5, 0.03]
				],
				4
			);
		}
		// Sabre canines, incisors and carnassials frame his brow.
		const [fx, , fz] = cat.at(s * 4.5, 8);
		b.sweep(
			'#fff0cf',
			curve([
				[fx, 8.2, fz - 0.9, 1.35],
				[fx + s * 0.25, 5.6, fz - 0.2, 1.05],
				[fx - s * 0.1, 2.4, fz - 0.9, 0.05]
			]),
			8
		);
		for (const [x, size] of [
			[0.8, 1.7],
			[2.2, 1.9],
			[7.2, 3],
			[9.4, 2.3]
		]) {
			const p = cat.at(s * x, 7.3, -0.2);
			b.sweep(
				'#fff0cf',
				[
					[p[0], 7.6, p[2], 0.7],
					[p[0], 7.4 - size, p[2], 0.05]
				],
				6
			);
		}
		// Short fringe where hood meets temple.
		for (let i = 0; i < 4; i++) {
			const p = cat.around(0.85 + i * 0.2, 8.6, 0.1);
			b.sweep(
				FUR[i % 3],
				[
					[s * p[0], 9.4, p[2] - 0.6, 1.6],
					[s * (p[0] + 0.5), 6.6, p[2] + 0.1, 1.5],
					[s * p[0], 2.6 - (i % 2) * 1.5, p[2] - 0.5, 0.04]
				],
				6,
				0.15
			);
		}
	}
	b.sweep(
		'#6d1f2a',
		across(cat, -0.25, [
			[0, 7.3, 0.7],
			[3.5, 6.95, 0.85],
			[7, 7.2, 0.85],
			[11, 8, 0.65],
			[13.6, 9, 0.06]
		]),
		6
	);
	b.oval('#6b2a34', cat.at(0, 12.7, -0.2), 2.5, 1.35, 1.2, 0, 10);
	b.oval('#2a0f1a', cat.at(0, 11.75, 0), 1.5, 0.9, 0.9, 0, 8);
	for (const s of sides) b.oval(ink, cat.at(s * 1.2, 12.3, 0.55), 0.6, 0.4, 0.45, 0, 6);
	return b;
}

// Zahak ----------------------------------------------------------------------

function zahakHead(skin: string, gem: string) {
	const hair = '#15111d',
		tones = [hair, '#231b2f', '#382a44'];
	const face = manFace(skin, { jaw: 0.97, hollow: 1.35, ridge: 1.1, nose: 1.12 }, '#1c1420');
	const b = new Bust(face);

	eyes(b, face, '#d3f02f');
	brows(b, face, hair, '#2e2236', 1);
	creases(b, face);
	mouth(b, face);
	ears(b, skin, '#c30c2e');
	const { shadow } = flesh(skin);
	b.sweep(
		shadow,
		across(face, -0.06, [
			[0, 5.9, 0.16],
			[2.6, 6.35, 0.15],
			[5.4, 6.4, 0.03]
		]),
		5
	);

	// Groomed jawline drawn out to a dagger point.
	b.sweep(
		hair,
		[
			[0, -13, 9.5, 3.6],
			[0, -18, 10.3, 2.9],
			[0, -24.5, 11.6, 0.1]
		],
		8,
		0.25
	);
	beard(
		b,
		face,
		tones,
		[
			[-14.4, 9.6, 0.62, 5, 1.55],
			[-12.8, 7.6, 1.08, 11, 1.48],
			[-11.4, 6, 1.4, 17, 1.14]
		],
		7.5,
		0.72
	);
	moustache(b, face, tones, [
		[
			[0.5, -6.35, 0.5],
			[2.7, -6.8, 0.95],
			[5.3, -8.4, 0.8],
			[7.5, -9.6, 0.5],
			[9, -8.5, 0.05]
		],
		[
			[0.8, -6.15, 0.3],
			[3.2, -6.5, 0.6],
			[5.6, -7.9, 0.5],
			[7.6, -8.7, 0.05]
		]
	]);

	// Long hair blown back in heavy, twisting layers.
	b.oval(hair, [0, 5, -3.4], 13.2, 14.2, 11.6, 0, 16);
	for (let layer = 0; layer < 2; layer++) {
		const count = layer ? 10 : 11,
			len = layer ? 25 : 33,
			y0 = layer ? 6.5 : 5;
		for (let i = 0; i < count; i++) {
			const q = 1.82 + ((2 * Math.PI - 3.64) * i) / (count - 1),
				x = Math.sin(q),
				z = Math.cos(q);
			const wx = 1.9 * Math.sin(i * 2.1 + layer),
				wz = 1.7 * Math.cos(i * 1.7 + layer),
				w = 3 - layer * 0.25,
				o = layer * 1.4;
			b.sweep(
				tones[(i + layer * 2) % 3],
				curve(
					[
						[12.2 * x, y0, -3.5 + 10.5 * z, w * 0.5],
						[(15 + o) * x, y0 - 5, -5 + (13 + o) * z, w],
						[(14.6 + o) * x + wx, y0 - 0.29 * len, -11 + (16 + o) * z + wz, w * 1.05],
						[(17 + o) * x - wx, y0 - 0.46 * len + wx, -18 + (21 + o) * z - wz, w * 0.85],
						[(18.4 + o) * x + wx, y0 - 0.42 * len + wz, -25 + (27 + o) * z, w * 0.52],
						[20.5 * x - wx * 0.6, y0 - 0.49 * len + wx, -33 + 32 * z, 0.05]
					],
					3
				),
				8,
				0.4
			);
		}
	}
	for (const s of sides) {
		b.sweep(
			tones[1],
			curve([
				[s * 10.7, 7.4, 6.2, 0.9],
				[s * 12.3, 3, 4.6, 1.15],
				[s * 12.1, -2.5, 4.4, 0.85],
				[s * 13.3, -8, 3.4, 0.65],
				[s * 12.4, -12.5, 5, 0.05]
			]),
			6,
			0.35
		);
		for (let i = 0; i < 3; i++)
			b.sweep(
				tones[2 - i],
				curve([
					[s * (9 - i * 3), 15 + i, -7, 1.6],
					[s * (13.5 - i * 2), 15 + i * 1.5, -14, 1.9],
					[s * (14 - i * 2.5), 8 + i * 2, -21, 1.4],
					[s * (17 - i * 4), 8 + i * 3, -28, 0.05]
				]),
				6,
				0.35
			);
	}

	// Crown: engraved circlet carrying alternating blades.
	b.loft(
		'#5c2a18',
		[
			[7.2, 14.1, 14.8, 0, -0.3, 0.7],
			[12.6, 14.7, 15.3, 0, -0.3]
		],
		24
	);
	b.loft(
		hair,
		[
			[12.2, 13.7, 14.2, 0, -0.5, 0.6],
			[14.5, 12.8, 13.1, 0, -0.8],
			[18, 9, 9.2, 0, -1.3],
			[20, 1.5, 1.5, 0, -1.5]
		],
		18
	);
	band(b, 7.7, 14.7, 15.4, 1.8, gold, -0.3);
	band(b, 12.2, 15.2, 15.8, 1.6, gold, -0.3);
	for (let i = 0; i < 12; i++) {
		const a = (i * Math.PI) / 6,
			x = Math.sin(a),
			z = Math.cos(a),
			tall = i % 2 === 0;
		const top = i === 0 ? 30 : tall ? 27 : 20.8,
			w = tall ? 3.3 : 2.4;
		const at = (y: number, k: number, r: number): Knot => [15 * k * x, y, -0.3 + 15.5 * k * z, r];
		const rib = (top - 12) * 0.45;
		b.sweep(
			tall ? gold : '#c67a25',
			[
				at(11.8, 0.85, w),
				at(14.4, 0.93, w * 0.86),
				at(12 + rib, 1.07, w * 0.42),
				at(top, 1.22, 0.05)
			],
			4
		);
		if (tall) {
			// Bright cutting edge and a bezel at each root.
			b.sweep(
				shine,
				[
					at(13.6, 1.08, 0.4),
					at(14.8, 1.1, 0.5),
					at(12 + rib, 1.15, 0.42),
					at(top - 1.2, 1.215, 0.06)
				],
				5
			);
			if (i) {
				const [gx, , gz] = at(10, 1.02, 0);
				b.oval(shine, [gx, 10, gz], 1.6, 1.9, 1.6, 0, 8);
				b.oval(i % 4 ? '#c30c2e' : gem, [gx * 1.06, 10, gz * 1.06], 1.15, 1.4, 1.15, 0, 6);
			}
		} else {
			const [gx, , gz] = at(10, 1.0, 0);
			b.oval(gold, [gx, 10, gz], 1.1, 1.3, 1.1, 0.4, 4);
			b.oval(shine, at(top, 1.22, 0).slice(0, 3) as V3, 0.7, 0.8, 0.7, 0, 5);
		}
		// Swags link the blades into one jagged rim.
		const m = a + Math.PI / 12;
		for (const t of [-0.17, 0.17])
			b.oval(
				gold,
				[15.3 * Math.sin(m + t * 0.5), 13.6, -0.3 + 15.8 * Math.cos(m + t * 0.5)],
				0.85,
				0.95,
				0.85,
				0,
				5
			);
	}
	jewel(b, [0, 10.2, 16.2], 3.4, gem);
	return b;
}

// Gordafarid -----------------------------------------------------------------

function gordafaridHead(skin: string, gem: string) {
	const hair = '#1a121e',
		tones = [hair, '#291c2f', '#402b3f'];
	const face = womanFace(skin);
	const helm = new Relief(
		'#5b4664',
		[
			[6.4, 13.4, 14.2, -0.3, 0.6],
			[9, 13.8, 14.6, -0.3, 0.85],
			[13, 13.2, 14, -0.4],
			[17, 10.9, 11.6, -0.6, 1.1],
			[20.5, 6.9, 7.3, -0.8, 1.25],
			[23, 1.8, 1.8, -1, 1.35]
		],
		[
			[0, 13, 1.8, 6, 0.9],
			[6, 13, 2, 4, -0.35]
		],
		[
			[6.2, 12.5, 2.6, 4, '#2a1b36', 0.7],
			[3.2, 17, 1.4, 3, '#a78ca6', 0.55]
		],
		18,
		48,
		1
	);
	const b = new Bust(face, helm);

	eyes(b, face, '#8a9a2c', true);
	brows(b, face, hair, '#2d1d28', 0.66);
	creases(b, face, true);
	// Full, unsmiling lips with a defined bow.
	b.sweep(
		'#8a1a2c',
		across(face, 0.12, [
			[0, -8, 0.42],
			[0.9, -7.75, 0.6],
			[2.1, -8.05, 0.46],
			[3.7, -8.85, 0.05]
		]),
		7
	);
	b.sweep(
		'#b83a44',
		across(face, 0.16, [
			[0, -9.3, 0.76],
			[1.2, -9.25, 0.68],
			[3.1, -9, 0.06]
		]),
		7
	);
	b.sweep(
		'#3a0a18',
		across(face, 0.62, [
			[0, -8.62, 0.17],
			[1.8, -8.6, 0.16],
			[3.8, -8.95, 0.04]
		]),
		5
	);
	b.sweep(
		'#f0868a',
		across(face, 0.72, [
			[0, -9.15, 0.24],
			[1.1, -9.12, 0.04]
		]),
		5
	);
	ears(b, skin, gem);

	// Hair swept off the temples and gathered into the braid.
	b.oval(hair, [0, 1.5, -4.4], 12.4, 12.5, 10.8, 0, 14);
	for (const s of sides) {
		for (let i = 0; i < 4; i++)
			b.sweep(
				tones[i % 3],
				curve([
					[s * (11.2 + i * 0.3), 7, 4.6 - i * 2.6, 1.5],
					[s * (12.3 + i * 0.35), 1.5 - i * 0.6, 0.2 - i * 2.6, 2],
					[s * (11.6 - i * 0.4), -6 - i * 0.7, -5.2 - i * 1.7, 2.3],
					[s * (6.5 - i), -8 + i * 2, -12.4 - i * 0.6, 1.4]
				]),
				8,
				0.38
			);
		// A loose strand softens the cheek.
		b.sweep(
			tones[2],
			curve([
				[s * 10.6, 7, 6.4, 0.7],
				[s * 11.7, 1.5, 5.6, 0.95],
				[s * 11.3, -5, 5.6, 0.75],
				[s * 9.9, -10.5, 7, 0.5],
				[s * 11.3, -15.5, 6.4, 0.04]
			]),
			6,
			0.32
		);
	}

	// Helmet: enamel frieze, raised ribs, chased scrollwork.
	b.loft(
		'#7d1430',
		[
			[7.2, 13.9, 14.7, 0, -0.3, 0.75],
			[10.6, 14, 14.8, 0, -0.3]
		],
		24
	);
	band(b, 7.1, 14.5, 15.3, 1.7, gold, -0.3);
	band(b, 10.8, 14.4, 15.2, 1.4, gold, -0.3);
	for (let i = 0; i < 16; i++) {
		const a = ((i + 0.5) * Math.PI) / 8;
		b.oval(
			i % 2 ? shine : gold,
			[14.2 * Math.sin(a), 8.95, -0.3 + 15 * Math.cos(a)],
			0.85,
			1.15,
			0.85,
			0,
			5
		);
	}
	const crest = [10.8, 14, 17.5, 20.5].map((y): Knot => [...helm.around(0, y, 0.1), 1.35]);
	const nape = [20, 16, 11.5].map((y): Knot => [...helm.around(Math.PI, y, 0.1), 0.95]);
	b.sweep(gold, curve([...crest, [0, 23, -1, 1.3], ...nape]), 7, 0.12);
	for (const s of sides) {
		for (const q of [0.78, 2.35])
			b.sweep(
				bronze,
				[11, 14.5, 18, 21.5].map((y, i): Knot => [...helm.around(s * q, y), 0.85 - i * 0.13]),
				6
			);
		const scroll: Mark[] = [];
		for (let i = 0; i <= 9; i++) {
			const a = -1.9 + i * 0.95,
				r = 2.3 - i * 0.2;
			scroll.push([4.5 + r * Math.cos(a), 14.3 + r * 1.15 * Math.sin(a), 0.42 - i * 0.02]);
		}
		b.sweep(shine, on(helm, s, 0.08, scroll), 5);
		// The brow plate drops to a point between the eyes.
		b.sweep(
			gold,
			on(face, s, 1.9, [
				[0, 4.7, 0.25],
				[1.4, 5.9, 0.9],
				[5, 6.6, 0.9],
				[10.4, 7, 0.5]
			]),
			7
		);
		b.sweep(
			gold,
			on(helm, s, 0.3, [
				[0.9, 11.4, 1.1],
				[2.8, 14, 1.15],
				[3.9, 17, 0.06]
			]),
			7,
			0.2
		);
	}
	b.sweep(
		shine,
		on(helm, 1, 0.6, [
			[0, 12.4, 1.4],
			[0, 15, 1.3],
			[0, 19.2, 0.06]
		]),
		7,
		0.2
	);
	const [, , brow] = helm.at(0, 10.8);
	jewel(b, [0, 10.6, brow + 1], 2.9, gem);
	b.loft(
		gold,
		[
			[22.2, 1.7, 1.7, 0, -1, 0.7],
			[23.2, 2.1, 2.1, 0, -1],
			[24.2, 1.1, 1.1, 0, -1, 0.8],
			[26, 0.05, 0.05, 0, -1, 1.2]
		],
		10
	);

	// Falcon wings: long primaries, then two rows of coverts laid over them.
	for (const s of sides) {
		const rows = [
			{ count: 7, short: 11, long: 17.2, w: 1.75, out: 0, tones: [gold, '#cf8527'] },
			{ count: 6, short: 7.5, long: 11.5, w: 1.6, out: 1.2, tones: [shine, gold] },
			{ count: 4, short: 4.5, long: 6.8, w: 1.5, out: 2.2, tones: [gold, bronze] }
		];
		for (const row of rows)
			for (let i = 0; i < row.count; i++) {
				const k = i / (row.count - 1),
					angle = mix(0.12, 1.42, k),
					L = mix(row.short, row.long, k);
				const plume = (t: number, r: number): Knot => {
					// Quills leave the boss low and curl upwards.
					const a = angle - 0.42 * (1 - t),
						d = L * t;
					return [
						s * (13.6 + row.out + d * 0.5 * (0.35 + 0.65 * t)),
						8.8 + d * Math.sin(a),
						3 - k * 1.2 - d * Math.cos(a),
						r
					];
				};
				b.sweep(
					row.tones[i % 2],
					[plume(0.04, row.w * 0.6), plume(0.35, row.w), plume(0.7, row.w * 0.88), plume(1, 0.06)],
					6,
					0.24
				);
			}
		b.oval(bronze, [s * 15, 8.6, 3.2], 1.9, 3.9, 3.9, 0, 12);
		b.oval(shine, [s * 15.8, 8.6, 3.4], 1.7, 3, 3, 0, 10);
		b.oval(gem, [s * 16.7, 8.6, 3.6], 1.4, 1.8, 1.8, 0, 8);
	}
	return b;
}

// Ibn Sina -------------------------------------------------------------------

function ibnSinaHead(skin: string, gem: string) {
	const hair = '#2b2027',
		tones = [hair, '#40343a', '#84787a', '#352930'];
	const face = manFace(skin, { jaw: 0.95, hollow: 1.12, ridge: 0.95, nose: 1.08 }, '#33262b');
	const b = new Bust(face);

	eyes(b, face, '#9b5a24');
	brows(b, face, hair, '#5b4d50', 0.9);
	creases(b, face);
	mouth(b, face);
	ears(b, skin);
	b.oval(hair, [0, 1.5, -3.6], 12.3, 11.5, 10.4, 0, 12);
	for (const s of sides)
		for (let i = 0; i < 3; i++)
			b.sweep(
				tones[(i + 1) % 4],
				[
					[s * 11.3, 6, 4.6 - i * 3.4, 1.1],
					[s * (12 + i * 0.3), 1.5 - i * 1.5, 3.7 - i * 4, 1.25],
					[s * (11.4 + i * 0.3), -5 - i, 4 - i * 4.4, 1.1],
					[s * 10.4, -10 - i, 4.6 - i * 4.6, 0.06]
				],
				6,
				0.35
			);
	// Close-cut scholar's beard, silver running through it.
	b.oval(hair, [0, -14.5, 7], 6.8, 5, 5.8, 0, 10);
	beard(
		b,
		face,
		tones,
		[
			[-14.6, 6.8, 0.95, 7, 1.6],
			[-12.8, 5.6, 1.2, 9, 1.45],
			[-11.3, 4.2, 1.4, 11, 1.15]
		],
		6.8,
		0.48
	);
	moustache(
		b,
		face,
		[hair, tones[2]],
		[
			[
				[0.45, -6.35, 0.5],
				[2.6, -6.85, 0.9],
				[4.7, -8.4, 0.75],
				[5.9, -10.8, 0.05]
			],
			[
				[1.2, -6.3, 0.22],
				[3.4, -6.9, 0.46],
				[5.4, -9, 0.04]
			]
		]
	);

	// Turban: crossing coils of linen around an embroidered cap.
	const wrap = (y: number, R: number, r: number, roll: number, color: string, fold: string) => {
		const coil = (out: number, up: number, thick: number) => {
			const path: Knot[] = [];
			for (let i = 0; i <= 21; i++) {
				const a = Math.PI + (i * Math.PI) / 10;
				path.push([
					(R + out) * Math.sin(a),
					y + up + roll * R * Math.sin(a) + 1.3 * Math.cos(a),
					-0.6 + (R + 0.5 + out) * Math.cos(a),
					thick * (1 + 0.06 * Math.sin(3 * a + y))
				]);
			}
			return path;
		};
		b.sweep(color, coil(0, 0, r), 10, 0.06);
		// Creases sit on the surface of the coil and catch the light.
		for (const t of [-0.5, 0.35])
			b.sweep(fold, coil(r * Math.cos(t) * 0.97, r * Math.sin(t) * 0.97, 0.26), 4);
	};
	wrap(9.8, 15.4, 4, 0.03, '#d8b98d', '#8f6844');
	wrap(11.4, 15.8, 4.1, 0.17, '#f1dcb8', '#b48a5c');
	wrap(13, 15.6, 4.2, -0.19, '#fff3de', '#c29a6b');
	wrap(15.8, 13.3, 4, 0.2, '#e9d0a8', '#a87d50');
	wrap(17.6, 11.7, 3.8, -0.17, '#fff0d6', '#c29a6b');
	b.loft(
		'#46267a',
		[
			[17, 11, 11.4, 0, -0.6, 0.6],
			[20.6, 10.2, 10.6, 0, -0.6, 0.9],
			[23.4, 7.3, 7.6, 0, -0.6, 1.1],
			[25.2, 3.4, 3.4, 0, -0.6, 1.25],
			[26, 0.2, 0.2, 0, -0.6, 1.3]
		],
		18
	);
	band(b, 22.4, 8.7, 9, 1, '#a3203a', -0.6);
	for (let i = 0; i < 8; i++) {
		const x = Math.sin((i * Math.PI) / 4),
			z = Math.cos((i * Math.PI) / 4);
		b.sweep(
			i % 2 ? gold : '#c97f2c',
			[
				[9.9 * x, 21.8, -0.6 + 10.2 * z, 0.3],
				[7.4 * x, 23.6, -0.6 + 7.7 * z, 0.75],
				[2.4 * x, 25.6, -0.6 + 2.4 * z, 0.1]
			],
			5
		);
	}
	b.oval(shine, [0, 26, -0.6], 1.2, 1, 1.2, 0, 8);
	// Brooch pinning the crossed folds, with a pair of gilt leaves.
	for (const s of sides)
		b.sweep(
			gold,
			[
				[s * 1.5, 13.6, 19.8, 1],
				[s * 4.2, 15.2, 18.8, 1.15],
				[s * 7, 17.4, 16.6, 0.05]
			],
			6,
			0.25
		);
	b.sweep(
		shine,
		[
			[0, 14.5, 19.6, 1.1],
			[0, 17.8, 18.3, 1.2],
			[0, 22, 15.6, 0.05]
		],
		6,
		0.25
	);
	jewel(b, [0, 13.4, 19.9], 3.3, gem);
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

export { Bust, manFace, curve, ears, creases, Relief, across, flesh, on };
