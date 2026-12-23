import { Vector3 } from 'three';
import { Bust, Relief, across, curve, on } from './heads';
import { Sculpt, highlights, alloys, sides, type V3 } from './sculpt';

/* Div-e Sepid, the White Demon of Mazandaran.
 * Slate hide, winter pelt, crowned ram horns, broken shackles and looted court silks.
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

// Fur tones sit close together, so the coat reads as one soft mass, not scales.
const pelage = ['#ded6c8', '#d6cec1', '#e6dfd2', '#cfc7bb', '#e1d8c7'],
	mane = ['#ece6da', '#e4ddcf', '#dcd5c9', '#efe7d6'],
	under = '#bbb1a4',
	slate = '#484b66',
	slateDeep = '#181829',
	slateLit = '#747994',
	pad = '#585266',
	hide = '#b1a7a3',
	hideDeep = '#6a626a',
	keratin = '#d6c6a0',
	umber = '#4b3b31',
	wine = '#671829',
	wineDeep = '#3b0c19',
	gilt = alloys.gilt,
	giltLit = alloys.giltLit,
	lapis = '#27436c',
	turquoise = '#2c8a90',
	bronze = '#80542a',
	leather = '#38241b',
	leatherLit = '#664430',
	iron = alloys.shackle,
	ironLit = alloys.shackleLit,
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

// Fur ------------------------------------------------------------------------

/** Stations along a lock, and its fullness there: heavy at the root, a wisp at the tip. */
const sheaf = [0, 0.24, 0.5, 0.76, 1];
const fullness = [0.72, 1, 0.82, 0.5, 0.03];

/** Gentle root-to-tip light, without the dark notches that make fur look scaly. */
const silk = (rows: number) => (row: number, a: number) =>
	0.68 + (0.44 * row) / (rows - 1) + 0.12 * Math.cos(a);

/** A long flowing lock through a few control points. */
function tress(b: Sculpt, color: string, knots: Knot[], facing: V3, flat = 0.52, n = 4, steps = 2) {
	const path = curve(knots, steps);
	ribbon(b, color, path, facing, flat, n, silk(path.length));
	// Fine split fibres break up the large angular locks along the silhouette.
	// Taper away before the tip, with a little lift on the windward side.
	const [x, y, z] = knots[0];
	const turn = noise(x * 81 + y * 6.21 + z * 3.1);
	if (turn < 0.35) return;
	const fringe = path.map(([x, y, z, r], i): Knot => {
		const t = i / (path.length - 1);
		const spread = r * 0.53 * Math.sin(Math.PI * t) + t * t * 0.32;
		return [
			x + facing[0] * spread + Math.sin(t * 6 + turn * 7) * r * 0.31,
			y + facing[1] * spread + 0.37 * t,
			z + facing[2] * spread,
			Math.max(0.015, r * 0.116)
		];
	});
	ribbon(b, mane[0], fringe, facing, 0.78, 3, silk(path.length));
}

