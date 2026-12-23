import { Sculpt, sides, alloys, highlights, band, type V3 } from './sculpt';
import { mythicPalettes, type MythicId } from './mythic-palettes';
import {
	abs,
	bronze,
	cos,
	gilt,
	giltLit,
	hide,
	knot,
	max,
	medallion,
	mix,
	quill,
	range,
	sin,
	TAU,
	type Surface
} from './mythic-relief';
import { head as akvan } from './mythic-akvan';
import { head as ezhdeha } from './mythic-ezhdeha';
import { head as manticore } from './mythic-manticore';
import { head as simurgh } from './mythic-simurgh';
export { mythicPalettes, type MythicId };
export { mythicRig } from './mythic-mantles';

export function head(id: MythicId) {
	return { akvan, ezhdeha, manticore, simurgh }[id]();
}

const { PI, exp, hypot, min, pow } = Math;

const midnight = '#262031',
	ember = '#e4481c',
	violet = '#472057',
	indigo = '#152960',
	saffron = '#ffae26',
	leather = '#4d2a1a',
	tattoo = '#a981c0',
	scaleRim = '#8f5a38',
	featherRim = '#c98f3c';
const carmine = ['#892330', '#681628', '#9b2830', '#ac3530'];
// The first pigment is the lion's own hide, so short fur melts into the skin.
const pelt = ['#b64532', '#a53a2c', '#bb4c36', '#97302a'];
const shale = ['#403644', '#312b38', '#4f4353', '#332942'];
const iris = ['#e85222', '#d02e1a', '#b92614', '#f77b35'];
const teal = ['#126d77', '#157f80', '#1b9497', '#13646d'];
const cream = ['#f5ddac', '#f7c78f', '#f5e6c4', '#ebbb83'];

type Station = [number, number, number, number?, number?];
type Relief = (a: number, y: number) => number;
type Contour = (a: number) => number;
type Flat = [number, number];

const dome = (d: number, w: number) => exp(-(d * d) / (w * w));
/** Unsigned turn away from the front: 0 at the sternum, PI at the spine. */
const turn = (a: number) => Math.acos(cos(a));
/** Centimetres travelled across a surface per unit of its first coordinate. */
function girth(s: Surface, a: number, y: number) {
	const p = s(a - 0.05, y),
		q = s(a + 0.05, y);
	return max(3, hypot(q[0] - p[0], q[2] - p[2]) * 10);
}

/** Resampled anatomy or cloth. Relief displaces the form, and its hollows keep
 * a baked shadow so that muscle and folds still read under flat stage light. */
function form(
	b: Sculpt,
	ink: string,
	rings: Station[],
	n: number,
	rows: number,
	relief: Relief,
	depth = 0.22,
	front = 0
): Surface {
	const last = rings.length - 1;
	const at = (y: number, k: 1 | 2 | 3 | 4) => {
		let i = 0;
		while (i < last - 1 && y > rings[i + 1][0]) i++;
		const before = rings[max(0, i - 1)],
			p = rings[i],
			q = rings[i + 1],
			after = rings[min(last, i + 2)];
		const value = (r: Station) => r[k] ?? (k === 4 ? 1 : 0);
		const h = q[0] - p[0],
			t = min(1, max(0, (y - p[0]) / h)),
			d = value(q) - value(p),
			m0 = ((value(q) - value(before)) * h) / (q[0] - before[0]),
			m1 = ((value(after) - value(p)) * h) / (after[0] - p[0]);
		return value(p) + t * (m0 + t * (3 * d - 2 * m0 - m1 + t * (m0 + m1 - 2 * d)));
	};
	const s: Surface = (a, y, lift = 0) => {
		const r = relief(a, y) + lift;
		return [(at(y, 1) + r) * sin(a), y, at(y, 3) + (at(y, 2) + r) * cos(a)];
	};
	b.strip(ink, rows, n, (row, k, p) => {
		// `front` gathers columns over the chest, where detail is densest.
		const a = k - front * sin(k),
			y = mix(rings[0][0], rings[last][0], row / (rows - 1));
		p.set(...s(a, y));
		const around =
			relief(a + 0.22, y) + relief(a - 0.22, y) + relief(a, y + 2.6) + relief(a, y - 2.6);
		const cavity = relief(a, y) - around / 4;
		return at(y, 4) * min(1.34, max(0.48, 1 + depth * cavity));
	});
	return s;
}

const spans = [0, 0.24, 0.55, 0.82, 1];
const cuts = {
	feather: [0.5, 0.92, 1, 0.62, 0.03],
	scale: [0.72, 1, 1, 0.74, 0.06],
	fur: [0.55, 1, 0.78, 0.42, 0.02]
};
type Cut = keyof typeof cuts;

/** One keeled plate which hugs the body: lancet feather, shield scale or tuft.
 * A rim is a slightly larger plate showing from underneath. */
function vane(
	b: Sculpt,
	s: Surface,
	cut: Cut,
	ink: string,
	a: number,
	y: number,
	w: number,
	len: number,
	lift: number,
	sway = 0,
	rim?: string
) {
	const reach = girth(s, a, y);
	const blade = (color: string, n: number, size: number, rise: number) =>
		b.strip(
			color,
			spans.length,
			n,
			(row, k, p) => {
				const t = spans[row],
					half = cuts[cut][row],
					keel = cos(k);
				p.set(
					...s(
						a + (sway * t * t - sin(k) * half * w * size) / reach,
						y - len * t * size,
						mix(-0.6, lift, pow(t, 0.6)) + rise + 0.85 * half * max(-0.4, keel)
					)
				);
				return (0.58 + 0.54 * t) * (keel > 0.9 ? 0.94 : keel < -0.1 ? 0.7 : 1.17);
			},
			false
		);
	if (rim) blade(rim, 4, 1.04, -0.35);
	blade(ink, 6, 1, 0);
}

/** Tapered rows overlap downwards and alternate at the half station. */
function plumage(
	b: Sculpt,
	s: Surface,
	colors: string[],
	y: number,
	arc: number,
	num: number,
	w: number,
	len: number,
	side = 0,
	rim?: string,
	layer = 0
) {
	const fur = colors === carmine || colors === pelt;
	const cut: Cut = fur ? 'fur' : colors === shale ? 'scale' : 'feather';
	const count = fur ? Math.round(num * 1.4) : num;
	for (let i = 0; i < count; i++) {
		const u = (2 * (i + 0.5)) / count - 1,
			v = y + (fur ? 1.5 : 0.5) * sin(i * 11 + y);
		vane(
			b,
			s,
			cut,
			colors[(i + Math.round(abs(y))) % colors.length],
			u * arc + side,
			v,
			fur ? w * 0.68 : w,
			len * ((fur ? 1.2 : 1) + 0.1 * cos(i * 3.21 + v)),
			(fur ? 1.9 : 2.3) + layer,
			fur ? 2.4 * sin(2.1 * i + y) : 0,
			rim
		);
	}
}

