import { Vector3 } from 'three';
import { Bust, Relief, across, curve, on } from './heads';
import { Sculpt, sides, type V3 } from './sculpt';

/* Div-e Sepid, the White Demon of Mazandaran.
 * Slate hide, winter pelt, ram horns, broken shackles and a looted court skirt.
 * Centimetres, front is +Z, up is +Y. Authored for a build of 1.24 in X/Z.
 * Limbs keep their +Z side towards the camera, so detail is concentrated there. */

type Knot = [number, number, number, number];
/** Elevation, half width, half depth, z offset, baked light. Bottom to top. */
type Station = [number, number, number, number?, number?];
/** Elevation, lift from the surface, baked light. Bottom to top. */
type Row = [number, number, number];
/** Two coordinates on a surface and the thickness of a line drawn there. */
type Mark = [number, number, number];
/** Point at azimuth a (0 is front, positive towards +X) and height y. */
type Surface = (a: number, y: number, lift?: number) => V3;
/** Maps centimetres across (u) and up (v) onto a curved surface. */
type Place = (u: number, v: number) => V3;
/** Hanging cloth: x runs -1..1 across, v runs 0..1 from the top to the hem. */
type Sheet = (x: number, v: number) => V3;

const pelage = ['#ddd5c6', '#c5bdb1', '#ece6d9', '#aaa49e', '#d3ccc4'],
	mane = ['#efe9dc', '#dad3c6', '#c6c0b8', '#e6dfd0'],
	under = '#837d79',
	slate = '#4a4c64',
	slateDeep = '#191828',
	slateLit = '#70748d',
	pad = '#585266',
	hide = '#a69f9f',
	hideDeep = '#5d5762',
	hideLit = '#c6beb8',
	keratin = '#cdbe9a',
	umber = '#45392f',
	wine = '#631827',
	wineDeep = '#390c18',
	gilt = '#b78a40',
	giltLit = '#e0bd77',
	lapis = '#27436c',
	turquoise = '#2f7d84',
	bronze = '#7c5128',
	leather = '#38241b',
	leatherLit = '#664430',
	iron = '#4b4241',
	ironLit = '#8b7d70',
	pitch = '#0c0a13';

// Helpers --------------------------------------------------------------------

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const knot = ([x, y, z]: V3, r: number): Knot => [x, y, z, r];
const hump = (n: number, centre: number, reach: number) => Math.exp(-(((n - centre) / reach) ** 2));
/** Repeatable scatter in 0..1, so both limbs and every match look the same. */
const noise = (i: number) => {
	const n = Math.sin(i * 127.1 + 311.7) * 43758.5453;
	return n - Math.floor(n);
};
const pick = (tones: string[], i: number) => tones[Math.floor(noise(i) * tones.length)];

function station(table: Station[], y: number): Knot {
	let i = 1;
	while (i < table.length - 1 && table[i][0] < y) i++;
	const [y0, w0, d0, z0 = 0] = table[i - 1],
		[y1, w1, d1, z1 = 0] = table[i];
	const t = clamp((y - y0) / (y1 - y0), 0, 1);
	return [mix(w0, w1, t), mix(d0, d1, t), mix(z0, z1, t), t];
}

const surface =
	(table: Station[], swell: (a: number, y: number) => number = () => 0): Surface =>
	(a, y, lift = 0) => {
		const [w, d, z] = station(table, y),
			r = lift + swell(a, y);
		return [(w + r) * Math.sin(a), y, z + (d + r) * Math.cos(a)];
	};

/** Skin a surface through the given rows. */
function shell(
	b: Sculpt,
	color: string,
	s: Surface,
	rows: Row[],
	n = 16,
	capped = false,
	vary: (a: number) => number = () => 1
) {
	b.strip(
		color,
		rows.length,
		n,
		(row, a, p) => {
			const [y, lift, shade] = rows[row];
			p.set(...s(a, y, lift));
			return shade * vary(a);
		},
		capped
	);
}

function body(b: Sculpt, color: string, table: Station[], s: Surface, n = 16) {
	shell(
		b,
		color,
		s,
		table.map(([y, , , , shade = 1]): Row => [y, 0, shade]),
		n,
		true
	);
}

/** Bevelled band that follows whatever it is wrapped around. */
function trim(b: Sculpt, color: string, s: Surface, y: number, h: number, n: number, lift = 0.5) {
	const e = Math.min(0.7, h * 0.25);
	shell(
		b,
		color,
		s,
		[
			[y - h / 2, -0.3, 0.5],
			[y - h / 2 + e, lift, 0.9],
			[y + h / 2 - e, lift, 1.15],
			[y + h / 2, -0.3, 0.9]
		],
		n
	);
}

/** Flattened tapering strand: fur, claws, horns and ears. The broad side faces
 * `facing`. Left open, since roots are buried and tips close to a point. */
function ribbon(
	b: Sculpt,
	color: string,
	path: Knot[],
	facing: V3,
	flat = 0.5,
	n = 4,
	tone?: (row: number, a: number) => number
) {
	const last = path.length - 1;
	const hint = new Vector3(...facing),
		along = new Vector3(),
		side = new Vector3(),
		out = new Vector3();
	b.strip(
		color,
		path.length,
		n,
		(row, a, p) => {
			if (a === 0) {
				const from = path[Math.max(0, row - 1)],
					to = path[Math.min(last, row + 1)];
				along.set(to[0] - from[0], to[1] - from[1], to[2] - from[2]).normalize();
				side.crossVectors(along, hint);
				if (side.lengthSq() < 1e-3) side.set(-along.y, along.x, along.z + 0.3).cross(along);
				side.normalize();
				out.crossVectors(side, along);
			}
			const [x, y, z, r] = path[row];
			p.set(x, y, z)
				.addScaledVector(side, r * Math.sin(a))
				.addScaledVector(out, r * flat * Math.cos(a));
			// Occluded at the root and beneath, frosted towards the tip.
			return tone ? tone(row, a) : (0.62 + (0.48 * row) / last) * (0.87 + 0.17 * Math.cos(a));
		},
		false
	);
}

const taper = (t: number) => Math.sin(Math.PI * (0.2 + 0.8 * t)) + 0.02;
const strands = [0, 0.34, 0.7, 1];

/** One lock of fur from a root along a flow vector, arching off the surface. */
function lock(b: Sculpt, color: string, root: V3, flow: V3, normal: V3, w: number, puff: number) {
	ribbon(
		b,
		color,
		strands.map((t): Knot => {
			const out = -0.3 * w * (1 - t) + puff * t * (1.6 - 0.6 * t);
			return [
				root[0] + flow[0] * t + normal[0] * out,
				root[1] + flow[1] * t + normal[1] * out,
				root[2] + flow[2] * t + normal[2] * out,
				w * taper(t)
			];
		}),
		normal
	);
}

interface Comb {
	/** First and last root height. */
	from: number;
	to: number;
	rows: number;
	count: number;
	len: number;
	w: number;
	puff: number;
	/** Half angle covered, about a centre. */
	arc: number;
	centre?: number;
	tones?: string[];
	seed?: number;
}
/** Shingled rows of fur combed down a surface. Its tips break the outline. */
function pelt(b: Sculpt, s: Surface, comb: Comb) {
	const { from, to, rows, count, len, w, puff, arc, centre = 0, tones = pelage, seed = 0 } = comb;
	const gap = rows > 1 ? (to - from) / (rows - 1) : 0;
	for (let row = 0; row < rows; row++)
		for (let i = 0; i < count; i++) {
			const id = seed + row * 37 + i,
				h = noise(id),
				g = noise(id + 0.5);
			const a = centre - arc + (2 * arc * (i + 0.1 + 0.5 * (row % 2) + 0.35 * h)) / count,
				y = from + gap * row + (g - 0.5) * 0.55 * Math.abs(gap),
				drop = len * (0.74 + 0.52 * h),
				sway = (g - 0.5) * 0.5,
				r = w * (0.8 + 0.4 * g);
			ribbon(
				b,
				pick(tones, id + 0.25),
				strands.map((t) =>
					knot(
						s(a + sway * t * t, y - drop * t, -0.3 * w * (1 - t) + puff * t * (1.6 - 0.6 * t)),
						r * taper(t)
					)
				),
				[Math.sin(a), 0.1, Math.cos(a)]
			);
		}
}

// Ornament -------------------------------------------------------------------

/** A flat patch of a curved surface, for embroidery. */
const patch = (s: Surface, a: number, y: number, lift: number): Place => {
	const girth = Math.max(4, s(Math.PI / 2, y)[0]);
	return (u, v) => s(a + u / girth, y + v, lift);
};
function draw(b: Sculpt, color: string, place: Place, path: Mark[], n = 4) {
	b.sweep(
		color,
		path.map(([u, v, r]) => knot(place(u, v), r)),
		n
	);
}