/** One wavy lock of fur from a root along a flow vector, arching off the surface. */
function lock(b: Sculpt, color: string, root: V3, flow: V3, normal: V3, w: number, puff: number) {
	const seed = noise(root[0] * 3.7 + root[1] * 1.9 + root[2] * 5.3),
		side = new Vector3(...flow).cross(new Vector3(...normal)).normalize(),
		reach = Math.hypot(...flow);
	ribbon(
		b,
		color,
		sheaf.map((t, j): Knot => {
			const out = -0.25 * w * (1 - t) + puff * t * (1.6 - 0.7 * t),
				sway = reach * t * (0.17 * Math.sin(t * 5 + seed * 6.3) + 0.3 * (seed - 0.5) * t);
			return [
				root[0] + flow[0] * t + normal[0] * out + side.x * sway,
				root[1] + flow[1] * t + normal[1] * out + side.y * sway,
				root[2] + flow[2] * t + normal[2] * out + side.z * sway,
				w * fullness[j]
			];
		}),
		normal,
		0.55,
		3,
		silk(sheaf.length)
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
	/** No tip hangs below this, which keeps fur out of shackles and armlets. */
	floor?: number;
}
/** A shaggy coat. Neighbouring locks share a swirl so they mat into hanks, while
 * their lengths and tips stay ragged. */
function pelt(b: Sculpt, s: Surface, comb: Comb) {
	const { from, to, rows, count, len, w, puff, arc, centre = 0, tones = pelage } = comb;
	const { seed = 0, floor = -1000 } = comb;
	const gap = rows > 1 ? (to - from) / (rows - 1) : 0;
	for (let row = 0; row < rows; row++)
		for (let i = 0; i < count; i++) {
			const id = seed + row * 37 + i,
				h = noise(id),
				g = noise(id + 0.5),
				k = noise(id + 0.75);
			const a = centre - arc + (2 * arc * (i - 0.1 + 0.5 * (row % 2) + 0.75 * h)) / count,
				y = from + gap * row + (g - 0.5) * 0.9 * Math.abs(gap),
				// Mostly medium locks, with a few long guard hairs.
				drop = Math.min(len * (0.72 + 0.8 * k * k + 0.22 * h), Math.max(3, y - floor)),
				girth = Math.max(7, s(Math.PI / 2, y)[0]),
				swirl = 0.55 * Math.sin(a * 2.3 + y * 0.12 + seed) + 0.5 * (g - 0.5),
				flick = k > 0.66 ? 0.9 * puff : 0,
				r = w * (0.8 + 0.45 * g);
			ribbon(
				b,
				pick(tones, id + 0.25),
				sheaf.map((t, j) => {
					const sway = (drop / girth) * t * (0.62 * swirl * t + 0.13 * Math.sin(t * 5.5 + h * 6));
					return knot(
						s(
							a + sway,
							y - drop * t,
							-0.25 * w * (1 - t) + puff * t * (1.5 - 0.75 * t) + flick * t ** 3
						),
						r * fullness[j]
					);
				}),
				[Math.sin(a), 0.15, Math.cos(a)],
				0.55,
				3,
				silk(sheaf.length)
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

/** Moulded ring round anything rod-like: horn bands, finger rings, beard clasps. */
function ferrule(b: Sculpt, color: string, at: V3, along: V3, r: number, h: number, n = 10) {
	const d = new Vector3(...along).normalize(),
		u = new Vector3(Math.abs(d.z) > 0.9 ? 1 : 0, 0, Math.abs(d.z) > 0.9 ? 0 : 1)
			.cross(d)
			.normalize(),
		v = new Vector3().crossVectors(d, u);
	const rings = [
		[-h / 2, r - 0.25, 0.6],
		[-h * 0.28, r + 0.38, 0.95],
		[h * 0.28, r + 0.38, 1.3],
		[h / 2, r - 0.25, 0.85]
	];
	b.strip(
		color,
		rings.length,
		n,
		(row, a, p) => {
			const [y, radius, shade] = rings[row];
			p.set(...at)
				.addScaledVector(d, y)
				.addScaledVector(u, radius * Math.cos(a))
				.addScaledVector(v, radius * Math.sin(a));
			return shade;
		},
		false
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
		const c = 2.6 * Math.cos((i * 2 * Math.PI) / 7),
			q = 1.55 * Math.sin((i * 2 * Math.PI) / 7);
		path.push([x + e.x * c + f.x * q, y + e.y * c + f.y * q, z + e.z * c + f.z * q, 0.66]);
	}
	b.sweep(edge ? iron : ironLit, path, 5);
}

// Head -----------------------------------------------------------------------

/** A ridge (positive) or furrow (negative) carved along |x|, y points:
 * soft cross-section, push in centimetres, then the path. */
type Carving = [number, number, ...[number, number][]];

const carvings: Carving[] = [
	// Knotted brow muscle, low at the nose and flaring to the temples.
	[1.15, 1.7, [1.3, 3.3], [3.2, 4.1], [6, 5], [8.8, 5.6]],
	// Frown knots and the fold where the lid tucks beneath the brow.
	[0.42, -0.75, [0.75, 2.8], [1, 4.2], [1.7, 5.8]],
	[0.5, -0.45, [2.6, 2.5], [4.6, 3.3], [7.4, 3.8]],
	[0.35, -0.3, [0, 7], [3.2, 6.7], [6.6, 7.9]],
	// Weathered pouch under the eye, and crow's feet.
	[0.5, 0.45, [2.8, -0.1], [4.8, -0.45], [7.2, 0.45]],
	[0.4, -0.45, [2.7, -0.9], [5, -1.45], [7.8, -0.2]],
	[0.33, -0.35, [7.9, 2.1], [9.3, 1.9], [10.8, 2.5]],
	[0.33, -0.35, [7.9, 1.3], [9.2, 0.3], [10.3, -0.3]],
	// Zygomatic arch sweeping from the ear down into the muzzle.
	[1.64, 1.17, [11, 0.6], [8.6, -1.6], [6.4, -2.9]],
	[1.25, -0.8, [10.4, -3.8], [8.2, -5.6], [7.6, -8.4]],
	[0.9, 0.55, [10.4, -6], [9.2, -9], [7.2, -12]],
	// The snarl: bunched bridge, flared wing and deep fold to the mouth.
	[0.54, -0.37, [0, 0.55], [1.3, 0.3], [2.7, -1]],
	[0.54, -0.33, [0, -1], [1.1, -1.15], [2.4, -2.3]],
	[0.55, 0.65, [1.4, -0.7], [3.1, -1.9], [3.9, -3]],
	[0.58, -0.71, [2.6, -2.8], [3.9, -3.6], [3.6, -4.9]],
	[0.82, -0.76, [3.8, -3.2], [5.3, -5.4], [6.4, -8.3], [6.6, -11]],
	[0.8, 0.6, [3.4, -2.6], [5.6, -4], [7.1, -7], [7.5, -10]]
];

const folds = carvings.map(([width, push, ...path]) => {
	const ys = path.map((point) => point[1]);
	return { width, push, path, low: Math.min(...ys) - 3 * width, high: Math.max(...ys) + 3 * width };
});

function carve(x: number, y: number) {
	let sum = 0;
	for (const { width, push, path, low, high } of folds) {
		if (y < low || y > high) continue;
		let near = Infinity;
		for (let i = 1; i < path.length; i++) {
			const [ax, ay] = path[i - 1],
				dx = path[i][0] - ax,
				dy = path[i][1] - ay,
				t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy), 0, 1);
			near = Math.min(near, (x - ax - dx * t) ** 2 + (y - ay - dy * t) ** 2);
		}
		sum += push * Math.exp(-near / (width * width));
	}
	return sum;
}

/** The demon's face: rounded profile, fine rows over the features and carved folds. */
class Visor extends Relief {
	override section(y: number): Knot {
		const lo = super.section(y - 1.2),
			mid = super.section(y),
			hi = super.section(y + 1.2);
		return mid.map((v, i) => 0.25 * lo[i] + 0.5 * v + 0.25 * hi[i]) as Knot;
	}
	override height(row: number) {
		if (row <= 6) return mix(-18, -11.5, row / 6);
		if (row <= 49) return mix(-11.5, 8, (row - 6) / 43);
		return mix(8, 17, (row - 49) / 8);
	}
	protected override bearing(i: number) {
		const a = (2 * Math.PI * i) / this.n;
		return a - 0.52 * Math.sin(a);
	}
	protected override press(x: number, y: number, front: number): [number, number] {
		const [side, out] = super.press(x, y, front);
		return [side, front > 0 ? out + clamp(front * 2.5, 0, 1) * carve(Math.abs(x), y) : out];
	}
	override vertex(...[row, i, p, color]: Parameters<Relief['vertex']>) {
		super.vertex(row, i, p, color);
		if (p.z < 0) return;
		const f = clamp(Math.cos(this.bearing(i)) * 2.5, 0, 1),
			x = Math.abs(p.x);
		// Hollows gather shade, crests catch frost, and old hide is mottled.
		const mottle = 0.035 * Math.sin(x * 2.3 + p.y * 1.1) * Math.sin(x * 0.9 - p.y * 2.7);
		color.multiplyScalar(1 + f * (clamp(carve(x, p.y) * 0.11, -0.18, 0.13) + mottle));
	}
}

function mask() {
	return new Visor(
		slate,
		[
			[-18, 4.4, 4.4, 7.6, 0.5],
			[-16, 7.4, 6.8, 6.6, 0.75],
			[-13, 9.6, 9.4, 5, 0.95],
			[-9, 10.8, 11.4, 3.1],
			[-4, 11.5, 12.5, 1.5],
			[0, 11.9, 13, 0.4],
			[4, 12.2, 13, 0],
			[8, 11.8, 12.4, -0.8],
			[12, 10, 10.6, -2],
			[15, 6.6, 7.4, -3],
			[17, 1, 1.2, -3.5]
		],
		[
			// Heavy brow lifting to the temples, knotted glabella, deep sockets.
			[4.6, 4.7, 3.4, 1.5, 1.5],
			[8.6, 6, 3, 1.5, 1.2],
			[0, 3.6, 1.7, 1.6, 1.8],
			[4.9, 1.6, 2.7, 1.5, -2.2],
			[11.2, 6.5, 2.4, 3, -0.9, -0.6],
			// Broad cheek mass; the arch and hollow are carved across it.
			[8.2, -2, 3, 2.4, 1.1, 0.5],
			[9, -6.8, 2.6, 3, -0.7, -0.5],
			// Broad leonine nose over a full muzzle with heavy whisker pads.
			[0, -7.2, 5.2, 3.6, 2.1],
			[2.9, -6.3, 1.9, 1.5, 1.1],
			[0, 0.2, 1.6, 3.2, 2.1],
			[0, -3.4, 1.88, 1.45, 2.83],
			[2.55, -4, 1.3, 1.1, 2.2],
			[1.55, -5.15, 0.7, 0.5, -1.2],
			[0, -6.4, 0.45, 1.3, -0.45],
			// Grim parted mouth over a strong chin.
			[0, -9.6, 4.2, 1.1, -2.8],
			[0, -11.6, 4.4, 1, 1.5],
			[0, -15, 3.6, 1.8, 2.2],
			[8.8, -12, 2.4, 2.4, 0.5, 1]
		],
		[
			[4.9, 1.7, 2.9, 1.6, slateDeep, 0.72],
			[8.8, -6.6, 2.6, 2.8, slateDeep, 0.35],
			[11.2, 6, 2, 4, slateDeep, 0.5],
			[1.72, -4.98, 0.84, 0.62, pitch, 0.98],
			[0, -6.5, 3.4, 0.8, slateDeep, 0.3],
			[0, -9.6, 4.4, 1, '#1a0810', 1],
			// Duskier, warmer muzzle and nose leather.
			[0, -3.6, 2.8, 1.5, '#382c44', 0.55],
			[3.4, -6.6, 2.8, 2, '#56425a', 0.4],
			// Cold light spilling from the eyes onto the orbit.
			[4.8, 0.3, 2.4, 0.8, '#55789c', 0.34],
			// Frost-bitten highlights.
			[8.4, -1.2, 2.4, 1.1, slateLit, 0.6],
			[4.6, 4.8, 3.4, 0.9, slateLit, 0.5],
			[0, 0, 0.8, 2.8, slateLit, 0.55],
			[0, -2.9, 1.1, 0.7, slateLit, 0.6],
			[2.6, -3.8, 0.7, 0.6, slateLit, 0.35],
			[0, 7.5, 4, 1.6, slateLit, 0.35],
			[0, -14.6, 2.4, 1.1, slateLit, 0.45]
		],
		58,
		68,
		0.9
	);
}

/** Great ram horn rising from the crown, curling out, down and forward again,
 * ridged ring upon ring and bound with gold. */
function horn(b: Sculpt, s: number) {
	const path = curve(
		(
			[
				[4.6, 12, 4.4, 4.8],
				[10.5, 22, 2.5, 4.9],
				[20.5, 27.5, -2.5, 4.4],
				[29, 22.5, -6.5, 3.8],
				[30.5, 11.5, -6, 3.1],
				[26, 3.5, -0.5, 2.4],
				[21, 3.5, 6.5, 1.7],
				[21.5, 8.5, 11.5, 1],
				[26.5, 11.5, 13, 0.05]
			] as Knot[]
		).map(([x, y, z, r]): Knot => [s * x, y, z, r]),
		5
	);
	const smooth = path.length - 7;
	ribbon(
		b,
		umber,
		path.map(([x, y, z, r], i): Knot => [x, y, z, r * (i < smooth ? (i % 2 ? 1.035 : 0.95) : 1)]),
		[s * 0.55, 0, 0.83],
		0.88,
		10,
		(row, a) => {
			const wear = 0.74 + (0.72 * row) / path.length + 0.14 * Math.cos(a);
			return wear * (row < smooth ? (row % 2 ? 1.22 : 0.66) : 1.12);
		}
	);
	// Gold bands, each set with a turquoise, and a slender gold point.
	for (const [i, h] of [
		[7, 2.6],
		[25, 1.9],
		[34, 1.3]
	]) {
		const [x, y, z, r] = path[i],
			from = path[i - 1],
			to = path[i + 1];
		const along: V3 = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
		ferrule(b, gilt, [x, y, z], along, r * 1.04, h, 12);
		if (i < 30) b.oval(turquoise, [x + s * r * 0.45, y, z + r * 0.95], 1, 1, 0.7, 0, 6);
	}
}

/** Almond opening of a demon eye: t runs from the inner (-1) to the outer corner,
 * `open` from the lower lid (-1) to the upper (1). */
function slit(t: number, open: number): [number, number] {
	const bow = Math.max(0, 1 - t * t) ** 0.8;
	return [
		4.95 + 2.55 * t,
		1.65 + 0.68 * t + open * bow * (open > 0 ? 0.95 + 0.24 * t : 0.9 - 0.1 * t)
	];
}

function glare(b: Sculpt, f: Relief) {
	const heart = f.at(4.95, 1.65)[2];
	for (const s of sides) {
		/** A convex eyeball front, never sinking behind the socket around it. */
		const seat = (x: number, y: number, lift = 0): V3 => {
			const globe = heart + 1 - ((x - 4.95) / 3.4) ** 2 - 0.7 * ((y - 1.65) / 2.2) ** 2;
			return [s * x, y, Math.max(f.at(x, y)[2] + 0.15, globe) + lift];
		};
		// Glacial eyeball filling the almond, brightest at heart.
		b.strip(
			highlights.ice,
			4,
			20,
			(row, a, p) => {
				const k = 1 - row / 3,
					// Run the mirrored eye the other way round, to keep it facing out.
					angle = s > 0 ? a : Math.PI - a,
					[x, y] = slit(Math.cos(angle), Math.sign(Math.sin(angle)));
				p.set(...seat(mix(4.95, x, k), mix(1.65, y, k)));
				return [0.5, 0.82, 1.12, 1.3][row];
			},
			false
		);
		// The iris falls away into a dark limbal ring.
		b.strip(
			highlights.frost,
			5,
			16,
			(j, a, p) => {
				const r = [1, 0.88, 0.68, 0.33, 0][j];
				p.set(
					...seat(
						4.74 + s * r * 0.92 * Math.cos(a),
						1.65 + r * 0.82 * Math.sin(a),
						0.09 + 0.21 * (1 - r * r)
					)
				);
				return [0.06, 0.35, 1.15, 1.4, 0.62][j] * (1 - 0.28 * Math.sin(a));
			},
			false
		);
		b.oval(pitch, seat(4.72, 1.66, 0.34), 0.19, 0.69, 0.14, -s * 0.12, 6);
		const [gx, gy, gz] = seat(4.75, 1.66, 0.44);
		b.oval(highlights.glint, [gx - 0.4, gy + 0.36, gz], 0.16, 0.16, 0.1, 0, 5);
		// Fleshy lids hug the eyeball; the upper one hoods it in a scowl.
		for (const [open, lift, r] of [
			[1, 0.52, 0.66],
			[-1, 0.32, 0.45]
		]) {
			const margin = [-1.08, -0.72, -0.36, 0, 0.36, 0.72, 1.08].map((t): Knot => {
				const [x, y] = slit(t, open),
					taper = 1 - 0.78 * Math.abs(t / 1.08) ** 3;
				return knot(seat(x, y + open * r * 0.5 * taper, lift * taper - 0.12), r * taper);
			});
			b.sweep(slate, curve(margin), 7);
			// Dark wet rim, tucked under the lid.
			b.sweep(
				pitch,
				[-1, -0.66, -0.33, 0, 0.33, 0.66, 1].map((t): Knot => {
					const [x, y] = slit(t, open);
					const taper = 1 - 0.86 * t * t;
					return knot(seat(x, y, lift * taper + 0.05), taper * (open > 0 ? 0.18 : 0.14));
				}),
				4
			);
		}
		// Frosted brows bristle along the ridge and stream back into the mane.
		for (let i = 0; i < 6; i++) {
			const x0 = 1.7 + i * 1.3,
				h = noise(i + 60),
				y0 = 3.47 + 0.35 * x0,
				[x, y, z] = f.at(s * x0, y0, 0.51),
				[mx, my, mz] = f.at(s * (x0 + 1.5), y0 + 0.76 + 0.3 * h, 1.2);
			const path = curve(
				[
					[x, y, z, 0.35],
					[mx, my, mz, 0.9 + 0.05 * i],
					[x + s * (4.2 + 0.6 * i), y + 1.9 + 0.5 * h, z - 1.6 - 0.6 * i, 0.68],
					[x + s * (7 + i), y + 1.5 + 2.6 * h, z - 5 - i, 0.04]
				],
				3
			);
			ribbon(b, pick(mane, i + 60), path, [s * 0.25, 0.3, 0.92], 0.56, 5, silk(path.length));
		}
	}
}

/** Gilt diadem: a turquoise on the brow with wings climbing to the horn roots. */
function diadem(b: Sculpt, f: Relief) {
	const [x, y, z] = f.at(0, 8.4, 0.3);
	b.oval(gilt, [x, y, z], 2.5, 3, 1, 0, 12);
	b.oval(turquoise, [x, y, z + 0.8], 1.45, 1.9, 0.8, 0, 8);
	b.oval('#c9f4f0', [x - 0.45, y + 0.7, z + 1.5], 0.3, 0.4, 0.2, 0, 5);
	b.sweep(
		giltLit,
		[knot(f.at(0, 10.8, 0.6), 0.85), knot(f.at(0, 12.6, 0.7), 0.6), knot(f.at(0, 14.4, 0.5), 0.05)],
		5
	);
	for (const s of sides) {
		b.sweep(
			gilt,
			on(f, s, 0.45, [
				[1.8, 8, 0.75],
				[4.2, 8.8, 0.66],
				[6.6, 10.4, 0.58],
				[8.2, 12.6, 0.1]
			]),
			6
		);
		b.sweep(
			giltLit,
			on(f, s, 0.45, [
				[2.2, 9.4, 0.5],
				[3.6, 10.8, 0.42],
				[4.2, 12.4, 0.05]
			]),
			5
		);
	}
}

function maw(b: Sculpt, f: Relief) {
	// Upper lip curled back off the fangs in a snarl.
	b.sweep(
		'#3b3249',
		curve(
			across(f, 0.2, [
				[0, -7.95, 0.68],
				[1.6, -7.7, 0.82],
				[3.1, -7.15, 0.88],
				[4.5, -8.1, 0.76],
				[5.6, -10, 0.55],
				[6.6, -12.1, 0.08]
			]),
			2
		),
		7
	);
	b.sweep(
		'#453c55',
		across(f, 0.2, [
			[0, -11.2, 0.88],
			[2.2, -11.1, 0.82],
			[4.4, -10.9, 0.6],
			[6.2, -11.4, 0.15]
		]),
		7
	);
	const upper = f.at(0, -8)[2];
	for (const s of sides) {
		for (const [x, len, r] of [
			[0.7, -1.05, 0.42],
			[1.75, -1.15, 0.42],
			[3, -2.5, 0.6]
		]) {
			// Roots follow the curled lip up over the fang.
			const top = x > 2 ? -7.8 : -8.4,
				drop = x > 2 ? len - 0.7 : len;
			b.sweep(
				keratin,
				[
					[s * x, top, upper - 0.5 - x * 0.2, r * 0.85],
					[s * x, top + drop * 0.45, upper - 0.2 - x * 0.2, r],
					[s * x, top + drop, upper - 0.5 - x * 0.2, 0.05]
				],
				6
			);
		}
		// Slender tusks curving up past the lip, each with a gold ring.
		const [x, , z] = f.at(s * 4.1, -11.2);
		b.sweep(
			keratin,
			curve([
				[x, -11.8, z - 0.6, 0.9],
				[x + s * 0.8, -9.6, z + 1.2, 0.98],
				[x + s * 1.5, -6.8, z + 2, 0.66],
				[x + s * 1.3, -3.8, z + 1.5, 0.04]
			]),
			8
		);
		ferrule(b, gilt, [x + s * 0.95, -9.1, z + 1.4], [s * 0.3, 1, 0.3], 0.82, 0.9, 8);
	}
}

/** Head, horns, snarl, diadem, moustache and the long winter beard. */
export function head(): Sculpt {
	const f = mask(),
		b = new Bust(f);
	b.oval(under, [0, 3, -5], 13.6, 15, 12.5, 0, 16);
	glare(b, f);
	maw(b, f);
	diadem(b, f);
	for (const s of sides) {
		horn(b, s);
		// Pointed ears laid back beneath the horns, hung with heavy hoops.
		ribbon(
			b,
			slate,
			curve([
				[s * 11, -2.6, -1.5, 1.6],
				[s * 14.6, -1.4, -1.8, 2.8],
				[s * 18.4, 1, -3.4, 1.9],
				[s * 22, 4.4, -6, 0.06]
			]),
			[s * 0.25, 0.1, 1],
			0.34,
			7
		);
		ribbon(
			b,
			slateDeep,
			[
				[s * 12.4, -2.2, -0.7, 0.8],
				[s * 15.6, -1, -0.8, 1.7],
				[s * 19.2, 1.6, -3, 0.06]
			],
			[s * 0.25, 0.1, 1],
			0.3,
			5
		);
		const hoop: Knot[] = [];
		for (let i = 0; i <= 10; i++) {
			const a = (i * Math.PI) / 5;
			hoop.push([s * (14.8 + 2.4 * Math.sin(a)), -6.4 + 2.7 * Math.cos(a), -0.2, 0.62]);
		}
		b.sweep(gilt, hoop, 5);
		b.oval(turquoise, [s * 15.2, -10.2, -0.1], 1, 1.5, 1, 0, 7);
		// Cheek ruff frames the dark face and sweeps into the mane.
		for (let layer = 0; layer < 2; layer++)
			for (let i = 0; i < 7; i++) {
				const id = 100 + layer * 20 + i + (s > 0 ? 50 : 0),
					h = noise(id),
					g = noise(id + 0.4);
				const [x, y, z] = f.around(s * (1.18 + 0.32 * layer + 0.12 * h), mix(9.5, -9, i / 6), 0.1);
				tress(
					b,
					pick(mane, id),
					[
						[x, y, z, 1.2],
						[x + s * (3.2 + g), y - 1.2 - 2 * g, z + 0.4 - layer * 1.6, 2.1],
						[x + s * (4.6 + 2 * h), y - 9 - g * 3, z + 1.8 - layer * 3, 1.5],
						[x + s * (6 + 5 * h), y - 14 - 8 * g, z - 1.5 - layer * 2 + 3.5 * h, 0.05]
					],
					[s * 0.7, 0.1, 0.7]
				);
			}
	}
	// Fur climbs back from above the diadem.
	for (let row = 0; row < 2; row++)
		for (let i = 0; i < 11; i++) {
			const q = (i - 5 + 0.5 * row) * 0.23,
				id = 200 + row * 20 + i;
			const root = f.around(q, 11.4 + 0.5 * Math.abs(q) + row * 2.4, 0);
			lock(
				b,
				pick(mane, id),
				root,
				[root[0] * 0.45, 5.5 + 3.5 * noise(id), -6 - row * 2],
				[Math.sin(q) * 0.7, 0.5, Math.cos(q) * 0.8],
				1.7,
				1.5
			);
		}
	// Frosted whiskers begin at the cheek pads and fall behind the tusks.
	for (const s of sides)
		for (let i = 0; i < 3; i++)
			tress(
				b,
				pick(mane, i + 90),
				[
					[s * (4.18 + 0.4 * i), -5.35 - i * 0.18, 12.7 - i * 0.4, 0.88],
					[s * (6.6 + i * 0.6), -7.15 - i * 0.5, 14.9 - i * 0.5, 1.17 - i * 0.14],
					[s * (8.4 + i * 1.4), -13 - i * 0.6, 16.4 - i * 1.6, 1.45 - i * 0.2],
					[s * (8.8 + i * 2.8), -22 + i, 19 - i * 2.6, 1],
					[s * (13 + i * 3), -28 + i * 3 - i * i, 18.4 - i * 3, 0.04]
				],
				[s * 0.45, 0.2, 0.87],
				0.55,
				4,
				3
			);
	// Beard: a dense core below three tiers of long waving locks.
	b.loft(
		under,
		[
			[-38, 0.6, 0.6, 0, 25, 0.8],
			[-31, 4.4, 2.8, 0, 21.8, 0.85],
			[-25, 7.8, 4.6, 0, 17.3, 0.9],
			[-19, 10, 6, 0, 11.8, 0.85],
			[-14, 10.4, 6.6, 0, 7.4, 0.7],
			[-8, 9.8, 6, 0, 3, 0.6]
		],
		14
	);
	const tiers: [number, number, number, number, number, number][] = [
		[-16.2, 7, 26, 1.1, 11, 2.25],
		[-15, 9.5, 19, 1.3, 14, 1.95],
		[-13.6, 12, 11.5, 1.44, 15, 1.45]
	];
	tiers.forEach(([y0, rise, len, spread, count, w], tier) => {
		for (let i = 0; i < count; i++) {
			const u = (2 * i) / (count - 1) - 1,
				id = 300 + tier * 40 + i,
				h = noise(id),
				g = noise(id + 0.6),
				wave = 2.5 * Math.sin(u * 4.4 + tier * 1.9) + 1.6 * (g - 0.5);
			const [x, y, z] = f.around(u * spread, y0 + rise * u * u, 0.1),
				drop = len * (1 - 0.34 * u * u) * (0.74 + 0.5 * h),
				reach = 0.47 * drop * (1 - 0.35 * u * u);
			tress(
				b,
				pick(mane, id + 0.3),
				[
					[x, y, z - 0.3, w * 0.6],
					[x * 1.12 + wave * 0.7, y - drop * 0.3, z + 1 + reach * 0.34, w],
					[x * 0.98 - wave * 0.7, y - drop * 0.68, z + 1.2 + reach * 0.72, w * 0.7],
					[x * 0.86 + wave + u * 4 * g, y - drop * (1 - 0.1 * g), z + 0.8 + reach + g * 2, 0.04]
				],
				[Math.sin(u) * 0.8, 0.2, Math.cos(u)],
				0.55
			);
		}
	});
	// Two forked points of the beard, caught in gold clasps.
	for (const s of sides) {
		tress(
			b,
			mane[0],
			[
				[s * 3.6, -17, 17, 1.6],
				[s * 4.8, -25, 24.2, 2],
				[s * 3.9, -32.5, 27, 0.9],
				[s * 5.2, -37.5, 27.4, 1.55],
				[s * 3.8, -44, 26.4, 0.04]
			],
			[0, 0.1, 1],
			0.7,
			6
		);
		ferrule(b, gilt, [s * 3.9, -32.6, 27], [-s * 0.05, 1, -0.3], 0.95, 2, 10);
	}
	return b;
}

/** The great mane, in head space and at head scale. May sway about the skull. */
export function hair(): Sculpt {
	const b = new Sculpt();
	for (let layer = 0; layer < 3; layer++) {
		const count = [14, 13, 10][layer],
			len = [40, 31, 20][layer],
			top = 11 + layer * 2.2;
		for (let i = 0; i < count; i++) {
			const id = 500 + layer * 40 + i,
				h = noise(id),
				g = noise(id + 0.5),
				q = 1.2 + ((2 * Math.PI - 2.4) * (i + 0.8 * (h - 0.5))) / (count - 1);
			const x = Math.sin(q),
				z = Math.cos(q),
				wave = 3.6 * Math.sin(q * 3.1 + layer * 1.4) + 2 * (g - 0.5),
				drop = len * (0.68 + 0.62 * g),
				o = layer * 1.3;
			tress(
				b,
				pick(mane, id + 0.3),
				[
					[(8.5 - layer) * x, top, -5 + (8 - layer) * z, 1.8],
					[(13.5 + o) * x, top - 2 + h, -7 + (12.5 + o) * z, 3.1],
					[(16.5 + o) * x + wave * 0.6, top - 0.38 * drop, -9.5 + (15 + o) * z - wave * 0.4, 2.7],
					[(16 + o) * x - wave * 0.8, top - 0.72 * drop, -12 + (17 + o) * z + wave * 0.4, 1.8],
					[(20 + o + 5 * h) * x + wave, top - drop + 5 * h * h, -14 + (20 + o) * z, 0.04]
				],
				[x, 0.25, z],
				0.46
			);
		}
	}
	// A wild crest rises between the horns and pours down the nape.
	for (let i = 0; i < 16; i++) {
		const h = noise(i + 620),
			g = noise(i + 660),
			x = ((i % 4) - 1.5) * 2.3 + (h - 0.5) * 1.6,
			z = 3 - Math.floor(i / 4) * 3.6,
			y = 15 - 0.1 * x * x - (z > 1 ? 1 : 0),
			up = 4 + 4.5 * h;
		tress(
			b,
			pick(mane, i + 640),
			[
				[x, y - 0.8, z, 1.2],
				[x * 1.1 + (g - 0.5) * 2, y + up * 0.85, z - 3, 2],
				[x * 1.5 - (g - 0.5) * 4, y + up * 0.7, z - 9.5, 1.4],
				[x * 2.1 + (h - 0.5) * 6, y - 2 - 6 * g, z - 15 - 4 * h, 0.04]
			],
			[x * 0.06, 0.9, 0.5]
		);
	}
	return b;
}

// Torso ----------------------------------------------------------------------

// A deep chest and broad back over a drawn-in waist.
const trunk: Station[] = [
	[-10, 16, 12.5, 0, 0.5],
	[-3, 18.6, 13.6, 0, 0.7],
	[6, 16.8, 12.8, 0, 0.82],
	[14, 16.5, 12.6, 0.6, 0.88],
	[22, 19, 13.4, 1, 0.94],
	[30, 24.5, 15.4, 1.5, 0.98],
	[38, 29.5, 17.8, 2, 1.04],
	[46, 32, 18.4, 1.4, 1.06],
	[53, 30, 16.8, -1, 0.95],
	[60, 22.5, 14.5, -3, 0.82],
	[67, 14, 12.5, -3, 0.7],
	[73, 9, 10, -2, 0.6]
];

/** Muscle carved into the trunk itself, so nothing floats or pokes through it. */
function brawn(a: number, y: number) {
	const m = Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
	const belly = clamp((y - 14) / 4, 0, 1) * clamp((35 - y) / 3, 0, 1),
		ripple = 0.5 + 0.5 * Math.cos(((y - 24) * 2 * Math.PI) / 6.4);
	return (
		// Pectoral slabs with a crisp lower edge.
		4.6 * hump(m, 0.5, 0.4) * hump(y, 44, 7) -
		1.7 * hump(y, 34.6, 2.4) * hump(m, 0.48, 0.42) -
		1.3 * hump(m, 0, 0.11) * hump(y, 33, 17) +
		// Eight-part abdomen, serratus and flaring lats.
		2 * belly * hump(m, 0.23, 0.14) * (ripple - 0.25) +
		1.5 * hump(m, 0.92, 0.22) * hump(y, 29, 8) * Math.cos((y - 9 * m) * 1.05) +
		3.6 * hump(m, 1.72, 0.34) * hump(y, 38, 11) +
		2.5 * hump(m, 2.1, 0.8) * hump(y, 60, 7)
	);
}

const hips: Station[] = [
	[-14, 22.6, 18.2],
	[-6, 20.8, 16.2],
	[4, 17.4, 13.6]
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

/** The bare, sculpted chest, its old wounds and a king's chain. */
function anatomy(b: Sculpt, t: Surface) {
	const rows = 40;
	b.strip(hide, rows, 48, (row, a, p) => {
		const y = -10 + (83 * row) / (rows - 1),
			// Crowd the columns towards the front, where the muscle is.
			q = a - 0.35 * Math.sin(a);
		let i = 1;
		while (i < trunk.length - 1 && trunk[i][0] < y) i++;
		const light = mix(trunk[i - 1][4] ?? 1, trunk[i][4] ?? 1, station(trunk, y)[3]);
		p.set(...t(q, y));
		return light * clamp(0.94 + 0.065 * brawn(q, y), 0.68, 1.14);
	});
	// Three raked cuts over the ribs.
	for (let i = 0; i < 3; i++)
		b.sweep(
			hideDeep,
			[
				knot(t(0.3 + i * 0.09, 33 - i * 1.2, 0.2), 0.06),
				knot(t(0.5 + i * 0.09, 28.5 - i * 1.2, 0.2), 0.34),
				knot(t(0.62 + i * 0.09, 23.5 - i * 1.2, 0.1), 0.05)
			],
			4
		);
	// Beaded gold chain slung across the breast, below the beard.
	const chain: Knot[] = [];
	for (let i = 0; i <= 18; i++) {
		const u = i / 9 - 1;
		chain.push(knot(t(u * 1.2, 34.5 + 19 * u * u, 1), i % 2 ? 1.15 : 0.55));
	}
	b.sweep(gilt, chain, 6);
	const [x, y, z] = t(0, 32, 2);
	const place: Place = (u, v) => [x + u, y + v, z + 1.1];
	b.oval(gilt, [x, y, z], 5, 5, 1.5, 0, 14);
	rosette(b, place, 4.2, 8, giltLit, turquoise);
	b.oval(turquoise, [x, y - 6.8, z - 0.2], 1.5, 2.4, 1.1, 0, 8);
}

export function torso(): Sculpt {
	const b = new Sculpt(),
		t = surface(trunk, brawn);
	anatomy(b, t);

	// Shoulder mantle: heavy traps, then long hanks pouring over the deltoids.
	for (const s of sides) {
		b.sweep(
			under,
			[
				[s * 3, 72, -5, 6],
				[s * 13, 66, -4, 8.6],
				[s * 23, 58.5, -3, 9],
				[s * 31, 51.5, -2.5, 5]
			],
			10
		);
		for (let i = 0; i < 4; i++)
			for (let j = 0; j < 9; j++) {
				const id = 700 + i * 20 + j + (s > 0 ? 200 : 0),
					h = noise(id),
					g = noise(id + 0.4),
					u = (i + 0.8 * h) / 3.8,
					q = -2.1 + 0.52 * (j + 0.6 * (i % 2) + 0.5 * (g - 0.5)),
					r = 7 + 2 * Math.sin(Math.PI * Math.min(1, u)),
					len = 10 + 9 * g * g + 3 * h,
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
					[s * 0.62 * len, -(0.4 + fall) * len, 0.16 * f * len],
					normal,
					2.8,
					2.6
				);
			}
		// Epaulette of the longest guard hairs, lifting at the tips.
		for (let i = 0; i < 8; i++) {
			const h = noise(i + 960 + s),
				z = -13 + i * 3.1;
			tress(
				b,
				pick(mane, i + 980),
				[
					[s * 17, 68 - Math.abs(z) * 0.2, z * 0.6, 2.2],
					[s * (29 + 2 * h), 66 - Math.abs(z) * 0.4, z * 0.9, 3.2],
					[s * (36 + 3 * h), 57 - 5 * h, z * 1.1 - 2, 2.2],
					[s * (40 + 4 * h), 50 - 12 * noise(i + 970), z * 1.2 - 5, 0.04]
				],
				[s * 0.6, 0.8, 0.1]
			);
		}
		pelt(b, t, {
			from: 47,
			to: 22,
			rows: 4,
			count: 5,
			len: 13,
			w: 2.5,
			puff: 2,
			arc: 0.62,
			centre: s * 1.75,
			seed: 1000 + s * 100
		});
	}
	// Collar mane, leaving the pectorals bare beneath the beard.
	pelt(b, t, {
		from: 66,
		to: 55,
		rows: 3,
		count: 10,
		len: 11,
		w: 2.4,
		puff: 2.6,
		arc: 1.15,
		tones: mane,
		seed: 1300
	});

	// Skirt of plundered brocade, cut into pointed lappets.
	const cloth = surface(hips);
	const lappet = (a: number) => {
		const f = (a * 4) / Math.PI;
		return 1 - Math.abs(2 * (f - Math.floor(f)) - 1);
	};
	const skirtHem = (a: number) => -8 - 7 * lappet(a);
	b.strip(wine, 5, 48, (row, a, p) => {
		const low = skirtHem(a);
		const y = [low + 1, low, mix(low, 4, 0.38), -1, 4][row];
		const fold = 0.7 * Math.cos(16 * a) * clamp((2 - y) / 12, 0, 1);
		p.set(...cloth(a, y, row === 0 ? -3 : fold));
		return [0.28, 0.72, 0.94, 1, 0.7][row] * (1 + 0.14 * Math.cos(16 * a));
	});
	for (const [rise, color, r] of [
		[0.7, gilt, 0.85],
		[3, lapis, 0.7],
		[4.6, giltLit, 0.32]
	] as [number, string, number][]) {
		const path: Knot[] = [];
		for (let i = 0; i <= 48; i++) {
			const a = (i * Math.PI) / 24;
			path.push(knot(cloth(a, skirtHem(a) + rise, 0.8), r));
		}
		b.sweep(color, path, 4);
	}
	for (let i = 0; i < 24; i++) {
		const a = (i * Math.PI) / 12 + Math.PI / 24;
		tassel(b, cloth(a, skirtHem(a), 0.3), 3.8, i + 40);
	}

	// Rear panel with paired gryphons beneath a rosette, cut to a point.
	const rear: Sheet = (x, v) => [
		x * (13 + 5 * v),
		3 - (25 + 9 * (1 - Math.abs(x))) * v,
		-(15 + 8 * v) - 0.5 * v * Math.cos(x * 9)
	];
	sheet(b, wine, rear, 7, 24, -1);
	seam(b, gilt, rear, hem(0.97, 0.85), -0.6);
	seam(b, lapis, rear, hem(0.88, 0.6), -0.6);
	const behind =
		(x: number, v: number): Place =>
		(u, w) => {
			const [px, py, pz] = rear(x + u / 16, v - w / 30);
			return [px, py, pz - 0.8];
		};
	rosette(b, behind(0, 0.22), 3.6, 8, turquoise, giltLit);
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
		gryphon(b, behind(s * 0.45, 0.56), 0.85, -s, gilt, giltLit);
	}
	for (let i = 0; i < 15; i++) tassel(b, rear(-0.95 + (i * 1.9) / 14, 1), 4.2, i + 90, 0.85);

	// Champion's belt over a rolled waistcloth.
	trim(b, wineDeep, t, 16.4, 2.8, 36, 1);
	trim(b, wine, t, 14.6, 2.8, 36, 1.7);
	trim(b, leather, t, 8.8, 10, 36, 1.6);
	trim(b, gilt, t, 12.8, 1.5, 36, 2.2);
	trim(b, gilt, t, 4.6, 1.5, 36, 2.2);
	for (const s of sides)
		for (let i = 0; i < 4; i++) {
			const a = s * (0.66 + 0.4 * i);
			b.oval(bronze, t(a, 8.7, 1.7), 2.3, 2.9, 1.5, 0, 8);
			b.oval(i % 2 ? turquoise : giltLit, t(a, 8.7, 2.8), 1.1, 1.5, 0.8, 0, 6);
		}
	shamseh(b, t(0, 8.8, 2), 8);
	return b;
}

/** Hunched mantle of long fur, in torso space and at torso scale. */
export function back(): Sculpt {
	const b = new Sculpt();
	const mound: Station[] = [
		[16, 16, 10, -4, 0.65],
		[30, 25, 15, -6.5, 0.82],
		[42, 31, 17.6, -7.5, 0.95],
		[52, 31, 17.8, -8.2],
		[60, 25.5, 16, -8.6],
		[68, 17, 13, -8.6],
		[76, 9, 8, -8.6, 0.85]
	];
	const s = surface(mound);
	body(b, under, mound, s, 18);
	pelt(b, s, {
		from: 77,
		to: 34,
		rows: 6,
		count: 13,
		len: 20,
		w: 3.3,
		puff: 3.2,
		arc: 1.95,
		centre: Math.PI,
		tones: [...mane, pelage[1]],
		seed: 1500
	});
	// Long hanks trail down the spine in a ragged vee.
	for (let i = 0; i < 17; i++) {
		const h = noise(i + 1600),
			u = i / 8 - 1,
			a = Math.PI + u * 1.25,
			y = 42 - 8 * h,
			end = 8 + 17 * u * u + 8 * noise(i + 1620),
			wave = 0.14 * Math.sin(i * 1.9);
		tress(
			b,
			pick(mane, i + 1640),
			[
				knot(s(a, y + 6, -1), 2.2),
				knot(s(a + wave, mix(y, end, 0.3), 3.2), 3),
				knot(s(a - wave, mix(y, end, 0.7), 3.6), 2.1),
				knot(s(a + wave * 2, end, 5 + 3 * h), 0.04)
			],
			[Math.sin(a), 0.2, Math.cos(a)]
		);
	}
	return b;
}

// Sash -----------------------------------------------------------------------

export function sash(): Sculpt {
	const b = new Sculpt();
	const main: Sheet = (x, v) => [
		x * (7.6 + 2.6 * v) + 0.8 * v,
		1 - (28 + 9 * (1 - Math.abs(x)) + 1.2 * x) * v,
		2.6 + 7.4 * v + 0.9 * v * Math.abs(x) * Math.sin(x * 8)
	];
	const tail: Sheet = (x, v) => [
		-7 - 2.5 * v + x * (3.6 + 1.8 * v),
		0 - (25 - 4 * x) * v,
		0.8 + 4.6 * v + 0.6 * v * Math.cos(x * 6)
	];
	const wrap: Sheet = (x, v) => [
		6 + 3.5 * v + x * (4 + 3 * v),
		1 - (17 + 5 * x) * v,
		1.2 + 4.8 * v + 0.6 * v * Math.cos(x * 7)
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
			const q = main(x + u / (7.6 + 2.6 * v), v - w / 33);
			return [q[0], q[1], q[2] + 0.85];
		};
	gryphon(b, at(0, 0.5), 0.94, 1, gilt, giltLit);
	rosette(b, at(0, 0.22), 2.1, 8, giltLit, turquoise);
	for (const s of sides) boteh(b, at(s * 0.45, 0.23), 1.6, -s, gilt);
	for (const x of [-0.4, 0, 0.4]) rosette(b, at(x, 0.72), 1.1, 4, gilt, giltLit);

	for (let i = 0; i < 15; i++) tassel(b, main(-0.98 + i * 0.14, 1), 4, i, 0.85);
	for (let i = 0; i < 8; i++) {
		tassel(b, tail(-0.9 + i * 0.257, 1), 3.6, i + 20);
		tassel(b, wrap(-0.9 + i * 0.257, 1), 3.4, i + 30);
	}
	// Gathered knot tucked below the belt boss.
	b.oval(wine, [0, -1.4, 2.2], 7.2, 2.7, 2.5, 0, 12);
	for (const s of sides)
		b.sweep(
			s > 0 ? wine : wineDeep,
			[
				[s * 7.6, 0.8, 0.8, 1.2],
				[s * 4, -1.6, 4, 1.7],
				[-s * 1.5, -4.6, 4.6, 0.3]
			],
			6
		);
	return b;
}

// Arms -----------------------------------------------------------------------

// Upper arm and forearm share one girth at the elbow, so the limb reads whole.
const armlet: Station[] = [
	[-28.4, 12, 12.4],
	[-27, 13, 13.4],
	[-21.6, 14, 14.6],
	[-20.2, 13.4, 14]
];

export function upperArm(): Sculpt {
	const b = new Sculpt();
	const arm: Station[] = [
		[-45, 4, 4, 0, 0.7],
		[-39, 9.6, 9.8, 0, 0.85],
		[-32, 9.3, 9.8, 0, 0.9],
		[-27, 9.6, 10.2, 0, 0.9],
		[-19, 10.6, 11.4],
		[-10, 11, 11.4, 0, 0.92],
		[-1, 13.6, 13.4, 0, 1.05],
		[6, 12.2, 12],
		[12, 5, 5, 0, 0.9]
	];
	// Biceps, triceps and a domed deltoid stay legible beneath the coat.
	const s = surface(
		arm,
		(a, y) =>
			2.2 * hump(y, -17, 7) * Math.max(0, Math.cos(a - 0.8)) +
			1.8 * hump(y, -15, 9) * Math.max(0, Math.cos(a + 1.5)) +
			1.8 * hump(y, -1, 7) * Math.max(0, Math.cos(a))
	);
	body(b, under, arm, s, 16);
	pelt(b, s, {
		from: 11,
		to: -12,
		rows: 4,
		count: 12,
		len: 12,
		w: 2.6,
		puff: 2.3,
		arc: Math.PI,
		floor: -20.5,
		seed: 1700
	});
	// Overgrown shoulder hanks widen the silhouette.
	pelt(b, s, {
		from: 10,
		to: 3,
		rows: 2,
		count: 8,
		len: 17,
		w: 2.9,
		puff: 4.2,
		arc: 2.4,
		tones: mane,
		floor: -20,
		seed: 1850
	});
	pelt(b, s, {
		from: -30,
		to: -36,
		rows: 2,
		count: 10,
		len: 10,
		w: 2.4,
		puff: 1.8,
		arc: Math.PI,
		seed: 1880
	});

	// Bazuband: the jewelled armlet of a Persian champion.
	const c = surface(armlet);
	shell(
		b,
		gilt,
		c,
		[
			[-28.4, -1.6, 0.4],
			[-28.4, 0, 0.7],
			[-27, 0, 0.9],
			[-21.6, 0, 1.15],
			[-20.2, 0, 0.8],
			[-20.2, -1.6, 0.4]
		],
		24
	);
	trim(b, giltLit, c, -27, 1.2, 24, 0.55);
	trim(b, giltLit, c, -21.6, 1.2, 24, 0.55);
	trim(b, lapis, c, -24.3, 3.2, 24, 0.25);
	rosette(b, patch(c, 0.15, -24.3, 1.2), 4.4, 8, giltLit, turquoise);
	for (const a of [-1.5, -0.75, 1.05, 1.8])
		b.oval(turquoise, c(a, -24.3, 0.6), 1.1, 1.5, 1.1, 0, 6);
	return b;
}

const cuff: Station[] = [
	[-28.6, 11.4, 11.2],
	[-27, 12.6, 12.4],
	[-17.4, 13.5, 13.3],
	[-15.8, 12.4, 12.2]
];

export function forearm(): Sculpt {
	const b = new Sculpt();
	const arm: Station[] = [
		[-41, 5, 5, 0, 0.6],
		[-37, 7.2, 6.8, 0, 0.8],
		[-32, 7.6, 7.4, 0, 0.85],
		[-26, 8.8, 8.6, 0, 0.7],
		[-17, 10.6, 10.6, 0, 0.8],
		[-9, 11.8, 12],
		[-1, 9.8, 10.2],
		[3, 9.2, 9.6, 0, 0.9],
		[9, 4, 4, 0, 0.8]
	];
	const s = surface(
		arm,
		(a, y) => 1.8 * hump(y, -8, 6) * Math.max(0, Math.cos(a - 0.9)) + 0.6 * hump(y, -7, 7)
	);
	body(b, under, arm, s, 14);
	pelt(b, s, {
		from: 7,
		to: -7,
		rows: 3,
		count: 12,
		len: 11,
		w: 2.5,
		puff: 2.3,
		arc: Math.PI,
		floor: -16,
		seed: 1900
	});
	// Elbow plume, streaming from the back and outer side of the joint.
	for (let i = 0; i < 6; i++) {
		const a = 1.7 + i * 0.55,
			h = noise(i + 2000);
		tress(
			b,
			pick(mane, i + 2010),
			[
				knot(s(a, 6, -1.5), 1.8),
				knot(s(a, 0, 4), 2.6),
				knot(s(a + 0.15, -8, 6 + 2 * h), 1.6),
				knot(s(a - 0.1 + 0.3 * h, -15, 6 + 5 * h), 0.04)
			],
			[Math.sin(a), 0.2, Math.cos(a)]
		);
	}
	pelt(b, s, {
		from: -29,
		to: -31,
		rows: 2,
		count: 11,
		len: 9.5,
		w: 2,
		puff: 2,
		arc: Math.PI,
		floor: -43,
		seed: 2060
	});

	// The shackle he tore from the rock, rimmed in bronze and sealed with gold.
	const c = surface(cuff);
	shell(
		b,
		iron,
		c,
		[
			[-28.6, -2, 0.4],
			[-28.6, 0, 0.7],
			[-27, 0, 1],
			[-17.4, 0, 1.15],
			[-15.8, 0, 0.8],
			[-15.8, -2, 0.4]
		],
		24
	);
	trim(b, bronze, c, -26.6, 2.2, 24, 0.8);
	trim(b, bronze, c, -18, 2.2, 24, 0.8);
	for (let i = -2; i <= 2; i++) {
		b.oval(ironLit, c(i * 0.66, -26.6, 0.9), 0.95, 0.95, 0.95, 0, 5);
		b.oval(ironLit, c(i * 0.66 + 0.2, -18, 0.9), 0.95, 0.95, 0.95, 0, 5);
	}
	rosette(b, patch(c, 0.45, -22.3, 0.35), 3.3, 8, gilt, turquoise);
	for (const a of [-0.45, 1.35]) boteh(b, patch(c, a, -22.5, 0.25), 2.2, a < 0 ? 1 : -1, ironLit);
	// Broken chain. With the arm thrust forward, -X hangs towards the ground.
	const swag = (t: number) =>
		c(mix(0.25, -1.3, t), -22 - 4.5 * Math.sin(Math.PI * t), 1.2 + 2.6 * Math.sin(Math.PI * t));
	b.oval(ironLit, c(0.25, -21.8, 0.5), 1.7, 1.7, 1.7, 0, 6);
	b.oval(ironLit, c(-1.3, -21.8, 0.5), 1.7, 1.7, 1.7, 0, 6);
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
			[x - 2.8 * (i + 0.5), y - 2.8 * (i + 0.5) - 0.1 * i * i, z + 0.7 * i],
			[-0.7, -0.7 - 0.06 * i, 0.2],
			i % 2 === 0
		);
	return b;
}