/** Trace a flat drawing, in centimetres, over a curved surface. */
function inlay(
	b: Sculpt,
	s: Surface,
	ink: string,
	a: number,
	y: number,
	drawing: Flat[],
	r: number,
	lift = 0.3,
	even = false
) {
	const reach = girth(s, a, y),
		last = drawing.length - 1;
	b.sweep(
		ink,
		drawing.map(([x, v], i) =>
			knot(s(a + x / reach, y + v, lift), even ? r : r * (0.35 + 0.65 * sin((PI * i) / last)))
		),
		4
	);
}

/** A vine tendril which rises, then winds into an open spiral. */
const tendril = (size: number, side: number, turns = 1.35, count = 13) =>
	range(count).map((t): Flat => {
		const q = size * (1 - 0.84 * t),
			th = t * turns * TAU;
		return [side * (size - q * cos(th)), q * sin(th)];
	});

/** Paired tendrils about a bud, the basic unit of islimi ornament. */
function palmette(
	b: Sculpt,
	s: Surface,
	a: number,
	y: number,
	size: number,
	ink: string,
	r = 0.36,
	lift = 0.3
) {
	for (const side of sides) inlay(b, s, ink, a, y, tendril(size, side), r, lift);
	const bud = [-0.9, 0.1, 0.9, 1.9].map((v): Flat => [0, v * size]);
	inlay(b, s, ink, a, y, bud, r * 1.9, lift);
}

function rosette(
	b: Sculpt,
	s: Surface,
	a: number,
	y: number,
	size: number,
	ink: string,
	r = 0.4,
	lift = 0.35
) {
	const petals = range(37).map((t): Flat => {
		const q = size * (0.72 + 0.28 * cos(6 * TAU * t));
		return [q * sin(TAU * t), q * cos(TAU * t)];
	});
	inlay(b, s, ink, a, y, petals, r, lift, true);
	b.oval(ink, s(a, y, lift), size * 0.24, size * 0.24, size * 0.24, 0, 7);
}

/** A flat-topped raised welt following a closed contour. */
function welt(
	b: Sculpt,
	s: Surface,
	ink: string,
	y: Contour,
	half: number,
	lift: number,
	n: number
) {
	b.strip(
		ink,
		4,
		n,
		(row, a, p) => {
			const v = [-1, -0.5, 0.5, 1][row];
			p.set(...s(a, y(a) + v * half, lift + (row % 3 ? half * 0.7 : -0.25)));
			return [0.58, 0.98, 1.26, 0.8][row];
		},
		false
	);
}

/** Rounded cord, for contours too steep for a welt. */
function cord(b: Sculpt, s: Surface, ink: string, y: Contour, r: number, lift: number, n: number) {
	b.sweep(
		ink,
		range(n + 1).map((t) => knot(s(TAU * t, y(TAU * t), lift), r)),
		5
	);
}

/** A fine vine waving about a closed contour. Two in antiphase interlace. */
function garland(
	b: Sculpt,
	s: Surface,
	ink: string,
	y: Contour,
	amp: number,
	waves: number,
	r: number,
	lift: number,
	n: number,
	phase = 0
) {
	b.sweep(
		ink,
		range(n + 1).map((t) => {
			const a = TAU * t;
			return knot(s(a, y(a) + amp * sin(waves * a + phase), lift), r);
		}),
		4
	);
}

/** Fitted, engraved bracelet between two rolled rims. */
function bracelet(b: Sculpt, s: Surface, low: number, high: number, lift: number, ink: string) {
	const ring: Surface = (a, y, l = 0) => s(a, y, lift + l);
	b.strip(
		ink,
		4,
		28,
		(row, a, p) => {
			p.set(...ring(a, row < 2 ? low : high, row % 3 ? 0 : -0.8 * lift));
			return [0.5, 0.82, 1.1, 0.6][row];
		},
		false
	);
	const mid = (low + high) / 2,
		amp = (high - low) * 0.2;
	welt(b, ring, alloys.gold, () => low + 1.1, 1.3, 0.2, 28);
	welt(b, ring, alloys.gold, () => high - 1.1, 1.3, 0.2, 28);
	for (const phase of [0, PI]) garland(b, ring, giltLit, () => mid, amp, 7, 0.36, 0.2, 36, phase);
}

/** Flame-edged vambrace or greave. Its tallest tongue climbs the elbow or shin. */
function vambrace(
	b: Sculpt,
	s: Surface,
	ink: string,
	low: number,
	high: number,
	peak: number,
	back: boolean
) {
	const plate: Surface = (a, y, lift = 0) =>
		s(a, y, 2.2 + 0.35 * pow(max(0, (y - low) / (high - low)), 2) + lift);
	const top = (a: number) => {
		const c = back ? PI - turn(a) : turn(a);
		return high + peak * (dome(c, 0.68) + 0.4 * dome(c - 1.75, 0.42));
	};
	b.strip(
		ink,
		8,
		36,
		(row, a, p) => {
			const t = min(1, max(0, (row - 1) / 5));
			p.set(...plate(a, mix(low, top(a), t), row % 7 ? 0 : -1.7));
			return row % 7 ? 0.68 + 0.42 * t : 0.5;
		},
		false
	);
	welt(b, plate, alloys.gold, () => low + 0.9, 1.2, 0.2, 36);
	cord(b, plate, giltLit, top, 0.72, 0.1, 36);
	cord(b, plate, gilt, (a) => mix(low, top(a), 0.8), 0.3, 0.15, 36);
	const face = back ? PI : 0;
	palmette(b, plate, face, low + 6.6, 2.1, giltLit, 0.42, 0.2);
	for (const side of sides)
		palmette(b, plate, face + side * 1.75, low + 6, 1.9, giltLit, 0.38, 0.2);
}

/** Cloth wrapped about a limb. The hem may dip, and the folds swag across it. */
function wrap(
	b: Sculpt,
	s: Surface,
	ink: string,
	top: number,
	hem: Contour,
	lift: number,
	depth: number
) {
	b.strip(
		ink,
		9,
		44,
		(row, a, p) => {
			const t = max(0, (row - 1) / 7),
				fold = cos(3.2 * PI * t + 1.8 * cos(a));
			p.set(...s(a, mix(hem(a), top, t), row ? lift + depth * fold : 0));
			return row ? 0.94 + 0.24 * min(1, depth) * fold : 0.45;
		},
		false
	);
}

function tassel(b: Sculpt, [x, y, z]: V3, size = 1) {
	b.oval(gilt, [x, y, z], 1.35 * size, 1.5 * size, 1.35 * size, 0, 8);
	b.loft(
		'#f1a02e',
		[
			[y - 7 * size, 1.95 * size, 1.95 * size, x, z, 0.74],
			[y - 4 * size, 1.6 * size, 1.6 * size, x, z, 1.06],
			[y - 1.1 * size, 0.85 * size, 0.85 * size, x, z, 0.7]
		],
		10
	);
}

