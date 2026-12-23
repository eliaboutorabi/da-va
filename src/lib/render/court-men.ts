import { courtPalettes } from './court-palette';
import {
	auricle,
	beard,
	brow,
	Bust,
	curve,
	flesh,
	gaze,
	heroFace,
	lips,
	modelling,
	moustache,
	on
} from './heads';
import { gold, jewel, shine, sides, type Sculpt, type V3 } from './sculpt';

// Dimensions in centimetres, front +Z, up +Y; eyes at y = 1, mouth at y = -8.52.
type Knot = [number, number, number, number];
type Face = ReturnType<typeof heroFace>;

const clamp = (n: number) => Math.min(1, Math.max(0, n));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Linear reading of column k from rows sorted by their first column. */
function read(keys: number[][], x: number, k = 1) {
	let i = 1;
	while (i < keys.length - 1 && x > keys[i][0]) i++;
	const a = keys[i - 1],
		b = keys[i];
	return mix(a[k], b[k], clamp((x - a[0]) / (b[0] - a[0])));
}

/** A waved shell hugging the back of the skull, so no scalp shows between curls.
 * `parting` gives the bearing of the hairline at each elevation. */
function mane(b: Bust, face: Face, tone: string, parting: number[][]) {
	const rows = 10,
		n = 34,
		outer = 23;
	b.strip(
		tone,
		rows,
		n,
		(row, a, p) => {
			const i = Math.round((a * n) / (2 * Math.PI)),
				y = mix(-11, 10.5, row / (rows - 1)),
				inner = i >= outer,
				u = inner ? 1 - (2 * (i - outer + 1)) / (n - outer + 1) : (2 * i) / (outer - 1) - 1,
				wave = Math.sin(u * 21 + y * 0.55);
			p.set(
				...face.around(
					Math.PI + u * (Math.PI - read(parting, y)),
					y,
					inner ? -0.4 : 0.6 + 0.4 * wave
				)
			);
			return inner ? 0.55 : 0.86 + 0.14 * wave;
		},
		false
	);
}

/** Elevation, lateral radius and z centre of the falling hair: it swells beside
 * the neck, then drifts back to lie over the shoulder blades. */
const FALL = [
	[-36, 7.5, -13],
	[-26, 11, -13],
	[-16, 13.2, -9.5],
	[-8, 13.8, -5.5],
	[0, 13.2, -3.2],
	[7, 11.4, -2],
	[10, 10.4, -1.8]
];

/** Fill the space below the occiput and between the loose exterior curls. */
function undercoat(b: Bust, c: string, drop: number) {
	b.strip(c, 9, 26, (j, a, p) => {
		const t = j / 8,
			y = mix(drop, 4, t);
		const ripple = 0.5 * Math.sin(10 * a + 3 * t);
		const d = (0.64 + 0.36 * Math.sin(t * Math.PI)) * (read(FALL, y) + ripple);
		p.set(
			d * Math.sin(a),
			y + (1 - t) * ripple * 3,
			read(FALL, y, 2) - d * 0.35 + d * 0.59 * Math.cos(a)
		);
		return 0.72 + ripple * 0.18;
	});
}

interface Curl {
	q: number;
	from: number;
	to: number;
	r: number;
	coil: number;
	turns: number;
	phase: number;
	out?: number;
}
/** One corkscrew lock, coiled about an axis that follows the fall of the hair. */
function ringlet(b: Bust, tone: string, c: Curl, knots: number, n: number) {
	const sin = Math.sin(c.q),
		cos = Math.cos(c.q);
	b.sweep(
		tone,
		Array.from({ length: knots }, (_, i): Knot => {
			const t = i / (knots - 1),
				y = mix(c.from, c.to, t),
				g = c.coil * Math.min(1, 0.2 + 2.2 * t),
				ph = c.phase + c.turns * 2 * Math.PI * t,
				wide = read(FALL, y) + (c.out ?? 0) + g * Math.cos(ph),
				swing = g * Math.sin(ph);
			return [
				wide * sin + swing * cos,
				y + 0.45 * swing,
				read(FALL, y, 2) + 0.95 * wide * cos - swing * sin,
				c.r * Math.min(1, 0.4 + 3 * t) * Math.min(1, 0.06 + 3.2 * (1 - t))
			];
		}),
		n,
		n % 2 ? 0 : 0.2
	);
}