// Hands ----------------------------------------------------------------------

/** Soft ruff closing the joint between wrist and hand. `dir` points to the fingers. */
function ruff(b: Sculpt, dir: number, y: number, seed: number) {
	for (let i = 0; i < 12; i++) {
		const a = (i * Math.PI) / 6,
			x = Math.sin(a),
			z = Math.cos(a),
			h = noise(i + seed);
		lock(
			b,
			pick(pelage, i + seed + 30),
			[6 * x, y, 5.4 * z],
			[2.4 * x, dir * (6 + 4.5 * h), 2 * z],
			[x, 0, z],
			2,
			1.3
		);
	}
}

/** Closed fist hanging along -Y from the wrist, knuckles down, fingers to +Z. */
export function fist(): Sculpt {
	const b = new Sculpt();
	b.loft(
		slate,
		[
			[-12.4, 7.6, 3.6, 0, -0.5, 0.9],
			[-9, 9, 5.2, 0, 0.1],
			[-4, 8.2, 5.4, 0, 0.2],
			[1.5, 6.4, 5.2, 0, 0, 0.8],
			[6, 5.8, 5.2, 0, 0, 0.65]
		],
		16
	);
	for (let i = 0; i < 4; i++) {
		const x = i * 4.2 - 6.3,
			k = i === 3 ? 0.86 : i === 1 ? 1.07 : 1;
		// Full joints and drawn-in shafts give the fingers bone.
		b.sweep(
			slate,
			curve([
				[x * 0.9, -4, -2.6, 2.1 * k],
				[x, -10.8, -2.5, 2.85 * k],
				[x * 1.01, -13.4, 0.8, 2.05 * k],
				[x * 1.03, -14, 3.8, 2.4 * k],
				[x * 1.01, -12, 6.6, 1.9 * k],
				[x * 0.98, -8.8, 7, 2 * k],
				[x * 0.94, -6.6, 5.2, 1.3 * k]
			]),
			8
		);
		b.oval(slateLit, [x, -11.3, -4.3], 1.6 * k, 1.5 * k, 0.9, 0, 7);
		b.sweep(
			slateDeep,
			[
				[x - 1.8 * k, -13.8, 4.8, 0.06],
				[x, -15.4, 5.6, 0.28],
				[x + 1.8 * k, -13.8, 4.8, 0.06]
			],
			4
		);
		// Tendons run up the back of the hand.
		b.sweep(
			slateLit,
			[
				[x * 0.4, 1.5, -4.8, 0.2],
				[x * 0.68, -4, -5.2, 0.68],
				[x * 0.95, -9.5, -4.4, 0.3]
			],
			5
		);
		if (i % 2 === 0) ferrule(b, gilt, [x, -12.35, -0.95], [0, -0.62, 0.78], 2.4 * k, 1.5);
		// Talons bite back into the palm.
		ribbon(
			b,
			keratin,
			[
				[x * 0.97, -7.6, 7.4, 1.15 * k],
				[x * 0.95, -4.8, 8.2, 1 * k],
				[x * 0.9, -1.8, 6.4, 0.05]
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
			[-6, 0, 2, 3.3],
			[-8.8, -5, 5, 3.2],
			[-7.4, -8.8, 8.2, 2.2],
			[-3.6, -10.6, 9.8, 2.45],
			[-0.4, -10.9, 9.6, 1.5]
		]),
		8
	);
	ribbon(
		b,
		keratin,
		[
			[-1.2, -10.8, 10.6, 1.4],
			[1.8, -11.1, 11.4, 1.15],
			[5.2, -12.4, 9.8, 0.05]
		],
		[0, 0.1, 1],
		0.6,
		6
	);
	ruff(b, -1, 6, 2200);
	return b;
}