/** Achaemenid rosette with raised petals. */
function rosette(b: Sculpt, place: Place, r: number, petals: number, color: string, core: string) {
	for (let i = 0; i < petals; i++) {
		const a = (i * 2 * Math.PI) / petals,
			x = Math.sin(a) * r,
			y = Math.cos(a) * r;
		draw(b, color, place, [
			[x * 0.28, y * 0.28, r * 0.07],
			[x * 0.72, y * 0.72, (r * 1.5) / petals],
			[x, y, r * 0.05]
		]);
	}
	b.oval(core, place(0, 0), r * 0.27, r * 0.27, r * 0.22, 0, 6);
}

/** Boteh: the bent cypress of Persian textiles. */
function boteh(b: Sculpt, place: Place, r: number, dir: number, color: string) {
	draw(b, color, place, [
		[dir * 0.9 * r, 1.1 * r, 0.05 * r],
		[dir * 0.5 * r, 1.25 * r, 0.13 * r],
		[-dir * 0.1 * r, 0.8 * r, 0.17 * r],
		[-dir * 0.62 * r, 0, 0.18 * r],
		[-dir * 0.3 * r, -0.75 * r, 0.18 * r],
		[dir * 0.42 * r, -0.6 * r, 0.17 * r],
		[dir * 0.45 * r, 0.1 * r, 0.14 * r],
		[-dir * 0.05 * r, 0.1 * r, 0.05 * r]
	]);
}

/** Winged gryphon, after the court silks. Faces +u when dir is 1. */
function gryphon(b: Sculpt, place: Place, k: number, dir: number, color: string, lit: string) {
	const line = (tone: string, ...path: Mark[]) =>
		draw(
			b,
			tone,
			place,
			path.map(([u, v, r]): Mark => [dir * u * k, v * k, r * k * 0.85])
		);
	line(
		color,
		[-4.2, 0.2, 0.8],
		[-2.4, 0.1, 1.35],
		[0.2, -0.2, 1.05],
		[2.4, 0.8, 1.55],
		[3.2, 2.8, 1],
		[3.8, 4.5, 0.7]
	);
	line(lit, [3.3, 4.4, 0.7], [4.6, 4.8, 1.05], [5.9, 4.1, 0.55], [6.1, 3.1, 0.1]);
	line(lit, [4.1, 5.4, 0.42], [3.5, 6.6, 0.32], [2.5, 6.9, 0.08]);
	line(color, [2.6, 0.2, 0.8], [4.6, -0.6, 0.5], [5.3, 0.9, 0.38], [6.4, 0.6, 0.18]);
	line(color, [2, -0.4, 0.8], [1.9, -2.4, 0.52], [2.2, -4, 0.38], [3.2, -4.1, 0.2]);
	line(color, [-3.6, -0.3, 0.95], [-4.6, -2.2, 0.56], [-3.8, -3.9, 0.4], [-2.8, -4.1, 0.2]);
	line(color, [-2.6, -0.4, 0.8], [-1.5, -2.2, 0.5], [-2.1, -3.9, 0.36], [-1.1, -4.1, 0.2]);
	line(color, [-4.2, 0.8, 0.42], [-6, 1.8, 0.36], [-6.2, 4, 0.34], [-4.9, 5, 0.5], [-4.6, 4, 0.1]);
	for (let i = 0; i < 4; i++)
		line(
			i % 2 ? color : lit,
			[1.7 - 0.5 * i, 1.6, 0.6],
			[0.6 - 1.1 * i, 4.5 - 0.6 * i, 0.62],
			[-1.2 - 1.2 * i, 6.5 - 1.1 * i, 0.42],
			[-2.7 - 1.1 * i, 6.7 - 1.3 * i, 0.06]
		);
}

/** Thin closed cloth. `front` is the side which catches the light. */
function sheet(b: Sculpt, color: string, f: Sheet, rows: number, n: number, front = 1) {
	b.strip(color, rows, n, (row, a, p) => {
		const v = 1 - row / (rows - 1),
			x = (2 / Math.PI) * Math.asin(Math.sin(a)),
			c = Math.cos(a);
		const q = f(x, v);
		p.set(q[0], q[1], q[2] + 0.5 * clamp(6 * c, -1, 1));
		return (c * front < -0.01 ? 0.5 : 0.9 + 0.16 * Math.cos(x * 8)) * (0.78 + 0.26 * v);
	});
}
/** Piping sewn to a sheet: [x, v, radius]. */
function seam(b: Sculpt, color: string, f: Sheet, path: Mark[], lift = 0.6) {
	b.sweep(
		color,
		path.map(([x, v, r]): Knot => {
			const q = f(x, v);
			return [q[0], q[1], q[2] + lift, r];
		}),
		4
	);
}
const hem = (v: number, r: number): Mark[] =>
	[-1, -0.66, -0.33, 0, 0.33, 0.66, 1].map((x): Mark => [x, v, r]);

function tassel(b: Sculpt, [x, y, z]: V3, len: number, i: number, r = 0.75) {
	const lean = (noise(i + 0.7) - 0.5) * 1.6;
	ribbon(
		b,
		i % 3 ? gilt : giltLit,
		[
			[x, y + 0.3, z, r * 0.6],
			[x + lean * 0.4, y - len * 0.5, z + 0.3, r],
			[x + lean, y - len * (0.85 + 0.3 * noise(i)), z + 0.1, r * 0.35]
		],
		[0.05, 0, 1],
		0.6,
		3
	);
}

/** One forged chain link; neighbours alternate edge and face. */
function link(b: Sculpt, [x, y, z]: V3, dir: V3, edge: boolean) {
	const e = new Vector3(...dir).normalize(),
		f = new Vector3(0, 0, 1).cross(e).normalize();
	if (edge) f.cross(e).normalize();
	const path: Knot[] = [];
	for (let i = 0; i <= 7; i++) {
		const c = 2.35 * Math.cos((i * 2 * Math.PI) / 7),
			q = 1.4 * Math.sin((i * 2 * Math.PI) / 7);
		path.push([x + e.x * c + f.x * q, y + e.y * c + f.y * q, z + e.z * c + f.z * q, 0.58]);
	}
	b.sweep(edge ? iron : ironLit, path, 5);
}

/** Over-bright pigment, so his eyes burn even in the shadow of the brow. */
function ember(
	b: Sculpt,
	color: string,
	[x, y, z]: V3,
	w: number,
	h: number,
	d: number,
	k: number
) {
	b.strip(color, 5, 8, (row, a, p) => {
		const e = Math.PI * (row / 4 - 0.5),
			r = Math.cos(e);
		p.set(x + w * r * Math.sin(a), y + h * Math.sin(e), z + d * r * Math.cos(a));
		return k;
	});
}

// Head -----------------------------------------------------------------------

function mask() {
	return new Relief(
		slate,
		[
			[-18, 5, 4.5, 7.5, 0.5],
			[-16, 8.5, 7.5, 6.5, 0.75],
			[-13, 11, 10, 4.8, 0.95],
			[-9, 12.2, 11.8, 3],
			[-4, 12.6, 12.8, 1.4],
			[0, 12.6, 13.2, 0.4],
			[4, 12.6, 13.2, 0],
			[8, 12, 12.4, -0.8],
			[12, 10, 10.6, -2],
			[15, 6.6, 7.4, -3],
			[17, 1, 1.2, -3.5]
		],
		[
			// Overhanging brow, knotted glabella, sunken sockets and temples.
			[5, 5.2, 4.6, 1.5, 2.6],
			[0, 4.2, 2, 1.7, 1.9],
			[4.9, 1.5, 2.9, 1.9, -2.2],
			[11, 6.8, 2.4, 3, -0.8, -0.8],
			// Cheekbones above wasted cheeks.
			[8.4, -1.8, 3.2, 1.8, 2.1, 1.3],
			[9, -7.8, 2.4, 2.8, -1.7, -1],
			// Heavy muzzle; broad, broken nose.
			[0, -7.5, 6.5, 5, 3.6],
			[0, 0.2, 1.7, 2.6, 1.7],
			[0, -3.4, 2.1, 1.5, 2.3],
			[2.7, -4, 1.2, 1.2, 2],
			[4.9, -4.6, 1.2, 2.2, 1.3],
			// Gaping mouth above an underbitten jaw.
			[0, -9.7, 4.2, 1.7, -4.6],
			[4.2, -10, 1.6, 1.2, -1.6],
			[0, -12.7, 4.6, 1.2, 1.6],
			[0, -15, 3.6, 1.7, 2],
			[9.5, -12, 2.6, 2.6, 0.6, 1.4]
		],
		[
			[4.9, 1.5, 3, 1.9, slateDeep, 0.9],
			[0, 2.6, 1.3, 1.6, slateDeep, 0.4],
			[9, -7.4, 2.4, 3, slateDeep, 0.6],
			[11.2, 6, 2, 4, slateDeep, 0.5],
			[3.5, -1.2, 0.9, 2.4, slateDeep, 0.55],
			[6.2, -6.2, 0.9, 2.6, slateDeep, 0.45],
			[0, -5.7, 2.4, 0.6, slateDeep, 0.7],
			[0, -9.7, 4.6, 1.6, '#1a0810', 1],
			[4.4, -10.1, 1.5, 1.1, '#1a0810', 0.9],
			// Frost-bitten highlights.
			[8, -1.5, 2.6, 1, slateLit, 0.75],
			[5, 5.8, 4, 1, slateLit, 0.6],
			[0, -0.6, 0.8, 2.8, slateLit, 0.55],
			[0, -3.2, 1.6, 0.8, slateLit, 0.45],
			[0, -14.6, 2.4, 1.1, slateLit, 0.45],
			[4.9, -4.2, 0.8, 1.8, slateLit, 0.4]
		],
		42,
		56
	);
}