/** Square-cut and wide: the combed volume below carries rows of snail curls in
 * the manner of the kings carved at Persepolis, silver either side of the chin. */
function royalBeard(b: Bust, face: Face, tones: string[]) {
	const top: [number, number][] = [
		[0, -9.42],
		[0.078, -9.88],
		[0.15, -10.03],
		[0.23, -8.1],
		[0.36, -6.4],
		[0.55, -5.4],
		[0.75, -3.1],
		[1, 2.6]
	];
	const hem: [number, number][] = [
		[0, -21.6],
		[0.38, -21.5],
		[0.64, -19.8],
		[0.83, -14.4],
		[1, -7.6]
	];
	const girth = 2.6,
		tuck = 0.05,
		jut = 1.25,
		wave = 0.3;
	b.oval(tones[0], [0, -14.8, 6.4], 6.9, 5, 5.7, 0, 10);
	beard(b, face, tones, { top, hem, girth, tuck, jut, locks: 9, wave });

	// The same surface the combed beard follows, so each curl rests upon it.
	const place = (u: number, v: number, lift: number): V3 => {
		const e = Math.abs(u),
			y = mix(read(hem, e), read(top, e), v),
			k = clamp((-12.4 - y) / (-12.4 - hem[0][1]));
		const p = face.around(u * 1.36, Math.max(y, -12.4), lift);
		return [
			p[0] * (1 - tuck * k ** 1.4) + wave * k * Math.sin(y * 0.9 + u * 9),
			y,
			5.2 + (p[2] - 5.2) * (1 - 0.32 * k * k) + jut * k
		];
	};
	const depth = (u: number, v: number) =>
		girth * (0.55 + 0.45 * Math.cos(u * 1.4)) * Math.max(0, 4 * v * (1 - v)) ** 0.45;

	[
		{ v: 0.51, count: 6, reach: 0.65, size: 1.09 },
		{ v: 0.28, count: 7, reach: 0.7, size: 1.24 },
		{ v: 0.07, count: 8, reach: 0.72, size: 1.32 }
	].forEach(({ v, count, reach, size }, row) => {
		for (let i = 0; i < count; i++) {
			const u = ((2 * i) / (count - 1) - 1) * reach,
				turn = u < 0 ? -1 : 1,
				silver = row === 1 && (i === 2 || i === 4);
			b.sweep(
				silver ? tones[2] : tones[(i + row) % 2 ? 1 : 3],
				Array.from({ length: 12 }, (_, j): Knot => {
					const t = j / 11,
						a = t * 2.64 * Math.PI + 0.34 * Math.sin(i * 2 + row),
						r = size * (1 - 0.68 * t),
						du = u + (turn * r * Math.sin(a)) / 11.5,
						dv = v + (r * Math.cos(a)) / 11.5;
					return [
						...place(du, dv, depth(u, Math.max(0.1, v)) + -0.04 + 0.52 * t),
						0.57 * (1 - 0.84 * t)
					];
				}),
				4
			);
		}
	});
	// Curled tips break the straight hem into a crisp silhouette.
	for (let i = 0; i < 9; i++) {
		const u = (i / 8 - 0.5) * 1.34,
			turn = i < 4 ? -1 : 1;
		b.sweep(
			tones[i === 3 || i === 5 ? 2 : i % 2],
			[
				[...place(u, 0.14, 0.5), 0.55],
				[...place(u + turn * 0.025, 0.01, 0.65), 0.68],
				[...place(u + turn * 0.05, -0.1, 0.45), 0.44],
				[...place(u, -0.13, 0.3), 0.2],
				[...place(u - turn * 0.02, -0.07, 0.55), 0.03]
			],
			4
		);
	}
}