/** Open claw rising along +Y from the wrist, hooked towards +Z. */
export function palm(): Sculpt {
	const b = new Sculpt();
	b.loft(
		slate,
		[
			[-6, 5.6, 4.8, 0, 0, 0.6],
			[-2, 5.8, 4.6, 0, 0, 0.8],
			[3, 7.6, 4.4],
			[8, 8.8, 3.8],
			[12, 8.4, 3],
			[14.2, 6.4, 1.5]
		],
		16
	);
	b.oval(pad, [-4.3, 3.6, 2.8], 3.7, 5.2, 2.8, 0.35, 9);
	b.oval(pad, [4.9, 3.8, 2.3], 3.2, 5.4, 2.6, -0.12, 9);
	b.oval(pad, [0.6, 10.8, 2], 7.2, 2.5, 2.1, 0, 10);
	for (const crease of [
		[
			[-5.6, 8.4, 3.9, 0.08],
			[-1.6, 7.7, 4.2, 0.36],
			[1.2, 3.2, 4.8, 0.3],
			[1.2, -1, 4.8, 0.06]
		],
		[
			[-3, 9, 4, 0.08],
			[1.8, 7.4, 4.2, 0.34],
			[7, 7.4, 3.1, 0.06]
		]
	] as Knot[][])
		b.sweep(slateDeep, crease, 4);
	for (let i = 0; i < 4; i++) {
		const x = i * 4.1 - 6.1,
			drop = [1.1, 0, 0.6, 3.2][i],
			k = i === 3 ? 0.85 : 1,
			tip = 24 - drop;
		// Long fingers, splayed and hooked, full at each joint.
		b.sweep(
			slate,
			curve([
				[x * 0.9, 7.5, -0.6, 2.4 * k],
				[x * 1.12, 13.4, -0.5, 2.6 * k],
				[x * 1.28, 16.8 - drop * 0.4, 0.8, 1.8 * k],
				[x * 1.41, 20.2 - drop * 0.7, 2.6, 2.15 * k],
				[x * 1.5, 22.8 - drop * 0.9, 5.2, 1.6 * k],
				[x * 1.55, tip, 8, 1.35 * k]
			]),
			8
		);
		b.oval(slateLit, [x * 1.11, 13.3, -2.4], 1.55 * k, 1.7, 1, 0, 7);
		b.sweep(
			slateLit,
			[
				[x * 0.4, 0, -4.4, 0.2],
				[x * 0.72, 6, -3.8, 0.66],
				[x * 1.02, 11.4, -2.6, 0.3]
			],
			5
		);
		b.sweep(
			slateDeep,
			[
				[x * 1.27 - 1.6 * k, 16.4 - drop * 0.4, 1.2, 0.06],
				[x * 1.27, 16.3 - drop * 0.4, 2.7, 0.3],
				[x * 1.27 + 1.6 * k, 16.4 - drop * 0.4, 1.2, 0.06]
			],
			4
		);
		if (i === 0 || i === 2)
			ferrule(b, gilt, [x * 1.2, 15.2 - drop * 0.3, 0.2], [x * 0.05, 1, 0.3], 2.05 * k, 1.5);
		ribbon(
			b,
			keratin,
			[
				[x * 1.55, tip - 0.2, 7.3, 1.35 * k],
				[x * 1.59, tip + 0.9, 10.2, 1.15 * k],
				[x * 1.62, tip + 0.4, 12.8, 0.72 * k],
				[x * 1.63, tip - 1.6, 14.8, 0.04]
			],
			[0, 1, 0.2],
			0.75,
			6,
			(row) => 0.62 + 0.18 * row
		);
	}
	b.sweep(
		slate,
		curve([
			[-3.5, 0.6, 0.8, 3.7],
			[-8.6, 4.4, 1.8, 3.25],
			[-11.2, 8.6, 3.6, 2.2],
			[-13, 11.8, 6, 2.35],
			[-13.4, 13.6, 8.8, 1.4]
		]),
		8
	);
	ferrule(b, gilt, [-10.6, 7.6, 3.2], [-0.55, 0.75, 0.38], 2.45, 1.7);
	ribbon(
		b,
		keratin,
		[
			[-13.4, 13.5, 8.2, 1.4],
			[-13.2, 14.9, 10.8, 1.15],
			[-11.8, 14.2, 14, 0.05]
		],
		[-0.3, 1, 0.2],
		0.75,
		6,
		(row) => 0.65 + 0.24 * row
	);
	ruff(b, 1, -6, 2240);
	return b;
}