/** Ram horn: ring upon ring, sweeping under, out, over and forward again. */
function horn(b: Sculpt, s: number) {
	const rows = 46,
		smooth = rows - 8;
	const path: Knot[] = [];
	for (let i = 0; i < rows; i++) {
		const t = i / (rows - 1),
			q = 0.35 + 5.3 * t,
			R = mix(12, 6.2, t ** 0.9),
			ring = i < smooth ? (i % 2 ? 1.05 + 0.05 * noise(i) : 0.89) : 1;
		// Coil plane runs outward and back; the drift carries the tip clear.
		const a = -R * Math.cos(q),
			drift = 7.5 * t * t + 1.5 * t;
		path.push([
			s * (15.5 + 0.72 * a + 0.69 * drift),
			16.5 - R * Math.sin(q),
			-3.5 - 0.69 * a + 0.72 * drift,
			4.2 * (1 - t) ** 0.62 * ring + 0.05
		]);
	}
	ribbon(b, umber, path, [s * 0.69, 0, 0.72], 0.84, 10, (row, a) => {
		const wear = 0.8 + (0.75 * row) / rows + 0.12 * Math.cos(a);
		return wear * (row < smooth ? (row % 2 ? 1.2 : 0.5) : 1.15);
	});
}

function glare(b: Sculpt, f: Relief) {
	for (const s of sides) {
		b.sweep(
			pitch,
			on(f, s, 0.15, [
				[2.4, 0.4, 0.1],
				[3.7, 1, 0.98],
				[4.8, 1.35, 1.1],
				[6, 1.8, 0.88],
				[7.5, 2.4, 0.06]
			]),
			7
		);
		b.sweep(
			'#a4cfde',
			on(f, s, 0.55, [
				[2.9, 0.7, 0.06],
				[3.8, 1.05, 0.62],
				[4.8, 1.35, 0.76],
				[5.8, 1.7, 0.56],
				[6.9, 2.15, 0.05]
			]),
			8
		);
		const x = s * 4.7;
		ember(b, '#1b6f9f', f.at(x, 1.35, 1.08), 0.78, 0.76, 0.3, 1);
		ember(b, '#7fe0ff', f.at(x, 1.3, 1.2), 0.6, 0.6, 0.28, 1.7);
		b.oval(pitch, f.at(x, 1.35, 1.42), 0.2, 0.36, 0.14, 0, 6);
		b.oval('#ffffff', f.at(x - 0.26, 1.66, 1.48), 0.14, 0.14, 0.1, 0, 5);
		// Hooded lid dragged down towards the nose, then two tired folds below.
		b.sweep(
			slate,
			on(f, s, 0.5, [
				[1.7, 1.5, 0.3],
				[3.2, 2.2, 0.82],
				[4.8, 2.85, 0.95],
				[6.7, 3.35, 0.78],
				[8.8, 3.1, 0.08]
			]),
			7
		);
		b.sweep(
			slateLit,
			on(f, s, 0.3, [
				[2.5, -0.1, 0.08],
				[3.8, -0.05, 0.36],
				[5.2, 0.25, 0.4],
				[6.8, 1.1, 0.06]
			]),
			6
		);
		b.sweep(
			slateDeep,
			on(f, s, 0, [
				[3, -1, 0.05],
				[4.9, -1.15, 0.24],
				[7.2, 0, 0.04]
			]),
			4
		);
		// Frown lines driven up the forehead.
		for (let i = 0; i < 2; i++)
			b.sweep(
				slateDeep,
				on(f, s, 0, [
					[0.7 + i * 1.1, 3 + i * 0.5, 0.08],
					[0.95 + i * 1.3, 4.6 + i * 0.4, 0.3],
					[0.6 + i * 1.6, 6.8, 0.05]
				]),
				4
			);
		// The snarl gathers in folds along the nose.
		for (let i = 0; i < 3; i++) {
			const y = 0.9 - i * 1.25;
			b.sweep(
				i === 1 ? slateLit : slateDeep,
				on(f, s, 0.02, [
					[0.3, y + 0.3, 0.06],
					[1.5, y, 0.24],
					[3 + i * 0.4, y - 1.2, 0.05]
				]),
				4
			);
		}
		b.sweep(
			slateDeep,
			on(f, s, 0, [
				[4, -4.2, 0.08],
				[6.1, -6, 0.34],
				[7.5, -9, 0.3],
				[7.6, -12, 0.05]
			]),
			5
		);
		b.oval(pitch, f.at(s * 1.75, -4.75, 0.05), 0.95, 0.55, 0.6, s * 0.35, 7);
		// Frosted brows, swept up like wings.
		for (let i = 0; i < 8; i++) {
			const x0 = 1.3 + i * 1.15,
				root = f.at(s * x0, 4.3 + 0.24 * x0, 0);
			lock(
				b,
				pick(mane, i + 60),
				root,
				[s * (2.4 + 0.15 * i), 3.6 + 0.6 * noise(i), -0.7 - 0.25 * i],
				[s * 0.1 * i * 0.6, 0.3, 0.9],
				0.85,
				1.3
			);
		}
	}
}

function maw(b: Sculpt, f: Relief) {
	// Tongue and gums sit deep inside the cavity.
	b.oval('#54262f', f.at(0, -10.7, 0.1), 3, 0.9, 1.3, 0, 8);
	b.sweep(
		'#4a1f2c',
		across(f, 0.1, [
			[0, -8.1, 0.6],
			[2.4, -8, 0.6],
			[4.6, -9.2, 0.1]
		]),
		6
	);
	b.sweep(
		'#3a3046',
		across(f, 0.15, [
			[0, -7.2, 0.72],
			[1.7, -6.9, 0.78],
			[3.5, -7.3, 0.8],
			[5.2, -8.8, 0.66],
			[6.4, -10.9, 0.2]
		]),
		7
	);
	b.sweep(
		'#433a50',
		across(f, 0.2, [
			[0, -12.3, 0.86],
			[2.2, -12.2, 0.84],
			[4.5, -11.9, 0.7],
			[6.4, -10.9, 0.2]
		]),
		7
	);
	const upper = f.at(0, -7.3)[2],
		lower = f.at(0, -12.2)[2];
	const tooth = (x: number, y: number, z: number, len: number, r: number, lean = 0) =>
		b.sweep(
			keratin,
			[
				[x, y, z - 0.3, r * 0.85],
				[x + lean * 0.4, y + len * 0.45, z + 0.1, r],
				[x + lean, y + len, z - 0.1, 0.06]
			],
			6
		);
	for (const s of sides) {
		for (const [x, len, r] of [
			[0.75, -1.7, 0.66],
			[2, -1.6, 0.58],
			[3.1, -3.4, 0.78]
		])
			tooth(s * x, -7.5, upper - 0.6 - x * 0.18, len, r);
		for (const [x, len, r] of [
			[0.65, 1.5, 0.55],
			[1.8, 1.7, 0.56],
			[2.9, 1.4, 0.5]
		])
			tooth(s * x, -11.9, lower - 0.6 - x * 0.15, len, r, s * 0.1);
		// Boar tusks thrust up past the lip.
		const [x, , z] = f.at(s * 4.5, -11.9);
		b.sweep(
			keratin,
			curve([
				[x, -12.3, z - 0.5, 0.95],
				[x + s * 0.6, -10, z + 1.5, 1.2],
				[x + s * 1.2, -7.6, z + 2.3, 0.88],
				[x + s * 1, -5.1, z + 2.1, 0.05]
			]),
			8
		);
		b.sweep(
			'#3a3046',
			[
				[x - s * 1.1, -11.7, z + 0.7, 0.3],
				[x + s * 0.1, -11.3, z + 1.7, 0.5],
				[x + s * 1.5, -11.3, z + 0.7, 0.25]
			],
			5
		);
	}
}

