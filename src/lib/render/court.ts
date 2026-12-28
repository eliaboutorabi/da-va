import { Sculpt, alloys, gold, shine, bronze, ivory, jewel, band, sides, type V3 } from './sculpt';
import { skirt as silkSkirt } from './skirt';
import { curve } from './heads';
import { courtPalettes, type CourtId } from './court-palette';
import { maleHead } from './court-men';
import { femaleHead } from './court-women';
export { courtPalettes, type CourtId };

const { sin, cos, PI } = Math,
	turn = PI * 2;
const lapis = '#103173',
	rose = '#ff6995',
	saffron = '#f69918',
	violet = '#481039',
	wine = '#921a42',
	boot = '#47202b',
	silk = '#ffe2bd',
	leather = '#7b4a2a';
type Knot = [number, number, number, number];
type Surface = (u: number, t: number) => V3;
type Section = [number, number, number, number?, number?];
// Tailoring: a garment is sampled by angle and height, a patch in its own
// (-1..1, 0..1) frame, and a motif in centimetres. Lift is off the cloth.
type Fold = (a: number, y: number) => number;
type Cloth = (a: number, y: number, lift?: number) => V3;
type Patch = (u: number, t: number, lift?: number) => V3;
type Motif = (x: number, y: number) => V3;
type Cut = {
	folds?: Fold;
	dip?: (a: number) => number;
	n?: number;
	cuts?: number;
	open?: boolean;
	light?: number;
};

export function head(id: CourtId): Sculpt {
	return id === 'jamshid' || id === 'barbad' ? maleHead(id) : femaleHead(id);
}

// An embroidered edge follows its parent cloth, even across the folds.
function line(b: Sculpt, c: string, r: number, f: (t: number) => V3, n = 12) {
	b.sweep(
		c,
		Array.from({ length: n + 1 }, (_, i): Knot => [...f(i / n), r]),
		5
	);
}

// A double-sided hemmed cloth. u is across (-1..1) and t up (0..1).
function panel(b: Sculpt, c: string, f: Surface, across = 10, rows = 8, depth = 0.36) {
	b.strip(c, rows + 1, 2 * across + 2, (j, a, p) => {
		const k = Math.round((a / turn) * (2 * across + 2)),
			front = k <= across;
		const u = ((front ? k : 2 * across + 1 - k) * 2) / across - 1;
		const [x, y, z] = f(u, j / rows);
		p.set(x, y, z + (front ? 0 : -depth));
		return 0.89 + 0.08 * Math.cos(u * 4 * PI) + (0.08 * j) / rows;
	});
}

// Pleats gradually diminish towards the waist. Return the pattern surface
// for placing buttons, flower motifs and the contrasting lapels.
function robe(b: Sculpt, c: string, rings: Section[], pleats = 0, depth = 0) {
	const n = pleats ? pleats * 4 : 28;
	function at(a: number, y: number, lift = 0): V3 {
		let i = 1;
		while (i < rings.length - 1 && rings[i][0] < y) i++;
		const [y0, w0, d0, z0 = 0, h0 = depth] = rings[i - 1],
			[y1, w1, d1, z1 = 0, h1 = depth] = rings[i],
			t = (y - y0) / (y1 - y0);
		const fold = (h0 + t * (h1 - h0)) * cos(pleats * a) + lift;
		return [
			sin(a) * (w0 + t * (w1 - w0) + fold),
			y,
			cos(a) * (d0 + t * (d1 - d0) + fold) + z0 + t * (z1 - z0)
		];
	}
	b.strip(c, rings.length, n, (j, a, p) => {
		p.set(...at(a, rings[j][0]));
		return 0.75 + (0.17 * j) / rings.length + (pleats ? 0.15 * cos(pleats * a) : 0.09);
	});
	return at;
}

const bump = (x: number, width: number) => Math.exp(-((x / width) ** 2));

// Broad rolls divided by tight valleys, no two quite the same width.
function creases(
	count: number,
	depth: number,
	swell: (y: number) => number = () => 1,
	lean = 0
): Fold {
	return (a, y) => {
		const w = count * a + 0.7 * sin(2 * a + 0.6) + lean * y;
		return depth * swell(y) * (0.78 + 0.22 * cos(3 * a + 1)) * (cos(w) - 0.24 * cos(2 * w));
	};
}

// A cut garment: rounded between its sections, with irregular folds and a
// hem that may dip. An open hem turns under and shows its shaded lining.
function tailor(b: Sculpt, c: string, rings: Section[], cut: Cut = {}): Cloth {
	const { folds = () => 0, dip = () => 0, n = 40, cuts = 1, open = false, light = 1 } = cut;
	const last = rings.length - 1,
		low = rings[0][0],
		high = rings[last][0];
	const at: Cloth = (a, y, lift = 0) => {
		let i = 1;
		while (i < last && rings[i][0] < y) i++;
		const p = rings[i - 1],
			q = rings[i],
			before = rings[Math.max(0, i - 2)],
			after = rings[Math.min(last, i + 1)];
		const gap = q[0] - p[0],
			t = (y - p[0]) / gap;
		const blend = (k: 1 | 2 | 3) => {
			const from = p[k] ?? 0,
				to = q[k] ?? 0;
			const m = ((to - (before[k] ?? 0)) * gap) / (q[0] - before[0]),
				e = (((after[k] ?? 0) - from) * gap) / (after[0] - p[0]);
			return from + t * (m + t * (3 * (to - from) - 2 * m - e + t * (2 * (from - to) + m + e)));
		};
		const swell = folds(a, y) + lift;
		return [
			sin(a) * (blend(1) + swell),
			y - dip(a) * ((high - y) / (high - low)) ** 2,
			cos(a) * (blend(2) + swell) + blend(3)
		];
	};
	const levels = [low];
	for (let i = 1; i <= last; i++)
		for (let k = 1; k <= cuts; k++)
			levels.push(rings[i - 1][0] + ((rings[i][0] - rings[i - 1][0]) * k) / cuts);
	const under = open ? 2 : 0;
	b.strip(
		c,
		levels.length + under,
		n,
		(j, a, p) => {
			if (j < under) {
				p.set(...at(a, j ? low : Math.min(high, low + 8), j ? -0.9 : -2.2));
				return j ? 0.5 : 0.28;
			}
			const y = levels[j - under];
			p.set(...at(a, y));
			const shade = 0.84 + (0.1 * (y - low)) / (high - low) + 0.13 * folds(a, y);
			return light * Math.min(1.18, Math.max(0.55, shade));
		},
		!open
	);
	return at;
}

// A bevelled woven border, riding every fold, its zigzag baked into the light.
function border(b: Sculpt, c: string, at: Cloth, y: number, h: number, n: number) {
	const rise = [0, 0.16, 0.84, 1];
	b.strip(
		c,
		4,
		n,
		(j, a, p) => {
			const flat = j === 1 || j === 2;
			p.set(...at(a, y + h * rise[j], flat ? 0.55 : -0.25));
			if (!flat) return 0.6;
			return (Math.round((a / turn) * n) + j) % 2 ? 1.2 : 0.76;
		},
		false
	);
}

// Cloth laid over cloth. The hidden underside needs far fewer columns.
function inlay(
	b: Sculpt,
	c: string,
	f: Patch,
	across = 8,
	rows = 8,
	woven = false,
	lining = Math.max(2, Math.ceil(across / 3) + 1)
) {
	const n = across + 1 + lining;
	b.strip(
		c,
		rows + 1,
		n,
		(j, a, p) => {
			const k = Math.round((a / turn) * n),
				over = k <= across;
			const u = over ? (2 * k) / across - 1 : 1 - (2 * (k - across - 1)) / (lining - 1);
			p.set(...f(u, j / rows, over ? 0 : -0.5));
			if (!over) return 0.5;
			return woven ? ((j + k) % 2 ? 1.2 : 0.78) : 0.84 + (0.14 * j) / rows;
		},
		false
	);
}

// The same cloth, framed at both sides and the foot with gold brocade.
function framed(b: Sculpt, c: string, f: Patch, across = 12, rows = 8, edge = 0.09) {
	inlay(b, c, f, across, rows);
	for (const s of sides)
		inlay(b, gold, (u, t, l = 0) => f(s * (1 - edge) + edge * u, t, l + 0.4), 2, rows, true);
	inlay(b, gold, (u, t, l = 0) => f(u, 0.08 * t, l + 0.45), across, 2, true);
}

