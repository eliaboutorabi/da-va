import { Sculpt, alloys, gold, shine, bronze, ivory, jewel, band, sides, type V3 } from './sculpt';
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
	silk = '#ffe2bd';
type Knot = [number, number, number, number];
type Surface = (u: number, t: number) => V3;
type Section = [number, number, number, number?, number?];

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
	const at = robe(b, j ? p.trim : p.base, [
		[-6, f ? 24 : 20, 15],
		[3, f ? 22 : 18, 14],
		[14, f ? 19 : r ? 15 : 16, f ? 14 : 11],
		[25, f ? 21 : r ? 16 : 17, f ? 15 : 12],
		[36, f ? 23 : r ? 19 : 21, f ? 18 : 15, 1],
		[43, f ? 24 : 22, f ? 18 : 15.5, 1.6],
		[50, f ? 24 : j ? 26 : 23, f ? 16 : 14.5, 0.3],
		[55, j ? 25 : 22, 13],
		[60, 16, 10],
		[63, 8, 8]
	]);
	if (j) {
		// Embossed winged cuirass and the two clasps of the mantle.
		robe(
			b,
			alloys.court,
			[
				[15, 17, 12],
				[24, 18.3, 12.9],
				[36, 22, 16, 1],
				[43, 23.5, 16.4, 1.6],
				[51, 26.5, 15],
				[54, 25, 14]
			],
			0
		);
		for (const s of sides) {
			for (let i = 0; i < 9; i++) {
				const x = i * 1.8,
					y = 31 + i * 1.73;
				b.sweep(
					i % 2 ? gold : shine,
					[
						[s * 2, 44, 18, 1.2],
						[s * (6 + x * 0.36), 41 + i * 0.59, 18, 1.7],
						[s * (8 + x * 0.62), y + 2, 17 - x * 0.41, 1.25],
						[s * (9 + x * 0.78), y, 15.4 - x * 0.47, 0.08]
					],
					7
				);
			}
			line(b, gold, 0.67, (t) => [s * (3 + 16 * t), 50 + 5 * t * t, 16.7 - 3.24 * t * t], 10);
			b.oval(p.base, [s * 18.4, 54, -1], 12.92, 6.72, 14.1, -0.21 * s, 18);
			for (const k of [0, 1, 2])
				b.oval(
					k === 1 ? lapis : gold,
					[s * (18.8 + k), 57 - k * 1.85, 0],
					12.36,
					3.4,
					14.4,
					-0.21 * s,
					16
				);
			jewel(b, [s * 19.2, 55, 13.2], 3.9, p.gem);
		}
		sun(b, [0, 43.5, 19.3], 6);
		for (const y of [24, 27])
			line(
				b,
				alloys.brassLit,
				0.46,
				(t) => at((t - 0.5) * 2.35, y + 5 * (2 * t - 1) ** 2, 1.17),
				20
			);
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
		// Crossed silk lapels, slipping beneath the belt.
		for (const s of sides) {
			const wrap: Surface = (u, t) =>
				at(
					s * (1.42 * t - 0.7) + u * (m ? 0.21 : 0.16),
					14 + 46 * t,
					(s === 1 ? 1.1 : 0.48) + 0.2 * cos(t * PI)
				);
			panel(b, s === 1 ? p.trim : m ? '#125144' : violet, wrap, 5, 15);
			for (const k of sides) line(b, gold, 0.5, (t) => wrap(k, t), 16);
			for (let i = 1; i <= 6; i++) {
				const t = i / 7;
				if (s === 1 || i > 4 || i < 2) {
					const a = wrap(0, t);
					b.oval(shine, a, 1.08, 1.92, 0.47, -s * 0.55, 6);
					if (s === 1) b.oval(p.gem, [a[0], a[1], a[2] + 0.36], 0.69, 0.9, 0.28, 0, 6);
				}
			}
		}
		for (const s of sides)
			for (let i = 0; i < 3; i++) {
				const a = at(s * (0.84 + 0.08 * i), 47 - 4 * i, 0.38);
				b.oval(i % 2 ? shine : gold, a, 1.1, 2.3, 0.65, s * (i % 2 ? 0.69 : -0.69), 6);
			}
	}

	if (m) {
		// A tooled leather strap crosses onto the shoulder.
		const strap: Surface = (u, t) => at(1.11 - 2.23 * t + u * 0.124, 17 + 40 * t, 1.96);
		panel(b, boot, strap, 4, 14);
		for (const s of sides) line(b, alloys.gilt, 0.31, (t) => strap(s, t));
		jewel(b, strap(0, 0.35), 2.66, p.gem);
	}
	if (r) {
		// Pomegranate blossom at the right shoulder, with two hanging chains.
		for (const y of [0, 1]) line(b, gold, 0.39, (t) => at(0.8 * t, 45 - 2.3 * y + 8 * t * t, 1.37));
		fruit(b, at(0.84, 53, 1.24), 2.64);
	}
	band(b, 60, 12.3, 10.8, 3, j ? gold : f ? ivory : p.trim);
	band(b, 61, 11.8, 10.6, 0.9, shine);
	// A rigid cincture with a lobed gem setting.
	const w = f ? 21 : r ? 16.5 : 18,
		d = f ? 15.4 : 12.75;
	band(b, 15, w, d, 10, j ? bronze : m ? wine : r ? violet : p.base);
	for (const edge of sides) band(b, 15 + edge * 3.2, w + 0.22, d + 0.3, 1.54, gold);
	for (let i = -5; i <= 5; i++) {
		const a = i * 0.266;
		b.oval(shine, [w * sin(a), 15, d * cos(a)], 1.32, 2, 0.69, 0.48 * i, 6);
	}
	jewel(b, [0, 15, d + 0.35], 5.4, p.gem);
}