/** Head, horns, snarl, cheek ruff and the long winter beard. */
export function head(): Sculpt {
	const f = mask(),
		b = new Bust(f);
	b.oval(under, [0, 3, -5], 14, 15, 12.5, 0, 16);
	glare(b, f);
	maw(b, f);
	for (const s of sides) {
		horn(b, s);
		// Notched, pointed ears laid back beneath the horns.
		ribbon(
			b,
			slate,
			curve([
				[s * 11.5, -2.8, -1.5, 1.6],
				[s * 14.8, -1.8, -1.6, 2.9],
				[s * 18.6, 0, -2.8, 2.1],
				[s * 22.5, 2.4, -4.6, 0.06]
			]),
			[s * 0.25, 0.1, 1],
			0.34,
			7
		);
		ribbon(
			b,
			slateDeep,
			[
				[s * 12.8, -2.4, -0.6, 0.8],
				[s * 15.6, -1.5, -0.6, 1.8],
				[s * 19.6, 0.5, -2.4, 0.06]
			],
			[s * 0.25, 0.1, 1],
			0.3,
			5
		);
		// Cheek ruff frames the dark face.
		for (let layer = 0; layer < 2; layer++)
			for (let i = 0; i < 8; i++) {
				const id = 100 + layer * 20 + i + (s > 0 ? 50 : 0),
					h = noise(id);
				const [x, y, z] = f.around(s * (1.2 + 0.3 * layer + 0.1 * h), mix(9.5, -9, i / 7), 0.1);
				ribbon(
					b,
					pick(mane, id),
					curve([
						[x, y, z, 1.3],
						[x + s * 3, y - 2.2, z + 1.1 - layer * 1.4, 2.2],
						[x + s * (5 + h), y - 8.5, z + 1.6 - layer * 2, 1.8],
						[x + s * (3.4 + 3.4 * h), y - 15 - 5 * h, z + 3 - layer * 2, 0.05]
					]),
					[s * 0.7, 0.1, 0.7]
				);
			}
	}
	// Short fur climbs from a widow's peak.
	for (let row = 0; row < 2; row++)
		for (let i = 0; i < 11; i++) {
			const q = (i - 5 + 0.5 * row) * 0.23,
				id = 200 + row * 20 + i;
			const root = f.around(q, 8.6 + 1.1 * Math.abs(q) + row * 3, 0);
			lock(
				b,
				pick(mane, id),
				root,
				[root[0] * 0.3, 6.5 + 2 * noise(id), -4.5 - row],
				[Math.sin(q) * 0.7, 0.5, Math.cos(q) * 0.8],
				1.75,
				1.6
			);
		}
	// Beard: a dense core below three breaking tiers of locks.
	b.loft(
		under,
		[
			[-37, 1, 1, 0, 25, 0.75],
			[-31, 5.5, 3.2, 0, 21.8, 0.85],
			[-25, 8.6, 4.8, 0, 17.3, 0.9],
			[-19, 10.8, 6.2, 0, 11.8, 0.8],
			[-14, 11.4, 6.8, 0, 7.4, 0.65],
			[-8, 10.8, 6, 0, 3, 0.55]
		],
		14
	);
	const tiers: [number, number, number, number, number, number][] = [
		[-16.3, 7, 23, 1.15, 13, 2.35],
		[-15.2, 9.5, 17.5, 1.3, 14, 2],
		[-14, 12.5, 10, 1.42, 16, 1.5]
	];
	tiers.forEach(([y0, rise, len, spread, count, w], tier) => {
		for (let i = 0; i < count; i++) {
			const u = (2 * i) / (count - 1) - 1,
				id = 300 + tier * 40 + i,
				h = noise(id),
				wave = 1.7 * Math.sin(i * 2.3 + tier * 1.9);
			const [x, y, z] = f.around(u * spread, y0 + rise * u * u, 0.1),
				drop = len * (1 - 0.36 * u * u) * (0.82 + 0.36 * h),
				reach = 0.47 * drop * (1 - 0.35 * u * u);
			ribbon(
				b,
				pick(mane, id + 0.3),
				curve([
					[x, y, z - 0.3, w * 0.6],
					[x * 1.08 + wave * 0.5, y - drop * 0.3, z + 1 + reach * 0.32, w],
					[x * 1.02 - wave * 0.6, y - drop * 0.66, z + 1.2 + reach * 0.72, w * 0.74],
					[x * 0.8 + wave * 0.7, y - drop, z + 0.8 + reach, 0.05]
				]),
				[Math.sin(u) * 0.8, 0.2, Math.cos(u)],
				0.6
			);
		}
	});
	return b;
}

/** The great mane, in head space and at head scale. May sway about the skull. */
export function hair(): Sculpt {
	const b = new Sculpt();
	for (let layer = 0; layer < 3; layer++) {
		const count = [13, 12, 9][layer],
			len = [34, 27, 18][layer],
			top = 11 + layer * 2.2;
		for (let i = 0; i < count; i++) {
			const id = 500 + layer * 40 + i,
				h = noise(id),
				q = 1.2 + ((2 * Math.PI - 2.4) * (i + 0.3 * (h - 0.5))) / (count - 1);
			const x = Math.sin(q),
				z = Math.cos(q),
				wave = 2.4 * Math.sin(i * 2.2 + layer * 1.4),
				drop = len * (0.8 + 0.4 * h),
				o = layer * 1.3;
			ribbon(
				b,
				pick(mane, id + 0.3),
				curve([
					[(8.5 - layer) * x, top, -5 + (8 - layer) * z, 1.9],
					[(14 + o) * x, top - 3.5, -6.5 + (12.5 + o) * z, 3],
					[(17 + o) * x + wave * 0.5, top - 0.38 * drop, -8.5 + (15 + o) * z, 2.9],
					[(17.5 + o) * x - wave * 0.6, top - 0.72 * drop, -10.5 + (16.5 + o) * z, 2.2],
					[(19.5 + o) * x + wave, top - drop, -11.5 + (19 + o) * z, 0.05]
				]),
				[x, 0.2, z],
				0.48
			);
		}
	}
	// A ragged crest stands between the horns.
	for (let i = 0; i < 14; i++) {
		const h = noise(i + 620),
			x = ((i % 5) - 2) * 2 + (h - 0.5),
			z = 4 - Math.floor(i / 5) * 4.5,
			y = 14.6 - 0.12 * x * x - (z > 2 ? 1 : 0),
			up = 4.2 + 2.4 * h;
		ribbon(
			b,
			pick(mane, i + 640),
			curve([
				[x, y - 0.8, z, 1.3],
				[x * 1.15, y + up * 0.8, z - 2.4, 2],
				[x * 1.45 + h, y + up, z - 7.5, 1.5],
				[x * 1.9 - h, y + up * 0.35, z - 13 - 3 * h, 0.05]
			]),
			[x * 0.06, 0.9, 0.5]
		);
	}
	return b;
}

// Torso ----------------------------------------------------------------------

const trunk: Station[] = [
	[-10, 17, 13, 0, 0.5],
	[-3, 20.5, 14.8, 0, 0.7],
	[6, 19.5, 14.4, 0, 0.82],
	[14, 19.5, 14.2, 0.6, 0.86],
	[22, 22, 15, 1, 0.94],
	[30, 26, 17, 1.5, 0.98],
	[38, 30, 19.6, 2, 1.04],
	[46, 32, 20, 1.4, 1.06],
	[53, 29, 17.5, -1, 0.95],
	[60, 21, 14.5, -3, 0.8],
	[67, 13.5, 12.5, -3, 0.68],
	[73, 9, 10, -2, 0.6]
];

/** Sunburst belt boss: a shamseh ringed by beads. */
function shamseh(b: Sculpt, [x, y, z]: V3, r: number) {
	const place: Place = (u, v) => [
		x + u,
		y + v,
		z + 0.27 * r * Math.sqrt(Math.max(0, 1 - (u * u + v * v) / (r * r))) + 0.15
	];
	b.oval(bronze, [x, y, z], r, r, 0.27 * r, 0, 18);
	for (const [k, thick, beads] of [
		[0.88, 0.095, 24],
		[0.42, 0.06, 16]
	]) {
		const rim: Knot[] = [];
		for (let i = 0; i <= beads; i++) {
			const a = (i * 2 * Math.PI) / beads;
			rim.push(
				knot(place(Math.sin(a) * r * k, Math.cos(a) * r * k), r * thick * (i % 2 ? 1.15 : 0.7))
			);
		}
		b.sweep(k > 0.5 ? gilt : giltLit, rim, 5);
	}
	rosette(b, place, r * 0.78, 12, giltLit, turquoise);
	b.oval(turquoise, place(0, 0), r * 0.27, r * 0.27, r * 0.2, 0, 10);
}