// A smooth hoop for belts and collars, where a band would show its facets.
function hoop(b: Sculpt, c: string, y: number, w: number, d: number, h: number, n = 36) {
	b.loft(
		c,
		[
			[y - h / 2, w - 0.7, d - 0.7, 0, 0, 0.5],
			[y - h * 0.3, w, d, 0, 0, 0.92],
			[y + h * 0.3, w, d, 0, 0, 1.18],
			[y + h / 2, w - 0.6, d - 0.6, 0, 0, 1]
		],
		n
	);
}

function leaf(
	b: Sculpt,
	c: string,
	f: Motif,
	from: [number, number],
	to: [number, number],
	r: number,
	bow = 0
) {
	const girth = [0.45, 1, 0.78, 0.08];
	b.sweep(
		c,
		[0, 0.36, 0.74, 1].map((t, i): Knot => [
			...f(from[0] + (to[0] - from[0]) * t + bow * sin(PI * t), from[1] + (to[1] - from[1]) * t),
			r * girth[i]
		]),
		5
	);
}

// Raised goldwork: paired leaves climb a stem to an opening lotus.
function palmette(b: Sculpt, f: Motif, h: number, w: number, pairs = 3) {
	line(b, gold, 0.028 * h, (t) => f(0, 0.86 * h * t), 5);
	for (const s of sides) {
		for (let i = 0; i < pairs; i++) {
			const y = h * (0.06 + (0.62 * i) / pairs);
			leaf(
				b,
				gold,
				f,
				[0, y],
				[s * w * (1 - (0.42 * i) / pairs), y + 0.2 * h],
				0.062 * h,
				s * 0.1 * w
			);
		}
		leaf(b, shine, f, [0, 0.7 * h], [s * 0.48 * w, 0.98 * h], 0.058 * h);
	}
	leaf(b, shine, f, [0, 0.68 * h], [0, 1.1 * h], 0.075 * h);
}

// The outstretched wings of the royal sun, long primaries under coverts.
function wings(b: Sculpt, f: (x: number, y: number, lift: number) => V3, y: number, k = 1) {
	const primary: Motif = (u, v) => f(k * u, y + k * v, 0.4),
		covert: Motif = (u, v) => f(k * u, y + k * v, 1.3);
	for (const s of sides) {
		for (let i = 0; i < 8; i++) {
			const t = i / 7;
			leaf(
				b,
				gold,
				primary,
				[s * (4 + 7 * t), 4 * t],
				[s * (8.5 + 11 * t), 13 * t - 8.5],
				1.35 * k,
				s * 1.2
			);
		}
		for (let i = 0; i < 5; i++) {
			const t = i / 4;
			leaf(
				b,
				shine,
				covert,
				[s * (3.5 + 6 * t), 0.6 + 3.6 * t],
				[s * (7.5 + 6.5 * t), 7 * t - 4],
				1.15 * k
			);
		}
		b.sweep(
			gold,
			[
				[...covert(s * 3, 0.5), 1.2 * k],
				[...covert(s * 9.5, 4.6), 1.45 * k],
				[...covert(s * 15, 6.2), 1.05 * k],
				[...covert(s * 20, 6.4), 0.12 * k]
			],
			7
		);
	}
}

function rosebud(b: Sculpt, [x, y, z]: V3, r: number, c = rose) {
	for (let i = 0; i < 5; i++) {
		const a = (i * turn) / 5;
		b.oval(
			c,
			[x + 0.49 * r * sin(a), y + 0.49 * r * cos(a), z],
			0.36 * r,
			0.56 * r,
			0.23 * r,
			-a,
			6
		);
	}
	b.oval(shine, [x, y, z + 0.16 * r], 0.36 * r, 0.36 * r, 0.2 * r, 0, 6);
}
function fruit(b: Sculpt, [x, y, z]: V3, r: number) {
	b.oval(gold, [x, y, z], r, r, r * 0.4);
	b.oval('#c91647', [x, y, z + r * 0.13], 0.88 * r, 0.88 * r, 0.47 * r);
	b.oval(rose, [x - 0.3 * r, y + 0.25 * r, z + 0.56 * r], 0.18 * r, 0.26 * r, 0.08 * r, -0.6, 6);
	b.loft(
		gold,
		[
			[y + r * 0.7, r * 0.25, r * 0.18, x, z],
			[y + r * 1.24, r * 0.5, r * 0.24, x, z]
		],
		5
	);
}
function sun(b: Sculpt, [x, y, z]: V3, r: number) {
	for (let i = 0; i < 16; i++) {
		const a = (i * turn) / 16,
			k = i % 2 ? 1.24 : 1.53;
		b.sweep(
			i % 2 ? gold : shine,
			[
				[x + 0.61 * r * sin(a), y + 0.61 * r * cos(a), z, 0.16 * r],
				[x + r * sin(a), y + r * cos(a), z, 0.13 * r],
				[x + r * k * sin(a), y + r * k * cos(a), z - 0.15 * r, 0.02 * r]
			],
			5
		);
	}
	jewel(b, [x, y, z], r, saffron);
}