/** A branching ember fissure glowing over the obsidian. */
function fissure(b: Sculpt, s: Surface, a: number, y: number, len: number, seed: number) {
	const crack = (x0: number, y0: number, dx: number, dy: number, count: number, r: number) => {
		const path = range(count).map((t): Flat => [
			x0 + dx * t + 1.5 * sin(8.5 * t + seed) * t * (1.3 - t),
			y0 - dy * t
		]);
		inlay(b, s, ember, a, y, path, r, 3);
		inlay(b, s, highlights.amber, a, y, path, r * 0.5, 3 + r * 0.72);
	};
	const lean = sin(seed * 2.3) > 0 ? 1 : -1;
	crack(0, 0, lean * 3.4, len, 9, 0.62);
	crack(lean * 1.4, -len * 0.42, -lean * 5, len * 0.36, 6, 0.46);
}

function muscles(angle: number, y: number) {
	const u = turn(angle),
		v = PI - u;
	const pec =
		3 * dome(u - 0.5, 0.42) * dome(y - 42.5 - 2 * u, 6.4) -
		1.15 * dome(u - 0.5, 0.42) * dome(y - 34.4 - 1.5 * u, 1.7);
	const abdomen =
		1.4 * dome(u - 0.22, 0.16) * (dome(y - 30.4, 2.7) + dome(y - 24, 2.7) + dome(y - 17.6, 2.8));
	const midline = 1.15 * dome(u, 0.1) * dome(y - 30, 19);
	const flank =
		0.95 * dome(u - 0.95, 0.24) * dome(y - 29, 8) * (0.4 + 0.6 * cos(1.05 * y - 5 * u)) +
		1.1 * dome(u - 0.72, 0.3) * dome(y - 15, 5);
	const clavicle = 0.95 * dome(y - 53 - 2.4 * u, 1.5) * dome(u - 0.6, 0.45);
	const lats = 2.2 * dome(u - 1.75, 0.46) * dome(y - 38, 11);
	const back =
		1.4 * dome(v - 0.32, 0.28) * dome(y - 50, 10) +
		1.6 * dome(v - 0.88, 0.33) * dome(y - 44, 6.4) +
		1.15 * dome(v - 0.27, 0.17) * dome(y - 20, 9) -
		1.5 * dome(v, 0.12) * dome(y - 32, 22);
	return pec + abdomen - midline + flank + clavicle + lats + back;
}

function trunk(b: Sculpt, id: MythicId) {
	const big = id === 'akvan',
		bird = id === 'simurgh',
		drake = id === 'ezhdeha';
	const { skin } = mythicPalettes[id];
	const w = bird ? 0.84 : big ? 1.07 : 1;
	const waist = big ? 0.96 * w : w;
	const ink = bird ? '#822413' : drake ? '#393040' : skin;
	const build = big ? 1 : bird ? 0.5 : 0.85;
	// Trapezius, flowing from the neck into the socket instead of a bare slope.
	const yoke = bird ? 9.8 : big ? 7.6 : 8.4;
	const s = form(
		b,
		ink,
		[
			[-8, 12 * w, 10, 0, 0.6],
			[0, 18 * w, 13, 0, 0.82],
			[9, 17 * w, 12, 0, 0.78],
			[13, 15.9 * waist, 11.7, 0, 0.9],
			[17, 16 * waist, 11.9],
			[21, 16.8 * waist, 12.4],
			[25, 17.5 * waist, 12.9],
			[29, 18.8 * w, 13.6],
			[33, 20 * w, 14],
			[37, 22 * w, 15.1],
			[41, 23 * w, 15.4],
			[46, 24.5 * w, 15.2],
			[50, 25 * w, 14.7],
			[54, 24.5 * w, 13.5, 0, 1.04],
			[57, 20 * w, 12.7],
			[62, 13.2 * w, 10.4],
			[66, 10 * w, 9, 1],
			[71, 8.8 * w, 8.7, big ? 4 : 2, 0.94],
			[77, 9 * w, 8.8, big ? 6 : 2, 0.78]
		],
		big ? 44 : 34,
		big ? 35 : 30,
		(a, y) => build * muscles(a, y) + yoke * dome(turn(a) - PI / 2, 0.54) * dome(y - 59.5, 5.6),
		0.24,
		0.32
	);
	// The sweep stays as a plug behind the moving arm.
	for (const side of sides)
		b.sweep(
			ink,
			[
				[side * 4, 65, 0, 5.8],
				[side * 12, 58, -1, 7.6],
				[side * 20, 52, -1, 8.6],
				[side * 26, 49, 0, 7]
			],
			12
		);
	return s;
}

/** A full loop of saffron silk: up from the right hip, over the left shoulder,
 * then down across the back to where it began. */
function akvanCloak(b: Sculpt, s: Surface) {
	const n = 56;
	// Silk gathers beneath the belt rather than cutting through it.
	const tuck = (y: number) => (y > 14 ? y : 11 + 3 * exp((y - 14) / 3));
	const edge = (v: number) => (a: number) => {
		const rise = cos(a - 1.42);
		return tuck(36 + 23.5 * rise + v * (9.8 - 2.3 * rise));
	};
	const silk: Surface = (a, y, lift = 0) => s(a, y, 1.8 + lift);
	b.strip(
		saffron,
		17,
		n,
		(row, a, p) => {
			const v = row / 8 - 1,
				hem = row % 16 === 0;
			const fold = cos((row * PI) / 2 + 1.1 * sin(2 * a + 0.6));
			p.set(...silk(a, edge(v)(a), hem ? -1.7 : 0.35 + 1.15 * fold));
			return hem ? 0.5 : 0.9 + 0.27 * fold + 0.05 * sin(3 * a);
		},
		false
	);
	for (const side of sides) {
		welt(b, silk, violet, edge(0.74 * side), 1.5, 1.25, n);
		welt(b, silk, alloys.gold, edge(0.92 * side), 0.62, 0.8, n);
	}
	welt(b, silk, giltLit, edge(-0.53), 0.42, 1.3, n);
	garland(b, silk, giltLit, edge(-0.74), 0.8, 14, 0.28, 2.35, 70);

	const [x, y, z] = silk(0.86, edge(0)(0.86), 2.3);
	// The loose end falls from the brooch in opening pleats.
	const fall = (u: number, t: number, lift = 0): V3 => {
		const top = y - 2 - 18 * t;
		return [
			x + 0.5 - 2.2 * t + u * (2.2 + 2.6 * t),
			top + 2.2 * u * t,
			max(z, s(0.86, top, 3)[2]) + 0.8 * cos(5 * u + 1.5 * t) * (0.4 + t) + lift
		];
	};
	b.strip(saffron, 8, 14, (row, a, p) => {
		p.set(...fall(-sin(a), row / 7, 0.4 * cos(a)));
		return (0.88 + 0.24 * cos(5 * sin(a) - (1.5 * row) / 7)) * (cos(a) < -0.1 ? 0.65 : 1);
	});
	b.sweep(
		violet,
		range(9).map((t) => knot(fall(2 * t - 1, 0.93, 0.5), 0.75)),
		5
	);
	for (const side of sides) tassel(b, fall(side * 0.8, 1), 0.72);
	medallion(b, [x, y, z + 0.6], 5.7, '#9942af');

	// Curling clan marks on the bare breast and shoulder blade.
	for (const [a, h, side] of [
		[-0.51, 45, -1],
		[-2.35, 46, 1]
	]) {
		inlay(b, s, tattoo, a, h, tendril(5.9, side, 1.5, 21), 1.38, 0.08);
		inlay(b, s, tattoo, a, h - 1, tendril(3.8, -side, 1.4, 18), 1.18, 0.05);
	}
}