function anatomy(b: Sculpt, t: Surface) {
	b.sweep(
		hideDeep,
		[
			knot(t(0, 50, 0), 0.2),
			knot(t(0, 42, 0.1), 0.85),
			knot(t(0, 34, 0.1), 0.6),
			knot(t(0, 24, 0.1), 0.6),
			knot(t(0, 15, 0), 0.2)
		],
		5
	);
	for (const s of sides) {
		b.oval(hide, [s * 11.6, 43.6, 12.8], 13, 8.6, 9.4, -s * 0.18, 16);
		b.sweep(
			hideDeep,
			[
				knot(t(s * 0.08, 38.5, 0.1), 0.15),
				knot(t(s * 0.4, 35.2, 0.2), 0.8),
				knot(t(s * 0.75, 35.8, 0.2), 0.8),
				knot(t(s * 1.05, 41, 0), 0.15)
			],
			5
		);
		for (let i = 0; i < 3; i++) {
			const y = 18.6 + i * 5.9;
			b.oval(i === 2 ? hideLit : hide, t(s * 0.215, y, -1.7), 5, 3.1, 3.2, s * 0.06, 9);
			// Serratus and obliques lace into the ribs.
			b.sweep(
				hide,
				[
					knot(t(s * 0.48, y - 1.5, -0.3), 0.3),
					knot(t(s * 0.74, y + 1.6, -0.4), 1.9),
					knot(t(s * 1.08, y + 6, -0.3), 0.4)
				],
				6
			);
		}
		// Latissimus flares behind the arm.
		b.oval(under, [s * 24.5, 36, -4], 7, 14, 10, s * 0.16, 12);
	}
	// Old wounds: three raked cuts over the ribs, one deep thrust.
	for (let i = 0; i < 3; i++)
		b.sweep(
			hideLit,
			[
				knot(t(0.3 + i * 0.09, 33.5 - i * 1.2, 1), 0.06),
				knot(t(0.5 + i * 0.09, 29 - i * 1.2, 0.9), 0.36),
				knot(t(0.62 + i * 0.09, 24 - i * 1.2, 0.8), 0.05)
			],
			4
		);
	b.sweep(
		'#7a5a60',
		[
			[-15, 48, 20.8, 0.08],
			[-12.6, 45, 22.2, 0.45],
			[-10.8, 41.4, 22, 0.08]
		],
		4
	);
}

const hips: Station[] = [
	[-13, 23.5, 18.5],
	[-6, 22.4, 17.2],
	[4, 20.2, 15]
];

export function torso(): Sculpt {
	const b = new Sculpt(),
		t = surface(trunk);
	body(b, hide, trunk, t, 26);
	anatomy(b, t);

	// Shoulder yoke: heavy traps, then fur combed out over the deltoids.
	for (const s of sides) {
		b.sweep(
			under,
			[
				[s * 3, 72, -5, 6],
				[s * 13, 65.5, -4, 8.4],
				[s * 23, 58, -2.5, 8.8],
				[s * 30, 51.5, -2, 5]
			],
			10
		);
		for (let i = 0; i < 5; i++)
			for (let j = 0; j < 8; j++) {
				const id = 700 + i * 20 + j + (s > 0 ? 200 : 0),
					h = noise(id),
					u = (i + 0.7 * h) / 4.6,
					q = -2 + 0.57 * (j + 0.5 * (i % 2)),
					r = 7 + 2 * Math.sin(Math.PI * u),
					len = 10.5 + 5.5 * h,
					fall = 0.12 + 0.55 * Math.abs(Math.sin(q));
				const c = Math.cos(q),
					f = Math.sin(q);
				const normal: V3 = [s * 0.57 * c, 0.82 * c, f];
				lock(
					b,
					pick(i % 2 ? pelage : mane, id + 0.3),
					[
						s * (5 + 24 * u) + normal[0] * r,
						70.5 - 17 * u + normal[1] * r,
						-4 + 2 * u + normal[2] * r
					],
					[s * 0.6 * len, -(0.42 + fall) * len, 0.16 * f * len],
					normal,
					2.9,
					3
				);
			}
		pelt(b, t, {
			from: 47,
			to: 20,
			rows: 4,
			count: 5,
			len: 13,
			w: 2.7,
			puff: 2.3,
			arc: 0.68,
			centre: s * 1.68,
			seed: 1000 + s * 100
		});
	}
	// Chest mane, tapering to a point that carries the beard's line down.
	pelt(b, t, {
		from: 65,
		to: 52,
		rows: 3,
		count: 9,
		len: 14,
		w: 2.6,
		puff: 3,
		arc: 1.05,
		tones: mane,
		seed: 1300
	});
	pelt(b, t, {
		from: 48,
		to: 41,
		rows: 2,
		count: 5,
		len: 11,
		w: 1.9,
		puff: 1.8,
		arc: 0.36,
		tones: mane,
		seed: 1400
	});
	pelt(b, t, {
		from: 32,
		to: 18,
		rows: 4,
		count: 2,
		len: 6,
		w: 0.9,
		puff: 0.8,
		arc: 0.08,
		seed: 1450
	});

	// Pleated skirt of plundered brocade.
	const cloth = surface(
		hips,
		(a, y) => 0.95 * clamp((4 - y) / 17, 0, 1) * Math.cos(9 * a + 0.8 * Math.sin(2 * a))
	);
	shell(
		b,
		wine,
		cloth,
		[
			[-12, -3, 0.28],
			[-13, 0, 0.72],
			[-9, 0, 0.92],
			[-3, 0, 1],
			[4, 0, 0.7]
		],
		45,
		true,
		(a) => 1 + 0.17 * Math.cos(9 * a + 0.8 * Math.sin(2 * a))
	);
	trim(b, gilt, cloth, -12, 1.5, 45, 0.45);
	trim(b, lapis, cloth, -9.5, 1.7, 45, 0.3);
	for (let i = 0; i < 28; i++) tassel(b, cloth((i * Math.PI) / 14, -12.8, 0.2), 3.8, i + 40);

	// Rear panel with paired gryphons, cut to a point.
	const rear: Sheet = (x, v) => [
		x * (14 + 5 * v),
		3 - (24 + 6 * (1 - Math.abs(x))) * v,
		-(16.2 + 6.4 * v) - 0.5 * v * Math.cos(x * 9)
	];
	sheet(b, wine, rear, 7, 24, -1);
	seam(b, gilt, rear, hem(0.97, 0.85), -0.6);
	seam(b, lapis, rear, hem(0.88, 0.6), -0.6);
	for (const s of sides) {
		seam(
			b,
			gilt,
			rear,
			[
				[s * 0.96, 0.05, 0.7],
				[s * 0.96, 0.5, 0.75],
				[s * 0.96, 0.97, 0.75]
			],
			-0.6
		);
		gryphon(
			b,
			(u, v) => {
				const [x, y, z] = rear((u + s * 7.4) / 16.6, 0.55 - v / 28);
				return [x, y, z - 0.8];
			},
			0.85,
			-s,
			gilt,
			giltLit
		);
	}
	for (let i = 0; i < 15; i++) {
		const [x, y, z] = rear(-0.95 + (i * 1.9) / 14, 1);
		tassel(b, [x, y, z], 4.2, i + 90, 0.85);
	}

	// Champion's belt over a rolled waistcloth.
	trim(b, wineDeep, t, 16.6, 3, 28, 1);
	trim(b, wine, t, 14.8, 3, 28, 1.7);
	trim(b, leather, t, 8.5, 10.8, 28, 1.6);
	trim(b, leatherLit, t, 12.7, 1.7, 28, 2.1);
	trim(b, leatherLit, t, 4.3, 1.7, 28, 2.1);
	for (const s of sides)
		for (let i = 0; i < 4; i++) {
			const a = s * (0.6 + 0.36 * i);
			b.oval(bronze, t(a, 8.5, 1.7), 2.2, 2.9, 1.6, 0, 6);
			b.oval(i % 2 ? turquoise : giltLit, t(a, 8.5, 2.9), 1, 1.4, 0.8, 0, 5);
			for (const y of [4.3, 12.7]) b.oval(gilt, t(a + s * 0.18, y, 2.2), 0.62, 0.62, 0.62, 0, 4);
		}
	shamseh(b, t(0, 8.5, 2), 8);
	return b;
}