function chest(b: Sculpt, id: CourtId) {
	const p = courtPalettes[id],
		j = id === 'jamshid',
		f = id === 'fatemeh-khanum',
		m = id === 'barbad',
		r = id === 'rudabeh';
	b.loft(
		p.skin,
		[
			[49, 11, 10],
			[59, r ? 6.9 : 8.4, r ? 6.4 : 8, 0, -0.8],
			[67, f ? 8 : r ? 5.9 : 6.9, 7, 0, 0.9],
			[77, r ? 6.87 : 8, r ? 6.8 : 8, 0, 2]
		],
		20
	);
	// Breast, shoulder blades and spine, then the pull of cloth at the belt.
	const form: Fold = (a, y) => {
		const x = Math.abs(Math.atan2(sin(a), cos(a)));
		const front = (r ? 2.3 : 1.1) * bump(x - 0.42, 0.31) * bump(y - (r ? 40 : 43), r ? 6.2 : 7);
		const back =
			0.9 * bump(x - 2.5, 0.34) * bump(y - 44, 9) - 0.8 * bump(PI - x, 0.2) * bump(y - 33, 20);
		const pull = j ? 0 : 0.4 * bump(y - 22, 8) * cos(7 * a + 0.2 * (y - 15) * sin(a));
		return front + back + pull;
	};
	const at: Cloth = f
		? robe(b, p.base, [
				[-6, 29, 23],
				[3, 28.5, 22],
				[14, 25.7, 20.8],
				[25, 27, 22.6, 1],
				[36, 27.1, 23, 1],
				[43, 27.6, 22, 1.6],
				[50, 24, 16, 0.3],
				[55, 22, 13],
				[60, 16, 10],
				[63, 8, 8]
			])
		: tailor(
				b,
				j ? p.trim : p.base,
				[
					[-6, j ? 20 : 19, 14.6],
					[3, j ? 18.5 : 17.3, 13.4],
					[14, j ? 17 : m ? 15.4 : 13.6, j ? 12.2 : m ? 11.4 : 10.4],
					[25, j ? 18.6 : m ? 17 : 14.9, j ? 13 : m ? 12.4 : 11.2],
					[36, j ? 22.6 : m ? 20.6 : 18.4, j ? 15.4 : m ? 14.8 : 13.4, 1],
					[43, j ? 25 : m ? 22.4 : 20.6, j ? 16.2 : m ? 15.4 : 13.8, 1.5],
					[50, j ? 26 : m ? 23 : 21.8, j ? 14.8 : m ? 14.3 : 13, 0.3],
					[55, j ? 24.6 : m ? 22.4 : 21, j ? 12.8 : m ? 12.4 : 11.6],
					[60, j ? 17 : 15.6, 10.4],
					[63, 8, 7.8]
				],
				j ? { n: 28, folds: form } : { n: 48, cuts: 2, folds: form }
			);
	if (j) {
		// A lapis coat follows the breastplate under the winged sun.
		const plate = tailor(
			b,
			p.base,
			[
				[12, 18, 13],
				[18, 18.5, 13.3],
				[25, 20, 14.1],
				[36, 23.8, 16.5, 1],
				[43, 26, 17.3, 1.6],
				[50, 27.2, 15.9, 0.4],
				[54, 25.8, 14.3]
			],
			{
				n: 44,
				cuts: 2,
				light: 1.55,
				folds: (a, y) => {
					const x = Math.abs(Math.atan2(sin(a), cos(a)));
					return (
						1.8 * bump(x - 0.42, 0.3) * bump(y - 43.5, 6.2) -
						0.8 * bump(x, 0.08) * bump(y - 29, 12) +
						0.8 * bump(x - 0.24, 0.17) * bump(y - 25, 6) +
						0.9 * bump(x - 2.5, 0.34) * bump(y - 44, 9)
					);
				}
			}
		);
		border(b, gold, plate, 50.6, 3.2, 44);
		wings(b, (x, y, lift) => plate(Math.asin(x / 26), y, lift), 42.4);
		sun(b, [0, 42.4, 19.6], 5.2);
		line(
			b,
			alloys.brassLit,
			0.55,
			(t) => plate((t - 0.5) * 2.5, 28 + 6 * (2 * t - 1) ** 2, 0.25),
			18
		);
		for (const s of sides)
			leaf(
				b,
				alloys.brassLit,
				(x, y) => plate(x / 19, y, 0.2),
				[s * 2, 22],
				[s * 10, 28],
				1,
				s * 2
			);

		// The mantle folds over both shoulders and is pinned at the breast.
		const yoke: Patch = (u, t, l = 0) => {
			const a = PI + u * (PI - 0.8),
				k = 1 - t,
				w = 0.55 * k * cos(9 * a) + l;
			return [
				sin(a) * (13.2 + 13.6 * k ** 0.8 + w),
				61.8 - 2 * k - 5.6 * k * k + l,
				cos(a) * (11.8 + 6.6 * k + w)
			];
		};
		inlay(b, p.base, yoke, 36, 4);
		inlay(b, gold, (u, t, l = 0) => yoke(u, 0.24 * t, l + 0.45), 36, 2, true);
		for (const s of sides) {
			inlay(b, gold, (u, t, l = 0) => yoke(s * 0.96 + 0.04 * u, t, l + 0.45), 2, 4, true);
			jewel(b, [s * 18, 55.6, 13.6], 3.9, p.gem);
		}
	} else if (f) {
		const blouse: Surface = (u, t) => at(u * (0.2 + 0.63 * t), 13 + 47 * t, 0.6);
		panel(b, silk, blouse);
		for (const s of sides) {
			line(b, gold, 1, (t) => blouse(s, t));
			line(b, shine, 0.38, (t) => blouse(s * 1.15, t));
			for (const i of [0, 1, 2]) {
				const a = at(s * (1.03 + 0.17 * i), 44 - i * 5, 0.9);
				rosebud(b, a, 3.5 - i * 0.52, i === 1 ? saffron : rose);
			}
		}
		for (const i of [0, 1, 2]) {
			const necklace = (u: number) => at(u * (0.52 + 0.11 * i), 52 - 6 * i + 7 * u * u, 1.2);
			line(b, gold, 0.43, (t) => necklace(t * 2 - 1));
			for (let k = -7; k <= 7; k++) b.oval(ivory, necklace(k / 7), 0.86, 0.86, 0.86, 0, 6);
		}
		jewel(b, at(0, 48, 1.1), 3.5, wine);
	} else {
		// One robe crosses over the other. The minstrel's wraps his whole left
		// side to the spine; the princess wears hers as a broad shawl lapel.
		const cross = (t: number) => (m ? -0.74 + 1.02 * t : -0.66 + 0.94 * t);
		const wrap: Patch = (u, t, l = 0) => {
			const a = cross(t),
				e = m ? PI - 0.12 : a + 0.38 + 0.66 * t * t;
			return at(a + ((e - a) * (u + 1)) / 2, 13 + 47 * t, l + 0.75);
		};
		inlay(b, p.trim, wrap, m ? 18 : 9, 14);
		inlay(
			b,
			gold,
			(u, t, l = 0) => at(cross(t) + 0.075 * (u + 1), 13 + 47 * t, l + 1.2),
			2,
			16,
			true
		);
		if (r) {
			inlay(b, gold, (u, t, l = 0) => wrap(0.88 + 0.12 * u, t, l + 0.45), 2, 16, true);
			for (let i = 1; i < 6; i++) b.oval(shine, wrap(0.14, i / 6, 0.15), 0.85, 2, 0.5, -0.55, 6);
		}
		// The open throat, and the edge of the robe beneath.
		const inner = (y: number) => -0.5 + (0.48 * (60 - y)) / 15;
		inlay(
			b,
			p.skin,
			(u, t, l = 0) => {
				const y = 46 + 16.6 * t,
					left = inner(y),
					right = cross((y - 13) / 47) + 0.03;
				return at((left + right + u * (right - left)) / 2, y, l + 0.6);
			},
			4,
			5
		);
		inlay(
			b,
			gold,
			(u, t, l = 0) => at(inner(45 + 16 * t) - 0.03 + 0.07 * u, 45 + 16 * t, l + 0.95),
			2,
			7,
			true
		);
		const collar: Patch = (u, t, l = 0) => {
			const a = PI + u * (PI - 0.5),
				w = 11.4 - 1.3 * t + l;
			return [sin(a) * w, 59 + 6.6 * t, cos(a) * (w - 1)];
		};
		inlay(b, p.base, collar, 20, 3);
		line(b, gold, 0.55, (t) => collar(2 * t - 1, 1), 20);
		for (const s of sides)
			palmette(
				b,
				(x, y) => at(s * 0.92 + x / 20, 29 + y, m && s === 1 ? 1.1 : 0.35),
				r ? 12 : 15,
				4.4,
				2
			);
	}

	if (m) {
		// A tooled leather strap crosses onto the shoulder.
		const strap: Surface = (u, t) => at(1.11 - 2.23 * t + u * 0.124, 17 + 40 * t, 1.96);
		panel(b, boot, strap, 4, 14);
		for (const s of sides) line(b, alloys.gilt, 0.31, (t) => strap(s, t));
		jewel(b, strap(0, 0.35), 2.66, p.gem);
	}
	// A rigid cincture with a lobed gem setting.
	const w = f ? 27.1 : j ? 19.4 : m ? 17.7 : 15.8,
		d = f ? 22.6 : j ? 14.4 : m ? 13.6 : 12.6;
	if (f) {
		band(b, 60, 12.3, 10.8, 3, ivory);
		band(b, 61, 11.8, 10.6, 0.9, shine);
		band(b, 15, w, d, 10, p.base);
		for (const edge of sides) band(b, 15 + edge * 3.2, w + 0.22, d + 0.3, 1.54, gold);
		for (let i = -5; i <= 5; i++) {
			const a = i * 0.266;
			b.oval(shine, [w * sin(a), 15, d * cos(a)], 1.32, 2, 0.69, 0.48 * i, 6);
		}
		jewel(b, [0, 15, d + 0.35], 5.4, p.gem);
		return;
	}
	if (j) {
		hoop(b, gold, 60.6, 12.4, 11, 3.6, 28);
		hoop(b, shine, 62.4, 11.6, 10.4, 1.1, 28);
	}
	hoop(b, j ? bronze : m ? wine : alloys.brass, 15, w, d, j ? 11 : 9.6);
	for (const edge of sides) hoop(b, gold, 15 + edge * (j ? 4.5 : 3.8), w + 0.5, d + 0.5, 2.1);
	for (let i = -5; i <= 5; i++) {
		if (!i) continue;
		const a = i * 0.3;
		b.oval(
			i % 2 ? shine : p.gem,
			[(w + 0.1) * sin(a), 15, (d + 0.1) * cos(a)],
			1.5,
			i % 2 ? 2.4 : 1.7,
			0.95,
			0,
			7
		);
	}
	// Lobes for the king's buckle, a chased medallion for the princess.
	if (j)
		for (let i = 0; i < 8; i++) {
			const a = (i * turn) / 8;
			b.oval(gold, [5.3 * sin(a), 15 + 5.3 * cos(a), d + 0.5], 1.75, 2.1, 1.3, -a, 6);
		}
	jewel(b, [0, 15, d + 0.8], r ? 5.6 : 5, r ? gold : p.gem);
	if (r) rosebud(b, [0, 15, d + 3], 2.9, shine);
}