/** Short overskirt of the same silk, tied with a violet under-sash. */
function peplum(b: Sculpt) {
	const n = 60;
	const hem = (a: number) => -8.4 - 1.5 * cos(2 * a);
	const skirt: Surface = (a, y, lift = 0) => {
		const t = max(0, (1.5 - y) / 11),
			r = 1.05 * min(1, t) * cos(15 * a + 0.8 * sin(3 * a)) + lift;
		return [(19.6 + 4 * t + r) * sin(a), y, (14.6 + 2.6 * t + r) * cos(a)];
	};
	b.strip(
		saffron,
		6,
		n,
		(row, a, p) => {
			const t = row / 5;
			p.set(...skirt(a, mix(hem(a), 1.5, t)));
			return 0.9 + 0.24 * (1 - t) * cos(15 * a + 0.8 * sin(3 * a)) - 0.2 * t;
		},
		false
	);
	welt(b, skirt, violet, (a) => hem(a) + 1.5, 1.1, 0.35, n);
	welt(b, skirt, alloys.gold, hem, 0.5, 0.35, n);
	welt(b, skirt, violet, (a) => 0.1 + 0.9 * sin(a), 1.5, 0.9, n);
}

/** Broad, nested plates. Offset the centerline of each row into a keel. */
function ventral(b: Sculpt, s: Surface) {
	for (let i = 0; i < 6; i++) {
		const y = i * 8 + 11;
		const rise = (u: number) => pow(abs(u), 0.87) * 6.5;
		const span = 0.8 - 0.084 * cos(i * 1.12);
		// The free lower lip stands proud of the plate below it.
		const plate = (u: number, v: number, lift = 0) =>
			s(
				u * span,
				y + rise(u) + v * 9,
				1.05 + 1.5 * (1 - u * u) + 0.7 * sin(v * 3) + 1.15 * (1 - v) + lift
			);
		b.strip(
			['#772914', '#9c391d', '#b1411d', '#ac3d1d', '#ca5624', '#dd6128'][i],
			25,
			12,
			(j, a, p) => {
				p.set(...plate(1 - j / 12, 0.5 + 0.5 * sin(a), cos(a) * 0.9));
				return 0.76 + 0.24 * cos(a) - 0.2 * sin(a);
			}
		);
		for (const [v, c, r] of [
			[0.03, bronze, 0.72],
			[0.1, giltLit, 0.32]
		] as const)
			b.sweep(
				c,
				range(20).map((t) => knot(plate(2 * t - 1, v, 0.82), r)),
				5
			);
		if (i > 2) {
			const field: Surface = (u, v, lift = 0) => plate(u, v / 9, lift);
			palmette(b, field, 0, 3.9, 1.35 + 0.25 * (i - 3), gilt, 0.34, 0.95);
		}
	}
	for (const side of sides) {
		for (let j = 0; j < 5; j++)
			plumage(
				b,
				s,
				shale,
				23 + 8 * j,
				1.13,
				6,
				5.2,
				12.6,
				side * 1.89,
				j > 2 ? scaleRim : undefined
			);
		fissure(b, s, side * 1.12, 50, 17, 1.7 + side);
		fissure(b, s, side * 1.5, 31, 14, 3.1 + side);
		fissure(b, s, side * 2.45, 47, 20, 4.4 - side);
	}
	plumage(b, s, shale, 63, 2.31, 12, 5, 12.4, PI, scaleRim, 0.5);
	// Dorsal shields break the line of the spine.
	for (let j = 0; j < 6; j++)
		vane(b, s, 'scale', shale[j % 2 ? 0 : 2], PI, 21 + 8 * j, 4.5, 13, 4.6, 0, scaleRim);
	band(b, 67, 10.6, 10.4, 3, bronze, 1);
}

function simurghBreast(b: Sculpt, s: Surface) {
	for (let j = 0; j < 6; j++)
		plumage(
			b,
			s,
			iris,
			19 + 8 * j,
			PI,
			16,
			4.7,
			15,
			j % 2 ? 0.19 : 0,
			j > 3 ? featherRim : undefined
		);
	// Ivory hackles narrow down the sternum into a point of teal.
	for (let j = 0; j < 5; j++) {
		const n = j + 3;
		for (let i = 0; i < n; i++) {
			const u = (2 * i + 1 - n) / n;
			vane(
				b,
				s,
				'feather',
				(j < 2 ? teal : cream)[(i + j) % 4],
				u * (0.36 + 0.15 * j),
				33 + 6.6 * j + 5 * abs(u),
				3.9,
				15.5 - 2.5 * abs(u),
				4 + 0.2 * j,
				-1.6 * u,
				j < 2 ? giltLit : featherRim
			);
		}
	}
	plumage(b, s, cream, 67, 1.25, 7, 3.9, 13, 0, featherRim, 2);
	plumage(b, s, iris, 68, 1.85, 10, 3.9, 14, PI, featherRim, 1);
}

/** Lapis collar in gold, worn across the breast as in the royal menageries. */
function harness(b: Sculpt, s: Surface) {
	const n = 52;
	const line = (a: number) => 57 - 19 * dome(turn(a), 0.8);
	const collar: Surface = (a, y, lift = 0) => s(a, y, 4.6 + lift);
	b.strip(
		indigo,
		6,
		n,
		(row, a, p) => {
			const v = [-1, -1, -0.4, 0.4, 1, 1][row],
				back = row % 5 === 0;
			p.set(...collar(a, line(a) + 3.5 * v, back ? -3.2 : 0.5 * (1 - v * v)));
			return back ? 0.45 : 0.92 + 0.16 * v;
		},
		false
	);
	for (const side of sides) {
		welt(b, collar, alloys.gold, (a) => line(a) + 3.3 * side, 1.05, 0.25, n);
		welt(b, collar, giltLit, (a) => line(a) + 1.85 * side, 0.34, 0.5, n);
	}
	garland(b, collar, giltLit, line, 0.95, 14, 0.36, 0.6, 70);
	medallion(b, [0, 38, collar(0, 38, 1.7)[2]], 6.6, '#fec04a');
}

function manticoreMane(b: Sculpt, s: Surface) {
	// Short fur follows the ribs and back, leaving the abdomen clear.
	for (let j = 0; j < 4; j++) plumage(b, s, pelt, 21 + 8.5 * j, 2.1, 11, 4.5, 12.5, PI);
	// The mane spills under the collar at the sternum, then falls in tiers.
	plumage(b, s, carmine, 37, 0.62, 5, 4.6, 12);
	for (let j = 0; j < 2; j++)
		plumage(b, s, carmine, 49 + 8 * j, 2, 12, 5, 14.5, PI, undefined, 0.5 * j);
	for (let j = 0; j < 2; j++)
		plumage(b, s, carmine, 53 + 7 * j, 1.2, 9, 4.8, 12.5, 0.09 * j, undefined, 0.5 * j);
	plumage(b, s, carmine, 67, PI, 14, 4.6, 13, 0, undefined, 1.1);
	harness(b, s);
}