/** Hunched mantle of long fur, in torso space and at torso scale. */
export function back(): Sculpt {
	const b = new Sculpt();
	const hump: Station[] = [
		[16, 18, 11, -4, 0.6],
		[30, 27, 16, -6.5, 0.8],
		[42, 32, 18, -7.5, 0.95],
		[52, 31, 17.8, -8.2],
		[60, 25, 15.5, -8.6],
		[68, 17, 12.5, -8.6],
		[76, 9, 8, -8.6, 0.8]
	];
	const s = surface(hump);
	body(b, under, hump, s, 18);
	pelt(b, s, {
		from: 77,
		to: 27,
		rows: 7,
		count: 13,
		len: 19,
		w: 3.5,
		puff: 3.4,
		arc: 1.95,
		centre: Math.PI,
		tones: [...mane, pelage[1]],
		seed: 1500
	});
	return b;
}

// Sash -----------------------------------------------------------------------

export function sash(): Sculpt {
	const b = new Sculpt();
	const main: Sheet = (x, v) => [
		x * (8.4 + 3 * v) + 0.8 * v,
		1 - (29.5 + 1.6 * x) * v,
		2.6 + 5 * v + 1.1 * v * Math.abs(x) * Math.sin(x * 8)
	];
	const tail: Sheet = (x, v) => [
		-7.5 - 1.5 * v + x * (4 + 1.8 * v),
		0 - (26.5 - 2 * x) * v,
		1 + 4 * v + 0.6 * v * Math.cos(x * 6)
	];
	const wrap: Sheet = (x, v) => [
		6 + 3.5 * v + x * (4.5 + 3.4 * v),
		1 - (17.5 + 5 * x) * v,
		1.4 + 4.2 * v + 0.6 * v * Math.cos(x * 7)
	];
	sheet(b, wineDeep, tail, 6, 16);
	sheet(b, wineDeep, wrap, 6, 16);
	sheet(b, wine, main, 8, 28);

	for (const f of [tail, wrap]) {
		seam(b, gilt, f, hem(0.96, 0.7));
		seam(b, turquoise, f, hem(0.86, 0.35));
	}
	// Brocade border: gold cord, lapis stripe, inner gold thread.
	for (const s of sides) {
		const edge = (x: number, end: number, r: number): Mark[] =>
			[0.04, 0.35, 0.68, 1].map((v): Mark => [s * x, v * end, r]);
		seam(b, gilt, main, edge(0.95, 0.97, 0.75));
		seam(b, lapis, main, edge(0.83, 0.9, 0.62), 0.5);
		seam(b, giltLit, main, edge(0.72, 0.85, 0.26));
	}
	seam(b, gilt, main, hem(0.97, 0.9));
	seam(b, lapis, main, hem(0.91, 0.7), 0.5);
	seam(
		b,
		giltLit,
		main,
		hem(0.85, 0.28).map(([x, v, r]): Mark => [x * 0.72, v, r])
	);
	const at =
		(x: number, v: number): Place =>
		(u, w) => {
			const q = main(x + u / (8.4 + 3 * v), v - w / 29.5);
			return [q[0], q[1], q[2] + 0.85];
		};
	gryphon(b, at(0, 0.56), 0.98, 1, gilt, giltLit);
	rosette(b, at(0, 0.24), 2.1, 8, giltLit, turquoise);
	for (const s of sides) boteh(b, at(s * 0.45, 0.25), 1.8, -s, gilt);
	for (const x of [-0.48, 0, 0.48]) rosette(b, at(x, 0.785), 1.1, 4, gilt, giltLit);

	for (let i = 0; i < 16; i++) tassel(b, main(-0.96 + i * 0.128, 1), 4, i, 0.85);
	for (let i = 0; i < 8; i++) {
		tassel(b, tail(-0.9 + i * 0.257, 1), 3.6, i + 20);
		tassel(b, wrap(-0.9 + i * 0.257, 1), 3.4, i + 30);
	}
	// Gathered knot tucked below the belt boss.
	b.oval(wine, [0, -1.4, 2.2], 7.8, 2.9, 2.6, 0, 12);
	for (const s of sides)
		b.sweep(
			s > 0 ? wine : wineDeep,
			[
				[s * 8, 0.8, 0.8, 1.2],
				[s * 4, -1.6, 4, 1.7],
				[-s * 1.5, -4.6, 4.6, 0.3]
			],
			6
		);
	return b;
}

// Arms -----------------------------------------------------------------------

export function upperArm(): Sculpt {
	const b = new Sculpt();
	const arm: Station[] = [
		[-40, 6, 6, 0, 0.55],
		[-35, 9, 9.2, 0, 0.75],
		[-28, 9.8, 10.4, 0, 0.9],
		[-19, 10.8, 11.4],
		[-10, 11.4, 12, 0, 0.85],
		[-1, 13, 13, 0, 1.05],
		[6, 11.4, 11.4],
		[12, 5, 5, 0, 0.9]
	];
	// Biceps, triceps and deltoid stay legible beneath the coat.
	const s = surface(
		arm,
		(a, y) =>
			2.1 * hump(y, -19, 8) * Math.max(0, Math.cos(a - 0.8)) +
			1.8 * hump(y, -16, 9) * Math.max(0, Math.cos(a + 1.5)) +
			1.4 * hump(y, 0, 7) * Math.max(0, Math.cos(a))
	);
	body(b, under, arm, s, 16);
	pelt(b, s, {
		from: 11,
		to: -28,
		rows: 6,
		count: 12,
		len: 13,
		w: 2.8,
		puff: 2.4,
		arc: 2.6,
		seed: 1700
	});
	// Overgrown shoulder locks widen the silhouette.
	pelt(b, s, {
		from: 9,
		to: 2,
		rows: 2,
		count: 6,
		len: 17,
		w: 3,
		puff: 4.4,
		arc: 2.1,
		tones: mane,
		seed: 1850
	});
	return b;
}

const cuff: Station[] = [
	[-28, 10.9, 10.7],
	[-26.6, 11.8, 11.6],
	[-17.6, 12.6, 12.4],
	[-16.2, 11.8, 11.6]
];

export function forearm(): Sculpt {
	const b = new Sculpt();
	const arm: Station[] = [
		[-39, 6.6, 6.2, 0, 0.6],
		[-33, 7.6, 7.2, 0, 0.8],
		[-26, 8.8, 8.6, 0, 0.7],
		[-17, 11, 11, 0, 0.8],
		[-8, 12, 12],
		[0, 10.6, 10.8],
		[7, 5, 5, 0, 0.8]
	];
	const s = surface(
		arm,
		(a, y) => 1.8 * hump(y, -7, 7) * Math.max(0, Math.cos(a - 0.9)) + 0.8 * hump(y, -6, 8)
	);
	body(b, under, arm, s, 14);
	pelt(b, s, {
		from: 6,
		to: -10,
		rows: 4,
		count: 12,
		len: 11,
		w: 2.6,
		puff: 2.3,
		arc: 2.6,
		seed: 1900
	});
	pelt(b, s, {
		from: -26,
		to: -29,
		rows: 2,
		count: 11,
		len: 9.5,
		w: 2.1,
		puff: 2,
		arc: Math.PI,
		seed: 2060
	});

	// The shackle he tore from the rock, cut with a binding text.
	const c = surface(cuff);
	shell(
		b,
		iron,
		c,
		[
			[-28, -2, 0.4],
			[-28, 0, 0.7],
			[-26.6, 0, 1],
			[-17.6, 0, 1.15],
			[-16.2, 0, 0.8],
			[-16.2, -2, 0.4]
		],
		20
	);
	trim(b, ironLit, c, -26.4, 2, 20, 0.7);
	trim(b, ironLit, c, -17.8, 2, 20, 0.7);
	for (let i = -3; i <= 3; i++) {
		b.oval(bronze, c(i * 0.56, -26.4, 0.8), 0.8, 0.8, 0.8, 0, 5);
		b.oval(bronze, c(i * 0.56 + 0.2, -17.8, 0.8), 0.8, 0.8, 0.8, 0, 5);
	}
	for (let i = 0; i < 9; i++) {
		const place = patch(c, -1.7 + i * 0.42, -22, 0.12);
		for (let j = 0; j < 3; j++) {
			const h = noise(i * 7 + j),
				u = (j - 1) * 1.25,
				v = 1.9 * (h - 0.4);
			const flat = (i + j) % 3 === 0;
			draw(
				b,
				ironLit,
				place,
				[[u, v + 0.8, 0.52], flat ? [u + 2, v + 0.8, 0.05] : [u, v - 1.8, 0.05]],
				3
			);
		}
	}
	// Broken chain. With the arm thrust forward, -X hangs towards the ground.
	const swag = (t: number) =>
		c(mix(0.25, -1.3, t), -22 - 4.5 * Math.sin(Math.PI * t), 1.2 + 2.6 * Math.sin(Math.PI * t));
	b.oval(ironLit, c(0.25, -21.8, 0.5), 1.5, 1.5, 1.5, 0, 6);
	b.oval(ironLit, c(-1.3, -21.8, 0.5), 1.5, 1.5, 1.5, 0, 6);
	for (let i = 0; i < 5; i++) {
		const t = (i + 0.5) / 5,
			p = swag(t - 0.06),
			q = swag(t + 0.06);
		link(b, swag(t), [q[0] - p[0], q[1] - p[1], q[2] - p[2]], i % 2 === 1);
	}
	const [x, y, z] = c(-1.3, -22, 2);
	for (let i = 0; i < 4; i++)
		link(
			b,
			[x - 2.5 * (i + 0.5), y - 2.5 * (i + 0.5) - 0.1 * i * i, z + 0.7 * i],
			[-0.7, -0.7 - 0.06 * i, 0.2],
			i % 2 === 0
		);
	return b;
}