export function torso(id: CourtId) {
	const b = new Sculpt(),
		p = courtPalettes[id];
	chest(b, id);
	const f = id === 'fatemeh-khanum',
		j = id === 'jamshid',
		r = id === 'rudabeh',
		m = id === 'barbad';
	if (f) {
		// Peplum of the blue jacket sits over the pink pleats.
		const coat = robe(
			b,
			p.base,
			[
				[-10, 39, 34],
				[-5, 36.6, 31.8],
				[5, 29.8, 23.7],
				[12, 26.8, 21.5]
			],
			12,
			0.36
		);
		for (const y of [-9.5, -7.8]) line(b, gold, 0.54, (t) => coat(t * turn, y, 0.42), 48);
		for (const s of sides)
			for (let i = 0; i < 4; i++) {
				rosebud(b, coat(s * (0.36 + i * 0.49), 1, 0.65), 3.6, i % 2 ? rose : saffron);
			}
	} else {
		// Short in front where the knee rises, falling away long behind.
		const length = j ? 15 : m ? 14 : 12,
			hem = j ? 25.6 : m ? 24 : 23;
		const skirt = tailor(
			b,
			p.base,
			[
				[-length, hem, hem * 0.78],
				[-length * 0.4, hem - 1, hem * 0.73],
				[1, hem - 2.5, hem * 0.67],
				[10, j ? 18.4 : m ? 16.6 : 14.8, j ? 13.5 : m ? 12.4 : 11.5],
				[14, j ? 17.4 : m ? 15.6 : 13.9, j ? 12.6 : m ? 11.7 : 10.7]
			],
			{
				n: 60,
				open: true,
				folds: creases(10, 1.2, (y) => Math.max(0, 14 - y) / (14 + length)),
				dip: (a) => (r ? 9 : 13) * ((1 - cos(a)) / 2) ** 2
			}
		);
		border(b, gold, skirt, -length, j ? 3.4 : 2.8, 60);
		if (j)
			for (const s of sides) {
				// Leather tassets sweep from the buckle around each hip.
				const tasset: Patch = (u, t, l = 0) => {
					const q = 0.95 * (1 + s * u),
						low = 8.5 - 17 * sin((Math.min(1, q / 1.5) * PI) / 2);
					return skirt(s * (0.42 + q), low + (12 - low) * t, l + 0.95);
				};
				inlay(b, leather, tasset, 12, 4);
				inlay(b, gold, (u, t, l = 0) => tasset(u, 0.18 * t, l + 0.4), 12, 2, true);
			}
		else if (m) {
			const wrap: Patch = (u, t, l = 0) =>
				skirt(0.94 + u * (1.18 - 0.14 * t), 3.2 - length + (length + 8) * t, l + 0.8);
			inlay(b, p.trim, wrap, 14, 4);
			inlay(b, gold, (u, t, l = 0) => wrap(0.05 * u - 0.95, t, l + 0.4), 2, 5, true);
			// The girdle is knotted off-centre and ends in two silk tassels.
			b.oval(gold, skirt(0.44, 9, 2), 3.3, 2.6, 1.7, -0.2, 9);
			for (const i of [0, 1]) {
				const cord = (t: number) => skirt(0.38 + 0.14 * i, 9 - (11 + 4 * i) * t, 1.7),
					[x, y, z] = cord(1);
				line(b, shine, 0.5, cord, 4);
				b.loft(
					gold,
					[
						[y - 6.4, 1.8, 1.5, x, z, 0.75],
						[y - 1.5, 1, 1, x, z],
						[y - 0.6, 1.35, 1.3, x, z, 1.15],
						[y + 0.4, 0.6, 0.6, x, z]
					],
					9
				);
			}
		} else {
			// Gilt fronts part from the buckle over the crimson lining.
			const split = (t: number) => 0.5 - 0.36 * t,
				rise = (t: number) => (length + 11) * t - length;
			inlay(b, p.trim, (u, t, l = 0) => skirt(u * split(t), rise(t), l + 0.7), 8, 6);
			for (const s of sides) {
				inlay(
					b,
					gold,
					(u, t, l = 0) => skirt(s * split(t) + 0.06 * u, rise(t), l + 1.1),
					2,
					6,
					true
				);
				palmette(b, (x, y) => skirt(s + x / 20, y - 8, 0.35), 11, 4.4, 2);
			}
		}
	}
	return b;
}

export function sash(id: CourtId) {
	if (id === 'fatemeh-khanum') return silkSkirt();
	const b = new Sculpt(),
		p = courtPalettes[id];
	const j = id === 'jamshid',
		r = id === 'rudabeh';
	const w = j ? 11.5 : r ? 5.6 : 4.4,
		length = j ? 47 : r ? 43 : 36;
	const tab: Patch = (u, t, l = 0) => [
		u * w * (1 - 0.36 * t) + (j ? 0 : r ? 4 : -2) * sin(t * PI),
		6 - (length - (j ? 8 : 3) * Math.abs(u)) * (1 - t),
		2.4 + (1 - t) * (j ? 12 : 10.5) + 1.45 * sin(PI * t) + 0.55 * cos(PI * u * 2) - u * u + l
	];
	framed(b, j ? p.base : p.trim, tab, 12, 10, j ? 0.09 : 0.16);
	if (j) {
		// A peacock spreads its fan between two lotuses on the king's apron.
		const cloth: Motif = (x, y) => tab(x / w, y / length, 0.3);
		palmette(b, (x, y) => cloth(x, y + 4.5), 8.5, 4.6, 2);
		palmette(b, (x, y) => cloth(x, y + 30), 11, 4.8, 2);
		for (let i = -3; i <= 3; i++) {
			const a = i * 0.42,
				tip: [number, number] = [8.4 * sin(a), 16 + 10.5 * cos(a)];
			leaf(b, i % 2 ? shine : gold, cloth, [2 * sin(a), 16 + 2 * cos(a)], tip, 0.95);
			const [x, y, z] = cloth(tip[0] * 0.86, 16 + 9 * cos(a));
			b.oval(p.gem, [x, y, z + 0.6], 0.95, 1.35, 0.7, -a, 6);
		}
		jewel(b, cloth(0, 16), 2.9, p.gem);
		return b;
	}
	for (const s of sides)
		for (let i = 0; i < 5; i++) {
			const [x, y, z] = tab(s * 0.44, 0.2 + i * 0.125);
			b.oval(i % 2 ? gold : shine, [x, y, z + 0.85], 0.67, 2.45, 0.43, s * 0.65, 6);
		}
	if (r) fruit(b, tab(0, 0.28), 3.45);
	else jewel(b, tab(0, 0.28), 2.8, p.gem);
	if (!r) {
		const [x, y, z] = tab(0, 0);
		b.loft(
			gold,
			[
				[y - 5, 1.89, 1.65, x, z],
				[y - 1, 0.69, 0.69, x, z],
				[y, 1, 1, x, z]
			],
			9
		);
	}
	return b;
}