function girdle(b: Sculpt, id: MythicId) {
	const big = id === 'akvan';
	const belt = hide(
		b,
		big ? leather : id === 'ezhdeha' ? midnight : indigo,
		[
			[0.5, 17, 13],
			[2, 20, 15],
			[7, 19, 15.4],
			[11, 18.4, 14],
			[12, 17, 13]
		],
		40
	);
	welt(b, belt, bronze, () => 2.1, 1.35, 0.3, 40);
	welt(b, belt, giltLit, () => 2.6, 0.55, 1, 40);
	welt(b, belt, alloys.gold, () => 10.2, 1.1, 0.4, 40);
	for (const phase of [0, PI]) garland(b, belt, gilt, () => 6.3, 1.75, 10, 0.32, 0.3, 50, phase);
	for (let i = 0; i < 10; i++)
		b.oval(giltLit, belt(((i + 0.25) * TAU) / 10, 6.3, 0.3), 0.75, 0.75, 0.75, 0, 6);
	if (big) b.oval(bronze, [0, 6.3, 15.2], 9.4, 6.9, 1.7, 0, 6);
	medallion(b, [0, 6.3, big ? 16.4 : 15.5], big ? 6.2 : 5.75, mythicPalettes[id].gem);
}

export function torso(id: MythicId): Sculpt {
	const b = new Sculpt(),
		s = trunk(b, id);
	if (id === 'akvan') {
		akvanCloak(b, s);
		peplum(b);
	} else if (id === 'ezhdeha') ventral(b, s);
	else if (id === 'simurgh') simurghBreast(b, s);
	else manticoreMane(b, s);
	girdle(b, id);
	return b;
}

/** The dragon's belly shields continue below the belt as a jointed tasset. */
function tasset(b: Sculpt) {
	for (let i = 0; i < 4; i++) {
		const plate = (x: number, t: number, lift = 0): V3 => {
			const drop = 6.2 * i + t * (9.8 - 4.4 * abs(x));
			return [
				x * (8.6 - 1.35 * i) * (1 - 0.12 * t),
				1 - drop,
				1.6 + 0.17 * drop + 1.5 * t - 2 * x * x + lift
			];
		};
		b.strip(['#ac3d1d', '#b1411d', '#9c391d', '#772914'][i], 6, 14, (row, a, p) => {
			p.set(...plate(-sin(a), row / 5, 0.6 * cos(a)));
			return (0.66 + 0.09 * row) * (cos(a) < -0.1 ? 0.6 : 1);
		});
		for (const [t, c, r] of [
			[0.98, bronze, 0.62],
			[0.88, giltLit, 0.3]
		] as const)
			b.sweep(
				c,
				range(9).map((u) => knot(plate(2 * u - 1, t, 0.6), r)),
				5
			);
	}
}

/** Layered coverts, replacing the loincloth on the bird. */
function coverts(b: Sculpt) {
	const fan: Surface = (x, y, lift = 0) => [9 * x, y, 1.4 - 0.2 * y - 1.6 * x * x + lift];
	const tiers: [string[], number, number, number, number][] = [
		[teal, 3, -7, 19, 0.52],
		[iris, 4, -2.5, 14.5, 0.68],
		[cream, 5, 1.5, 10, 0.74]
	];
	tiers.forEach(([colors, n, y, len, spread], j) => {
		for (let i = 0; i < n; i++) {
			const u = (2 * i + 1 - n) / (n - 1);
			vane(
				b,
				fan,
				'feather',
				colors[i % 4],
				u * spread,
				y + 1.5 * abs(u),
				3.5,
				len * (1 - 0.16 * abs(u)),
				1.2 + 0.8 * j,
				1.5 * u,
				giltLit
			);
		}
	});
}

export function sash(id: MythicId): Sculpt {
	const b = new Sculpt();
	if (id === 'ezhdeha') {
		tasset(b);
		return b;
	}
	if (id === 'simurgh') {
		coverts(b);
		return b;
	}
	const big = id === 'akvan';
	for (let j = 0; j < (big ? 3 : 1); j++) {
		const side = j === 2 ? -1 : j,
			length = big ? [37, 45, 31][j] : 29;
		// Side falls are cut on the bias; the centre ends in a point.
		const surface = (x: number, u: number, lift = 0): V3 => [
			(0.76 + 0.36 * u) * x * (j ? 6.5 : 7.8) + side * (5.5 + 7.5 * u) + 1.1 * sin(4 * u),
			1 - u * (length - (j ? 5.5 * (1 + side * x) : 6 * abs(x))),
			(j ? -1.2 : 1.9) +
				u * 7.4 +
				(j ? 1.3 : 0.45) * cos((j ? 8.5 : 6) * x + 2.5 * u) * (0.25 + u) +
				lift
		];
		b.strip(j ? saffron : big ? violet : indigo, 14, 26, (i, a, p) => {
			const u = i / 13,
				x = -sin(a);
			p.set(...surface(x, u, 0.5 * cos(a)));
			const fold = cos((j ? 8.5 : 6) * x + 2.5 * u);
			return (0.88 + (j ? 0.26 : 0.12) * fold) * (cos(a) < -0.1 ? 0.62 : 1);
		});
		for (const edge of sides)
			for (const [x, r, c] of [
				[0.96, 0.52, giltLit],
				[0.79, j ? 0.6 : 0.28, j ? violet : gilt]
			] as const)
				b.sweep(
					c,
					range(11).map((u) => knot(surface(x * edge, u, 0.4), r)),
					5
				);
		for (const [u, r, c] of [
			[0.98, 0.55, gilt],
			[0.91, j ? 0.6 : 0.28, j ? violet : giltLit]
		] as const)
			b.sweep(
				c,
				range(13).map((t) => knot(surface(t * 2 - 1, u, 0.55), r)),
				5
			);
		// Embroidery is drawn in centimetres down the length of the cloth.
		const cloth: Surface = (x, v, lift = 0) => surface(x, -v / length, lift);
		if (j) palmette(b, cloth, 0, -length * 0.66, 1.7, violet, 0.44, 0.75);
		else {
			rosette(b, cloth, 0, -length * 0.36, 3, giltLit, 0.4, 0.75);
			for (const v of big ? [0.17, 0.56, 0.76] : [0.64])
				palmette(b, cloth, 0, -length * v, 1.75, gilt, 0.42, 0.75);
		}
		if (big && j < 2) tassel(b, surface(-0.9 * side, 1), j ? 1 : 1.1);
	}
	return b;
}

const elbow = (id: MythicId) => (id === 'akvan' ? 39 : 35);
function armSize(id: MythicId) {
	return id === 'simurgh' ? 0.815 : id === 'akvan' ? 1.23 : 1;
}
/** Skin on show gets the finer mesh; feathers and scales hide the rest. */
const bare = (id: MythicId) => id === 'akvan' || id === 'manticore';