export function torso(id: CourtId) {
	const b = new Sculpt(),
		p = courtPalettes[id];
	chest(b, id);
	const f = id === 'fatemeh-khanum',
		j = id === 'jamshid',
		r = id === 'rudabeh',
		m = id === 'barbad';
	const length = f ? 14 : r ? 13 : 17;
	const hem = f ? 27.5 : r ? 24 : 26;
	const skirt = robe(
		b,
		f || j ? p.trim : p.base,
		[
			[-length, hem, hem * 0.76, 0, f ? 1.4 : 0.64],
			[-length + 3, hem - 0.3, hem * 0.76 - 0.3, 0, f ? 1.4 : 0.64],
			[-length * 0.4, hem - 2, hem * 0.7, 0, 1],
			[-2, f ? 24 : 22, f ? 17.5 : 16, 0, 0.68],
			[10, f ? 20 : r ? 17 : 18.4, f ? 15 : 13, 0, 0.24]
		],
		f ? 20 : 14
	);
	for (const y of [-length + 1, -length + 3.4])
		line(b, gold, y === -length + 1 ? 0.84 : 0.38, (t) => skirt(t * turn, y, 0.42), f ? 80 : 56);
	if (f) {
		// Peplum of the blue jacket sits over the pink pleats.
		const coat = robe(
			b,
			p.base,
			[
				[-4, 27.85, 20.65],
				[-1, 26.6, 19.95],
				[6, 22.8, 16.7],
				[12, 20.7, 15.3]
			],
			12,
			0.36
		);
		for (const y of [-3.5, -1.8]) line(b, gold, 0.54, (t) => coat(t * turn, y, 0.42), 48);
		for (const s of sides)
			for (let i = 0; i < 4; i++) {
				rosebud(b, coat(s * (0.36 + i * 0.49), 4, 0.65), 2.6, i % 2 ? rose : saffron);
			}
	} else {
		for (const s of sides) {
			const edge: Surface = (u, t) =>
				skirt(s * (0.55 - 0.39 * t) + 0.22 * u, -length + 1 + (length + 9) * t, 0.87);
			panel(b, j ? p.base : p.trim, edge, 6, 9);
			for (const k of sides) line(b, gold, 0.47, (t) => edge(k, t));
			const center = edge(0, 0.38);
			if (r) fruit(b, center, 3.2);
			else if (j) jewel(b, center, 2.47, p.gem);
			else rosebud(b, center, 2.94, shine);
			for (let i = 0; i < 4; i++) {
				const a = (i % 2 ? 0.09 : -0.09) + 0.94;
				b.oval(
					gold,
					skirt(s * a, -length + 6 + 3.8 * i, 0.48),
					1.3,
					2.38,
					0.7,
					s * (i % 2 ? -0.7 : 0.7),
					7
				);
			}
		}
		if (m) {
			for (const x of [-5, 5]) b.oval(p.trim, [x, 8, 14.8], 4, 2.6, 1.8, x * 0.06);
			jewel(b, [0, 7, 14.9], 3.3, shine);
		}
	}
	return b;
}