/** A closed, curved slab of the crown wall with crisp corners. */
function merlon(b: Bust, a: number, half: number, y0: number, y1: number, color: string) {
	// Across the arc, then inset; doubled corners keep the edges sharp.
	const section = [
		[-1, 0],
		[0, 0],
		[1, 0],
		[1, 0],
		[1, 1],
		[1, 1],
		[0, 1],
		[-1, 1],
		[-1, 1],
		[-1, 0]
	];
	b.strip(color, 2, section.length, (row, turn, p) => {
		const [across, inset] = section[Math.round((turn * section.length) / (2 * Math.PI))],
			y = row ? y1 : y0,
			q = a + across * half,
			flare = 0.12 * (y - 14);
		p.set(
			(13.35 + flare - 1.15 * inset) * Math.sin(q),
			y,
			-0.5 + (14.35 + flare - 1.15 * inset) * Math.cos(q)
		);
		return (row ? 1.18 : 0.86) - 0.3 * inset;
	});
}

/** A turreted crown: lapis wall set with turquoise, stepped golden battlements. */
function muralCrown(b: Bust, lapis: string, gem: string) {
	const ring = (color: string, rows: number[][], n = 32) =>
		b.loft(
			color,
			rows.map(([y, w, d, light]): [number, number, number, number, number, number] => [
				y,
				w,
				d,
				0,
				-0.5,
				light
			]),
			n
		);
	ring(
		'#14296b',
		[
			[9, 12, 12.9, 0.7],
			[13.5, 11, 12, 0.9],
			[16.4, 7, 8, 1],
			[17.8, 0.5, 0.5, 1.1]
		],
		18
	);
	ring(gold, [
		[7.1, 12.5, 13.5, 0.55],
		[7.7, 13.1, 14.1, 1.05],
		[9.2, 13.1, 14.1, 1.2],
		[9.5, 12.7, 13.7, 0.7]
	]);
	ring(lapis, [
		[9.4, 12.8, 13.8, 0.75],
		[13.2, 13.2, 14.2, 1.05]
	]);
	ring(gold, [
		[12.9, 12.9, 13.9, 0.6],
		[13.3, 13.6, 14.6, 1.1],
		[14.3, 13.6, 14.6, 1.25],
		[14.6, 12.6, 13.6, 0.7]
	]);
	for (let i = 0; i < 10; i++) {
		const a = (i * Math.PI) / 5,
			rise = i ? 0.64 : 1.12;
		merlon(b, a, 0.215, 14.3, 16.6 + rise, gold);
		merlon(b, a, 0.142, 16.5 + rise, 18.3 + 2 * rise, gold);
		merlon(b, a, 0.07, 18.2 + 2 * rise, 19.8 + 3 * rise, shine);
		// A turquoise eye in each battlement.
		b.oval(gem, [13.6 * Math.sin(a), 15.8 + rise, -0.5 + 14.6 * Math.cos(a)], 0.6, 0.75, 0.6, 0, 6);
		// Lapis field: oval cabochons alternate with slim golden pilasters.
		const m = a + Math.PI / 10,
			x = Math.sin(m),
			z = Math.cos(m);
		b.sweep(
			shine,
			[
				[13 * x, 9.5, -0.5 + 14 * z, 0.3],
				[13.2 * x, 11.3, -0.5 + 14.2 * z, 0.48],
				[13.35 * x, 13.1, -0.5 + 14.35 * z, 0.3]
			],
			5
		);
		if (i) {
			const gx = 13.05 * Math.sin(a),
				gz = -0.5 + 14.05 * Math.cos(a);
			b.oval(shine, [gx, 11.3, gz], 1.35, 1.6, 0.8, 0, 7);
			b.oval(gem, [gx * 1.05, 11.3, gz * 1.05], 0.9, 1.15, 0.6, 0, 6);
		}
		b.oval(shine, [13.2 * x, 8.45, -0.5 + 14.2 * z], 0.55, 0.55, 0.55, 0, 5);
	}
	jewel(b, [0, 11.4, 14], 2.5, gem);
	// The sun's rays spread behind the great stone.
	for (let i = 0; i < 9; i++) {
		const a = ((i - 4) * Math.PI) / 5.5,
			long = i % 2 ? 3.6 : 4.6;
		// Upper rays ride over the rim; side rays follow the curve of the wall.
		const x = long * Math.sin(a);
		b.sweep(
			i % 2 ? gold : shine,
			[
				[2 * Math.sin(a), 11.4 + 2 * Math.cos(a), 14.3, 0.42],
				[x, 11.4 + long * Math.cos(a), 13.75 + 0.75 * clamp(Math.cos(a)) - (x * x) / 25, 0.05]
			],
			4
		);
	}
}