export function upperArm(id: CourtId) {
	const b = new Sculpt(),
		p = courtPalettes[id],
		j = id === 'jamshid',
		m = id === 'barbad',
		f = id === 'fatemeh-khanum';
	if (f) {
		const wide = 13.4;
		robe(
			b,
			p.base,
			[
				[-40, 3.2, 3.2],
				[-38, 5.9, 5.5, 0, 0],
				[-36, wide * 0.83, wide * 0.82, 0, 0.12],
				[-33, wide * 0.84, wide * 0.81, 0, 0.15],
				[-29, wide, wide, 0, 0.22],
				[-22, wide * 1.05, wide, 0, 0.32],
				[-18, wide * 0.99, wide],
				[-12, wide, wide],
				[-4, wide, wide],
				[1, wide * 0.96, wide * 0.98],
				[5, wide * 0.84, wide * 0.8],
				[8, wide * 0.61, wide * 0.58],
				[9.5, 2, 2]
			],
			8,
			0.48
		);
		for (const k of [0, 1]) {
			b.oval(p.base, [0, -6 - k * 13, 0], 12.2, 11, 11.7, 0, 16);
			band(b, -4 - k * 11, 12.84, 12.84, 1.25, violet);
		}
		rosebud(b, [0, -10, 12.29], 3.5, rose);
		for (const s of sides) {
			b.oval(gold, [s * 3, -13, 11.8], 1.1, 2.62, 0.7, -s * 0.91, 6);
			b.oval(gold, [s * 3, -7, 11.8], 1.1, 2.62, 0.7, s * 0.91, 6);
		}
		band(b, -30, 12.25, 12.25, 6, gold);
		band(b, -30, 12.56, 12.56, 3.1, wine);
		for (let i = 0; i < 8; i++)
			b.oval(
				shine,
				[12.22 * sin((i * PI) / 4), -30, 12.22 * cos((i * PI) / 4)],
				1.05,
				1.58,
				1.05,
				0,
				6
			);
	} else if (j) {
		// A full linen sleeve gathers above the elbow, under the mantle's fall.
		tailor(
			b,
			silk,
			[
				[-40, 3, 3],
				[-38.5, 6.8, 6.6],
				[-35.5, 9.4, 9.2],
				[-30, 10.9, 10.7],
				[-23, 11.2, 11],
				[-14, 10.4, 10.2],
				[-6, 9.7, 9.6],
				[1, 9.3, 9.2],
				[5, 7.8, 7.7],
				[8, 3, 3]
			],
			{ n: 42, folds: creases(7, 0.95, (y) => bump(y + 25, 16), 0.05) }
		);
		const fall = tailor(
			b,
			p.base,
			[
				[-9, 12.3, 12.2],
				[-4, 11.7, 11.6],
				[1, 10.8, 10.6],
				[5, 9, 8.8],
				[8, 5.8, 5.6],
				[9.6, 1.4, 1.4]
			],
			{
				n: 36,
				open: true,
				folds: creases(6, 0.6, (y) => Math.max(0, 8 - y) / 17),
				dip: (a) => 6 * sin(a) ** 2
			}
		);
		border(b, gold, fall, -9, 2.8, 36);
	} else if (m) {
		tailor(
			b,
			silk,
			[
				[-40, 3, 3],
				[-38.5, 6.3, 6.1],
				[-35, 8.6, 8.4],
				[-29, 9.8, 9.6],
				[-21, 9.8, 9.6],
				[-13, 8.6, 8.5],
				[-6, 7, 7]
			],
			{ n: 42, folds: creases(7, 0.85, (y) => bump(y + 27, 15), 0.05) }
		);
		// The short outer sleeve stands clear of the linen.
		const sleeve = tailor(
			b,
			p.base,
			[
				[-19, 12.4, 12.3],
				[-12, 11.2, 11.1],
				[-4, 10.2, 10.1],
				[2, 9.6, 9.5],
				[6, 7.9, 7.8],
				[8.4, 4.8, 4.8],
				[9.6, 1.4, 1.4]
			],
			{ n: 36, open: true, folds: creases(6, 0.6, (y) => Math.max(0, 6 - y) / 25, 0.03) }
		);
		border(b, gold, sleeve, -19, 3.6, 36);
		for (const s of sides)
			palmette(b, (x, y) => sleeve((s * PI) / 2 + x / 11, y - 14, 0.2), 12, 4.2, 2);
	} else {
		// A close-cut sleeve over the deltoid, creased only at the elbow.
		const sleeve = tailor(
			b,
			p.base,
			[
				[-40, 3, 3],
				[-38, 5.8, 5.6],
				[-34, 6.8, 6.6],
				[-28, 6.9, 6.8],
				[-20, 7.2, 7.3],
				[-12, 7.4, 7.6],
				[-5, 7.9, 8],
				[1, 7.9, 7.9],
				[5, 6.8, 6.7],
				[8, 2.6, 2.6]
			],
			{ n: 32, folds: creases(5, 0.5, (y) => bump(y + 33, 9), 0.12) }
		);
		const cap = tailor(
			b,
			p.trim,
			[
				[-4, 10, 9.8],
				[0, 9.4, 9.2],
				[4, 8.1, 7.9],
				[7.4, 5.2, 5],
				[9.2, 1.4, 1.4]
			],
			{ n: 32, open: true, dip: (a) => 4 * sin(a) ** 2 }
		);
		border(b, gold, cap, -4, 1.9, 32);
		palmette(b, (x, y) => sleeve(x / 8, y - 28, 0.2), 12, 3.8, 2);
		fruit(b, sleeve(0, -12.5, 0.2), 2.5);
	}
	return b;
}

export function forearm(id: CourtId) {
	const b = new Sculpt(),
		p = courtPalettes[id],
		j = id === 'jamshid',
		m = id === 'barbad',
		f = id === 'fatemeh-khanum';
	b.loft(
		p.skin,
		[
			[-36, 4.26, 4.26],
			[-32, 4.5],
			[-20, 5.27],
			[-9, 5.84],
			[-4, 5.76],
			[0, 5.68],
			[4, 3]
		],
		16
	);
	if (!f) {
		if (j || m) {
			// An open bell of linen, its lining dark around the wrist guard.
			const y = m ? -22 : -16,
				w = m ? 13 : 12.4;
			const sleeve = tailor(
				b,
				silk,
				[
					[y, w, w],
					[y * 0.72, w * 0.92, w * 0.91],
					[y * 0.36, w * 0.86, w * 0.85],
					[0, 10, 9.8],
					[4, 8, 7.9],
					[7, 3, 3]
				],
				{
					n: 42,
					open: true,
					folds: creases(7, 0.85, (h) => Math.max(0, 7 - h) / (7 - y), 0.04),
					dip: (a) => 2.5 * sin(a) ** 2
				}
			);
			border(b, gold, sleeve, y, m ? 3.4 : 4, 42);
			if (m) border(b, p.trim, sleeve, y + 3.6, 1.8, 42);
			else border(b, bronze, sleeve, y + 4.6, 1.2, 42);
		} else {
			tailor(
				b,
				p.base,
				[
					[-9, 7.7, 7.6],
					[-4, 7.4, 7.3],
					[1, 7, 6.9],
					[5, 5.2, 5.2],
					[7, 2, 2]
				],
				{ n: 32, folds: creases(5, 0.45, (h) => bump(h - 1, 6), 0.12) }
			);
			// The sleeve is turned back in a soft crimson roll.
			const cuff = tailor(
				b,
				p.trim,
				[
					[-14, 9, 8.9],
					[-12.4, 10, 9.9],
					[-9, 10.2, 10.1],
					[-6.6, 9.5, 9.4],
					[-5.4, 7.4, 7.3]
				],
				{ n: 32, open: true, folds: creases(5, 0.3) }
			);
			border(b, gold, cuff, -7.6, 1.2, 32);
		}
		const guard = tailor(
			b,
			j ? alloys.court : m ? boot : alloys.gilt,
			[
				[-31.5, 5.2, 5.2],
				[-29.5, 6, 6],
				[-25, 5.9, 5.9],
				[-19, 6.7, 6.7],
				[-15, 7.5, 7.5],
				[-12, 7.2, 7.2]
			],
			{ n: 24 }
		);
		border(b, gold, guard, -30, 1.8, 24);
		if (!m) border(b, gold, guard, j ? -18.4 : -16.8, 2, 24);
		for (let i = 0; i < 6; i++) {
			const a = (i * PI) / 3;
			leaf(b, shine, (x, y) => guard(a + x, y, 0.05), [0.42, -28], [-0.2, -18.4], 0.62, 0.12);
		}
		if (!m) jewel(b, [0, -23.4, 6], 2.3, p.gem);
	} else {
		robe(
			b,
			silk,
			[
				[-20, 7, 7, 0, 0.19],
				[-16, 7.5, 7.5, 0, 0.19],
				[-10, 8.1, 8.1, 0, 0.22],
				[-6, 8, 8],
				[2, 6.8, 6.8, 0, 0.15],
				[5, 4.9, 4.9]
			],
			8,
			0.63
		);
		robe(
			b,
			p.base,
			[
				[-10, 11.3, 11.3, 0, 0.18],
				[-6, 10.5, 10.5, 0, 0.27],
				[1, 9.4, 9.4, 0, 0.11],
				[5, 6.4, 6.4]
			],
			9,
			0.34
		);
		band(b, -10, 11.78, 11.78, 3.5, gold);
		for (const i of [0, 1, 2]) band(b, -21 + 2 * i, 7.85, 7.85, 2, ivory);
		band(b, -27, 5.84, 5.84, 3.5, gold);
		for (let i = 0; i < 14; i++)
			b.oval(
				ivory,
				[5.22 * sin((i * PI) / 7), -30, 5.22 * cos((i * PI) / 7)],
				1.24,
				1.26,
				1.24,
				0,
				6
			);
	}
	band(b, -32.7, 5.76, 5.76, 2.8, gold);
	band(b, -31, 5.66, 5.66, 1, shine);
	return b;
}