// Hands ----------------------------------------------------------------------

/** Closed fist hanging along -Y from the wrist, knuckles down, fingers to +Z. */
export function fist(): Sculpt {
	const b = new Sculpt();
	b.loft(
		slate,
		[
			[-12.4, 7.2, 3.6, 0, -0.5, 0.9],
			[-9, 8.7, 5.2, 0, 0.1],
			[-4, 8.1, 5.4, 0, 0.2],
			[1.5, 6.7, 5.4, 0, 0, 0.8],
			[6, 6, 5.4, 0, 0, 0.65]
		],
		14
	);
	for (let i = 0; i < 4; i++) {
		const x = i * 4.05 - 6.05,
			k = i === 3 ? 0.86 : i === 1 ? 1.05 : 1;
		b.sweep(
			slate,
			curve([
				[x * 0.92, -5, -2.4, 2.1 * k],
				[x, -11.2, -1.9, 2.6 * k],
				[x * 1.02, -14, 2, 2.3 * k],
				[x, -12.8, 6, 2.2 * k],
				[x * 0.98, -8.6, 7, 1.95 * k],
				[x * 0.94, -6.6, 5.2, 1.4 * k]
			]),
			7
		);
		b.oval(slateLit, [x, -11.9, -2.7], 2 * k, 2 * k, 1.9 * k, 0, 7);
		// Split, leathery folds over the middle joint.
		for (let j = 0; j < 2; j++)
			b.sweep(
				slateDeep,
				[
					[x - 1.7 * k, -14.4 + j * 0.9, 4 + j * 1.6, 0.06],
					[x, -15.6 + j * 1.1, 4.4 + j * 1.8, 0.26],
					[x + 1.7 * k, -14.4 + j * 0.9, 4 + j * 1.6, 0.06]
				],
				4
			);
		// Tendons run up the back of the hand.
		b.sweep(
			slateLit,
			[
				[x * 0.4, 1.5, -4.9, 0.2],
				[x * 0.68, -4, -5.1, 0.7],
				[x * 0.95, -9.5, -4.1, 0.3]
			],
			5
		);
		// Talons bite back into the palm.
		ribbon(
			b,
			keratin,
			[
				[x * 0.97, -7.6, 7.6, 1.15 * k],
				[x * 0.95, -5, 8, 1.05 * k],
				[x * 0.9, -2.2, 6.4, 0.05]
			],
			[0, 0.1, 1],
			0.7,
			6
		);
	}
	b.oval(slate, [-5.6, -4, 3.8], 4.1, 5.8, 4, -0.45, 10);
	b.sweep(
		slate,
		curve([
			[-6, 0, 2, 3.2],
			[-8.4, -5, 5, 3.1],
			[-7.2, -8.8, 8, 2.55],
			[-3.4, -10.6, 9.6, 2.3],
			[-0.4, -10.8, 9.4, 1.5]
		]),
		8
	);
	b.oval(slateLit, [-7.6, -8.8, 9.4], 1.9, 1.9, 1.5, 0, 7);
	ribbon(
		b,
		keratin,
		[
			[-1.2, -10.7, 10.7, 1.4],
			[1.6, -11, 11.2, 1.25],
			[4.8, -11.6, 10, 0.05]
		],
		[0, 0.1, 1],
		0.6,
		6
	);
	for (let i = 0; i < 10; i++) {
		const a = (i * Math.PI) / 5,
			x = Math.sin(a),
			z = Math.cos(a);
		lock(
			b,
			pick(pelage, i + 2200),
			[6.2 * x, 5.5, 5.6 * z],
			[1.5 * x, -7.5 - 3 * noise(i + 2210), 1.4 * z],
			[x, 0, z],
			2,
			1.2
		);
	}
	return b;
}

/** Open claw rising along +Y from the wrist, hooked towards +Z. */
export function palm(): Sculpt {
	const b = new Sculpt();
	b.loft(
		slate,
		[
			[-6, 6, 5.2, 0, 0, 0.6],
			[-2, 6.2, 5, 0, 0, 0.8],
			[3, 7.4, 4.6],
			[8, 8.5, 3.9],
			[12, 8, 3.1],
			[14.2, 6, 1.5]
		],
		14
	);
	b.oval(pad, [-4.2, 3.6, 3], 3.6, 5, 2.7, 0.35, 9);
	b.oval(pad, [4.8, 3.8, 2.5], 3.1, 5.2, 2.6, -0.12, 9);
	b.oval(pad, [0.6, 10.6, 2.2], 7, 2.5, 2.1, 0, 10);
	for (const crease of [
		[
			[-5.6, 8.4, 3.9, 0.08],
			[-1.6, 7.7, 4.3, 0.38],
			[1.2, 3.2, 4.9, 0.32],
			[1.2, -1, 5, 0.06]
		],
		[
			[-3, 9, 4.1, 0.08],
			[1.8, 7.4, 4.3, 0.36],
			[7, 7.4, 3.2, 0.06]
		]
	] as Knot[][])
		b.sweep(slateDeep, crease, 4);
	for (let i = 0; i < 4; i++) {
		const x = i * 3.95 - 5.9,
			drop = [1, 0, 0.5, 2.8][i],
			k = i === 3 ? 0.85 : 1,
			tip = 21.4 - drop;
		b.sweep(
			slate,
			curve([
				[x * 0.95, 8, -0.4, 2.3 * k],
				[x * 1.12, 13.5, 0, 2.45 * k],
				[x * 1.3, 17.2 - drop * 0.5, 1.7, 1.95 * k],
				[x * 1.42, 20 - drop * 0.8, 4.3, 2 * k],
				[x * 1.48, tip, 7.6, 1.35 * k]
			]),
			7
		);
		b.oval(slateLit, [x * 1.1, 13.3, -1.1], 1.9 * k, 2, 1.7, 0, 7);
		b.oval(slateLit, [x * 1.4, 20.4 - drop * 0.8, 3.5], 1.6 * k, 1.5, 1.6, 0, 6);
		b.sweep(
			slateDeep,
			[
				[x * 1.24 - 1.8 * k, 15.6 - drop * 0.4, 2, 0.06],
				[x * 1.24, 15.4 - drop * 0.4, 3.1, 0.3],
				[x * 1.24 + 1.8 * k, 15.6 - drop * 0.4, 2, 0.06]
			],
			4
		);
		ribbon(
			b,
			keratin,
			[
				[x * 1.48, tip - 0.1, 6.9, 1.35 * k],
				[x * 1.51, tip + 0.9, 9.4, 1.2 * k],
				[x * 1.53, tip + 0.6, 11.4, 0.75 * k],
				[x * 1.53, tip - 0.6, 13.2, 0.05]
			],
			[0, 1, 0.2],
			0.75,
			6
		);
	}
	b.sweep(
		slate,
		curve([
			[-3.5, 0.6, 0.8, 3.5],
			[-8.2, 4.6, 2, 3.1],
			[-10.8, 8.4, 3.8, 2.35],
			[-12.4, 11.4, 6.2, 2.15],
			[-12.8, 12.8, 8.6, 1.4]
		]),
		8
	);
	ribbon(
		b,
		keratin,
		[
			[-12.8, 12.7, 8, 1.4],
			[-12.6, 13.8, 10.4, 1.2],
			[-11.6, 13.4, 13.4, 0.05]
		],
		[-0.3, 1, 0.2],
		0.75,
		6
	);
	for (let i = 0; i < 10; i++) {
		const a = (i * Math.PI) / 5,
			x = Math.sin(a),
			z = Math.cos(a);
		lock(
			b,
			pick(pelage, i + 2240),
			[6.1 * x, -5.5, 5.2 * z],
			[1.6 * x, 6 + 3 * noise(i + 2250), 1.2 * z],
			[x, 0, z],
			2,
			1.2
		);
	}
	return b;
}