// Legs -----------------------------------------------------------------------

export function thigh(): Sculpt {
	const b = new Sculpt();
	const leg: Station[] = [
		[-51, 6.4, 6.8, 0, 0.65],
		[-45, 9.4, 10, 0, 0.85],
		[-36, 10.4, 11.2, 0, 0.95],
		[-26, 12.4, 12.8, 0, 0.8],
		[-12, 13.4, 13.6, 0, 0.7],
		[4, 10, 10, 0, 0.6]
	];
	const s = surface(leg);
	body(b, under, leg, s, 14);
	pelt(b, s, {
		from: -32,
		to: -43,
		rows: 3,
		count: 12,
		len: 10,
		w: 2.3,
		puff: 2,
		arc: Math.PI,
		seed: 2300
	});

	// Close-fitted leather breeches with a torn hem and riveted straps.
	const breech = surface([
		[-35, 11.4, 12],
		[-31, 12.5, 13.1],
		[-22, 13.9, 14.3],
		[-8, 14.4, 14.6],
		[4, 11.4, 11.4]
	]);
	const cut: Row[] = [
		[-33.5, -1.4, 0.35],
		[-34.5, 0, 0.75],
		[-28, 0, 1],
		[-18, 0, 0.85],
		[3, 0, 0.7]
	];
	b.strip(leather, cut.length, 32, (row, a, p) => {
		const [y, lift, shade] = cut[row];
		const torn = row < 2 ? 2.6 * Math.abs(Math.sin(3.5 * a)) * (0.5 + 0.5 * Math.cos(2 * a)) : 0;
		p.set(...breech(a, y + torn, lift));
		return shade * (1 + 0.12 * Math.sin(5 * a + row));
	});
	trim(b, leatherLit, breech, -28.6, 3.6, 20, 0.9);
	trim(b, bronze, breech, -30.6, 0.8, 20, 1.2);
	for (let i = -3; i <= 3; i++) b.oval(gilt, breech(i * 0.5, -28.4, 1), 0.8, 0.8, 0.7, 0, 5);

	// A pointed brocade lappet lies on the thigh and swings with it.
	const flap: Sheet = (x, v) =>
		breech(0.2 + x * (0.56 + 0.12 * v), -2 - (19 + 8 * (1 - Math.abs(x))) * v, 1.3 + 1.5 * v);
	sheet(b, wine, flap, 8, 20);
	for (const s of sides) {
		const edge = (x: number, r: number): Mark[] =>
			[0.05, 0.35, 0.68, 0.97].map((v): Mark => [s * x, v, r]);
		seam(b, gilt, flap, edge(0.93, 0.7), 0.6);
		seam(b, lapis, flap, edge(0.77, 0.5), 0.55);
	}
	seam(b, gilt, flap, hem(0.96, 0.8), 0.6);
	seam(b, lapis, flap, hem(0.87, 0.55), 0.55);
	const at: Place = (u, v) => {
		const [x, y, z] = flap(u / 8.4, 0.47 - v / 25);
		return [x, y, z + 0.7];
	};
	rosette(b, at, 3.2, 8, giltLit, turquoise);
	for (const s of sides) boteh(b, (u, v) => at(u + s * 3, v - 6), 1.4, -s, gilt);
	for (let i = 0; i < 9; i++) tassel(b, flap(-0.94 + i * 0.235, 1), 4.2, i + 140, 0.85);
	return b;
}