function jamshid(): Sculpt {
	const { skin, base, gem } = courtPalettes.jamshid;
	const tones = ['#1d171a', '#30272c', '#82747a', '#43393e'];
	const face = heroFace(
		skin,
		{
			// A broad, commanding king: strong brow and aquiline nose, level gaze.
			jaw: 1.07,
			hollow: 0.82,
			ridge: 1.22,
			nose: 1.05,
			hump: 0.44,
			cheek: 1.04,
			droop: 0.14,
			age: 0.66,
			lids: { tilt: 0.1, upper: 0.77, lower: 0.5, reach: 2.25 },
			furrows: [
				{
					path: [
						[0, 5.4],
						[2.5, 5.75],
						[5.2, 5.45]
					],
					width: 0.36,
					depth: 0.16,
					tint: 0.34
				},
				{
					path: [
						[7.1, 1.2],
						[8.1, 1.1],
						[9.2, 1]
					],
					width: 0.32,
					depth: 0.11,
					tint: 0.3
				}
			]
		},
		tones[0]
	);
	const b = new Bust(face);
	b.hairTones = tones;
	const { flush, lid } = flesh(skin);

	gaze(b, face, '#4a2815');
	brow(
		b,
		face,
		[tones[0], tones[1], tones[3], tones[2]],
		[
			[1.25, 3.08, 0.42],
			[2.8, 3.38, 0.65],
			[4.8, 3.95, 0.64],
			[6.8, 4.08, 0.45],
			[8.6, 3.25, 0.05]
		]
	);
	modelling(b, face);
	lips(b, face, lid, flush, 0.8);
	auricle(b, face);

	royalBeard(b, face, tones);
	moustache(b, face, tones, [
		[0.06, -6.76, 1.14],
		[1.9, -6.98, 1.52],
		[3.5, -7.62, 1.48],
		[5.4, -8.5, 1.08],
		[7, -10.2, 0.04]
	]);

	mane(b, face, tones[0], [
		[-11, 1.8],
		[1, 1.8],
		[3.5, 1.42],
		[10.5, 0.98]
	]);
	undercoat(b, tones[0], -16);
	// A heavy mantle of black curls, a few locks gone to silver.
	for (let i = 0; i < 14; i++)
		ringlet(
			b,
			tones[i % 5 === 2 ? 3 : i % 2],
			{
				q: 1.52 + ((2 * Math.PI - 3.04) * i) / 13,
				from: 7.5,
				to: -20 - 2.5 * Math.sin(i * 2.4),
				r: 1.93,
				coil: 1.15,
				turns: 1.71,
				phase: i * 2.2
			},
			13,
			5
		);
	for (let i = 0; i < 8; i++)
		ringlet(
			b,
			tones[i === 2 || i === 6 ? 2 : (i % 2) + 1],
			{
				q: 1.75 + ((2 * Math.PI - 3.5) * i) / 7,
				from: 5,
				to: -14 - 2 * Math.cos(i * 3.1),
				r: i === 2 || i === 6 ? 0.7 : 1.15,
				coil: 1.35,
				turns: 1.9,
				phase: i * 1.7 + 1,
				out: 1.5
			},
			13,
			5
		);
	for (const s of sides) {
		for (let i = 0; i < 2; i++)
			ringlet(
				b,
				tones[i],
				{
					q: s * (1.42 + i * 0.16),
					from: 7.8,
					to: -14 - i * 5,
					r: 1.25,
					coil: 0.85,
					turns: 2.2,
					phase: i * 2.5,
					out: 0.3
				},
				13,
				5
			);
		// Silver at the temples, flowing back over the ears.
		for (let i = 0; i < 3; i++)
			b.sweep(
				tones[2],
				[1.08, 1.32, 1.65, 2.05].map((q, j): Knot => [
					...face.around(s * q, 7.2 - i * 0.9 - j * (0.55 + i * 0.3), 1.05),
					[0.08, 0.34, 0.3, 0.04][j]
				]),
				4
			);
	}

	muralCrown(b, base, gem);
	return b;
}