/** Fitted shoulder shells with pointed lappets and gold islimi. */
function spaulder(b: Sculpt, id: 'ezhdeha' | 'manticore' | 'simurgh') {
	const n = 40,
		dragon = id === 'ezhdeha',
		radius = dragon ? 16.4 : id === 'manticore' ? 15.6 : 13.2,
		top = radius - 1.2;
	const cap: Surface = (a, y, lift = 0) => {
		const h = min(0.999, max(0, (y + 3) / (top + 3)));
		const r = radius * Math.sqrt(1 - h * h) + 0.06 * max(0, -3 - y) + lift;
		return [sin(a) * r, y, cos(a) * r];
	};
	const hem = (a: number) => -6.6 - 5.8 * pow(abs(cos(2 * a)), 1.6);
	b.strip(
		dragon ? alloys.dragonMid : indigo,
		12,
		n,
		(row, a, p) => {
			const t = max(0, (row - 1) / 10);
			p.set(...cap(a, mix(hem(a), top, sin((t * PI) / 2)), row ? 0 : -1.6));
			return row ? 0.72 + 0.42 * t : 0.45;
		},
		false
	);
	cord(b, cap, alloys.gold, hem, 0.95, 0.1, n);
	cord(b, cap, giltLit, (a) => hem(a) + 2.4, 0.36, 0.2, n);
	for (let j = 0; j < 4; j++) {
		const a = (j * PI) / 2;
		palmette(b, cap, a, -3.6, 3.2, giltLit, 0.5, 0.25);
		rosette(b, cap, a, 5.3, 3.3, alloys.gold, 0.45, 0.36);
		b.sweep(
			gilt,
			range(9).map((t) => knot(cap(a + PI / 4, mix(-5, top - 1, t), 0.1), 0.62 - 0.25 * t)),
			5
		);
	}
	b.oval(alloys.gold, [0, top - 0.5, 0], 3.3, 1.4, 3.3, 0, 10);
}

/** Deltoid, biceps and triceps, symmetric so either arm may wear them. */
function brawn(a: number, y: number) {
	const u = turn(a);
	return (
		1.5 * dome(y + 2.5, 7.4) -
		0.95 * dome(y + 12 - 2.6 * abs(sin(a)), 2.4) +
		2.2 * dome(u, 0.85) * dome(y + 22, 7.4) +
		1.9 * dome(PI - u, 0.9) * dome(y + 19, 8.4) -
		1.05 * dome(u - 1.5, 0.3) * dome(y + 21, 9)
	);
}

export function upperArm(id: MythicId): Sculpt {
	const b = new Sculpt(),
		r = armSize(id),
		length = elbow(id),
		fine = bare(id);
	const { skin } = mythicPalettes[id];
	const s = form(
		b,
		id === 'simurgh' ? '#912714' : skin,
		[
			[-length - 6, 3.8 * r, 4 * r, 0, 0.68],
			[-length - 3.3, 6.3 * r, 6.3 * r, 0, 0.9],
			[-length, 6.8 * r, 6.8 * r],
			[-length + 5, 7 * r, 6.9 * r],
			[-21, 7.6 * r, 7.7 * r],
			[-13, 8 * r, 8.2 * r],
			[-8, 9.1 * r, 9.2 * r],
			[-3, 10.4 * r, 10.5 * r],
			[1, 10.9 * r, 11.1 * r],
			[6, 10 * r, 9.9 * r],
			[9, 7.5 * r, 7.4 * r],
			[11, 3.3 * r, 3.2 * r]
		],
		fine ? 28 : 18,
		fine ? 26 : 17,
		(a, y) => r * brawn(a, y),
		0.2
	);
	if (id === 'akvan') {
		for (const side of sides) {
			inlay(b, s, tattoo, side * 1.15, 1, tendril(6.7, side, 1.55, 22), 1.38, 0.06);
			inlay(b, s, tattoo, side * 1.15, 0, tendril(3.4, -side, 1.45, 15), 1.1, 0.05);
			inlay(b, s, tattoo, side * 1.5, -11, tendril(4.6, side, 1.4, 18), 1.25, 0.08);
			inlay(b, s, tattoo, side * 1.23, -20, tendril(4.5, -side, 1.45, 17), 1.18, 0.05);
			const slash = range(14).map((t): Flat => [side * 5.7 * sin(5 * t), 12 * t - 6]);
			inlay(b, s, tattoo, side * 0.82, -9, slash, 1.27, 0.09);
		}
	} else if (id === 'simurgh') {
		plumage(b, s, teal, -15, PI, 10, 3.6, 18);
		plumage(b, s, cream, -7, PI, 10, 3.9, 16, 0.31, featherRim);
		spaulder(b, id);
	} else if (id === 'ezhdeha') {
		spaulder(b, id);
		plumage(b, s, shale, -24, PI, 9, 4.4, 13);
		plumage(b, s, shale, -15, PI, 10, 4.7, 13.5, 0.31);
		plumage(b, s, shale, -6, PI, 10, 5.3, 14.5, 0, scaleRim, 0.5);
		plumage(b, s, shale, 1, PI, 8, 6, 15, 0.39, scaleRim, 0.15);
		for (const side of sides) fissure(b, s, side * 1.2, -8, 19, 2 + side);
	} else {
		plumage(b, s, pelt, -12, PI, 9, 4, 13, 0.2);
		plumage(b, s, pelt, -3, PI, 9, 4.4, 13);
		spaulder(b, id);
	}
	return b;
}