// Legs -----------------------------------------------------------------------

export function thigh(): Sculpt {
	const b = new Sculpt();
	const leg: Station[] = [
		[-51, 7, 7.4, 0, 0.5],
		[-44, 11, 11.6, 0, 0.75],
		[-36, 12.4, 13, 0, 0.9],
		[-26, 13.6, 14, 0, 0.6],
		[-12, 14.4, 14.6, 0, 0.6],
		[4, 11, 11, 0, 0.6]
	];
	const s = surface(leg);
	body(b, under, leg, s, 14);
	pelt(b, s, {
		from: -31,
		to: -41,
		rows: 3,
		count: 12,
		len: 11,
		w: 2.7,
		puff: 2.3,
		arc: 2.7,
		seed: 2300
	});

	// Scarred leather breeches with a torn hem and riveted straps.
	const breech = surface([
		[-35, 13.8, 14.2],
		[-32, 14.9, 15.3],
		[-22, 15.7, 16.1],
		[-8, 15.8, 16],
		[4, 12.6, 12.6]
	]);
	const cut: Row[] = [
		[-33.5, -1.4, 0.35],
		[-34.5, 0, 0.75],
		[-28, 0, 1],
		[-18, 0, 0.85],
		[3, 0, 0.7]
	];
	b.strip(leather, cut.length, 28, (row, a, p) => {
		const [y, lift, shade] = cut[row];
		const torn = row < 2 ? 2.6 * Math.abs(Math.sin(3.5 * a)) * (0.5 + 0.5 * Math.cos(2 * a)) : 0;
		p.set(...breech(a, y + torn, lift));
		return shade * (1 + 0.12 * Math.sin(5 * a + row));
	});
	trim(b, leatherLit, breech, -28.6, 3.6, 20, 0.9);
	trim(b, bronze, breech, -30.6, 0.8, 20, 1.2);
	for (let i = -3; i <= 3; i++) b.oval(gilt, breech(i * 0.5, -28.4, 1), 0.8, 0.8, 0.7, 0, 5);

	// Brocade skirt: deep pleats, gold galloon, rosettes and boteh.
	const wave = (a: number) => Math.cos(6 * a + 0.9 * Math.sin(2 * a));
	const cloth = surface(
		[
			[-22, 20, 20.4],
			[-14, 18.6, 18.9],
			[-4, 17, 17.1],
			[5, 12.6, 12.6]
		],
		(a, y) => 1.35 * clamp((5 - y) / 27, 0, 1) * wave(a)
	);
	shell(
		b,
		wine,
		cloth,
		[
			[-21, -3, 0.25],
			[-22, 0, 0.72],
			[-16, 0, 0.92],
			[-9, 0, 1],
			[-2, 0, 1.02],
			[5, 0, 0.7]
		],
		36,
		true,
		(a) => 1 + 0.2 * wave(a)
	);
	trim(b, gilt, cloth, -21, 1.7, 36, 0.45);
	trim(b, lapis, cloth, -18, 2.4, 36, 0.28);
	for (let i = -2; i <= 2; i++) {
		const place = patch(cloth, i * 0.52, -10.4, 0.35);
		if (i % 2) boteh(b, place, 2.7, i, gilt);
		else rosette(b, place, 2.6, 8, i ? gilt : giltLit, turquoise);
	}
	for (let i = -5; i <= 5; i++) {
		const place = patch(cloth, i * 0.3, -18, 0.5);
		draw(b, giltLit, place, [
			[-1.4, 0, 0.05],
			[0, 0, 0.5],
			[1.4, 0, 0.05]
		]);
	}
	for (let i = 0; i < 24; i++) tassel(b, cloth(-2.5 + (i * 5) / 23, -21.8, 0.2), 4.4, i + 140, 0.9);
	return b;
}

export function shin(): Sculpt {
	const b = new Sculpt();
	const leg: Station[] = [
		[-50, 7.6, 8.4, 0, 0.55],
		[-44, 8.2, 9.2, 0, 0.75],
		[-36, 9.2, 10.2, 0, 0.9],
		[-26, 11, 12, 0, 1],
		[-16, 11.8, 12.6, 0, 0.95],
		[-6, 11, 11.6],
		[3, 9.6, 10, 0, 0.85],
		[8, 4, 4, 0, 0.7]
	];
	const s = surface(
		leg,
		(a, y) =>
			1.5 * hump(y, -16, 8) * Math.abs(Math.sin(a)) + hump(y, -1, 4) * Math.max(0, Math.cos(a))
	);
	body(b, under, leg, s, 14);
	pelt(b, s, {
		from: 5,
		to: -38,
		rows: 6,
		count: 12,
		len: 12.5,
		w: 2.6,
		puff: 2.2,
		arc: 2.7,
		seed: 2500
	});
	// Feathering trails from the calf and spills over the ankle.
	for (const side of sides)
		pelt(b, s, {
			from: -24,
			to: -35,
			rows: 2,
			count: 3,
			len: 15,
			w: 2.6,
			puff: 4.4,
			arc: 0.5,
			centre: side * 1.6,
			tones: mane,
			seed: 2760 + side * 10
		});
	return b;
}

/** Bare, taloned foot. The sole rests flat at y = -9. */
export function foot(): Sculpt {
	const b = new Sculpt();
	b.loft(
		slate,
		[
			[-9, 9.2, 13.6, 0, 5, 0.45],
			[-7.6, 10.3, 14.8, 0, 5, 0.75],
			[-5, 10.2, 14.2, 0, 4.6, 0.95],
			[-2, 9.2, 11.8, 0, 3.2],
			[2, 8, 9.2, 0, 1.2],
			[7, 7.5, 8.2, 0, 0, 0.8],
			[11, 7, 7.6, 0, 0, 0.65]
		],
		18
	);
	b.oval(slate, [0, -4.4, -6.6], 7.4, 4.5, 5.6, 0, 10);
	for (let i = 0; i < 4; i++) {
		const x = i * 4.75 - 7.1,
			// The two middle toes reach furthest.
			z = i === 0 || i === 3 ? -1.8 : 0,
			k = i === 0 ? 1.08 : i === 3 ? 0.9 : 1;
		b.sweep(
			slate,
			curve([
				[x * 0.66, -1.6, 7 + z, 2.4 * k],
				[x * 0.92, -3, 13.6 + z, 3.1 * k],
				[x * 1.06, -4.6, 18.6 + z, 2.9 * k],
				[x * 1.12, -6.5, 22.4 + z, 2 * k]
			]),
			8
		);
		b.oval(slateLit, [x * 0.96, -1.6, 14.6 + z], 2.2 * k, 1.7, 2.3, 0, 7);
		for (let j = 0; j < 2; j++)
			b.sweep(
				slateDeep,
				[
					[x * 1.03 - 2.4 * k, -4, 17 + z + j * 1.8, 0.06],
					[x * 1.05, -1.6 - j * 0.8, 17.4 + z + j * 1.8, 0.3],
					[x * 1.07 + 2.4 * k, -4, 17 + z + j * 1.8, 0.06]
				],
				4
			);
		ribbon(
			b,
			keratin,
			[
				[x * 1.11, -5.6, 21.8 + z, 1.6 * k],
				[x * 1.14, -5.2, 24.4 + z, 1.5 * k],
				[x * 1.17, -6.4, 27 + z, 0.95 * k],
				[x * 1.18, -8.6, 28.8 + z, 0.05]
			],
			[0, 1, 0.25],
			0.8,
			6
		);
		// Extensor tendons fan over the instep.
		b.sweep(
			slateLit,
			[
				[x * 0.3, 5, 7.4, 0.2],
				[x * 0.5, 1.2, 10.6, 0.75],
				[x * 0.76, -0.6, 13.4 + z, 0.3]
			],
			5
		);
	}
	for (const s of sides) b.oval(slateLit, [s * 7.4, 2.4, -0.6], 2, 2.5, 2.6, 0, 7);
	for (let i = 0; i < 14; i++) {
		const a = (i * Math.PI) / 7,
			x = Math.sin(a),
			z = Math.cos(a),
			h = noise(i + 2900);
		lock(
			b,
			pick(pelage, i + 2920),
			[7.2 * x, 9.6, 7.8 * z],
			[2.6 * x, -7.5 - 3.5 * h, 3 * z],
			[x, 0.1, z],
			2.4,
			1.6
		);
	}
	return b;
}