export function thigh(id: CourtId) {
	const b = new Sculpt(),
		p = courtPalettes[id],
		m = id === 'barbad',
		j = id === 'jamshid',
		f = id === 'fatemeh-khanum';
	const w = f ? 14.3 : j ? 12.2 : m ? 12.8 : 12.4;
	// The split tails ride with the swinging leg so the knee can rise freely.
	if (f) {
		robe(
			b,
			p.pants,
			[
				[-52, 4, 4],
				[-50, 7.3, 7, 0, 0.16],
				[-45, w * 0.8, w * 0.8, 0, 0.13],
				[-40, w * 0.96, w, 0, 0.39],
				[-32, w, w * 1.09],
				[-17, w, w * 1.03],
				[-4, 9.6, 10.1, 0, 0.3],
				[3, 8, 8, 0, 0.09],
				[7, 4, 4, 0, 0.14]
			],
			10,
			0.85
		);
	} else {
		// Wide trousers keep their fullness down to the knee.
		tailor(
			b,
			p.pants,
			[
				[-52, 3, 3],
				[-50, w * 0.64, w * 0.62],
				[-46, w * 0.92, w * 0.9],
				[-39, w * 1.02, w * 1.03],
				[-29, w * 0.98, w * 1.02],
				[-16, w * 0.86, w * 0.92],
				[-4, 9.4, 10],
				[4, 8, 8.4],
				[8, 3, 3]
			],
			{ n: 48, folds: creases(8, 1.05, (y) => 0.3 + 0.7 * bump(y + 38, 16), 0.02) }
		);
		// The two flared tails overlap between the legs, so at rest they close
		// into a single skirt rather than a pair of tubes.
		const hem = j ? -40 : m ? -33 : -36,
			flare = j ? 17.4 : m ? 16.2 : 16.6;
		const coat = tailor(
			b,
			j ? p.base : p.trim,
			[
				[hem, flare, flare + 0.4],
				[hem * 0.8, flare * 0.94, flare * 0.96],
				[hem * 0.52, flare * 0.83, flare * 0.87],
				[-9, 12.1, 13],
				[-1, 10.9, 11.8],
				[5, 9.4, 10],
				[9, 3, 3.5]
			],
			{
				n: 60,
				open: true,
				folds: creases(9, j ? 1.5 : 1.2, (y) => Math.max(0, 9 - y) / (9 - hem), 0.012),
				dip: (a) => (j ? 0 : m ? 2 : 3.4) * ((1 + cos(a)) / 2) ** 2
			}
		);
		border(b, gold, coat, hem, j ? 4.4 : 2.4, 60);
		if (j) {
			border(b, shine, coat, hem + 5.4, 1, 60);
			for (const a of [0, PI / 2, -PI / 2])
				palmette(b, (x, y) => coat(a + x / 16, hem + 7.4 + y, 0.35), 17, 6.6);
		} else
			for (const centre of [0, PI]) {
				// Brocade panels, cut to a point, over the crimson underskirt.
				const flap: Patch = (u, t, l = 0) => {
					const low = hem + 2.6 + 5.5 * Math.abs(u);
					return coat(centre + u * (1.02 - 0.34 * t), low + (5 - low) * t, l + 0.95);
				};
				framed(b, p.base, flap);
				const cloth: Motif = (x, y) => coat(centre + x / 16, hem + 8.4 + y, 1.3);
				if (m || centre) palmette(b, cloth, 17, 6.4);
				else {
					fruit(b, cloth(0, 5), 4.2);
					palmette(b, (x, y) => cloth(x, y + 9.4), 12, 5.6, 2);
					for (const s of sides) leaf(b, gold, cloth, [0, 0.4], [s * 7.4, 6.4], 1, s * 1.6);
				}
			}
	}
	return b;
}

export function shin(id: CourtId) {
	const b = new Sculpt(),
		p = courtPalettes[id],
		f = id === 'fatemeh-khanum',
		j = id === 'jamshid';
	const bottom = f ? -34 : j ? -12 : -17,
		w = f ? 12.15 : j ? 12.2 : 12.8;
	if (f) {
		robe(
			b,
			p.pants,
			[
				[bottom - 3, 5.48, 5.39, 0, 0],
				[bottom, 6.28, 6.28, 0, 0.14],
				[bottom + 2, w * 0.75, w * 0.75, 0, 0.36],
				[bottom + 4, w * 0.92, w * 0.91, 0, 0.6],
				[bottom + 7, w, w, -0.7],
				[bottom + 9, w * 0.98, w * 0.98, -0.49],
				[0, w * 0.88, w * 0.88, 0, 0.22],
				[5, 7, 7, 0, 0.15],
				[8, 3, 3]
			],
			9,
			0.9
		);
		b.loft(p.skin, [
			[-48, 4.68],
			[-40, 5.42],
			[-30, 6.45]
		]);
		band(b, -36, 7.64, 7.64, 4, p.trim);
		band(b, -37, 7.86, 7.86, 1, shine);
	} else {
		// The trouser gathers, then spills its fullness over the boot top.
		tailor(
			b,
			p.pants,
			[
				[bottom - 3.5, 6.4, 6.4],
				[bottom - 2, w * 0.77, w * 0.77],
				[bottom + 0.5, w * 0.97, w * 0.97],
				[bottom + 4, w * 1.06, w * 1.06],
				[bottom + 9, w * 1.03, w * 1.03],
				[0, w * 0.96, w * 0.96],
				[4, w * 0.8, w * 0.8],
				[7, w * 0.48, w * 0.48],
				[8.4, 2, 2]
			],
			{ n: 50, folds: creases(9, 1.05, (y) => 0.35 + 0.65 * bump(y - bottom - 1, 9)) }
		);
		// A calf and a slim ankle, where the soft leather breaks into folds.
		const top = bottom - 5.5;
		const shaft = tailor(
			b,
			j ? leather : boot,
			[
				[-49, 5.5, 5.7],
				[-46.5, 6.1, 6.3],
				[-44.5, 5.5, 5.7],
				[-42, 6.1, 6.3],
				[-39.5, 5.6, 5.8],
				[-35, 6, 6.4, -0.3],
				[-29, 7.1, 7.6, -0.7],
				[top, 7.7, 8, -0.3],
				[top + 4, 7.6, 7.7]
			],
			{ n: 22 }
		);
		const cuff = tailor(
			b,
			j ? alloys.court : p.trim,
			[
				[top - 3, 8.1, 8.4, -0.3],
				[top - 1.5, 8.9, 9.2, -0.3],
				[top + 2, 9.4, 9.7, -0.3],
				[top + 3.4, 8.7, 9, -0.3]
			],
			{ n: 26, dip: (a) => 2.4 * ((1 + cos(a)) / 2) ** 4 }
		);
		border(b, gold, cuff, top - 3, 1.6, 26);
		border(b, shine, cuff, top + 1.8, 1.4, 26);
		palmette(b, (x, y) => shaft(x / 7, y - 40, 0.15), top + 34, 4.2);
		if (j) jewel(b, [0, top - 0.5, 9.3], 2.3, p.gem);
		else b.oval(p.gem, [0, top - 0.4, 9.2], 1.4, 1.8, 0.9, 0, 8);
	}
	return b;
}