export function forearm(id: MythicId): Sculpt {
	const b = new Sculpt(),
		r = armSize(id),
		L = elbow(id),
		fine = bare(id);
	const { skin } = mythicPalettes[id];
	const s = form(
		b,
		skin,
		[
			[-L - 1.7, 4.74 * r, 4.6 * r, 0, 0.7],
			[-L + 2.2, 5.5 * r, 5.5 * r],
			[-L + 7, 5.6 * r, 5.6 * r],
			[-18, 6.7 * r, 6.9 * r],
			[-12, 7.7 * r, 7.6 * r],
			[-8, 8.3 * r, 8.1 * r],
			[-4, 8 * r, 8 * r],
			[0, 7 * r, 7.1 * r],
			[4, 6.3 * r, 6.3 * r],
			[6.5, 3.2 * r, 3.12 * r]
		],
		fine ? 26 : 18,
		fine ? 22 : 14,
		(a, y) => {
			const u = turn(a);
			return (
				r *
				(1.5 * dome(u - 0.9, 0.5) * dome(y + 10, 6.4) +
					1.3 * dome(PI - u - 0.5, 0.5) * dome(y + 11, 7.4) -
					0.7 * dome(u - 1.75, 0.24) * dome(y + 14, 9) -
					0.5 * dome(u, 0.26) * dome(y + 18, 9))
			);
		},
		0.24
	);
	if (id === 'akvan') {
		bracelet(b, s, -37.5, -25, 2, bronze);
		const loose: Surface = (a, y, lift = 0) => s(a, y, 1.9 + lift);
		welt(b, loose, giltLit, (a) => -22.8 + 0.5 * sin(a), 1.35, 0.1, 28);
		for (const side of sides)
			inlay(b, s, tattoo, side * 1.3, -11, tendril(4.1, side, 1.45, 15), 1.1, 0.03);
	} else if (id === 'manticore') {
		// Longer feathering trails off the point of the elbow.
		plumage(b, s, pelt, 1, PI, 8, 4, 13);
		plumage(b, s, pelt, -10, PI, 8, 3.6, 12, 0.25);
		plumage(b, s, carmine, 3, 0.85, 4, 4.4, 17, PI, undefined, 1.6);
		bracelet(b, s, -31, -22.5, 2.4, indigo);
	} else {
		const bird = id === 'simurgh';
		plumage(b, s, bird ? teal : shale, 5, PI, 9, 4 * r, 13);
		plumage(b, s, bird ? cream : shale, -4, PI, 9, 4.1 * r, 13, 0.35);
		vambrace(b, s, bird ? indigo : bronze, -33, -20, bird ? 9 : 12, true);
		if (bird)
			// Flight feathers fan from the ulna, broad side to the fighting camera.
			for (let i = 0; i < 4; i++)
				quill(
					b,
					(i % 2 ? cream : teal)[i],
					[0, -27 + 4.5 * i, -6.4],
					[0, -10 + 6.2 * i, -20 + 0.8 * i],
					3.1,
					[1, 0, 0.15],
					giltLit,
					1.1,
					0.36
				);
	}
	return b;
}

/** Radiating gathers of full trousers. */
const gathers = (a: number, y: number) => 1.2 * cos(9 * a + 1.2 * sin(2 * a) + 0.05 * y);

export function thigh(id: MythicId): Sculpt {
	const b = new Sculpt(),
		bird = id === 'simurgh';
	const { skin, pants } = mythicPalettes[id];
	if (id === 'akvan') {
		// Volume settles low, around the knee, before the shin gathers it in.
		const trousers = form(
			b,
			pants,
			[
				[-50, 11.2, 11.6, 0, 0.7],
				[-45, 14.2, 14.7, 0, 0.88],
				[-38, 15.7, 16.4],
				[-28, 15.4, 16.6],
				[-16, 14.7, 15.7],
				[-5, 13.7, 14.1],
				[4, 11.6, 11.8, 0, 0.8]
			],
			36,
			18,
			(a, y) =>
				gathers(a, y) * dome(y + 46, 21) +
				0.85 * sin(0.5 * y + 1.6 * cos(2 * a)) * dome(y + 27, 13),
			0.3
		);
		for (const side of sides) {
			rosette(b, trousers, side * 1.3, -33, 4, gilt, 0.4, 0.55);
			palmette(b, trousers, side * 1.3, -24.5, 1.9, gilt, 0.4, 0.55);
		}
		const hem = (a: number) => -13 + 3.5 * cos(a) - 3 * abs(sin(a));
		wrap(b, trousers, saffron, 3, hem, 1.9, 0.8);
		welt(b, trousers, violet, (a) => hem(a) + 1.9, 1.35, 2.75, 44);
		welt(b, trousers, alloys.gold, hem, 0.6, 2.3, 44);
		return b;
	}
	const w = bird ? 0.87 : 1,
		fine = bare(id);
	const s = form(
		b,
		bird ? pants : skin,
		[
			[-51, 4.5 * w, 4.7 * w, 0, 0.6],
			[-46, 7.4 * w, 7.6 * w, 0, 0.9],
			[-41, 8 * w, 8.4 * w, 0.6],
			[-34, 9 * w, 9.8 * w, 1],
			[-27, 10.1 * w, 10.8 * w, 1.2],
			[-18, 11.3 * w, 11.6 * w, 1.1],
			[-10, 11.4 * w, 11.8 * w, 0.4],
			[-4, 11 * w, 11 * w, 0, 0.88],
			[2, 9.6 * w, 9.5 * w, 0, 0.74],
			[6, 6.3 * w, 7.4 * w, 0, 0.7]
		],
		fine ? 28 : 18,
		fine ? 24 : 15,
		(a, y) => {
			const u = turn(a);
			return (
				w *
				(1.6 * dome(u, 0.5) * dome(y + 20, 13) +
					1.75 * dome(u - 0.95, 0.42) * dome(y + 30, 8.4) -
					0.85 * dome(u - 0.5, 0.16) * dome(y + 28, 11) +
					1.5 * dome(PI - u, 0.7) * dome(y + 20, 11) -
					0.85 * dome(u - 1.78, 0.26) * dome(y + 22, 13))
			);
		},
		0.24
	);
	if (id === 'manticore') {
		plumage(b, s, pelt, -26, PI, 12, 4.5, 13, 0.2);
		plumage(b, s, pelt, -16, PI, 12, 4.5, 13);
		plumage(b, s, carmine, -6, 0.93, 5, 4.3, 13);
		// The haunch cloth hangs longest on the flank, clear of a raised knee.
		const hem = (a: number) => -5 - 17 * pow(abs(sin(a)), 1.5);
		wrap(b, s, indigo, 3, hem, 2.5, 0.22);
		cord(b, s, alloys.gold, hem, 0.8, 2.6, 44);
		cord(b, s, giltLit, (a) => mix(hem(a), 3, 0.17), 0.36, 2.85, 44);
		for (const side of sides) {
			rosette(b, s, side * (PI / 2), -8.5, 4.2, alloys.gold, 0.46, 3);
			palmette(b, s, side * (PI / 2), -16.2, 1.35, giltLit, 0.34, 2.95);
		}
		return b;
	}
	for (let j = 0; j < 5; j++) {
		const y = 3 - j * 9;
		plumage(
			b,
			s,
			bird ? (j < 3 ? iris : cream) : shale,
			y,
			PI,
			j > 3 ? 8 : 10,
			(j > 3 ? 4.4 : 5) * w,
			j > 3 ? 11.5 : 14.5,
			j % 2 ? 0.32 : 0,
			j === 1 ? (bird ? featherRim : scaleRim) : undefined
		);
	}
	if (!bird) for (const side of sides) fissure(b, s, side * 1.15, -9, 21, 3.6 + side);
	return b;
}