/** A slim waxed moustache with flicked-up ends, and the little tuft of a poet. */
function dandyWhiskers(b: Bust, face: Face, tones: string[]) {
	for (const s of sides) {
		// The smirking side rides a little higher, along with its lip.
		const lift = s > 0 ? 0.32 : 0;
		const track = curve(
			on(face, s, 0.2, [
				[0.1, -7.02, 0.24],
				[1.3, -7.12, 0.47],
				[2.9, -7.62 + lift * 0.5, 0.42],
				[4.4, -7.66 + lift, 0.29],
				[5.65, -6.95 + lift, 0.19],
				[6.2, -5.85 + lift, 0.11],
				[5.7, -5.25 + lift, 0.02]
			]),
			4
		);
		b.sweep(tones[0], track, 6, 0.18);
		for (let i = 0; i < 7; i++) {
			const start = i * 2,
				off = i % 2 ? 0.62 : -0.55;
			b.sweep(
				tones[1 + (i % 2)],
				[0, 3, 6, 9].map((k, j): Knot => {
					const [x, y, z, r] = track[Math.min(track.length - 1, start + k)];
					return [x, y + off * r * (1 - j * 0.2), z + 0.82 * r, [0.03, 0.1, 0.08, 0.01][j]];
				}),
				3
			);
		}
	}
	for (let i = 0; i < 9; i++) {
		const x = (i - 4) * 0.2,
			long = 1 - Math.abs(i - 4) / 6;
		b.sweep(
			tones[i % 3],
			[
				[...face.at(x, -9.82, 0.02), 0.08],
				[...face.at(x * 0.7, -10.5, 0.24), 0.21],
				[...face.at(x * 0.25, -10.5 - 1.5 * long, 0.2), 0.02]
			],
			4
		);
	}
}

/** Point on the soft teal cap, which sits back from the forehead. */
const CAP = [
	[6.6, 12.1, 13.5, -0.6],
	[9.2, 12.5, 13.8, -0.8],
	[12.5, 12.1, 13.2, -1.1],
	[15.6, 10.4, 11.2, -1.5],
	[18, 7.4, 8, -2],
	[19.4, 3.8, 4, -2.4],
	[19.9, 0.3, 0.3, -2.5]
];
function capAt(q: number, y: number, lift: number): V3 {
	return [
		(read(CAP, y) + lift) * Math.sin(q),
		y + 1.15 * Math.cos(q) * clamp((19.9 - y) / 13.3),
		read(CAP, y, 3) + (read(CAP, y, 2) + lift) * Math.cos(q)
	];
}