export function shin(): Sculpt {
	const b = new Sculpt();
	const leg: Station[] = [
		[-54, 6, 6.6, 0, 0.6],
		[-45, 7.6, 8.6, 0, 0.8],
		[-36, 8.2, 9.2, 0, 0.9],
		[-26, 9.6, 10.6],
		[-15, 11.2, 12, 0, 0.95],
		[-5, 10, 10.6],
		[3, 9, 9.4, 0, 0.85],
		[9, 4, 4, 0, 0.75]
	];
	const s = surface(
		leg,
		(a, y) =>
			1.7 * hump(y, -15, 7) * Math.abs(Math.sin(a)) +
			1.2 * hump(y, -1, 4) * Math.max(0, Math.cos(a))
	);
	body(b, under, leg, s, 14);
	pelt(b, s, {
		from: 5,
		to: -28,
		rows: 5,
		count: 11,
		len: 12.5,
		w: 2.4,
		puff: 2,
		arc: Math.PI,
		floor: -52,
		seed: 2500
	});
	// The coat bells out over the ankle in heavy feathering.
	pelt(b, s, {
		from: -31,
		to: -39,
		rows: 3,
		count: 11,
		len: 14,
		w: 2.6,
		puff: 4.6,
		arc: Math.PI,
		tones: mane,
		floor: -56,
		seed: 2760
	});
	// Long hanks trail from the back of the calf.
	for (let i = 0; i < 6; i++) {
		const a = Math.PI - 1.2 + i * 0.48,
			h = noise(i + 2800);
		tress(
			b,
			pick(mane, i + 2810),
			[
				knot(s(a, -14, -1.5), 1.8),
				knot(s(a, -22, 3.6), 2.8),
				knot(s(a + 0.12, -33, 5 + 2 * h), 1.7),
				knot(s(a - 0.2 + 0.4 * h, -42 - 5 * h, 7 + 3 * h), 0.04)
			],
			[Math.sin(a), 0.2, Math.cos(a)]
		);
	}
	return b;
}

