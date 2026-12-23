import type { MeshPhongMaterial } from 'three';
import { palettes } from './costume';
import {
	Sculpt,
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
/** Elevation, radius, x offset, z offset, baked light. */
type Belly = [number, number, number, number, number?];
/** Maps centimetres across (u) and up (v) onto a curved surface. */
type Place = (u: number, v: number) => V3;

const leather = '#3f1f19',
	ruby = '#b50929',
	hide = '#6b3623',
	stitch = '#c48a4c',
	steel = '#3a344a',
	steelLit = '#736b85',
	tawny = '#b8885b',
	cream = '#d4ba9a',
	spot = '#392922',
	crimson = '#8e0e27',
	wine = '#5b0c20',
	copper = '#b4622a',
	russet = '#83391f',
	teal = '#056b6b',
	tealDeep = '#034349',
	violet = '#3d2378',
	violetLit = '#5b3aa0',
	sapphire = '#153c9e',
	sapphireDeep = '#0c2566',
	brassOld = '#c4852a';

const flesh: Record<FighterId, { deep: string; lit: string }> = {
	rostam: { deep: '#8c4129', lit: '#c67048' },
	zahak: { deep: '#88402c', lit: '#c1704a' },
	gordafarid: { deep: '#b35d39', lit: '#e8915e' },
	'ibn-sina': { deep: '#a2512f', lit: '#d8824f' }
};

// ---------------------------------------------------------------- helpers

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const knot = ([x, y, z]: V3, r: number): Knot => [x, y, z, r];

function form(b: Sculpt, color: string, table: Station[], n = 16, x = 0) {
	b.loft(
		color,
		table.map(([y, w, d, z = 0, shade = 1]) => [y, w, d, x, z, shade]),
		n
	);
}

/** An off-centre muscle belly or pad which emerges from the core form. */
function belly(b: Sculpt, color: string, rows: Belly[], k = 1, n = 12) {
	b.loft(
		color,
		rows.map(([y, r, x, z, shade = 1]) => [y, r * k, r * k, x * k, z * k, shade]),
		n
	);
}

function at(table: Station[], y: number): V3 {
	let i = 1;
	while (i < table.length - 1 && table[i][0] < y) i++;
	const p = table[i - 1],
		q = table[i];
	const t = clamp((y - p[0]) / (q[0] - p[0]), 0, 1);
	const mix = (a = 0, c = 0) => a + (c - a) * t;
	return [mix(p[1], q[1]), mix(p[2], q[2]), mix(p[3], q[3])];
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

/** A strap, seam or piping that hugs the front of a surface: [x, y, radius]. */
function cord(
	b: Sculpt,
	table: Station[],
	color: string,
	path: V3[],
	lift = 0.5,
	n = 6,
	steps = 3
) {
	const knots: Knot[] = [];
	for (let i = 0; i < path.length - 1; i++) {
		const [x0, y0, r0] = path[i],
			[x1, y1, r1] = path[i + 1];
		for (let j = 0; j < steps; j++) {
			const t = j / steps;
			knots.push(
				knot(face(table, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, lift), r0 + (r1 - r0) * t)
			);
		}
	}
	const [x, y, r] = path[path.length - 1];
	knots.push(knot(face(table, x, y, lift), r));
	b.sweep(color, knots, n);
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

/** One lamella or scale lying on a surface. Its lower tip stands proud. */
function scale(
	b: Sculpt,
	table: Station[],
	color: string,
	a: number,
	y: number,
	h: number,
	r: number,
	pointed = true,
	lift = 0
) {
	b.sweep(
		color,
		[
			knot(on(table, a, y + h, lift - 1), r * 0.35),
			knot(on(table, a, y + h * 0.35, lift - 0.45), r),
			knot(on(table, a, y - h * 0.5, lift + 0.05), r * (pointed ? 0.82 : 1)),
			knot(on(table, a, y - h * (pointed ? 1.1 : 0.85), lift + 0.15), pointed ? 0.1 : r * 0.5)
		],
		4
	);
}

// Stable variation across the two fighters, including during replays.
function fleck(seed: number) {
	const f = Math.sin(seed * 74.259 + 11.64) * 43758.5453;
	return f - Math.floor(f);
}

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

function fringe(b: Coat, place: Place, cells: number, start: number, seed: number) {
	const count = 290;
	for (let i = 0; i < count; i++) {
		const j = i + seed * 117,
			u = (2 * Math.PI * (i + fleck(j))) / count,
			a = u - 0.44 * Math.sin(u),
			v = start + fleck(j + 4) * 5.2 + (i % 4) * 1.64,
			shadow = leopard(a, v / 8.6 + seed, cells) < 0.24,
			dye = shadow
				? '#483125'
				: fleck(j + 5) < 0.49
					? cream
					: fleck(j + 12) < 0.45
						? '#b1794b'
						: tawny;
		b.lock(dye, place(a, v), a, 4.5 + fleck(j + 2) * 4.35, j, 0.25 * Math.sin(5 * a));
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

const wrapped =
	(table: Station[], a: number, y: number, lift = 0.35): Place =>
	(u, v) =>
		on(table, a + u / at(table, y)[0], y + v, lift);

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
function beast(b: Sculpt, [x, y, z]: V3, s: number, color: string, winged = false, up = 1) {
	const p = (u: number, v: number, r: number, w = 0): Knot => [
		x + u * s,
		y + v * s * up,
		z + w * s,
		r * s
	];
	const line = (...path: Knot[]) => b.sweep(color, path, 5);
	line(p(-4.4, 0.6, 0.9), p(-2.4, 0.3, 1.45), p(0.4, 0, 1.15), p(2.6, 0.9, 1.75), p(3.8, 2.8, 0.9));
	line(p(2.6, 3.1, 0.6), p(4.1, 3.7, 1.45, 0.4), p(5.8, 3, 0.65, 0.3));
	line(p(-3.8, 0, 0.9), p(-4.7, -2.3, 0.6), p(-3.8, -3.9, 0.38), p(-2.7, -4, 0.2));
	line(p(-2.2, -0.3, 0.8), p(-1, -2, 0.55), p(-1.8, -3.8, 0.34), p(-0.6, -4, 0.2));
	line(p(2, 0, 0.9), p(1.8, -2.1, 0.55), p(2.2, -3.9, 0.36), p(3.4, -4, 0.2));
	line(p(3.1, 0.6, 0.8), p(5, -0.6, 0.55), p(5.9, 0.4, 0.34), p(6.5, -0.3, 0.2));
	line(p(-4.3, 1, 0.45), p(-6.3, 2.2, 0.38), p(-5.8, 4.7, 0.34), p(-4.1, 5, 0.5), p(-4, 3.7, 0.15));
	if (winged)
		for (let i = 0; i < 3; i++)
			line(
				p(1.4 - i * 0.7, 1.4, 0.75),
				p(0.3 - i * 1.3, 4.4 - i * 0.6, 0.68),
				p(-2.2 - i * 1.4, 6 - i * 1.25, 0.1)
			);
	else
		for (let i = 0; i < 4; i++)
			line(p(3.1 - i * 0.45, 3.5 - i * 0.6, 0.8), p(1 - i * 0.3, 4.2 - i * 1.25, 0.08));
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

function blossom(b: Sculpt, [x, y, z]: V3, r: number, color = gold) {
	for (let i = 0; i < 4; i++) {
		const a = (i * Math.PI) / 2 + Math.PI / 4;
		tuft(b, color, [x, y, z], [x + Math.sin(a) * r * 1.5, y + Math.cos(a) * r * 1.5, z], r * 0.52);
	}
	b.oval(shine, [x, y, z + 0.25], r * 0.34, r * 0.34, r * 0.3, 0, 5);
}

// ---------------------------------------------------------------- torso

const trunks: Record<FighterId, Station[]> = {
	rostam: [
		[-10, 18, 13.5, 0, 0.6],
		[-3, 22, 15, 0, 0.8],
		[6, 18.5, 13, 0],
		[14, 17.5, 12.5, 0.4, 0.68],
		[22, 19.5, 13.6, 0.9, 0.85],
		[31, 23.5, 15, 1, 0.72],
		[38, 28.5, 18.6, 2, 1.08],
		[46, 30, 18, 1.4, 1.14],
		[53, 27, 15, 0, 1],
		[59, 18, 12, -1, 0.85],
		[62, 11, 10, -1, 0.65]
	],
	zahak: [
		[-10, 17, 13, 0, 0.6],
		[-3, 20.5, 14, 0, 0.8],
		[6, 16.5, 12, 0],
		[14, 15.5, 11.5, 0.3, 0.68],
		[22, 17.5, 12.6, 0.8, 0.85],
		[31, 21.5, 14.4, 1, 0.8],
		[39, 26, 17, 1.8, 1.1],
		[47, 27.5, 16.6, 1.2, 1.15],
		[53, 25, 14, 0, 1],
		[59, 16, 11, -1, 0.85],
		[62, 10.5, 10, -1, 0.65]
	],
	gordafarid: [
		[-10, 19, 13.5, 0, 0.6],
		[-3, 21.5, 14, 0, 0.8],
		[6, 15.5, 11.5, 0],
		[14, 14, 10.8, 0.2, 0.7],
		[23, 17, 12, 0.7, 0.9],
		[32, 20, 13.4, 1.1, 0.82],
		[39, 23.5, 16.6, 2.2, 1.1],
		[46, 24.5, 15, 1.2, 1.1],
		[53, 23, 12.6, 0, 1],
		[59, 14, 10, -1, 0.85],
		[62, 9.5, 9, -1, 0.65]
	],
	'ibn-sina': [
		[-10, 19, 13.5, 0, 0.6],
		[-3, 21.5, 14.5, 0, 0.8],
		[6, 17, 12.5, 0],
		[14, 16, 12, 0.3, 0.72],
		[24, 18.5, 13, 0.7, 0.9],
		[34, 22.5, 14.8, 1, 0.85],
		[43, 25.5, 15.8, 1.4, 1.1],
		[50, 25.5, 14.6, 0.6, 1.1],
		[55, 23, 12.6, 0, 1],
		[59, 15, 11, -1, 0.85],
		[62, 10, 9.5, -1, 0.65]
	]
};

function neck(b: Sculpt, id: FighterId) {
	const { skin } = palettes[id],
		{ deep } = flesh[id];
	const k = id === 'rostam' ? 1.14 : id === 'gordafarid' ? 0.82 : id === 'zahak' ? 1 : 0.92;
	form(
		b,
		skin,
		[
			[48, 13 * k, 11 * k, -1, 0.65],
			[57, 11.6 * k, 10.6 * k, -0.6, 0.85],
			[66, 9.3 * k, 9.2 * k, 0.8],
			[76, 8.4 * k, 8.6 * k, 2, 0.58]
		],
		14
	);
	for (const s of sides) {
		b.sweep(
			skin,
			[
				[s * 8.6 * k, 71, -1, 2.6 * k],
				[s * 6 * k, 63, 7.6 * k, 2.7 * k],
				[s * 2, 56.5, 9.8 * k, 1.5]
			],
			7
		);
		// Shoulder slope, covered by each fighter's own cloth or armour.
		b.sweep(
			id === 'rostam' ? skin : id === 'zahak' ? '#201d31' : id === 'gordafarid' ? wine : teal,
			[
				[s * 6, 69, -5, 4 * k],
				[s * 13 * k, 60, -4, 6.4 * k],
				[s * 24 * k, 54, -3, 4.2 * k]
			],
			8
		);
	}
	b.sweep(
		deep,
		[
			[0, 67, 10.2 * k, 0.3],
			[0, 63.5, 10.8 * k, 1.1],
			[0, 60, 10.2 * k, 0.25]
		],
		5
	);
}

function heroTorso(b: Coat, t: Station[]) {
	const { gem } = palettes.rostam;
	form(b, steel, t, 24);
	// Riveted mail: hundreds of tiny facets catch the key light.
	for (let j = 0; j < 9; j++) {
		const y = 19 + j * 3.7;
		for (let i = -5; i <= 5; i++) {
			const x = i * 3.7 + (j % 2 ? 1.85 : 0);
			if (Math.abs(x) > at(t, y)[0] - 8) continue;
			cord(
				b,
				t,
				(i + j * 2) % 3 === 0 ? steelLit : '#514a63',
				[
					[x, y - 2, 0.2],
					[x, y, 1.75],
					[x, y + 2, 0.2]
				],
				-0.25,
				4,
				1
			);
		}
	}
	// A coat of leopard hides is pushed back so the chest stays open.
	const pelt: Station[] = [
		[-4, 23.5, 14, -4.5, 0.65],
		[10, 21, 13.5, -4.5, 0.75],
		[24, 24, 14, -6, 0.85],
		[36, 31, 16, -6],
		[47, 34, 17, -5.5, 1.1],
		[55, 30, 15, -5.5, 1.05],
		[61, 17, 11, -5, 0.9],
		[65, 10, 9, -5, 0.6]
	];
	spottedHide(b, (a, y) => on(pelt, a, y), '#9e6942', 12, -4, 64, 3, true);
	for (const s of sides) {
		// Sloping, uneven folds of the pelt over the acromion.
		const tilt = -s * 0.37;
		const mantle: Place = (a, v) => {
			const angle = Math.max(v / 11, -0.08);
			const radius =
				(16.3 + 0.49 * Math.sin(6 * a + angle) + 0.25 * Math.sin(11 * a)) * Math.cos(angle);
			const x = radius * Math.sin(a),
				y = (v < 0 ? v : 10.4 * Math.sin(angle)) + 0.52 * Math.sin(5 * a) + 0.25 * Math.cos(12 * a);
			return [
				s * 25.2 + x * Math.cos(tilt) - y * Math.sin(tilt),
				57.8 + x * Math.sin(tilt) + y * Math.cos(tilt),
				0.5 + radius * Math.cos(a)
			];
		};
		spottedHide(b, mantle, '#bf8b58', 10, -8.5, 17.2, s * 4);
		fringe(b, mantle, 10, -7.8, s * 4);
		// Short guard hairs follow the shoulder curve as it falls away.
		for (let i = 0; i < 104; i++) {
			const seed = i + s * 571,
				a = 2 * Math.PI + s * (2.9 * fleck(seed) - 0.53),
				v = 1.5 + fleck(seed + 8) * 10.5;
			const dye =
				leopard(a, v / 8.6 + s * 4, 10) < 0.31 ? spot : fleck(seed + 9) < 0.39 ? tawny : cream;
			b.lock(dye, mantle(a, v), a, 2.8 + 3.7 * fleck(seed + 11), seed, 0.27 * s, 0.11 * (v - 1.6));
		}

		// Pale underfur turns over at the collar, framing the mail.
		const lapel: Place = (a, y) => {
			const x = s * (y > 42 ? 18.6 - (y - 42) * 0.46 : 14 + (y - 15) * 0.17),
				r = 4.5 + 1.45 * Math.sin((y - 15) * 0.065);
			const [cx, , cz] = face(t, x, y, 1.8);
			return [cx + r * Math.sin(a), y, cz + r * Math.cos(a)];
		};
		spottedHide(b, lapel, '#ead2ae', 4, 15, 62, s);
		for (let i = 0; i < 113; i++) {
			const j = i + 135 * s,
				y = 18 + fleck(j) * 42,
				a = 2 * Math.PI + 3.25 * (fleck(j + 99) - 0.5);
			const dye = leopard(a, y / 8.6 + s, 4) < 0.26 ? spot : fleck(j + 59) < 0.65 ? cream : tawny;
			b.lock(dye, lapel(a, y), a, 3.4 + fleck(j + 39) * 3, j, -0.25 * s);
		}
	}
	// Crossed baldrics, stitched and studded.
	for (const s of sides) {
		const path: V3[] = [
			[s * 20, 54, 2.5],
			[s * 10, 43, 2.7],
			[0, 32.5 + s * 0.3, 2.7],
			[-s * 9, 24, 2.5],
			[-s * 15, 16, 2.3]
		];
		cord(b, t, leather, path, 1.6 + s * 0.15, 6);
		cord(
			b,
			t,
			stitch,
			path.map(([x, y]) => [x + s * 1.3, y + 1.2, 0.4]),
			3.8,
			4
		);
		for (let i = 0; i < 3; i++)
			b.oval(gold, face(t, -s * (3 + i * 5), 29.5 - i * 4.6, 4.2), 1.25, 1.25, 0.9, 0, 6);
		medallion(b, face(t, s * 13, 46.5, 3.6), 6.2, gem);
	}
	// Blue cummerbund under a broad champion's belt.
	form(
		b,
		sapphire,
		[
			[-2, 21.6, 15.4, 0, 0.6],
			[1, 22, 16, 0, 1],
			[5, 20.4, 15, 0, 1.15]
		],
		18
	);
	band(b, 10, 20, 15, 11, leather, 0.3);
	band(b, 15.3, 20.6, 15.6, 2.2, gold, 0.3);
	band(b, 4.6, 21, 15.8, 2.2, gold, 0.3);
	for (let i = -4; i <= 4; i++)
		if (Math.abs(i) > 1)
			b.oval(
				brassOld,
				[20 * Math.sin(i * 0.34), 10, 0.3 + 15 * Math.cos(i * 0.34)],
				1.7,
				2.4,
				1.2,
				0,
				7
			);
	slab(
		b,
		gold,
		[
			[2.5, 10, 0, 16],
			[4, 11.6, 0, 16],
			[16, 11.6, 0, 15.8],
			[17.5, 10, 0, 15.6]
		],
		1.3
	);
	slab(
		b,
		'#5a2b17',
		[
			[4.6, 9.4, 0, 17.3],
			[15.4, 9.4, 0, 17.1]
		],
		0.5
	);
	beast(b, [-0.3, 10, 18], 1.18, shine);
	for (const s of sides)
		for (const y of [4.6, 15.4]) b.oval(shine, [s * 10, y, 17.4], 0.95, 0.95, 0.8, 0, 6);
	// Rear skirt of the coat.
	slab(
		b,
		tawny,
		[
			[-31, 18, 0, -19],
			[-16, 19, 0, -17.5],
			[4, 18, 0, -13]
		],
		2.2,
		0.85
	);
	for (let i = 0; i < 38; i++) {
		const x = 35 * (i / 38 - 0.5);
		b.lock(i % 4 ? tawny : cream, [x, -29 + fleck(i) * 3, -20.6], Math.PI, 5 + 6 * fleck(i + 6), i);
	}
}

function kingTorso(b: Sculpt, t: Station[]) {
	const { gem } = palettes.zahak;
	form(b, '#1c1a2d', t, 22);
	// Overlapping dragon-scale hauberk.
	for (let j = 0; j < 8; j++) {
		const y = 19 + j * 4.3;
		const step = 5 / at(t, y)[0];
		for (let i = -9; i <= 8; i++) {
			const a = i * step + (j % 2) * step * 0.5;
			if (a < -2.1 || a > 1.7) continue;
			scale(b, t, j % 2 ? '#625e78' : '#4b4964', a, y, 3, 2.55);
		}
	}
	for (const s of sides) {
		// Royal mantle rolls over the shoulders into the separate cape.
		b.sweep(
			crimson,
			[
				[s * 7, 63, -8, 3.5],
				[s * 19, 60, -5, 6.5],
				[s * 29, 54, -4, 8],
				[s * 31, 43, -8, 5.8],
				[s * 25, 28, -13, 1.2]
			],
			10,
			0.22
		);
		b.sweep(
			wine,
			[
				[s * 9, 60, -11, 4],
				[s * 21, 50, -13, 7],
				[s * 23, 34, -15, 6],
				[s * 20, 17, -16, 0.6]
			],
			10,
			0.3
		);
		b.sweep(
			gold,
			[
				[s * 8, 64.5, -5, 0.6],
				[s * 20, 64, 0.5, 1.2],
				[s * 31, 58, 2.5, 1.35],
				[s * 37, 46, -4, 1.1],
				[s * 30, 33, -9, 0.3]
			],
			6
		);
		lionFace(b, face(t, s * 17.5, 50, 3.4), 6.4);
		// Hardened roots where the serpents emerge.
		b.oval('#2b1830', [s * 19, 53, -3], 9, 8, 9, -s * 0.4, 12);
		for (let i = 0; i < 5; i++) {
			const x = s * (12 + i * 3.6);
			tuft(b, i % 2 ? gold : bronze, [x, 57, -3], [x + s * 4, 66 - Math.abs(i - 2) * 2, -7], 2);
		}
		// Ribbed flank plates define a narrow, severe waist.
		for (let i = 0; i < 3; i++)
			fold(b, t, gold, s * 0.72, s * 1.65, 20 - i * 1.5, 26 + i * 4.3, 0.75, 1.5);
	}
	const collar: V3[] = [
		[-19, 57, 2],
		[-12, 50, 3.3],
		[0, 45.5, 3.8],
		[12, 50, 3.3],
		[19, 57, 2]
	];
	cord(b, t, gold, collar, 2, 7);
	cord(
		b,
		t,
		crimson,
		collar.map(([x, y]) => [x * 0.98, y + 0.4, 1.3]),
		4.7,
		5
	);
	for (let i = -3; i <= 3; i++)
		if (i) {
			const x = i * 4.6,
				y = 45.2 + Math.abs(i) * 2.8;
			tuft(b, shine, face(t, x, y - 2, 3.4), face(t, x * 1.04, y - 7.5, 2.4), 1.6);
		}
	medallion(b, face(t, 0, 40.5, 3), 5.4, gem);
	form(
		b,
		crimson,
		[
			[-2, 20.4, 14.2, 0, 0.6],
			[1, 20.8, 15, 0, 1],
			[5, 18.6, 13.8, 0, 1.15]
		],
		18
	);
	band(b, 10, 18, 13.8, 10, '#8c5c25', 0.3);
	band(b, 15, 18.8, 14.4, 2.3, gold, 0.3);
	band(b, 10, 18.4, 14.2, 1.1, dark, 0.3);
	band(b, 5, 19.4, 14.8, 2.3, gold, 0.3);
	for (let i = -4; i <= 4; i++)
		if (Math.abs(i) > 1) {
			const a = i * 0.34;
			b.oval(shine, [18.6 * Math.sin(a), 12.6, 0.3 + 14.4 * Math.cos(a)], 1.3, 1.5, 1, 0, 6);
			b.oval(shine, [18.8 * Math.sin(a), 7.4, 0.3 + 14.6 * Math.cos(a)], 1.3, 1.5, 1, 0, 6);
		}
	lionFace(b, [0, 9.5, 16.4], 8.4);
	slab(
		b,
		wine,
		[
			[-34, 17, 0, -18],
			[-14, 18, 0, -16],
			[4, 16, 0, -12]
		],
		1.8
	);
	slab(
		b,
		gold,
		[
			[-34.5, 17.6, 0, -18],
			[-30.5, 17.8, 0, -17.8]
		],
		2.2
	);
}

function wardenTorso(b: Sculpt, t: Station[]) {
	const { gem, base } = palettes.gordafarid;
	form(b, wine, t, 22);
	// Laced lamellar cuirass.
	for (let j = 0; j < 6; j++) {
		const y = 19.5 + j * 5.7;
		const [w, d, z] = at(t, y - 3.3);
		band(b, y - 3.2, w + 0.5, d + 0.5, 1.5, base, z);
		const step = 4.3 / at(t, y)[0];
		for (let i = -11; i <= 10; i++) {
			const a = i * step + (j % 2) * step * 0.5;
			if (a < -2.15 || a > 1.75) continue;
			scale(b, t, j % 2 ? copper : '#995024', a, y, 2.8, 2.1, false, 0.2);
			if (j % 2 && i % 2 === 0) b.oval(shine, on(t, a, y + 0.9, 2), 0.7, 0.7, 0.6, 0, 5);
		}
	}
	for (const s of sides) {
		cord(
			b,
			t,
			leather,
			[
				[s * 9, 60, 2.5],
				[s * 14, 52, 2.8],
				[s * 15, 43, 2.3]
			],
			1.7
		);
		medallion(b, face(t, s * 14.5, 48, 4), 4.2, ruby);
		cord(
			b,
			t,
			gold,
			[
				[s * 1, 50.5, 0.9],
				[s * 7, 55, 1.5],
				[s * 10.5, 61, 1]
			],
			2,
			6
		);
		cord(
			b,
			t,
			gold,
			[
				[s * 2, 36, 0.3],
				[s * 9, 33.4, 0.9],
				[s * 17, 37, 0.3]
			],
			3,
			5
		);
	}
	medallion(b, face(t, 0, 47.5, 2.8), 4.6, gem);
	form(
		b,
		base,
		[
			[-1, 18.4, 13.4, 0, 0.6],
			[2, 18.2, 13.6, 0, 1],
			[5, 16.5, 12.6, 0, 1.15]
		],
		18
	);
	band(b, 10, 16.4, 13, 9, leather, 0.2);
	band(b, 14.6, 16.8, 13.4, 1.8, gold, 0.2);
	band(b, 5.4, 17.3, 13.8, 1.8, gold, 0.2);
	for (let i = -4; i <= 4; i++)
		if (Math.abs(i) > 1)
			blossom(b, [16.8 * Math.sin(i * 0.36), 10, 0.5 + 13.5 * Math.cos(i * 0.36)], 1.7);
	medallion(b, [0, 9.6, 13.8], 7.4, gem);
	slab(
		b,
		crimson,
		[
			[-31, 18, 0, -17],
			[-12, 16, 0, -15],
			[4, 13, 0, -11]
		],
		1.5
	);
	slab(
		b,
		gold,
		[
			[-31.5, 18.6, 0, -17],
			[-28, 18.4, 0, -16.8]
		],
		1.9
	);
}

function scholarTorso(b: Sculpt, t: Station[]) {
	const { gem, pants } = palettes['ibn-sina'];
	form(b, teal, t, 24);
	// Crossed under-robe, curved with the chest.
	const panel = [15, 22, 30, 38, 46, 53, 59, 62];
	const half = [8.5, 9, 9.5, 10.5, 11, 10.5, 8, 6];
	b.loft(
		violet,
		panel.map((y, i) => [
			y,
			half[i],
			3.4,
			0,
			face(t, 0, y)[2] - 1.9,
			i === 0 ? 0.65 : i === 3 ? 0.85 : 1
		]),
		14
	);
	const lapel = (path: V3[], lift: number) => {
		cord(b, t, violetLit, path, lift, 7);
		cord(
			b,
			t,
			gold,
			path.map(([x, y, r]) => [x, y + r * 0.7, 0.65]),
			lift + 2.1,
			5
		);
	};
	lapel(
		[
			[-7, 61, 2],
			[-3, 49, 2.4],
			[3, 35, 2.4],
			[8, 22, 2]
		],
		2.4
	);
	lapel(
		[
			[7, 61, 2],
			[4.5, 51, 2.2],
			[1, 44, 1.6]
		],
		1.7
	);
	cord(
		b,
		t,
		pants,
		[
			[-4, 60, 0.7],
			[0, 51, 1.5],
			[4, 60, 0.7]
		],
		2.4
	);
	for (const s of sides) {
		const edge: V3[] = [
			[s * 9, 62, 2.4],
			[s * 14, 50, 3],
			[s * 13, 36, 2.8],
			[s * 11, 24, 2.6],
			[s * 11.5, 15, 2.5]
		];
		cord(b, t, brassOld, edge, 1.4, 7);
		cord(
			b,
			t,
			tealDeep,
			edge.map(([x, y]) => [x + s * 3.1, y, 0.8]),
			1.4,
			5
		);
		for (let i = 0; i < 6; i++) {
			const y = 55 - i * 7.2;
			const x = s * (y > 50 ? 12.5 : y > 36 ? 13.8 : 12);
			blossom(b, face(t, x, y, 4.1), 1.6, shine);
		}
		scroll(b, wrapped(t, s * 0.85, 43, 0.5), gold, 5, s, 0.8);
		scroll(b, wrapped(t, s * 0.95, 26, 0.5), gold, 3.8, -s, 0.7);
		fold(b, t, tealDeep, s * 0.65, s * 1.8, 18, 39, 1.3, 0.2);
	}
	band(b, 11, 18, 13.8, 10, hide, 0.3);
	band(b, 15.5, 18.4, 14.2, 1.4, stitch, 0.3);
	band(b, 9, 18.9, 14.7, 3.4, leather, 0.3);
	band(b, 3.6, 19.6, 15, 3, leather, 0.3);
	for (const [y, x] of [
		[9, 0],
		[3.4, -9]
	]) {
		b.oval(gold, [x, y, 15.6], 4.2, 3.6, 1.5, 0, 10);
		b.oval(leather, [x, y, 16.7], 2.4, 1.8, 0.8, 0, 8);
		b.oval(shine, [x, y, 17.4], 0.6, 2.8, 0.6, 0, 5);
	}
	for (let i = -4; i <= 4; i++)
		b.oval(
			brassOld,
			[19 * Math.sin(i * 0.33 + 0.16), 9, 0.3 + 14.8 * Math.cos(i * 0.33 + 0.16)],
			0.9,
			0.9,
			0.9,
			0,
			5
		);
	// Physician's satchel.
	slab(
		b,
		hide,
		[
			[-10, 4.6, -18.5, 12.5],
			[-8, 5.8, -18.5, 12.5],
			[2, 5.4, -18, 12]
		],
		3
	);
	slab(
		b,
		leather,
		[
			[-3.5, 4.2, -18.3, 15.8],
			[2.6, 5.9, -18, 15]
		],
		0.9
	);
	b.oval(gold, [-18.3, -3, 17], 1.3, 1.6, 0.9, 0, 6);
	// Corked phials.
	for (const [x, y, color, glow] of [
		[-12, -5, '#11a878', '#8affc6'],
		[-6.5, -6.5, '#8c2fc0', '#e89bff']
	] as const) {
		b.sweep(
			leather,
			[
				[x, 4, 14.5, 0.6],
				[x, y + 7, 17.5, 0.6]
			],
			5
		);
		b.loft(
			color,
			[
				[y - 4.5, 2, 2, x, 17.5, 0.55],
				[y - 3, 3.3, 3.3, x, 17.5, 0.85],
				[y, 3.2, 3.2, x, 17.5, 1.1],
				[y + 3, 1.2, 1.2, x, 17.5, 1.2],
				[y + 6, 1.2, 1.2, x, 17.5, 1.3]
			],
			10
		);
		band(b, y + 4.2, 1.9, 1.9, 1.2, gold, 17.5, x);
		b.oval(stitch, [x, y + 6.8, 17.5], 1.4, 1.3, 1.4, 0, 7);
		b.oval(glow, [x - 1.2, y - 0.8, 20.3], 0.6, 1.8, 0.5, 0, 6);
	}
	// Brass astrolabe on its chain.
	const ax = 15,
		ay = -5,
		az = 17;
	b.sweep(
		gold,
		[
			[13, 3, 14.5, 0.6],
			[ax, ay + 7, az, 0.6]
		],
		5
	);
	for (const [r, th] of [
		[7, 1.15],
		[3.9, 0.55]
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
				[ax - Math.sin(a) * 6.5, ay - Math.cos(a) * 6.5, az, 0.5],
				[ax + Math.sin(a) * 6.5, ay + Math.cos(a) * 6.5, az, 0.5]
			],
			4
		);
	}
	jewel(b, [ax, ay, az + 0.4], 2.2, gem);
	// Coat tails.
	slab(
		b,
		teal,
		[
			[-36, 21, 0, -21],
			[-18, 19, 0, -18],
			[4, 16, 0, -12]
		],
		1.6
	);
	slab(
		b,
		brassOld,
		[
			[-36.5, 21.6, 0, -21],
			[-32, 21.2, 0, -20.5]
		],
		2
	);
}

export function torso(id: FighterId) {
	const b = new Coat(),
		t = trunks[id];
	neck(b, id);
	if (id === 'rostam') heroTorso(b, t);
	else if (id === 'zahak') kingTorso(b, t);
	else if (id === 'gordafarid') wardenTorso(b, t);
	else scholarTorso(b, t);
	return b;
}

// ---------------------------------------------------------------- sash

export function sash(id: FighterId) {
	const b = new Sculpt();
	const hero = id === 'rostam',
		king = id === 'zahak',
		warden = id === 'gordafarid';
	const cloth = hero ? sapphire : king ? crimson : warden ? palettes[id].base : violet;
	const w = hero ? 9 : king ? 10.5 : warden ? 13 : 9.5;
	const depth = (y: number) => (y < -14 ? 4 + ((-14 - y) / 19) * 3 : (-y / 14) * 4);
	const line = (color: string, points: [number, number][], r: number, lift = 1.6) =>
		b.sweep(
			color,
			points.map(([x, y]) => [x, y, depth(y) + lift, r]),
			5
		);
	if (hero) {
		// A second, shorter tail hangs behind.
		slab(
			b,
			sapphireDeep,
			[
				[-28, 5.5, -9, 3],
				[-12, 5, -7, 1],
				[0, 4, -4, -1]
			],
			0.9
		);
		slab(
			b,
			gold,
			[
				[-28.5, 6, -9, 3],
				[-25.5, 5.9, -8.8, 2.8]
			],
			1.2
		);
		for (let i = -2; i <= 2; i++)
			tuft(b, i % 2 ? gold : shine, [-9 + i * 2.4, -28, 3], [-9.4 + i * 2.7, -35, 3.5], 1.25);
	}
	slab(
		b,
		cloth,
		[
			[-33, w + (hero ? 0 : 1.5), 0, 7],
			[-14, w, 0, 4],
			[1, w - 2, 0, 0]
		],
		1.2
	);
	// Hanging creases.
	for (const s of sides) {
		line(
			hero ? sapphireDeep : king ? wine : warden ? wine : '#2a1558',
			[
				[s * 2.5, 0],
				[s * (w * 0.56), -14],
				[s * (w * 0.62), -31]
			],
			0.75,
			1
		);
		line(
			gold,
			[
				[s * (w - 2.6), 0],
				[s * (w - 1), -14],
				[s * (w - (hero ? 1.1 : 0)), -32]
			],
			1.05
		);
		line(
			brassOld,
			[
				[s * (w - 4.8), -1],
				[s * (w - 3.5), -14],
				[s * (w - (hero ? 3.6 : 2.5)), -29]
			],
			0.45
		);
	}
	line(
		gold,
		[
			[-w, -29.5],
			[w, -29.5]
		],
		0.7,
		1.8
	);
	line(
		shine,
		[
			[-w - 0.8, -32.6],
			[w + 0.8, -32.6]
		],
		1.25,
		1.5
	);
	if (king) {
		// Pointed royal pendant.
		slab(
			b,
			crimson,
			[
				[-43, 0.6, 0, 8.2],
				[-33, w + 1.4, 0, 7]
			],
			1.1
		);
		for (const s of sides)
			line(
				gold,
				[
					[s * (w + 1.2), -33],
					[0, -43]
				],
				1.15,
				1.5
			);
		beast(b, [0, -20, depth(-20) + 2], 0.9, gold, true);
		for (const y of [-9.5, -36]) blossom(b, [0, y, depth(y) + 2], 2.2);
	} else if (warden) {
		beast(b, [0, -20, depth(-20) + 2], 1.15, gold, true);
		for (let i = -2; i <= 2; i++) {
			blossom(b, [i * 4.6, -9, depth(-9) + 2], 1.4);
			b.oval(shine, [i * 4.8, -29.5, depth(-29.5) + 2.2], 1, 1.2, 0.7, 0, 5);
		}
	} else {
		blossom(b, [0, -9.5, depth(-9.5) + 2], 2.2);
		blossom(b, [0, -18, depth(-18) + 2], 3);
		blossom(b, [0, -26, depth(-26) + 2], 2.3);
		for (const s of sides)
			scroll(b, (u, v) => [s * 3.8 + u, -11 + v, depth(-11 + v) + 1.7], brassOld, 2.6, s, 0.55);
		for (let i = -4; i <= 4; i++)
			tuft(
				b,
				i % 2 ? gold : shine,
				[i * w * 0.23, -33, 8],
				[i * w * 0.25, -39.5 - (i % 2 ? 0 : 1), 8.4],
				1.25
			);
	}
	// Gathered knot, kept low so the belt boss above stays readable.
	b.oval(cloth, [0, -3, 0.5], w - 1.5, 3, 2.8, 0, 12);
	for (const s of sides)
		b.sweep(
			cloth,
			[
				[s * (w - 1), 0, 0, 1.3],
				[s * 3, -3.5, 2.4, 1.9],
				[-s * 2, -7, 2.4, 0.3]
			],
			6
		);
	return b;
}

// ---------------------------------------------------------------- arms

// One contour through the elbow. The deltoid insertion flows into the
// brachialis, with a higher mass at the back of the arm than at the front.
function armMuscle(b: Sculpt, skin: string, k: number, core: Station[], upper: boolean) {
	const low = core[0][0],
		high = core[core.length - 1][0],
		steps = upper ? 22 : 15;
	b.strip(skin, steps + 1, 19, (i, a, p) => {
		const y = low + ((high - low) * i) / steps;
		const [w, d, z] = at(core, y);
		const lobe = (center: number, spread: number, axis: number, focus: number) =>
			Math.exp(-(((y - center) / spread) ** 2) + focus * (Math.cos(a - axis) - 1));
		const mass = upper
			? 2.25 * lobe(-20, 7.85, 0.88, 3.5) +
				1.74 * lobe(-15, 10, -1.26, 2.8) +
				1.37 * lobe(-5, 7, -0.25, 2) +
				0.87 * lobe(-27, 5, -0.21, 4.2) -
				0.93 * lobe(-19, 8, 0.04 + 0.033 * (y + 18), 12)
			: 1.18 * lobe(-10, 7, 1.18 + y * 0.031, 4) +
				0.89 * lobe(-6.5, 7, -0.95, 3) -
				0.47 * lobe(-10, 5, 0.09 + y * 0.025, 12);
		p.set(k * (w + mass) * Math.sin(a), y, k * (z + (d + mass) * Math.cos(a)));
		return (
			0.9 +
			0.095 * mass +
			0.036 * Math.cos(a) -
			0.07 * Math.exp(-(((y + (upper ? 35 : 0)) / 6) ** 2))
		);
	});
}

export function upperArm(id: FighterId) {
	const b = new Sculpt(),
		{ skin, base } = palettes[id];
	const k = id === 'rostam' ? 1.14 : id === 'gordafarid' ? 0.88 : id === 'zahak' ? 1 : 0.94;
	if (id === 'ibn-sina') {
		const sleeve: Station[] = [
			[-40, 7, 7, 0, 0.55],
			[-35, 9.4, 9.6, 0],
			[-29, 9, 9.4, 0, 0.75],
			[-22, 11, 11.4],
			[-12, 10.8, 11.2, 0, 0.85],
			[0, 12.2, 12.4, 0, 1.1],
			[7, 9, 9],
			[11, 3, 3]
		];
		form(b, teal, sleeve, 16);
		for (let i = 0; i < 4; i++) {
			const a = -1.4 + i * 0.75;
			fold(b, sleeve, tealDeep, a, a + 1.6, -34 + i * 1.5, -24 + i * 3, 1.25);
			fold(b, sleeve, '#0a8580', a, a + 1.5, -30 + i * 1.5, -20 + i * 3, 0.9);
		}
		form(
			b,
			violet,
			[
				[-23, 11.4, 11.8, 0, 0.9],
				[-17, 11.6, 12]
			],
			16
		);
		band(b, -23, 12, 12.4, 1.6);
		band(b, -17, 12.2, 12.6, 1.6);
		for (let i = -2; i <= 2; i++)
			blossom(b, [12 * Math.sin(i * 0.48), -20, 12.5 * Math.cos(i * 0.48)], 1.35);
		scroll(b, wrapped(sleeve, 0, -5, 0.4), brassOld, 4.6, 1, 0.65);
		return b;
	}
	const core: Station[] = [
		[-43, 1.5, 1.5],
		[-41, 5.05, 5.05],
		[-38, 6.9, 6.9],
		[-35, 7.35, 7.35],
		[-32, 7.2, 7.24],
		[-29, 7.5, 7.6],
		[-25, 8.4, 8.7],
		[-21, 9.1, 9.45],
		[-17, 9.22, 9.68],
		[-13, 9.06, 9.5],
		[-9, 9.5, 9.94],
		[-4, 10.55, 10.6],
		[0, 10.68, 10.73],
		[4, 9.81, 9.95],
		[7, 7.95, 8.24],
		[9, 5.3, 5.3],
		[10, 2, 2]
	];
	armMuscle(b, skin, k, core, true);
	if (id === 'rostam') return b;
	if (id === 'gordafarid') {
		form(
			b,
			base,
			[
				[-19, 10.6, 11, 0, 0.6],
				[-15, 10.4, 10.8],
				[-4, 11.4, 11.6],
				[6, 8.6, 8.6]
			],
			16
		);
		band(b, -18, 11.1, 11.5, 2);
		// Three tiers of laced pauldron.
		for (let tier = 2; tier >= 0; tier--) {
			const y = 0 - tier * 5.8,
				r = 14.2 - (tier === 2 ? 0.6 : 0);
			const plate: Station[] = [
				[y - 4.5, r, r, 0, 0.6],
				[y - 1, r - 0.4, r - 0.4],
				[y + 4, r - 3.2, r - 3.2, 0, 1.1],
				[y + 7.5 + (tier ? 0 : 2), tier ? 8 : 3, tier ? 8 : 3]
			];
			form(b, tier === 1 ? russet : copper, plate, 16);
			band(b, y - 4, r + 0.35, r + 0.35, 1.5);
			for (let i = -4; i <= 4; i++) {
				const a = i * 0.37;
				b.sweep(
					i % 2 ? '#d5883d' : leather,
					[knot(on(plate, a, y - 3.2, 0.2), 0.75), knot(on(plate, a, y + 2.8, 0.1), 0.45)],
					4
				);
			}
		}
		medallion(b, [0, 3, 12.8], 4, ruby);
		return b;
	}
	// Zahak: scaled half sleeve with a flaring gold shoulder.
	const sleeve: Station[] = [
		[-19, 11.4, 11.8, 0, 0.6],
		[-14, 11.6, 12],
		[-4, 13, 13.2],
		[5, 11, 11],
		[10, 4, 4]
	];
	form(b, '#201d31', sleeve, 16);
	for (let j = 0; j < 3; j++)
		for (let i = -5; i <= 5; i++) {
			const a = i * 0.39 + (j % 2) * 0.19;
			scale(b, sleeve, j % 2 ? '#625e78' : '#4b4964', a, -13 + j * 4.3, 2.8, 2.3);
		}
	band(b, -18.5, 12.1, 12.5, 2.6);
	band(b, -22, 10, 10.6, 2.2, bronze);
	const crest: Station[] = [
		[-3, 15.6, 15.6, 0, 0.6],
		[0, 14.4, 14.4],
		[6, 11.4, 11.4],
		[10.5, 3, 3]
	];
	form(b, '#8c5c25', crest, 16);
	band(b, -2.4, 16, 16, 2);
	band(b, 4, 13.4, 13.4, 1.2, shine);
	for (const s of sides) scroll(b, wrapped(crest, s * 0.48, 1.5, 0.3), shine, 3.4, s, 0.65);
	for (let i = -3; i <= 3; i++)
		tuft(b, gold, on(crest, i * 0.45, -2, -0.3), on(crest, i * 0.45, -8, 0.5), 2);
	return b;
}

export function forearm(id: FighterId) {
	const b = new Sculpt(),
		{ skin } = palettes[id];
	const hero = id === 'rostam',
		king = id === 'zahak',
		scholar = id === 'ibn-sina';
	const k = hero ? 1.14 : id === 'gordafarid' ? 0.88 : king ? 1 : 0.93;
	const core: Station[] = [
		[-38, 4.6, 4.2],
		[-33, 5.2, 4.6],
		[-25, 6.2, 6],
		[-15, 8.3, 8.4],
		[-11, 8.82, 8.8],
		[-8, 9, 8.95],
		[-5, 8.55, 8.5],
		[-2, 7.77, 7.6],
		[0, 7.35, 7.35],
		[3, 6.9, 6.9],
		[6, 5.05, 5.05],
		[8, 1.5, 1.5]
	];
	armMuscle(b, skin, k, core, false);
	if (scholar) {
		const bell: Station[] = [
			[-20, 14.6, 14.8, 0, 0.4],
			[-18, 14, 14.2],
			[-12, 11.6, 11.8, 0, 0.8],
			[-4, 10.4, 10.6, 0, 1.1],
			[3, 9.4, 9.6],
			[7, 4, 4]
		];
		form(b, teal, bell, 18);
		band(b, -18, 14.8, 15, 3.2, brassOld);
		band(b, -13.6, 12.8, 13, 1, gold);
		for (let i = -3; i <= 3; i++) {
			const a = i * 0.46;
			blossom(b, [15.2 * Math.sin(a), -18, 15.4 * Math.cos(a)], 1.35, shine);
		}
		for (let i = 0; i < 3; i++) fold(b, bell, tealDeep, -1.2 + i * 0.8, 0.3 + i * 0.8, -13, 1, 1.2);
		// Violet under-sleeve, turned back, then a bound wrist.
		const cuff: Station[] = [
			[-29, 8.6, 8.4, 0, 0.6],
			[-26, 10.2, 10],
			[-18, 11.4, 11.4, 0, 0.7]
		];
		form(b, violet, cuff, 16);
		band(b, -26.5, 10.6, 10.4, 2);
		for (let i = -2; i <= 2; i++)
			scroll(b, wrapped(cuff, i * 0.62, -22.5, 0.3), gold, 2.2, i % 2 ? -1 : 1, 0.55);
		for (const y of [-33, -30.5]) band(b, y, 6.4, 5.9, 2, y < -32 ? leather : hide);
		return b;
	}
	const r = k * (hero ? 1.04 : 0.98);
	const bracer: Station[] = [
		[-33, 6.8 * r, 6.4 * r, 0, 0.7],
		[-29, 7.3 * r, 7 * r],
		[-21, 9.2 * r, 9.2 * r],
		[-14, 10.8 * r, 10.8 * r, 0, 1.1]
	];
	form(b, hero ? '#4d2a20' : king ? '#8c5c25' : leather, bracer, 16);
	for (const [y, h, color] of [
		[-33, 2.8, gold],
		[-29.6, 1, brassOld],
		[-17.4, 1, brassOld],
		[-14, 3.2, gold]
	] as const) {
		const [w, d] = at(bracer, y);
		band(b, y, w + 0.9, d + 0.9, h, color);
	}
	for (let i = -4; i <= 4; i++) {
		const a = i * 0.42;
		b.oval(shine, on(bracer, a, -14, 1.1), 0.9, 0.9, 0.9, 0, 5);
		b.oval(shine, on(bracer, a, -33, 1.1), 0.75, 0.75, 0.75, 0, 5);
	}
	if (hero) {
		// Raised plate bearing Rostam's lion; up runs towards the wrist in guard.
		slab(
			b,
			'#70401d',
			[
				[-30, 5.6, 0, 10.2],
				[-28, 7, 0, 10.2],
				[-19.5, 7, 0, 10.4],
				[-18, 5.6, 0, 10.6]
			],
			1.8
		);
		for (const y of [-29.6, -18.4])
			b.sweep(
				gold,
				[
					[-6.2, y, 12, 0.65],
					[6.2, y, 12, 0.65]
				],
				5
			);
		beast(b, [0, -23.6, 12.4], 0.94, shine, false, -1);
		for (const s of sides) {
			fold(b, bracer, gold, s * 0.82, s * 1.2, -30, -17, 0.9, 0.3);
			scroll(b, wrapped(bracer, s * 1.55, -23, 0.3), gold, 3.6, s, 0.7);
		}
	} else {
		cord(
			b,
			bracer,
			king ? shine : gold,
			[
				[0, -31, 0.3],
				[0, -23, 1.6],
				[0, -16, 0.3]
			],
			0.5
		);
		for (const s of sides) {
			scroll(b, wrapped(bracer, s * 0.5, -20.5, 0.35), king ? shine : gold, 3.6, s, 0.75, 1);
			scroll(b, wrapped(bracer, s * 0.48, -27, 0.35), gold, 2.7, -s, 0.65, 4);
			fold(b, bracer, king ? dark : brassOld, s * 0.95, s * 1.5, -31, -17, 1, 0.1);
			tuft(b, gold, on(bracer, s * 1.57, -16, 0), [s * 14 * r, -8, 0], 2.1);
		}
		jewel(b, [0, -23, 9.9 * r], 2.3, palettes[id].gem);
	}
	return b;
}

// ---------------------------------------------------------------- hands

export function fist(id: FighterId) {
	const b = new Sculpt(),
		{ skin } = palettes[id],
		{ deep, lit } = flesh[id];
	const fine = id === 'gordafarid' ? 0.9 : id === 'ibn-sina' ? 0.95 : 1;
	// The tendons lie just under the skin, fanning towards each knuckle.
	const hand: Station[] = [
		[-10.5, 6.6 * fine, 3.4, -0.3],
		[-8, 7.5 * fine, 4.6, 0.2],
		[-3.5, 6.8 * fine, 4.6, 0.2],
		[1.5, 5 * fine, 4.3],
		[4, 4.4 * fine, 4]
	];
	b.strip(skin, 7, 20, (i, a, p) => {
		const y = -10.5 + (14.5 * i) / 6;
		const [x, , z] = on(hand, a, y);
		const relief =
			0.17 * Math.sin((Math.PI * i) / 6) * Math.cos(4 * a) ** 2 * Math.max(0, -Math.cos(a));
		p.set(x, y, z - relief);
		return 1 - 0.25 * (i / 6) ** 4 + relief * 0.42;
	});
	for (let i = 0; i < 4; i++) {
		const x = (i * 3.55 - 5.3) * fine,
			q = i === 3 ? 0.86 : 1;
		// Proximal, middle and fingertip segments curl back into the palm.
		b.sweep(
			skin,
			[
				[x * 0.9, -4, -2, 1.8 * q],
				[x, -9.8, -1.4, 2.15 * q],
				[x, -12, 2.2, 1.85 * q],
				[x, -11, 5.3, 1.8 * q],
				[x, -7.6, 5.9, 1.55 * q],
				[x * 0.94, -6, 4, 1.1 * q]
			],
			7
		);
		b.oval(lit, [x, -10.2, -1.6], 1.75 * q, 1.9 * q, 2 * q, 0, 7);
		if (i < 3)
			b.sweep(
				deep,
				[
					[x + 1.75 * fine, -8, -3, 0.15],
					[x + 1.75 * fine, -12.6, 2, 0.5],
					[x + 1.75 * fine, -10, 6.4, 0.45],
					[x + 1.75 * fine, -6.6, 5.6, 0.1]
				],
				4
			);
	}
	// Thenar pad and thumb locked across the fingers.
	b.oval(skin, [-4.6, -3.6, 3.4], 3.5, 5, 3.5, -0.45, 10);
	b.sweep(
		skin,
		[
			[-5 * fine, -0.5, 2, 2.9],
			[-6.8 * fine, -5, 4.6, 2.65],
			[-5.4 * fine, -8, 6.9, 2.1],
			[-2, -9.2, 8, 1.95],
			[0.8, -9.4, 7.7, 1.05]
		],
		8
	);
	b.oval(id === 'zahak' ? '#3d1724' : lit, [-0.3, -9.2, 9.3], 1.5, 0.95, 0.5, 0, 6);
	if (id === 'rostam') band(b, 1.2, 5.9, 5, 2.8, leather);
	return b;
}

export function palm(id: FighterId) {
	const b = new Sculpt(),
		{ skin } = palettes[id],
		{ deep, lit } = flesh[id];
	const claw = id === 'zahak';
	form(
		b,
		skin,
		[
			[-3, 4.6, 3.8, 0, 0.75],
			[1, 5, 3.4],
			[5, 6.4, 3],
			[9.5, 6.8, 2.5],
			[11.5, 5.4, 1.4]
		],
		12
	);
	for (let i = 0; i < 4; i++) {
		const x = i * 3.25 - 4.9,
			drop = i === 0 ? 0.8 : i === 2 ? 0.2 : i === 3 ? 2.6 : 0;
		const bend = claw ? 1 : 0.28;
		const tip: V3 = [x * 1.55, 19.2 - drop - bend * 1.4, 1 + bend * 4.6];
		b.sweep(
			skin,
			[
				[x, 8, -0.2, 1.75],
				[x * 1.14, 11.6, 0, 1.75],
				[x * 1.27, 14 - drop * 0.4, 0.2 + bend * 0.6, 1.35],
				[x * 1.38, 16 - drop * 0.7, 0.4 + bend * 1.4, 1.55],
				[x * 1.48, 18 - drop, 0.7 + bend * 2.9, 1.15],
				knot(tip, 0.95)
			],
			7
		);
		b.oval(lit, [x * 1.14, 11.6, -0.8], 1.45, 1.5, 1.4, 0, 6);
		if (claw) tuft(b, '#321322', tip, [tip[0] * 1.02, tip[1] + 0.4, tip[2] + 3.4], 0.95);
		else b.oval(lit, [tip[0], tip[1] - 0.6, tip[2] - 0.8], 0.75, 1.1, 0.55, 0, 6);
	}
	b.sweep(
		skin,
		[
			[-2.6, 1, 0.6, 3],
			[-6.8, 5, 1.6, 2.5],
			[-8.4, 8.4, 2.4, 1.7],
			[-10.4, 10.8, claw ? 4.2 : 3, 1.6],
			[-10.8, 13, claw ? 6 : 3.8, 0.9]
		],
		8
	);
	if (claw) tuft(b, '#321322', [-10.8, 13, 6], [-9.6, 14.2, 8.8], 0.9);
	b.sweep(
		deep,
		[
			[-3.6, 2, 3.6, 0.15],
			[-2.4, 6, 3.2, 0.45],
			[1, 8.6, 2.7, 0.45],
			[5, 9, 2.2, 0.1]
		],
		4
	);
	band(b, -1.6, 5.5, 4.4, 1.8, id === 'zahak' ? gold : leather);
	return b;
}

// ---------------------------------------------------------------- legs

export function thigh(id: FighterId) {
	const b = new Coat(),
		{ pants } = palettes[id];
	const light = id === 'ibn-sina';
	const crease = light
		? '#c9ab82'
		: id === 'rostam'
			? '#281a2d'
			: id === 'zahak'
				? '#1b1424'
				: '#2e1e38';
	const ridge = light
		? '#fff7de'
		: id === 'rostam'
			? '#584261'
			: id === 'zahak'
				? '#463652'
				: '#66506e';
	const k = id === 'rostam' ? 1.06 : id === 'gordafarid' ? 0.95 : 1;
	// Full trousers, gathered and bloused over the top of the boot.
	const leg: Station[] = [
		[-52, 5, 5, 0, 0.55],
		[-48, 8.6 * k, 8.8 * k, 0, 0.6],
		[-44, 12.8 * k, 13.2 * k, 0, 0.95],
		[-39, 13.4 * k, 13.8 * k, 0, 1.1],
		[-33, 11 * k, 11.5 * k, 0, 0.75],
		[-27, 12.6 * k, 13 * k],
		[-18, 14.6 * k, 14.8 * k],
		[-8, 15 * k, 15 * k],
		[1, 13 * k, 13 * k, 0, 0.85],
		[8, 7, 7, 0, 0.7]
	];
	form(b, pants, leg, 18);
	belly(
		b,
		pants,
		[
			[-37, 3, 3, 2, 0.85],
			[-27, 9.6, 4, 3.4, 1],
			[-17, 11.4, 4.2, 3.4, 1.08],
			[-6, 7, 3, 2, 0.95]
		],
		k
	);
	for (let i = 0; i < 9; i++) {
		const a = -2.4 + i * 0.6;
		b.sweep(
			i % 2 ? ridge : crease,
			[
				knot(on(leg, a, -33, -0.2), 0.3),
				knot(on(leg, a + 0.08, -40, 0.1), i % 2 ? 1.35 : 1.1),
				knot(on(leg, a + 0.2, -47, 0), 0.25)
			],
			5
		);
	}
	for (let i = 0; i < 3; i++) {
		fold(b, leg, crease, -1.5 + i * 0.3, 0.9 + i * 0.35, -36 + i * 3.5, -23 - i * 2, 1.1);
		fold(b, leg, ridge, -1.3 + i * 0.3, 0.7 + i * 0.35, -32.5 + i * 3.5, -20.5 - i * 2, 0.7, 0.1);
	}
	if (id === 'rostam') {
		const coat: Station[] = [
			[-29, 18.6, 18.8, 0, 0.55],
			[-24, 18, 18.2],
			[-13, 17.4, 17.6],
			[-2, 16.4, 16.4, 0, 0.9],
			[6, 11, 11, 0, 0.75]
		];
		const skirt: Place = (a, y) =>
			on(
				coat,
				a,
				y + 0.79 * Math.sin(6 * a) + 0.34 * Math.sin(13 * a),
				0.46 * Math.cos(a * 8 + y * 0.11) + 0.32 * Math.sin(13 * a)
			);
		spottedHide(b, skirt, '#b47b48', 11, -30, 6, 6);
		fringe(b, skirt, 11, -30.8, 6);
	} else if (id === 'zahak') {
		const skirt: Station[] = [
			[-25, 17.4, 17.6, 0, 0.5],
			[-20, 16.8, 17],
			[-8, 16, 16.2],
			[3, 12.6, 12.6, 0, 0.8]
		];
		form(b, '#211e32', skirt, 20);
		for (let j = 0; j < 3; j++)
			for (let i = -6; i <= 5; i++) {
				const a = i * 0.34 + (j % 2) * 0.17;
				scale(b, skirt, j % 2 ? '#625e78' : '#4b4964', a, -17 + j * 5.8, 3.7, 2.8);
			}
		band(b, -23.5, 18, 18.2, 3.4);
		band(b, -26, 17, 17.2, 1.6, crimson);
		band(b, 0, 15.2, 15.2, 2.2, bronze);
		for (let i = -5; i <= 5; i++) {
			const a = i * 0.42;
			b.oval(dark, on(skirt, a, -23.4, 1), 1.3, 1.3, 0.9, 0, 5);
		}
	} else if (id === 'gordafarid') {
		const skirt: Station[] = [
			[-29, 17, 17.4, 0, 0.5],
			[-23, 16.4, 16.8],
			[-10, 15.6, 15.8],
			[3, 12, 12, 0, 0.8]
		];
		form(b, crimson, skirt, 20);
		band(b, -26.5, 17.4, 17.8, 2.8);
		band(b, -22.6, 17, 17.4, 0.9, brassOld);
		for (let j = 0; j < 2; j++) {
			band(b, -13 + j * 8, 16.5, 16.7, 1.2, leather);
			for (let i = -6; i <= 5; i++) {
				const a = i * 0.32 + (j % 2) * 0.16;
				scale(b, skirt, j ? copper : '#995024', a, -10 + j * 7.5, 3.8, 2.45, false, 0.5);
			}
		}
		for (let i = -2; i <= 2; i++)
			scroll(b, wrapped(skirt, i * 0.68, -19.4, 0.4), gold, 2.5, i % 2 ? -1 : 1, 0.6);
	} else {
		const coat: Station[] = [
			[-35, 20.4, 20.8, 0, 0.45],
			[-30, 18.8, 19.2],
			[-19, 17, 17.2, 0, 0.85],
			[-6, 16, 16],
			[4, 12.4, 12.4, 0, 0.85]
		];
		form(b, teal, coat, 22);
		band(b, -32, 20.2, 20.6, 4.6, brassOld);
		band(b, -28, 18.8, 19.2, 1.1, gold);
		band(b, -35, 20.8, 21.2, 1.4, violet);
		for (let i = -5; i <= 5; i++) {
			const a = i * 0.45;
			blossom(b, on(coat, a, -32, 1), 1.55, i % 2 ? shine : violetLit);
		}
		for (let i = -2; i <= 2; i++)
			scroll(b, wrapped(coat, i * 0.72 + 0.25, -22, 0.4), gold, 3.8, i % 2 ? -1 : 1, 0.7, 2);
		for (let i = 0; i < 4; i++) fold(b, coat, tealDeep, -1.9 + i, -1.75 + i, -4, -28, 1.6);
		// Gold-bound opening of the coat.
		for (const [a, color, r] of [
			[-0.34, gold, 1.5],
			[-0.14, violet, 1.9],
			[0.06, gold, 1.5]
		] as const)
			b.sweep(
				color,
				[2, -10, -20, -29].map((y) => knot(on(coat, a, y, 0.4), r)),
				5
			);
	}
	return b;
}

export function shin() {
	const b = new Sculpt();
	const shaft: Station[] = [
		[-49, 6, 6.6, 0, 0.65],
		[-44, 6.8, 7.4],
		[-40, 7.4, 8.2, 0, 0.75],
		[-33, 7.8, 8.6, -0.3],
		[-25, 9.6, 10.6, -1.1, 1.1],
		[-17, 10.6, 11.6, -1.2],
		[-10, 9.8, 10.6, -0.6, 0.8],
		[-2, 8, 8.4, 0, 0.55]
	];
	form(b, leather, shaft, 16);
	// Deep turned cuff with a chased border.
	const cuff: Station[] = [
		[-16, 11.2, 12, -0.8, 0.45],
		[-13.5, 12.2, 13, -0.8],
		[-7.5, 12.8, 13.4, -0.5, 1.1],
		[-5.5, 10.6, 11.2, -0.5, 0.45]
	];
	form(b, hide, cuff, 18);
	band(b, -14.4, 12.7, 13.5, 2.2, gold, -0.8);
	band(b, -7.2, 13.2, 13.8, 2.2, gold, -0.5);
	for (let i = -3; i <= 3; i++)
		scroll(
			b,
			wrapped(cuff, i * 0.55, -10.8, 0.25),
			i % 2 ? stitch : gold,
			2.35,
			i % 2 ? -1 : 1,
			0.6
		);
	// Greave splint rising to a point over the shin.
	b.loft(
		'#8a5321',
		[
			[-38, 0.8, 0.8, 0, 7.6, 0.7],
			[-32, 3.2, 1.8, 0, 7.4],
			[-24, 5.8, 2.4, 0, 8.4, 1.1],
			[-18, 5.2, 2.2, 0, 9.4],
			[-15.5, 3, 1.4, 0, 10.2]
		],
		10
	);
	for (const s of sides) {
		cord(
			b,
			shaft,
			gold,
			[
				[0, -39, 0.4],
				[s * 3.2, -31, 0.8],
				[s * 6, -23, 1],
				[s * 4.8, -16, 0.7]
			],
			1
		);
		scroll(b, (u, v) => [s * 2.2 + u, -23.5 + v, 11.3 - u * u * 0.08], shine, 2.5, s, 0.6);
		fold(b, shaft, stitch, s * 1.25, s * 1.8, -40, -17, 0.55, 0.15);
	}
	b.sweep(
		shine,
		[
			[0, -37, 8.8, 0.3],
			[0, -28, 10.2, 1],
			[0, -16, 11.6, 0.35]
		],
		5
	);
	// Creased leather above the ankle.
	for (let i = 0; i < 3; i++) {
		const y = -37 - i * 3.6;
		fold(b, shaft, '#1d0d10', -2.3 + i * 0.4, 1.1 + i * 0.3, y + (i % 2 ? 2 : -1), y, 0.95);
		fold(
			b,
			shaft,
			hide,
			-2 + i * 0.4,
			0.9 + i * 0.3,
			y - 1.6 + (i % 2 ? 2 : -1),
			y - 1.6,
			0.8,
			0.1
		);
	}
	// Buckled calf strap.
	band(b, -30.5, 9, 10, 2.6, hide, -0.6);
	b.oval(gold, [-3.6, -30.5, 9], 2.6, 2.3, 1.1, 0, 8);
	b.oval(leather, [-3.6, -30.5, 9.9], 1.25, 1.05, 0.6, 0, 6);
	return b;
}

export function foot() {
	const b = new Sculpt();
	// Ground contact is the flat outsole at y = -9.
	b.loft(
		'#1b1017',
		[
			[-9, 9.2, 17.2, 0, 8, 0.7],
			[-8, 9.9, 17.8, 0, 8],
			[-6.4, 9.8, 17.7, 0, 8, 1.2]
		],
		18
	);
	b.loft(
		stitch,
		[
			[-6.5, 10, 17.9, 0, 8, 0.7],
			[-5.6, 9.8, 17.7, 0, 8]
		],
		18
	);
	const upper: Station[] = [
		[-5.8, 9.2, 17, 8, 0.65],
		[-3, 9.4, 17.2, 8],
		[-0.5, 8.6, 14.8, 6, 1.1],
		[2, 7.6, 10.8, 2.5, 0.85],
		[5, 7.2, 8.6, 0.6],
		[10, 7.5, 8, 0, 0.7]
	];
	form(b, leather, upper, 18);
	// Toe cap, heel counter and instep.
	b.oval(hide, [0, -2.8, 18], 8.3, 3.7, 7.7, 0, 16);
	b.oval(hide, [0, -1.8, -3.6], 8, 4.8, 6.2, 0, 12);
	b.sweep(
		hide,
		[
			[0, 5.5, 8, 2.8],
			[0, 1.4, 13, 3.6],
			[0, -0.6, 18, 3.2],
			[0, -2.2, 23, 1.7]
		],
		10
	);
	// Toe seam and creases where the boot flexes.
	const seam: Knot[] = [];
	for (let i = -5; i <= 5; i++) {
		const a = i * 0.29;
		seam.push([8.5 * Math.sin(a), -2.8 + 2.7 * Math.cos(a), 16.2 - 1.6 * Math.cos(a), 0.65]);
	}
	b.sweep(gold, seam, 5);
	for (let i = 0; i < 2; i++) {
		const z = 9.5 + i * 3.4,
			y = 3.3 - i * 1.8;
		b.sweep(
			'#1d0d10',
			[
				[-7.4, -2.4, z - 1, 0.2],
				[-4.4, y - 0.6, z + 0.7, 0.75],
				[0, y + 0.5, z, 0.65],
				[4.4, y - 0.6, z + 0.7, 0.75],
				[7.4, -2.4, z - 1, 0.2]
			],
			5
		);
	}
	for (const s of sides) {
		b.sweep(
			brassOld,
			[
				[s * 7.7, -3.4, -4.5, 0.4],
				[s * 9.6, -4.2, 4, 0.7],
				[s * 9.2, -4.4, 13, 0.6],
				[s * 7, -4.4, 20, 0.2]
			],
			5
		);
		b.sweep(
			hide,
			[
				[s * 7.7, -3.5, 6, 1.6],
				[s * 6, 2.4, 5.5, 1.5],
				[0, 4.4, 8.6, 1.4]
			],
			6
		);
		b.oval(gold, [s * 7.7, 0.4, 6], 1.8, 1.8, 1.8, 0, 8);
	}
	// Ankle roll and curled Persian toe.
	band(b, 4.4, 8.1, 9.3, 2.4, hide, 0.6);
	band(b, 7.8, 8.2, 8.8, 1.7, gold);
	b.sweep(
		gold,
		[
			[0, -5, 23.6, 1.6],
			[0, -3, 25.4, 1.15],
			[0, -0.4, 25.8, 0.25]
		],
		6
	);
	return b;
}