export function sash(id: CourtId) {
	const b = new Sculpt(),
		p = courtPalettes[id];
	const j = id === 'jamshid',
		f = id === 'fatemeh-khanum',
		r = id === 'rudabeh';
	const w = j ? 7.5 : f ? 5.8 : r ? 5.4 : 4,
		length = j ? 47 : f ? 29 : r ? 43 : 36;
	const tab: Surface = (u, t) => [
		u * w * (1 - 0.42 * t) + (f ? -2 : r ? 4 : -2) * sin(t * PI),
		6 - (length - (j ? 5 : 2) * Math.abs(u)) * (1 - t),
		2 + (1 - t) * (f ? 7 : 9) + 1.45 * sin(PI * t) + 0.65 * cos(PI * u * 2)
	];
	panel(b, j ? p.base : f || r ? p.trim : violet, tab, 12);
	for (const s of sides) line(b, gold, 0.55, (t) => tab(s, t));
	line(b, shine, 0.73, (t) => tab(2 * t - 1, 0));
	for (const s of sides)
		for (let i = 0; i < 5; i++) {
			const [x, y, z] = tab(s * 0.44, 0.2 + i * 0.125);
			b.oval(i % 2 ? gold : shine, [x, y, z + 0.85], 0.67, 2.45, 0.43, s * 0.65, 6);
		}
	if (r) fruit(b, tab(0, 0.28), 3.45);
	else if (f) rosebud(b, tab(0, 0.28), 2.8, rose);
	else jewel(b, tab(0, 0.28), j ? 3.55 : 2.8, p.gem);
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
	const wide = f ? 11.6 : j ? 9.4 : m ? 8.55 : 7.36;
	const tone = j || m ? silk : p.base;
	robe(
		b,
		tone,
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
	if (f) {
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
	} else {
		if (m)
			robe(
				b,
				p.base,
				[
					[-18, 10.4, 10.3],
					[-10, 9.94, 9.86],
					[-5, 10, 9.98],
					[2, 9.8, 9.7],
					[7, 7.6, 7.3],
					[10, 4.5, 4.5],
					[11, 1, 1]
				],
				8,
				0.26
			);
		const y = m ? -17 : j ? -10 : -24,
			r = m ? 10.78 : wide + 0.88;
		band(b, y, r, r, 6, j ? gold : p.trim);
		for (const s of sides) band(b, y + s * 2.41, r + 0.28, r + 0.28, 1, shine);
		for (let i = 0; i < 10; i++)
			b.oval(
				j ? bronze : gold,
				[r * sin((i * PI) / 5), y, r * cos((i * PI) / 5)],
				0.87,
				1.72,
				0.87,
				0.51,
				6
			);
		if (id === 'rudabeh') {
			for (const s of sides)
				line(
					b,
					gold,
					0.36,
					(t) => [s * 6.7 * sin(t * 3.8), -17 + t * 16, 5.32 + 2.6 * cos(t * 3.8)],
					11
				);
			fruit(b, [0, -8, 7.8], 2.68);
		} else if (m)
			for (let i = 0; i < 3; i++)
				rosebud(
					b,
					[(r - 0.36) * sin((i * turn) / 3), y + 7, (r - 0.36) * cos((i * turn) / 3)],
					2.85,
					gold
				);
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
		const w = m ? 10.8 : j ? 9 : 7.8,
			y = m ? -21 : j ? -14 : -12;
		robe(
			b,
			j || m ? silk : p.base,
			[
				[y, w, w, 0, 0],
				[y + 2, w - 0.3, w - 0.3, 0, 0.14],
				[-8, w - 0.85, w - 0.7],
				[-4, w - 0.54, w - 0.49],
				[1, w - 1.45, w - 1.45, 0, 0.16],
				[5, 4.89, 4.89, 0, 0.1]
			],
			9,
			0.62
		);
		band(b, y, w + 0.64, w + 0.64, 3.6, gold);
		band(b, y + 2.25, w + 0.31, w + 0.31, 1.44, m ? wine : j ? bronze : p.trim);
		const r = m ? 6.7 : j ? 7.42 : 6.25;
		b.loft(
			j ? alloys.court : m ? boot : alloys.gilt,
			[
				[-33, 4.86],
				[-30, 5.6],
				[-26, 5.58],
				[y - 3, r - 0.18],
				[y, r]
			],
			18
		);
		for (let i = 0; i < 6; i++) {
			const a = (i * PI) / 3;
			b.sweep(
				shine,
				[
					[5.39 * sin(a), -30, 5.39 * cos(a), 0.19],
					[5.94 * sin(a + 0.34), -25, 5.94 * cos(a + 0.34), 0.46],
					[r * sin(a), y, r * cos(a), 0.28]
				],
				5
			);
		}
		band(b, y - 2, r + 0.27, r + 0.27, 2.7, gold);
		if (!m) jewel(b, [0, -20, r - 0.1], 2.23, p.gem);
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
	const w = f ? 12.26 : j ? 10.48 : m ? 11.75 : 10.72;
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
	// The split tails ride with the swinging leg so the knee can rise freely.
	if (f) {
		const length = 38;
		const skirt = robe(
			b,
			p.trim,
			[
				[-length, 17.36, 18.64, 0, 1.12],
				[-length + 4, 17, 18.3, 0, 1.1],
				[-24, 15.62, 16.8, 0, 0.89],
				[-10, 12.92, 13.89, 0, 0.6],
				[-2, 10.94, 11.6, 0, 0.14],
				[5, 8.9, 9.74, 0, 0.15],
				[9, 6, 7, 0, 0.14]
			],
			12
		);
		for (const y of [-length + 1, -length + 3.4])
			line(b, gold, y === -length + 1 ? 0.84 : 0.38, (t) => skirt(t * turn, y, 0.42), 48);
		for (let i = 0; i < 6; i++) {
			const a = (turn * i) / 6;
			for (const s of sides) {
				line(
					b,
					gold,
					0.51,
					(t) => skirt(a + s * 0.46 * (1 - t * t * t), -length + 4 + 16 * t, 0.38),
					10
				);
				for (const j of [0, 1]) {
					const k = a + s * (0.34 - 0.16 * j);
					b.oval(shine, skirt(k, -length + 7 + j * 7, 0.36), 1.14, 2.19, 0.91, -0.76 * s, 6);
				}
			}
			rosebud(b, skirt(a, -length + 10, 1.3), 3.83, i % 2 ? rose : saffron);
			b.oval(shine, skirt(a, -length + 22, 0.66), 1, 1.75, 1, 0, 6);
		}
	} else {
		const hem = j ? -38 : m ? -32 : -34;
		const coat = robe(
			b,
			j ? p.trim : p.base,
			[
				[hem, 13.3, 14.8, 0, 0.4],
				[hem + 3, 13, 14.41],
				[-17, 12.1, 14],
				[-9, 11.9, 13],
				[-2, 10.66, 11.7, 0, 0.16],
				[5, 9.6, 10.2, 0, 0.15],
				[9, 6, 7, 0, 0.1]
			],
			10,
			0.39
		);
		for (const i of [1, 3.4])
			line(b, gold, i === 1 ? 0.77 : 0.45, (t) => coat(t * turn, hem + i, 0.4), 40);
		for (const s of sides) {
			line(b, gold, 0.44, (t) =>
				coat(s * (0.84 + 0.22 * sin(PI * 2 * t)), hem + 3.4 + 16 * t, 0.32)
			);
			for (let i = 0; i < 3; i++) {
				const a = coat(s * (0.86 + (i % 2 ? 0.23 : -0.17)), hem + 6 + i * 3.41, 0.35);
				b.oval(i % 2 ? shine : gold, a, 1.18, 2.38, 0.86, s * (i % 2 ? -0.47 : 0.68), 6);
			}
		}
		const a = coat(0, hem + 10, 0.57);
		if (j) sun(b, a, 2.8);
		else if (m) rosebud(b, a, 3.8, shine);
		else fruit(b, a, 3.8);
	}
	return b;
}

export function shin(id: CourtId) {
	const b = new Sculpt(),
		p = courtPalettes[id],
		f = id === 'fatemeh-khanum',
		j = id === 'jamshid',
		r = id === 'rudabeh';
	const bottom = f ? -34 : j ? -12 : -17,
		w = f ? 12.15 : j ? 9.4 : 10.7;
	robe(
		b,
		p.pants,
		[
			[bottom - 3, 5.48, 5.39, 0, 0],
			[bottom, f ? 6.28 : 7.07, f ? 6.28 : 7.1, 0, 0.14],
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
	if (f) {
		b.loft(p.skin, [
			[-48, 4.68],
			[-40, 5.42],
			[-30, 6.45]
		]);
		band(b, -36, 7.64, 7.64, 4, p.trim);
		band(b, -37, 7.86, 7.86, 1, shine);
	} else {
		b.loft(
			j ? alloys.court : boot,
			[
				[-49, 5.1],
				[-44, 5.39],
				[-38, 5.2],
				[-28, 6.42, 6.84, 0, -0.6],
				[bottom - 4, 7.26, 7.51],
				[bottom, 7.54]
			],
			16
		);
		band(b, bottom, 8.84, 8.84, 5.5, j ? gold : p.trim);
		for (const s of sides) band(b, bottom + s * 2.43, 9.24, 9.24, 1.18, shine);
		band(b, -42, 5.98, 5.98, 2.24, gold);
		// Raised leather and gilt spiral lacing.
		for (const s of sides)
			line(
				b,
				r || j ? gold : alloys.copper,
				0.55,
				(t) => {
					const a = s * (0.8 + turn * t),
						w = 5.38 + 2.25 * t;
					return [w * sin(a), -42 + (42 + bottom) * t, w * cos(a) - 0.36 * sin(PI * t)];
				},
				20
			);
		jewel(b, [0, bottom - 1, 8.15], 2.29, p.gem);
	}
	return b;
}

export function foot(id: CourtId) {
	const b = new Sculpt(),
		p = courtPalettes[id],
		f = id === 'fatemeh-khanum',
		j = id === 'jamshid';
	const c = f ? p.trim : j ? '#99603a' : boot;
	b.loft(
		boot,
		[
			[-8.25, 5.65, 15, 0, 7.52],
			[-7, 6.17, 15.9, 0, 7.88],
			[-5.68, 6.1, 15.28, 0, 7.88]
		],
		18
	);
	b.loft(
		c,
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
	band(b, 3.6, 5.79, 7.45, 1.8, j || f ? shine : alloys.brass);
	if (f) {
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
		b.sweep(c, [
			[0, -3.5, 16, 3.43],
			[0, -4.39, 22, 2.51],
			[0, -2.4, 25, 1.44],
			[0, 0.56, 26, 0.44]
		]);
		for (const s of sides)
			line(b, gold, 0.51, (t) => [s * (3.85 - 2.87 * t), 2.7 - 5.43 * t, 7.54 + 15 * t], 6);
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
			[-5, 2.01],
			[6, 2.05],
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
	const cape: Surface = (u, t) => {
		const f = cos(8 * PI * u) * (0.97 + 1.69 * (1 - t));
		return [
			u * (38 - 14 * t),
			-64 + 121 * t + (1 - t) * (10 * u * u + f),
			18 + 19 * (1 - t) - 8 * u * u + f - 8 * t ** 9
		];
	};
	panel(b, base, cape, 48, 13, 1.51);
	for (const s of sides) {
		for (const w of [1, 0.88])
			line(b, w === 1 ? gold : shine, w === 1 ? 0.92 : 0.55, (t) => cape(s * w, t), 24);
		for (let i = 0; i < 12; i++) {
			const t = (i + 0.5) / 12;
			const a = cape(s * 0.945, t);
			b.oval(i % 2 ? gold : shine, a, 1.48, 3.62, 0.94, s * (i % 2 ? 0.33 : -0.33), 6);
		}
		for (let i = 0; i < 9; i++) {
			const t = i / 8,
				[x, y, z] = cape(s * (0.29 + 0.51 * t), 0.81 + 0.13 * t),
				tip = cape(s * (0.33 + 0.53 * t), 0.67 + 0.23 * t);
			b.sweep(
				i % 2 ? shine : gold,
				[
					[s * 4, 32, 24, 1.54],
					[x, y, z + 0.9, 2.01],
					[tip[0], tip[1], tip[2] + 0.8, 0.26]
				],
				7
			);
		}
	}
	for (const t of [0.01, 0.058, 0.082])
		line(b, t === 0.058 ? shine : gold, 0.79, (u) => cape(2 * u - 1, t), 48);
	for (let i = 0; i < 6; i++) {
		const t = 0.55 - i * 0.072;
		for (const s of sides) {
			const [x, y, z] = cape(s * (i + 1) * 0.072, t);
			b.sweep(gold, [
				[0, 121 * t - 52, z + 0.6, 0.44],
				[x * 0.8, y + 3, z + 1.75, 2.4],
				[x, y, z + 2, 3.5],
				[x * 1.5, y - 7, z + 2, 0.21]
			]);
			b.oval(lapis, [x, y, z + 4], 2.34, 3.36, 1.23, s * 0.44, 8);
			b.oval(gem, [x, y, z + 4.57], 1.43, 2.06, 1.14, s * 0.4, 7);
		}
		b.oval(shine, [0, 121 * t - 67, 24 + 19 * (1 - t)], 1.64, 3.56, 1.27, 0, 7);
	}
	sun(b, [0, 32, 25], 8);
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
	for (const s of sides)
		b.sweep(
			boot,
			curve([
				[s * 18, 57, 4, 2],
				[s * 20, 50, 12, 1.8],
				[s * 12, 34, 20, 1.78],
				[0, 14, 23, 1.78]
			])
		);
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