function minstrelCap(b: Bust, teal: string, gem: string) {
	const n = 36;
	b.strip(teal, CAP.length, n, (row, a, p) => {
		// Soft folds gather towards the crown.
		const fold = Math.sin(a * 7 + row * 1.9);
		p.set(...capAt(a, CAP[row][0], row > 0 && row < CAP.length - 1 ? 0.2 * fold : 0));
		return 0.92 + 0.11 * fold + 0.025 * row;
	});
	b.strip(
		'#8d2450',
		3,
		n,
		(row, a, p) => {
			p.set(...capAt(a, 7 + row * 1.15, row === 1 ? 0.55 : 0.3));
			return 0.85 + 0.18 * row;
		},
		false
	);
	/** A gold cord wound once about the cap. */
	const cord = (height: (q: number) => number, lift: number, r: number, color: string) =>
		b.sweep(
			color,
			Array.from({ length: 33 }, (_, i): Knot => {
				const q = Math.PI + (i * Math.PI) / 16;
				return [...capAt(q, height(q), lift), r];
			}),
			5,
			0.15
		);
	cord(() => 6.8, 0.35, 0.48, gold);
	cord(() => 9.5, 0.45, 0.4, gold);
	cord((q) => 12.7 + 2.5 * Math.sin(q + 0.5), 0.35, 0.46, shine);
	cord((q) => 12.7 - 2.5 * Math.sin(q + 0.5), 0.3, 0.36, gold);
	for (let i = 0; i < 12; i++) {
		const q = ((i + 0.5) * Math.PI) / 6;
		b.oval(i % 2 ? gem : shine, capAt(q, 8.15, 0.75), 0.6, 0.66, 0.6, 0, 6);
	}
}

/** A tall peacock plume: loose green barbs about one bright, layered eye. */
function plume(b: Bust, gem: string) {
	const root = capAt(0.34, 9, 0.9);
	const shaft = curve(
		[
			[root[0], root[1], root[2], 0.3],
			[5, 15, 13, 0.27],
			[5.9, 20, 11, 0.22],
			[7.5, 25, 8, 0.17],
			[9.6, 29.5, 4.4, 0.04]
		],
		4
	);
	b.sweep('#c9a645', shaft, 5);
	const barbs = ['#12664f', '#229a72', '#87952f', '#0f7a78'];
	for (const s of sides)
		for (let i = 0; i < 19; i++) {
			const j = Math.min(shaft.length - 2, 3 + Math.floor(i * 0.72)),
				t = i / 18,
				[x, y, z] = shaft[j],
				long = 1.4 + 3.2 * Math.sin(Math.PI * Math.min(0.92, t)) + 0.4 * Math.sin(i * 2.7 + s);
			b.sweep(
				barbs[(i + (s > 0 ? 2 : 0)) % 4],
				[
					[x, y, z - 0.1, 0.12],
					[x + s * long * 0.62, y + long * 0.45, z - 0.25, 0.27],
					[x + s * long * 0.92, y + long * 1.1, z - 0.9, 0.02]
				],
				3
			);
		}
	const [x, y, z] = shaft[12];
	const eye: [string, number, number, number, number][] = [
		['#1c7a50', 2.6, 3.5, 0.3, 0],
		['#c8942f', 1.95, 2.6, 0.44, 0.05],
		[gem, 1.48, 1.9, 0.56, 0.15],
		['#16256f', 0.9, 1.1, 0.68, -0.05]
	];
	for (const [color, w, h, d, dy] of eye) b.oval(color, [x, y + dy, z + 0.15], w, h, d, -0.36, 12);
	jewel(b, [root[0], root[1], root[2] + 0.2], 1.75, gem);
}