export function shin(id: MythicId): Sculpt {
	const b = new Sculpt(),
		big = id === 'akvan',
		bird = id === 'simurgh',
		fine = bare(id);
	const { skin, pants } = mythicPalettes[id];
	const L = big ? 54 : 46;
	const w = big ? 1.19 : bird ? 0.78 : 1;
	const s = form(
		b,
		skin,
		[
			[-L - 2, 5.2 * w, 5.8 * w, 0, 0.76],
			[-L + 6, 5.5 * w, 6.2 * w, -0.5],
			[-27, 6.7 * w, 7.1 * w, -0.6],
			[-18, 7.9 * w, 8.5 * w, -0.9],
			[-13, 8.4 * w, 9 * w, -0.6],
			[-7, 8.1 * w, 8.7 * w],
			[-1, 7.7 * w, 8 * w],
			[3, 6.8 * w, 7 * w],
			[6, 4 * w, 4 * w, 0, 0.8]
		],
		fine ? 24 : 18,
		fine ? 20 : 14,
		(a, y) => {
			const u = turn(a);
			return (
				w *
				(2.1 * dome(PI - u - 0.38, 0.5) * dome(y + 14, 7.6) +
					0.85 * dome(u, 0.26) * dome(y + 24, 15) +
					1.2 * dome(u, 0.55) * dome(y, 3.6) -
					0.7 * dome(u, 0.6) * dome(y + 5.6, 2) -
					0.7 * dome(u - 1.45, 0.26) * dome(y + 16, 9))
			);
		},
		0.24
	);
	if (big) {
		// Bloused trousers continue below the knee and gather over the anklet.
		const blouse = form(
			b,
			pants,
			[
				[-33.5, 8.6, 9, -0.6, 0.6],
				[-31, 10, 10.4, -0.6, 0.74],
				[-25, 13.3, 13.9, -0.5],
				[-15, 15.3, 16],
				[-5, 15.2, 15.8],
				[3, 13, 13.4],
				[8, 8, 8.4, 0, 0.8]
			],
			36,
			14,
			(a, y) => gathers(a, y) * dome(y + 22, 13),
			0.3
		);
		welt(b, blouse, gilt, () => -32, 0.8, 0.3, 32);
		bracelet(b, s, -47.5, -35.5, 1.8, bronze);
	} else if (bird) {
		for (let j = 0; j < 3; j++)
			plumage(b, s, j < 1 ? iris : cream, 5 - j * 6.5, PI, 9, 3.7, 12, j % 2 ? 0.35 : 0);
		for (let i = 0; i < 7; i++) {
			const r = 6.5 - 0.25 * i;
			band(b, -20 - i * 3.5, r, r + 0.68, 3.36, i % 2 ? alloys.brass : gilt);
		}
	} else if (id === 'ezhdeha') {
		for (let i = 0; i < 3; i++) plumage(b, s, shale, 6 - i * 9, PI, 9, 4.6, 13.5, i % 2 ? 0.35 : 0);
		vambrace(b, s, bronze, -43, -28, 16, false);
	} else {
		plumage(b, s, pelt, -15, PI, 10, 3.8, 14, 0.2);
		plumage(b, s, pelt, -4, PI, 10, 4, 14);
		// A bronze knee guard picks up the same lapis as the harness.
		const knee: Surface = (a, y, lift = 0) => s(a, y, 2.1 + lift);
		const ridge = (a: number) => -8 - 6 * dome(turn(a), 0.78);
		wrap(b, s, indigo, 0.6, ridge, 2.1, 0.5);
		cord(b, knee, alloys.gold, ridge, 0.72, 0.28, 30);
		palmette(b, knee, 0, -7.4, 2.6, alloys.gold, 0.43, 0.6);
		// Feathering breaks over the paw in place of an anklet.
		plumage(b, s, pelt, -29, PI, 9, 3.7, 13);
	}
	return b;
}

/** Three knuckled toes and a hallux, hooked with talons below a narrow tarsus. */
function talons(b: Sculpt) {
	const scute = alloys.brassOld,
		nail = '#6b391f';
	hide(
		b,
		scute,
		[
			[-8, 3.9, 4.9, 0.8, 0.55],
			[-6, 5, 6, 1.1, 0.8],
			[-3, 4.9, 5.9, 0.8],
			[1, 4.3, 4.9, 0.2],
			[5, 4, 4.5],
			[10, 4.1, 4.6, 0, 0.8]
		],
		16
	);
	for (let i = -1; i <= 1; i++) {
		const yaw = i * 0.46;
		const at = (d: number, y: number, r: number): [number, number, number, number] => [
			sin(yaw) * d + i * 1.2,
			y,
			1.5 + cos(yaw) * d,
			r
		];
		b.sweep(
			scute,
			[
				at(0.5, -4.4, 3),
				at(4.5, -4.4, 2.95),
				at(7.4, -6, 2.4),
				at(10, -5.6, 2.8),
				at(12.8, -6.6, 2.15),
				at(15, -6.2, 2.45),
				at(17.4, -6.8, 1.75)
			],
			10
		);
		b.sweep(
			nail,
			[
				at(16.2, -5.8, 1.95),
				at(18.4, -5.1, 1.75),
				at(20.4, -5.6, 1.25),
				at(21.8, -7.1, 0.7),
				at(22.4, -8.85, 0.05)
			],
			9,
			0.12
		);
	}
	b.sweep(
		scute,
		[
			[0, -3.6, -2, 2.9],
			[0, -5.2, -6, 2.3],
			[0, -5.4, -8.6, 2.5],
			[0, -6, -10.6, 1.8]
		],
		9
	);
	b.sweep(
		nail,
		[
			[0, -5.2, -9.6, 1.9],
			[0, -5.2, -12.4, 1.55],
			[0, -6.6, -14.8, 0.9],
			[0, -8.7, -15.8, 0.06]
		],
		8,
		0.12
	);
}

/** The middle phalanges bear weight. Hooked keratin curls over the pad,
 * ending just above the sole so the instep can turn freely in a kick. */
export function foot(id: MythicId): Sculpt {
	const b = new Sculpt();
	if (id === 'simurgh') {
		talons(b);
		return b;
	}
	const big = id === 'akvan';
	const { skin } = mythicPalettes[id];
	const w = big ? 1.05 : 1;
	hide(
		b,
		skin,
		[
			[-9, 7.91 * w, 11.8, 3, 0.55],
			[-7.3, 8.71 * w, 13.1, 3, 0.74],
			[-4.8, 8.77 * w, 13.24, 3],
			[-2.4, 8.4 * w, 12.28, 2.5],
			[1, 7 * w, 9, 1.38],
			[5, 6 * w, 6.41],
			[10, 5.44 * w, 6.1, 0, 0.78]
		],
		18
	);
	const nail = big ? '#37243c' : id === 'ezhdeha' ? alloys.gold : '#f2cc83';
	const toe = 2.85;
	for (let i = 0; i < 4; i++) {
		const x = (i - 1.5) * 4.36,
			z = 15.84 - 0.32 * abs(x);
		b.sweep(
			skin,
			[
				[x * 0.65, -4.48, 7, toe * 1.31],
				[x * 0.86, -4.46, z - 2, toe * 1.34],
				[x, -4.78, z + 1, toe * 1.25],
				[x * 1.016, -5.65, z + 3.3, toe * 0.91]
			],
			10
		);
		b.sweep(
			nail,
			[
				[x, -4.5, z + 1.8, 1.85],
				[x * 1.023, -4.8, z + 4, 1.78],
				[x * 1.07, -5.75, z + 5.68, 1.22],
				[x * 1.12, -7.35, z + 6.4, 0.67],
				[x * 1.13, -8.85, z + 6.62, 0.05]
			],
			9,
			0.12
		);
	}
	return b;
}