export function foot(id: CourtId) {
	const b = new Sculpt(),
		p = courtPalettes[id],
		f = id === 'fatemeh-khanum',
		j = id === 'jamshid';
	b.loft(
		boot,
		[
			[-8.25, 5.65, 15, 0, 7.52],
			[-7, 6.17, 15.9, 0, 7.88],
			[-5.68, 6.1, 15.28, 0, 7.88]
		],
		18
	);
	if (f) {
		b.loft(
			p.trim,
			[
				[-6.85, 6.09, 15.7, 0, 8.19],
				[-4.03, 6.11, 15.52, 0, 8.18],
				[-1, 5.84, 12, 0, 4.75],
				[1, 5.24, 9.7, 0, 3],
				[4, 5.15, 6.54],
				[6, 4.98, 5.93]
			],
			18
		);
		band(b, -6.6, 6.31, 16, 1.27, gold, 8);
		band(b, 3.6, 5.79, 7.45, 1.8, shine);
		b.sweep(
			p.trim,
			curve([
				[0, -3.58, 14, 3.87],
				[0, -4.41, 21, 3.14],
				[0, -2, 25, 2.56],
				[0, 3, 25, 1.89],
				[0, 6.8, 22, 1.16],
				[0, 6, 20, 0.12]
			]),
			10
		);
		b.oval(gold, [0, 6, 20], 1.49);
		rosebud(b, [0, 1, 12], 3, saffron);
	} else {
		// A riding boot: full round toe, high instep, welt and stacked heel.
		const c = j ? leather : boot;
		const upper = tailor(
			b,
			c,
			[
				[-6.85, 6.1, 15.6, 8.1],
				[-4.6, 6.2, 15.4, 8],
				[-2.4, 5.9, 13.6, 6.4],
				[0, 5.5, 10.8, 3.9],
				[2.5, 5.3, 8, 1.5],
				[5, 5.3, 6.5, 0.2],
				[7.5, 5.4, 6.1]
			],
			{ n: 24 }
		);
		b.loft(
			boot,
			[
				[-8.25, 4.9, 5, 0, -1.9],
				[-5.5, 5.5, 5.8, 0, -1.5]
			],
			14
		);
		b.loft(
			j ? alloys.brass : alloys.copper,
			[
				[-7.2, 6.3, 15.9, 0, 8, 0.6],
				[-6.6, 6.5, 16.1, 0, 8],
				[-6, 6.2, 15.7, 0, 8, 1.15]
			],
			26
		);
		border(b, j ? gold : alloys.brass, upper, 3.6, 1.8, 24);
		// Walking creases over the instep and a stitched, curling toe-cap.
		for (const i of [0, 1]) line(b, c, 0.5, (t) => upper(1.7 * t - 0.85, 0.2 + 1.7 * i, 0.05), 6);
		line(
			b,
			id === 'barbad' ? alloys.copper : gold,
			0.42,
			(t) => upper(2.3 * t - 1.15, 1.9 * sin(PI * t) - 4.9, 0.1),
			10
		);
	}
	return b;
}

/** The two vessels share the thumb-up grip of the smith's hammer. */
export function prop(id: 'jamshid' | 'fatemeh-khanum') {
	const b = new Sculpt(),
		king = id === 'jamshid',
		p = courtPalettes[id];
	b.loft(
		gold,
		[
			[-10, 4.6],
			[-9, 4.65],
			[-7, 2.4],
			[-5, king ? 2.6 : 2.38],
			[6, king ? 2.64 : 2.42],
			[9, 3.63]
		],
		16
	);
	band(b, -8, 3.45, 3.45, 1.45, shine);
	band(b, 7.2, 3.25, 3.25, 1.68, shine);
	if (king) {
		b.loft(
			alloys.court,
			[
				[8, 3.1],
				[10, 5.68],
				[13, 7.46],
				[18, 8.11],
				[20.3, 9.04]
			],
			24
		);
		band(b, 19.76, 9.47, 9.47, 1.96, shine);
		band(b, 11, 7.1, 7.1, 1.63, gold);
		for (let i = 0; i < 10; i++) {
			const a = (turn * i) / 10;
			b.oval(shine, [7.73 * sin(a), 15, 7.73 * cos(a)], 2.25, 3.54, 2.25, 0, 7);
			b.oval(p.gem, [8.45 * sin(a), 15.4, 8.45 * cos(a)], 1.9, 2.38, 1.9, 0, 7);
		}
		b.loft(
			lapis,
			[
				[20.29, 8.45],
				[20.46, 8.39]
			],
			24
		);
		b.oval(p.gem, [0, 20, 0], 4.53, 1.6, 4.53);
	} else {
		// Painted saucer and tulip-shaped istikān.
		b.loft(
			ivory,
			[
				[8.26, 3.54],
				[9.16, 7.28],
				[10.42, 9.83],
				[10.94, 9.78],
				[10.21, 6.45],
				[10, 4]
			],
			24
		);
		band(b, 10.85, 9.89, 9.89, 0.83, gold);
		b.loft(
			'#b22f14',
			[
				[10, 3.57],
				[11, 3.49],
				[13.6, 4.66],
				[17, 3.78],
				[20.86, 4.82],
				[21.41, 4.81]
			],
			20
		);
		b.loft(
			'#661519',
			[
				[21.36, 4.55],
				[21.52, 4.52]
			],
			20
		);
		for (const y of [11, 21.2]) band(b, y, y === 11 ? 4.14 : 5, y === 11 ? 4.14 : 5, 1, gold);
		for (let k = 0; k < 9; k++)
			b.oval(
				k % 2 ? gold : ivory,
				[4.55 * sin((k * turn) / 9), 14.8, 4.55 * cos((k * turn) / 9)],
				0.62,
				1.67,
				0.59,
				0,
				6
			);
		b.sweep(
			shine,
			curve([
				[4.34, 20, 0, 0.55],
				[6.42, 20.22, 0, 0.72],
				[7.13, 17.81, 0, 0.74],
				[6.51, 15.73, 0, 0.69],
				[4.24, 13.5, 0, 0.62]
			])
		);
	}
	return b;
}

// Build outward-facing ornament in local +Z, then fasten it to the back.
class Backpiece extends Sculpt {
	override mesh(material: Parameters<Sculpt['mesh']>[0]) {
		const mesh = super.mesh(material);
		mesh.geometry.rotateY(PI);
		return mesh;
	}
}

function mantle(b: Sculpt) {
	const { base, gem } = courtPalettes.jamshid;
	// Seven heavy folds open towards the hem and roll slightly sideways, while
	// the outer edges curve around the body.
	const cape: Patch = (u, t, l = 0) => {
		const k = 1 - t,
			w = 7 * PI * u + 0.7 * sin(2.6 * u + 1) + 0.5 * k,
			f = (0.7 + 2.9 * k) * (cos(w) - 0.24 * cos(2 * w));
		return [
			u * (23 + 23 * k ** 0.9) + 1.3 * k * sin(w),
			57 - 128 * k + 11 * k * k * u * u,
			18 + 23 * k - (8 + 10 * k) * u * u + f - 8 * t ** 9 + l
		];
	};
	panel(b, base, cape, 48, 13, 1.51);
	for (const s of sides)
		inlay(b, gold, (u, t, l = 0) => cape(s * 0.955 + 0.045 * u, t, l + 0.5), 2, 18, true);
	inlay(b, gold, (u, t, l = 0) => cape(u, 0.004 + 0.045 * t, l + 0.6), 48, 2, true, 49);
	for (const u of [-0.74, -0.4, 0, 0.4, 0.74])
		palmette(b, (x, y) => cape(u + x / 46, 0.062 + y / 128, 0.9), u ? 19 : 15, 6.6);

	// A peacock's train falls between the shoulders.
	line(b, gold, 0.6, (t) => cape(0, 0.24 + 0.5 * t, 0.9), 10);
	for (let i = 0; i < 5; i++) {
		const t = 0.64 - i * 0.082;
		for (const s of sides) {
			const u = s * (0.09 + i * 0.05),
				[x, y, z] = cape(u, t, 1.1),
				tilt = s * (0.3 + 0.05 * i);
			leaf(b, gold, (v, h) => cape(v, h, 0.9), [0, t + 0.12], [u, t + 0.015], 0.9, u * 0.3);
			b.oval(gold, [x, y, z], 3, 4.5, 1.1, tilt, 8);
			b.oval(lapis, [x, y - 0.4, z + 0.8], 1.95, 2.8, 0.9, tilt, 6);
			b.oval(gem, [x, y - 0.8, z + 1.5], 1.05, 1.5, 0.65, tilt, 6);
		}
	}

	// The short upper mantle, longest over the shoulder blades.
	const capelet: Patch = (u, t, l = 0) => {
		const drop = 26 + 14 * bump(Math.abs(u) - 0.74, 0.26),
			k = 1 - t,
			q = (drop * k) / 128;
		return [
			u * (24.5 + 8 * k),
			59 - drop * k,
			21.4 + 23 * q - (8 + 8 * q) * u * u - 6 * t ** 6 + (0.4 + 1.2 * k) * cos(6 * PI * u) + l
		];
	};
	framed(b, base, capelet, 30, 5, 0.06);
	wings(b, (x, y, lift) => [x, y, 25.6 + lift - 8 * (x / 28) ** 2], 42, 1.25);
	sun(b, [0, 42, 27], 6.4);
}