/** Bare, taloned foot. The sole rests flat at y = -9. */
export function foot(): Sculpt {
	const b = new Sculpt();
	b.loft(
		slate,
		[
			[-9, 8.8, 13.4, 0, 5, 0.45],
			[-7.6, 10, 14.6, 0, 5, 0.75],
			[-5, 9.8, 14, 0, 4.6, 0.95],
			[-2, 8.6, 11.6, 0, 3.2],
			[2, 7.2, 8.8, 0, 1.2],
			[7, 6.6, 7.4, 0, 0, 0.8],
			[11, 6.2, 6.8, 0, 0, 0.65]
		],
		18
	);
	b.oval(slate, [0, -4.4, -6.6], 7, 4.5, 5.6, 0, 10);
	for (let i = 0; i < 4; i++) {
		const x = i * 4.75 - 7.1,
			// The two middle toes reach furthest.
			z = i === 0 || i === 3 ? -1.8 : 0,
			k = i === 0 ? 1.08 : i === 3 ? 0.9 : 1;
		b.sweep(
			slate,
			curve([
				[x * 0.66, -1.6, 7 + z, 2.4 * k],
				[x * 0.93, -2.6, 13.8 + z, 3.1 * k],
				[x * 1.05, -5, 18 + z, 2.3 * k],
				[x * 1.12, -5.8, 22.4 + z, 2.2 * k]
			]),
			8
		);
		b.oval(slateLit, [x * 0.96, -0.6, 14.4 + z], 1.9 * k, 1.2, 2.1, 0, 7);
		for (let j = 0; j < 2; j++)
			b.sweep(
				slateDeep,
				[
					[x * 1.03 - 2.3 * k, -4, 16.6 + z + j * 1.8, 0.06],
					[x * 1.05, -2.2 - j * 0.8, 17 + z + j * 1.8, 0.28],
					[x * 1.07 + 2.3 * k, -4, 16.6 + z + j * 1.8, 0.06]
				],
				4
			);
		ribbon(
			b,
			keratin,
			[
				[x * 1.11, -5.2, 22 + z, 1.6 * k],
				[x * 1.14, -4.8, 24.8 + z, 1.4 * k],
				[x * 1.17, -6.2, 27.4 + z, 0.9 * k],
				[x * 1.18, -8.7, 29 + z, 0.05]
			],
			[0, 1, 0.25],
			0.8,
			6,
			(row) => 0.62 + 0.18 * row
		);
		// Extensor tendons fan over the instep.
		b.sweep(
			slateLit,
			[
				[x * 0.3, 5, 6.6, 0.2],
				[x * 0.5, 1.2, 10, 0.72],
				[x * 0.76, -0.6, 13 + z, 0.3]
			],
			5
		);
	}
	for (const s of sides) b.oval(slateLit, [s * 6.8, 2.4, -0.6], 1.8, 2.5, 2.6, 0, 7);
	for (let i = 0; i < 16; i++) {
		const a = (i * Math.PI) / 8,
			x = Math.sin(a),
			z = Math.cos(a),
			h = noise(i + 2900);
		lock(
			b,
			pick(mane, i + 2920),
			[6.6 * x, 10.4, 7.2 * z],
			[3.4 * x, -7 - 5 * h, 3.8 * z],
			[x, 0.1, z],
			2.4,
			1.8
		);
	}
	return b;
}