function barbad(): Sculpt {
	const { skin, base, gem } = courtPalettes.barbad;
	const tones = ['#1b1116', '#2c1b20', '#47302f'];
	const face = heroFace(
		skin,
		{
			// Young and fine-boned: high cheeks, narrow jaw, a quick, knowing look.
			jaw: 0.9,
			hollow: 1.02,
			ridge: 0.94,
			nose: 0.94,
			hump: 0.28,
			cheek: 1.22,
			droop: 0.14,
			age: 0.2,
			lids: { tilt: 0.12, upper: 0.73, lower: 0.5, reach: 2.3 },
			furrows: [
				// The dimple of a grin, deeper on one side.
				{
					path: [
						[3.9, -7.3],
						[4.55, -8.3],
						[4.45, -9.3]
					],
					side: 1,
					width: 0.36,
					depth: 0.22,
					tint: 0.34
				},
				{
					path: [
						[3.9, -7.6],
						[4.4, -8.4],
						[4.3, -9.1]
					],
					side: -1,
					width: 0.34,
					depth: 0.13,
					tint: 0.2
				}
			]
		},
		skin
	);
	const b = new Bust(face);
	b.hairTones = tones;
	const { flush, lid } = flesh(skin);

	gaze(b, face, '#47250f');
	brow(
		b,
		face,
		tones,
		[
			[1.35, 3.08, 0.27],
			[2.8, 3.55, 0.43],
			[4.7, 4.1, 0.4],
			[6.6, 4.25, 0.25],
			[8.3, 3.45, 0.03]
		],
		0.3
	);
	modelling(b, face);
	lips(b, face, lid, flush, 0.86, 0.46);
	auricle(b, face, gold);
	dandyWhiskers(b, face, tones);

	mane(b, face, tones[0], [
		[-11, 1.82],
		[1.5, 1.82],
		[4, 1.4],
		[10.5, 0.95]
	]);
	undercoat(b, tones[0], -26);
	// Cascading ringlets: a deep under layer, a looser one riding over it.
	for (let i = 0; i < 13; i++)
		ringlet(
			b,
			tones[i % 3 === 1 ? 1 : 0],
			{
				q: 1.65 + ((2 * Math.PI - 3.3) * i) / 12,
				from: 7,
				to: -30 - 2.8 * Math.sin(i * 2.3),
				r: 1.92,
				coil: 1.3,
				turns: 2.25,
				phase: i * 2.4
			},
			17,
			6
		);
	for (let i = 0; i < 10; i++)
		ringlet(
			b,
			tones[1 + (i % 2)],
			{
				q: 1.82 + ((2 * Math.PI - 3.64) * i) / 9,
				from: 3,
				to: -23 - 3 * Math.cos(i * 2.9),
				r: 1.05,
				coil: 1.6,
				turns: 2.4,
				phase: i * 1.9 + 0.8,
				out: 1.7
			},
			17,
			6
		);
	for (const s of sides) {
		// Locks spill before the ears, framing the cheekbones.
		for (let i = 0; i < 3; i++)
			ringlet(
				b,
				tones[i],
				{
					q: s * [1.16, 1.48, 1.6][i],
					from: 8.2 - i * 0.6,
					to: [-15, -24, -29][i],
					r: [0.72, 1.2, 1.35][i],
					coil: [0.95, 1.15, 1.3][i],
					turns: [2.6, 2.5, 2.7][i],
					phase: i * 2.1 + s,
					out: i ? 0.5 : -0.2
				},
				17,
				6
			);
		// A wave sweeps from under the cap across the temple.
		for (let i = 0; i < 4; i++)
			b.sweep(
				tones[(i + 1) % 3],
				curve([
					[...face.around(s * (0.62 + i * 0.1), 8.7 - i * 0.15, 0.2), 0.2],
					[...face.around(s * (1.02 + i * 0.07), 7 - i * 0.5, 0.95), 0.7],
					[...face.around(s * (1.34 + i * 0.09), 4.8 - i * 0.8, 1.35), 0.65],
					[...face.around(s * (1.72 + i * 0.1), 4 - i * 1.3, 1.5), 0.04]
				]),
				5
			);
	}

	minstrelCap(b, base, gem);
	plume(b, gem);
	return b;
}

export function maleHead(id: 'jamshid' | 'barbad'): Sculpt {
	return id === 'jamshid' ? jamshid() : barbad();
}