function lute(b: Sculpt) {
	// A common frame keeps all eleven strings and tuning pegs on the
	// same diagonal as the barbat's carved soundboard.
	const point = (x: number, y: number, z: number): V3 => [
		0.71 * x + 0.704 * y - 1,
		-0.704 * x + 0.71 * y + 29,
		30.5 + z - 0.05 * y
	];
	const wood = '#95451b',
		light = '#e49852',
		dark = '#481a14';
	const shape = (a: number, t: number, d = 0): V3 => {
		const v = t * 2 - 1,
			r = Math.sqrt(Math.max(0, 1 - v * v)) * (1 - 0.44 * v);
		return point(15.4 * r * sin(a), 22 * v, -(1 - cos(a)) * 7.3 * r + d);
	};
	b.strip(wood, 21, 32, (j, a, p) => {
		p.set(...shape(a, j / 20));
		return 0.88 + 0.26 * sin(6 * a) + 0.15 * cos(13 * a);
	});
	const outline = (t: number, s: number, scale = 1): V3 => {
		const y = -cos(t * PI),
			x = sin(t * PI) * (1 - 0.44 * y);
		return point(s * 15.4 * scale * x, 22 * scale * y, 0.01);
	};
	panel(b, light, (u, t) => outline(Math.acos(1 - 2 * t) / PI, u), 12, 28, 0.82);
	for (const s of sides)
		for (const scale of [1, 0.92, 0.88]) {
			line(b, scale === 0.92 ? dark : gold, 0.39, (t) => outline(t, s, scale), 30);
		}
	const arc = (r: number, t: number, d: number) =>
		point(r * sin(turn * t), r * cos(turn * t) + 1, d);
	for (const r of [6.4, 5.7, 4.98, 1.3])
		line(b, r === 6.4 || r === 4.98 ? gold : dark, 0.51, (t) => arc(r, t, 0.64), 24);
	for (let i = 0; i < 12; i++)
		line(b, dark, 0.34, (t) => arc(1 + t * 4.28, i / 12 + 0.11 * sin(t * PI), 0.65), 7);
	for (const s of sides) {
		for (let i = 0; i < 3; i++) {
			line(
				b,
				wood,
				0.36,
				(t) => {
					const a = t * PI * 1.78;
					return point(s * (9.45 + (1.8 - t) * sin(a)), -10 + i * 5 + (2.59 - t) * cos(a), 0.57);
				},
				10
			);
		}
	}
	b.sweep(dark, [
		[...point(-7, -12, 1), 1.2],
		[...point(7, -12, 1), 1.2]
	]);
	b.sweep(
		wood,
		[
			[...point(0, 14, -2.1), 4.1],
			[...point(0, 52, -1.73), 3.22],
			[...point(0, 55, -1.4), 3.04],
			[...point(0, 60, -10), 2.8]
		],
		12
	);
	panel(b, dark, (u, t) => point(u * (3.85 - t), 14 + 41 * t, 1.85), 6, 8, 0.9);
	for (let i = 0; i < 10; i++) {
		const y = 17 + i * 3.55;
		b.sweep(
			wood,
			[
				[...point(-3.32, y, 1.95), 0.19],
				[...point(3.32, y, 1.95), 0.19]
			],
			5
		);
	}
	for (const s of sides) line(b, gold, 0.38, (t) => point(s * (3.85 - t), 14 + 41 * t, 2.01));
	for (let i = -5; i <= 5; i++) {
		const s = i % 2 === 0 ? 1 : -1,
			y = 49 + i * 1.12;
		const a = point(s * 5.07, y, -1);
		b.sweep(gold, [
			[...point(s * 2.2, y, -1), 0.62],
			[...a, 0.59]
		]);
		b.oval(wood, a, 1.53, 1.53, 1.54, 0, 7);
		b.sweep(
			shine,
			[
				[...point(i * 0.72, -12, 2.12), 0.105],
				[...point(i * 0.45, 54, 2.13), 0.081]
			],
			4
		);
	}
	// Tuck the sling under the coat rather than ending above the collar.
	// Gold piping follows the strap from the shoulder to the bowl.
	const strap = curve([
		[-16, 46, -10, 2.14],
		[-19, 56, -2, 2.14],
		[-21, 56, 9, 2.12],
		[-22, 47, 18, 2.03],
		[-20, 34, 21, 1.94],
		[-13, 24, 22, 1.74],
		[-10, 20, 24, 1.6]
	]);
	b.strip(boot, strap.length, 10, (i, a, p) => {
		const [x, y, z, w] = strap[i];
		p.set(x + w * sin(a), y + 0.41 * cos(a), z + 0.67 * cos(a));
		return 0.84 + 0.13 * cos(4 * a);
	});
	for (const side of sides) {
		b.sweep(
			bronze,
			strap.map(([x, y, z, w]) => [x + side * w * 0.81, y, z + 0.42, 0.18]),
			5
		);
	}
	b.oval(gold, [-20.9, 40, 20.76], 1.22, 1.22, 0.6);
}

export function back(id: 'jamshid' | 'barbad'): Sculpt {
	const b = new Backpiece();
	if (id === 'jamshid') mantle(b);
	else lute(b);
	return b;
}

export function hair(id: 'rudabeh') {
	const b = new Sculpt(),
		p = courtPalettes[id];
	// A three-strand plait. Each strand crosses under its neighbour on
	// alternate turns, with the white streak becoming a thin silk tracer.
	const center = (t: number): V3 => [
		20 * t * sin(7 * t),
		-6 - 131 * t + 23 * t ** 10,
		-12 - 32 * (1 - Math.exp(-5 * t)) - 24 * t ** 7
	];
	const radius = (t: number) => (5.78 - 2.64 * t + 1.74 * sin(t * PI)) * (1 - 0.93 * t ** 14);
	// Draw the locks together under each clasp, then let them spread again.
	const width = (t: number) => 1 - 0.66 * Math.exp(-7 * sin(((t - 0.1) * PI) / 0.2) ** 2);
	for (let k = 0; k < 3; k++) {
		const lock = (t: number, a = 0): Knot => {
			const [x, y, z] = center(t),
				r = radius(t),
				angle = t * turn * 3 + (k * turn) / 3;
			return [
				x + 1.09 * r * width(t) * sin(angle) + a * r * 0.52,
				y,
				z + 0.59 * r * width(t) * sin(2 * angle) + (a ? Math.sign(a) * 0.97 * r : 0),
				r * (a ? 0.106 : 1)
			];
		};
		const braid = (a: number) => Array.from({ length: 91 }, (_, i) => lock(i / 90, a));
		b.sweep(['#160e20', '#21142b', '#2b1b30'][k], braid(0), 10, 0.22);
		b.sweep(k === 0 ? '#af9c94' : '#4e3045', braid(-0.54), 5);
	}
	for (const i of [0, 1, 2, 3, 4]) {
		const t = 0.1 + i * 0.2,
			[x, y, z] = center(t),
			r = radius(t);
		const cuff = (t: number, off: number): V3 => [
			x + 1.58 * r * sin(t * turn),
			y + off + 1.15 * cos(t * turn),
			z + 1.39 * r * cos(t * turn)
		];
		for (const h of [-1.06, 0, 1.06])
			line(b, h === 0 ? bronze : shine, 1.08, (t) => cuff(t, h), 20);
		b.oval(p.gem, cuff(0.5, 0), 1.92, 2.51, 1.1);
	}
	return b;
}
