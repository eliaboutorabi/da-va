import { Color, Vector3, type MeshPhongMaterial } from 'three';
import { courtPalettes } from './court-palette';
import { gold, shine, jewel, sides, type Sculpt, type V3 } from './sculpt';
import { Bust, Visage, heroineFace, lips, gaze, brow, modelling, auricle, curve } from './heads';

/* Rudabeh of Kabul and Fatemeh Khanum of the Qajar court.
 * Centimetres, front is +Z, up is +Y, on the same origins as heads.ts. */

type Knot = [number, number, number, number];
/** Bearing (0 front, PI nape), elevation, distance off the scalp, half-width. */
type Comb = Knot;

const TAU = Math.PI * 2;
const PEARL = '#f4eadc';
/** Centre of the skull: locks and goldwork lie flat facing away from it. */
const CORE = new Vector3(0, 2, -1);

const clamp = (n: number) => Math.min(1, Math.max(0, n));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (n: number) => {
	const t = clamp(n);
	return t * t * (3 - 2 * t);
};
const steps = (n: number) => Array.from({ length: n + 1 }, (_, i) => i / n);
const tint = (a: string, b: string, t: number) =>
	'#' + new Color(a).lerp(new Color(b), t).getHexString();
const bell = (x: number, y: number, cx: number, cy: number, rx: number, ry: number) =>
	Math.exp(-(((x - cx) / rx) ** 2) - ((y - cy) / ry) ** 2);
const along = (keys: [number, number][], x: number) => {
	let i = 1;
	while (i < keys.length - 1 && x > keys[i][0]) i++;
	const [a, p] = keys[i - 1],
		[c, q] = keys[i];
	return mix(p, q, clamp((x - a) / (c - a)));
};

/** A bust whose face can be recarved after lofting, without moving its hair. */
class Portrait extends Bust {
	readonly face: Visage;
	private fit: ((p: Vector3) => void) | null = null;
	private sealed = 0;
	constructor(face: Visage) {
		super(face);
		this.face = face;
	}
	/** Everything sculpted so far follows the carving; later parts do not. */
	seal(fit: (p: Vector3) => void) {
		this.fit = fit;
		this.sealed = this.total;
	}
	/** A flattened, grooved ribbon: locks of hair, gilt petals, leaves. */
	ribbon(ink: string, path: Knot[], n = 8, flat = 0.62, face?: V3) {
		const last = path.length - 1,
			at = path.map(([x, y, z]) => new Vector3(x, y, z));
		const tangent = new Vector3(),
			right = new Vector3(),
			out = new Vector3(0, 0, 1),
			next = new Vector3();
		return this.strip(
			ink,
			path.length,
			n,
			(j, a, p) => {
				if (a === 0) {
					tangent.subVectors(at[Math.min(last, j + 1)], at[Math.max(0, j - 1)]).normalize();
					if (face) next.set(...face);
					else next.subVectors(at[j], CORE);
					next.normalize();
					next.addScaledVector(tangent, -next.dot(tangent));
					if (next.lengthSq() > 0.01) out.copy(next);
					else out.addScaledVector(tangent, -out.dot(tangent));
					out.normalize();
					right.crossVectors(tangent, out).normalize();
				}
				const r = path[j][3];
				p.copy(at[j])
					.addScaledVector(right, r * Math.sin(a))
					.addScaledVector(out, r * flat * Math.cos(a));
				const sheen = 1 + 0.3 * Math.exp(-(((j / last - 0.32) / 0.17) ** 2));
				return (0.84 + 0.16 * Math.cos(a)) * (1 + 0.1 * Math.cos((a * n) / 2)) * sheen;
			},
			false
		);
	}
	override mesh(material: MeshPhongMaterial) {
		const mesh = super.mesh(material);
		const { position } = mesh.geometry.attributes;
		if (this.fit) {
			const p = new Vector3();
			for (let i = 0; i < this.sealed; i++) {
				p.set(position.getX(i), position.getY(i), position.getZ(i));
				this.fit(p);
				position.setXYZ(i, p.x, p.y, p.z);
			}
			mesh.geometry.computeVertexNormals();
			mesh.geometry.computeBoundingSphere();
		}
		return mesh;
	}
}

const pearl = (b: Portrait, p: V3, r: number, n = 6) => b.oval(PEARL, p, r, r, r, 0, n);

/** A point over the scalp; towards the crown the hair rises as well as widens. */
function over(f: Visage, q: number, y: number, out: number): V3 {
	const [x, , z] = f.around(q, Math.min(y, 15.6), out);
	return [x, y + out * ease((y - 8) / 7), z];
}
/** Refine a combed path on the scalp itself, so that it never cuts the skull. */
const combed = (f: Visage, s: number, stops: Comb[]) =>
	curve(stops, 3).map(([q, y, out, r]): Knot => [...over(f, s * q, y, out), r]);

/** The undercoat: one closed cap rising from an individual hairline. */
function cap(b: Portrait, ink: string, hairline: [number, number][]) {
	b.strip(
		ink,
		10,
		44,
		(row, a, p) => {
			const q = a > Math.PI ? a - TAU : a,
				v = row / 8;
			if (row === 9) p.set(0, 16.8, -1.2);
			else
				p.set(
					...over(b.face, q, mix(along(hairline, Math.abs(q)), 15.6, v), 0.7 * ease(v * 4) - 0.15)
				);
			return 0.84 + 0.14 * Math.sin(q * 13 + v * 3);
		},
		false
	);
}

/** Drawn-out kohl and a few lashes, longest at the outer corner. */
function kohl(b: Portrait, wing: number) {
	const f = b.face,
		e = f.lids;
	for (const s of sides) {
		b.sweep(
			'#160b11',
			[
				[...f.margin(s, 0.5, true, 0.05), 0.06],
				[...f.margin(s, 0.96, true, 0.06), 0.13],
				[...f.veil(s * (e.x + e.reach + wing), e.y + 0.42 * wing, 0.05), 0.015]
			],
			5
		);
		for (let i = 0; i < 7; i++) {
			const t = 0.05 + i * 0.135,
				[x, y, z] = f.margin(s, t, true),
				reach = 0.18 + 0.36 * t;
			b.sweep(
				'#160b11',
				[
					[x, y, z, 0.11],
					[x + s * reach * 0.4, y + 0.13, z + 0.26, 0.075],
					[x + s * reach, y + 0.27 + 0.1 * t, z + 0.46, 0.012]
				],
				4
			);
		}
	}
}

// Rudabeh --------------------------------------------------------------------

function rudabehHead() {
	const { skin, gem } = courtPalettes.rudabeh;
	const tones = ['#17111a', '#261b27', '#382936'],
		silver = ['#d9d3d2', '#aaa2a9', '#f0eae6'];
	const f = heroineFace(skin, 'anahita');
	Object.assign(f.lids, { reach: 2.42, tilt: 0.07, upper: 0.83, lower: 0.55 });
	f.stain(
		[4.7, 2.45, 2.5, 1, '#4b1b20', 0.6],
		[6.7, 1.7, 1.3, 0.8, '#4b1b20', 0.4],
		[6.4, -3, 2.1, 1.4, '#b84a3c', 0.24],
		[6.7, -1.1, 1.9, 0.8, '#f3c193', 0.28],
		[0, -1.2, 0.5, 2.6, '#f3c193', 0.24]
	);
	const b = new Portrait(f);
	b.hairTones = [...tones, ...silver];

	gaze(b, f, '#6b4026', true);
	kohl(b, 0.6);
	brow(
		b,
		f,
		tones,
		[
			[1.4, 3.2, 0.3],
			[2.95, 3.68, 0.46],
			[4.9, 4.32, 0.42],
			[6.8, 4.55, 0.24],
			[8.4, 3.75, 0.02]
		],
		-0.08
	);
	modelling(b, f, true);
	lips(b, f, '#8c2d34', '#b34a4b', 1.12, 0.06);
	auricle(b, f);
	// A high, straight bridge, lifted cheekbones and a finer jaw and chin.
	b.seal((p) => {
		if (p.z < 0) return;
		const x = Math.abs(p.x),
			front = ease(p.z / 6);
		p.z +=
			front *
			(0.34 * bell(x, p.y, 0, -0.9, 1.25, 1.9) +
				0.28 * bell(x, p.y, 7.2, -1.7, 1.7, 1.2) +
				0.3 * bell(x, p.y, 0, -12.7, 1.9, 1.4));
		p.y += 0.14 * front * bell(x, p.y, 0, -4.1, 1.5, 1.1);
		p.x *= 1 - 0.055 * front * ease((x - 3.7) / 3) * ease((-5.5 - p.y) / 6);
	});

	// Hair parted in the centre, swept over the ears and gathered at the nape.
	cap(b, tones[0], [
		[0, 9.7],
		[0.42, 9.8],
		[0.78, 8.3],
		[1.02, 5.6],
		[1.2, 3.4],
		[1.38, 2.2],
		[1.5, 3.6],
		[1.95, 3.4],
		[2.15, -4.5],
		[Math.PI, -7.8]
	]);
	const lane = (i: number, lift: number, w: number): Comb[] => [
		[0.04, 10.7 + 0.95 * i, 0.1 + lift, 0.7 * w],
		[0.5 + 0.12 * i, 11.5 + 0.65 * i, 0.35 + lift, 1.5 * w],
		[1.05 + 0.13 * i, 8.2 + 0.75 * i, 0.5 + lift, 1.75 * w],
		[1.6 + 0.13 * i, 3.6 + 0.7 * i, 0.95 + lift, 1.8 * w],
		[2.2 + 0.1 * i, -1.6 + 0.7 * i, 1 + lift, 1.7 * w],
		[2.8 + 0.05 * i, -4.2 + 0.5 * i, 1.9 + lift * 0.5, 1.3 * w]
	];
	for (const s of sides) {
		for (let i = 0; i < 6; i++) b.ribbon(tones[(i * 2 + 1) % 3], combed(f, s, lane(i, 0, 1)));
		for (let i = 0; i < 3; i++)
			b.ribbon(
				tones[i],
				combed(f, s, [
					[2 + 0.4 * i, 15.2, 0.2, 0.9],
					[2.25 + 0.3 * i, 10.5, 0.5, 1.7],
					[2.55 + 0.2 * i, 4, 0.8, 1.9],
					[2.95, -3.6, 1.9, 1.2]
				])
			);
		// Fine strands ride over the waves and catch the light.
		for (let i = 0; i < 6; i++)
			b.ribbon(tones[1 + (i % 2)], combed(f, s, lane(0.45 + 0.88 * i, 0.98, 0.11)), 4, 0.8);
		// Loose lengths fall behind the ear and stop at the collar.
		for (let i = 0; i < 3; i++)
			b.ribbon(
				tones[(i + 1) % 3],
				curve(
					[
						[...over(f, s * (1.15 + 0.2 * i), 7.5, 0.6), 0.5],
						[s * 12.1, 2.2, -0.9 - 1.6 * i, 0.95],
						[s * (12.3 + 0.4 * i), -3.5, -2.3 - 1.7 * i, 1.05],
						[s * (11 - 0.2 * i), -8, -1.9 - 1.7 * i, 0.95],
						[s * (12.4 + 0.3 * i), -12, -3 - 1.5 * i, 0.7],
						[s * (11.2 + 0.3 * i), -15.2 + 0.6 * i, -2.4 - 1.5 * i, 0.04]
					],
					3
				)
			);
		for (let i = 0; i < 2; i++)
			b.ribbon(
				tones[2 - i],
				curve(
					[
						[...over(f, s * (0.96 + 0.07 * i), 7.6, 0.3), 0.14],
						[s * (10.7 + 0.3 * i), 3, 5 - 0.8 * i, 0.36],
						[s * (11.2 + 0.2 * i), -2.2, 4 - 0.7 * i, 0.34],
						[s * (10.2 + 0.5 * i), -7, 4.8 - 0.8 * i, 0.26],
						[s * (11 + 0.4 * i), -11.6 + 1.7 * i, 4 - 0.6 * i, 0.03]
					],
					3
				),
				5,
				0.8
			);
	}
	// The white streak runs from the parting over her right temple to the shoulder.
	const streak = (d: number, lift: number, w: number) =>
		curve(
			[
				[...over(f, -0.09, 10.7 + d, 0.45 + lift), 0.7 * w],
				[...over(f, -0.55, 11.2 + d, 0.8 + lift), 1.35 * w],
				[...over(f, -1.05, 8 + d, 1.05 + lift), 1.55 * w],
				[...over(f, -1.55, 3.3 + d, 1.8 + lift), 1.45 * w],
				[-12.9 - lift, -2.4 + d, -3.6 - d, 1.4 * w],
				[-11.9 - lift, -7.6 + d, -4.4 - d, 1.25 * w],
				[-13 - lift, -11.8 + d, -4.8 - d, 0.85 * w],
				[-11.8, -15.6 + d, -4.2 - d, 0.04]
			],
			3
		);
	b.ribbon(silver[0], streak(0, 0, 1));
	b.ribbon(silver[1], streak(1.5, -0.12, 0.6));
	for (let i = 0; i < 3; i++)
		b.ribbon(i === 1 ? tones[1] : silver[2], streak(i * 0.7 - 0.6, 0.72, 0.11), 4, 0.8);

	// Head of the braid: interleaved plaits closing into a jewelled cuff.
	for (let j = 0; j < 4; j++)
		for (const s of sides) {
			const y = 4.4 - 2.5 * j - (s > 0 ? 0 : 1.25),
				w = 1 - 0.09 * j,
				z = 0.45 * j;
			b.ribbon(
				tones[(j + (s > 0 ? 0 : 1)) % 3],
				curve(
					[
						[s * 5.2 * w, y + 1.8, -11.9 + z, 0.7],
						[s * 3.4 * w, y + 0.3, -13.7 + z, 1.75],
						[s * 0.9, y - 1.7, -14.5 + z, 1.6],
						[-s * 0.9, y - 3, -13.5 + z, 0.4]
					],
					3
				),
				8,
				0.75,
				[0, 0, -1]
			);
		}
	b.oval(tones[0], [0, -6.4, -12], 3.4, 2.6, 3, 0, 10);
	b.hairTones = [];
	b.loft(
		gold,
		[
			[-7.6, 3.5, 3.1, 0, -12.2, 0.5],
			[-7.1, 4, 3.6, 0, -12.2, 0.95],
			[-5.5, 4, 3.6, 0, -12.2, 1.2],
			[-5, 3.5, 3.1, 0, -12.2, 0.9]
		],
		18
	);
	b.oval(shine, [0, -6.3, -15.7], 1.25, 1.25, 0.6, 0, 8);
	b.oval(gem, [0, -6.3, -16.1], 0.8, 0.8, 0.55, 0, 6);
	for (const s of sides) pearl(b, [s * 2.2, -6.3, -15.2], 0.6);

	// Diadem: pearls strung between two gold wires, opening into a pomegranate flower.
	const ring = (q: number, h: number, out: number): V3 => {
		const c = Math.cos(q),
			[x, , z] = f.around(q, 10, 1.95 + out - 0.7 * Math.max(0, c) ** 4);
		return [x, 10.5 - 0.45 * (1 - c) + h, z];
	};
	for (const h of [-0.85, 0.85])
		b.sweep(
			h < 0 ? gold : shine,
			steps(36).map((t): Knot => [...ring(t * TAU, h, 0), 0.27]),
			5
		);
	for (let i = 1; i < 30; i++) pearl(b, ring((i * TAU) / 30, 0, 0.2), 0.78);
	const front = ring(0, 0, 0)[2];
	for (let k = -2; k <= 2; k++) {
		const x = Math.sin(k * 0.5),
			y = Math.cos(k * 0.5),
			l = 4.4 - 0.6 * Math.abs(k);
		b.ribbon(
			k % 2 ? gold : shine,
			curve([
				[x * 0.6, 11.2 + y * 0.6, front + 0.2, 0.3],
				[x * l * 0.55, 11.2 + y * l * 0.55, front + 0.45, 0.78],
				[x * l, 11.2 + y * l, front + 0.1, 0.04]
			]),
			6,
			0.45,
			[0, 0.1, 1]
		);
		pearl(b, [x * (l + 0.3), 11.2 + y * (l + 0.3), front + 0.1], k ? 0.36 : 0.5);
	}
	jewel(b, [0, 10.7, front + 0.55], 1.5, gem);
	for (const s of sides) {
		for (let j = 0; j < 4; j++) {
			const q = 0.3 + 0.23 * j;
			b.ribbon(
				j % 2 ? shine : gold,
				[
					[...ring(s * q, 0.9, 0.2), 0.12],
					[...ring(s * (q + 0.05), 1.9 - 0.12 * j, 0.35), 0.5],
					[...ring(s * (q + 0.15), 3 - 0.3 * j, 0.2), 0.04]
				],
				6,
				0.5
			);
		}
		// Gold sun-disc earrings with a ruby heart and three pearl drops.
		b.sweep(
			gold,
			[
				[s * 11.2, -3.9, 0.3, 0.2],
				[s * 11.9, -4.7, 1.1, 0.2],
				[s * 11.9, -5.6, 1.5, 0.2]
			],
			4
		);
		b.oval(gold, [s * 11.9, -7, 1.5], 1.2, 1.6, 1.4, 0, 10);
		b.oval(gem, [s * 12.35, -7, 2.3], 0.75, 0.85, 0.75, 0, 6);
		for (let i = -1; i <= 1; i++)
			b.oval(PEARL, [s * 11.9 + i * 0.75, -9.1 + 0.4 * Math.abs(i), 1.7], 0.36, 0.62, 0.36, 0, 5);
	}
	// A slender drop rests on the forehead.
	b.sweep(
		gold,
		[
			[0, 9.6, front + 0.1, 0.16],
			[...f.at(0, 8.7, 0.45), 0.16]
		],
		4
	);
	b.oval(gem, f.at(0, 8.1, 0.45), 0.44, 0.62, 0.36, 0, 6);
	pearl(b, f.at(0, 7.05, 0.42), 0.48);
	return b;
}

// Fatemeh Khanum -------------------------------------------------------------

/** Broad, full and proud: apple cheeks, a soft jaw and a second chin. */
function fatemehFace(skin: string) {
	const dusk = tint(skin, '#4a1a20', 0.58),
		dark = tint(skin, '#1a070d', 0.86),
		rose = '#cc4549',
		lit = tint(skin, '#ffe0b8', 0.45);
	return new Visage(
		skin,
		[
			[-16.2, 4.6, 4.2, 5.4, 0.5],
			[-15.4, 6.7, 6.2, 4.9, 0.76],
			[-14, 8.5, 8, 4.2, 0.94],
			[-12.2, 9.8, 9.3, 3.4],
			[-10, 10.9, 10.5, 2.4],
			[-7.5, 11.6, 11.4, 1.4],
			[-4.5, 11.8, 11.9, 0.8],
			[-1.5, 11.4, 12, 0.4],
			[1.5, 10.8, 12, 0.2],
			[5, 10.5, 12.2, 0],
			[8.5, 10.6, 12.2, -0.4],
			[11.5, 9.8, 11.3, -0.9],
			[13.8, 7.6, 8.8, -1.1],
			[15.4, 4.4, 5, -1.2],
			[16, 0.8, 0.8, -1.2]
		],
		[
			[3.6, 4.6, 3, 1.2, 0.46],
			[0, 4.3, 1.5, 1.5, 0.3],
			[3.35, 1.55, 2.2, 2, -1.52],
			[2.8, 2.6, 0.9, 0.9, -0.24],
			[7, 3.2, 1.4, 1.5, 0.34],
			// Cheeks lifted by the smile, then soft weight over the jaw.
			[3.4, -1.2, 0.9, 0.9, -0.14],
			[6.1, -3, 2.5, 2.1, 1.3, 0.2],
			[8.6, -6.2, 2.6, 2.8, 0.5, 0.35],
			[4.6, -3.8, 1.4, 1.5, 0.4],
			// Rounded nose between neat wings.
			[0, -4, 0.98, 0.85, 0.18],
			[1.58, -4.35, 0.7, 0.72, 1.15],
			[0, -8.1, 3.1, 2.2, 0.86],
			[0, -6.5, 0.4, 0.7, -0.2],
			[0.8, -7.7, 1.2, 0.55, 0.3],
			[0, -8.45, 2.6, 0.36, -0.3],
			[3.8, -8.5, 0.75, 0.75, -0.42],
			[0, -9.15, 1.6, 0.65, 0.46],
			[0, -10.7, 2.4, 0.78, -0.42],
			[0, -12.3, 2.3, 1.4, 1.25],
			[0, -14, 4.6, 0.75, -0.6],
			[0, -15.3, 4.6, 0.9, 0.5]
		],
		[
			[4.4, 2.35, 2.9, 1.3, '#5c2438', 0.56],
			[6.5, 1.8, 1.6, 1, '#5c2438', 0.4],
			[2.7, 1.1, 0.7, 1.4, dusk, 0.34],
			[4.4, -0.35, 1.8, 0.5, '#8a3c44', 0.18],
			// Rouge, worn generously.
			[6.5, -3.2, 2.5, 1.7, rose, 0.4],
			[0, -3.9, 1.2, 0.8, rose, 0.2],
			[6.1, -1.5, 1.9, 0.7, lit, 0.5],
			[0, -1, 0.5, 2.8, lit, 0.45],
			[0, 6.8, 4, 1.8, lit, 0.22],
			[0, -12.3, 1.5, 0.8, lit, 0.35],
			[1.8, -0.8, 0.65, 2.2, dusk, 0.22],
			[0, -5.5, 1.4, 0.35, dusk, 0.42],
			[0, -10.7, 1.7, 0.42, dusk, 0.32],
			[0, -14, 4.8, 0.55, dusk, 0.36],
			[9.9, 4.8, 1.5, 3.4, dusk, 0.32],
			[0, -8.5, 3.1, 1, '#a83c44', 0.32],
			[0, -8.48, 2.7, 0.26, dark, 0.6],
			// The down of a small, fashionable moustache.
			[1.9, -6.98, 1.75, 0.4, '#3a2024', 0.42]
		],
		[
			[-6.5, 1.2, 0],
			[-5.7, 1.35, 0.35],
			[-5.1, 1.48, 1.35],
			[-4.5, 1.72, 2.7],
			[-3.8, 1.78, 2.95],
			[-2.8, 1.5, 2.55],
			[-1, 1.28, 2.05],
			[0.8, 1.18, 1.42],
			[2.6, 1.1, 0.68],
			[4.2, 1.4, 0]
		],
		{ x: 4.4, y: 1.15, reach: 2.36, tilt: 0.24, upper: 0.8, lower: 0.54, front: 11.09 },
		[
			{
				path: [
					[1.85, -2.9],
					[2.5, -3.8],
					[2.42, -4.8],
					[1.85, -5.4]
				],
				width: 0.44,
				depth: 0.32,
				tint: 0.32
			},
			// Laughter lines and the dimples that end them.
			{
				path: [
					[2.8, -4.3],
					[4.2, -5.5],
					[5.1, -7.2]
				],
				width: 0.58,
				depth: 0.24,
				tint: 0.2
			},
			{
				path: [
					[4.7, -7.5],
					[5.05, -8.3],
					[4.7, -9.2]
				],
				width: 0.42,
				depth: 0.28,
				tint: 0.26
			},
			{
				path: [
					[2.7, 0.15],
					[3.6, -0.6],
					[5, -0.85],
					[6.4, -0.35]
				],
				width: 0.42,
				depth: 0.12,
				tint: 0.16
			}
		]
	);
}

/** Pink silk: over the crown, then hanging down the back to a point.
 * u runs from edge to edge, v from the tiara (0) past the nape (0.5) to the hem (1). */
function scarf(u: number, v: number, lift: number): V3 {
	const a = u * 1.06,
		x = (13 + lift) * Math.sin(a),
		r = (15.3 + lift) * Math.cos(a);
	if (v <= 0.5) {
		const roll = mix(-0.34, Math.PI / 2, v * 2);
		return [x, 3 + r * Math.cos(roll), -1 - r * Math.sin(roll)];
	}
	const k = v * 2 - 1,
		fall = ease(k * 1.5);
	return [
		mix(x, u * (9.5 - 4 * k), fall),
		3 - k * (17 + 11 * (1 - Math.abs(u))),
		mix(-1 - r, -17.6 - lift - 1.5 * k + 1.8 * u * u + 0.55 * k * Math.sin(u * 8 + k * 2), fall)
	];
}

function headscarf(b: Portrait, silk: string) {
	b.strip(
		silk,
		21,
		28,
		(row, a, p) => {
			const u = Math.asin(Math.min(1, Math.max(-1, Math.sin(a)))) / (Math.PI / 2),
				v = row / 20,
				face = Math.max(-1, Math.min(1, Math.cos(a) * 8));
			p.set(...scarf(u, v, 0.18 * face));
			const fold = Math.sin(u * 8 + v * 4);
			return (face < 0 ? 0.55 : 0.96) * (1 + 0.13 * fold);
		},
		false
	);
	const seam = (path: [number, number][], r: number, ink: string) =>
		b.sweep(
			ink,
			path.map(([u, v]): Knot => [...scarf(u, v, 0.2), r]),
			4
		);
	for (const s of sides) {
		seam(
			steps(18).map((t) => [s * 0.98, t]),
			0.3,
			gold
		);
		// Two gold vines cross and part again down the length of the silk.
		seam(
			steps(20).map((t) => [s * (0.14 + 0.2 * Math.sin(t * 17)), 0.08 + 0.84 * t]),
			0.17,
			gold
		);
	}
	seam(
		steps(12).map((t) => [2 * t - 1, 0.004]),
		0.36,
		gold
	);
	seam(
		steps(12).map((t) => [2 * t - 1, 0.996]),
		0.34,
		shine
	);
	// Roses worked in paler silk around gold hearts.
	const roses: [number, number, number][] = [
		[0, 0.17, 1.7],
		[-0.55, 0.15, 1.6],
		[0.55, 0.15, 1.6],
		[-0.6, 0.36, 1.7],
		[0.6, 0.36, 1.7],
		[0, 0.4, 2],
		[0, 0.6, 2.1],
		[-0.6, 0.65, 1.4],
		[0.6, 0.65, 1.4],
		[0, 0.8, 1.7]
	];
	roses.forEach(([u, v, r], i) => {
		const place = (x: number, y: number) => scarf(u + x / 12, v - y / 58, 0.3),
			face: V3 | undefined = v > 0.5 ? [0, 0, -1] : undefined;
		for (let k = 0; k < 5; k++) {
			const x = r * Math.sin((k * TAU) / 5),
				y = r * Math.cos((k * TAU) / 5);
			b.ribbon(
				i % 2 ? '#f5a9bb' : '#fbd0d3',
				[
					[...place(x * 0.15, y * 0.15), 0.12 * r],
					[...place(x * 0.65, y * 0.65), 0.4 * r],
					[...place(x, y), 0.08 * r]
				],
				4,
				0.4,
				face
			);
		}
		b.oval(gold, place(0, 0), 0.24 * r, 0.24 * r, 0.24 * r, 0, 5);
	});
}

function fatemehHead() {
	const { skin, gem } = courtPalettes['fatemeh-khanum'];
	const tones = ['#1a1216', '#2a1c20', '#3d2a2c'],
		ruby = '#b3123f';
	const f = fatemehFace(skin);
	const b = new Portrait(f);
	b.hairTones = tones;

	gaze(b, f, '#5e3722', true);
	kohl(b, 1);
	// One unbroken brow, its left wing raised in amusement.
	brow(
		b,
		f,
		tones,
		[
			[0.03, 3.02, 0.25],
			[1.95, 3.42, 0.43],
			[4.4, 4.28, 0.47],
			[6.6, 4.62, 0.28],
			[8.4, 3.85, 0.03]
		],
		0.24
	);
	for (let i = -4; i <= 4; i++) {
		const x = i * 0.23,
			y = 2.62 + 0.05 * Math.abs(i);
		b.sweep(
			tones[(i + 4) % 3],
			[
				[...f.at(x, y, 0), 0.04],
				[...f.at(x * 1.15, y + 0.36, 0.14), 0.085],
				[...f.at(x * 1.45, y + 0.78, 0.06), 0.015]
			],
			4
		);
	}
	modelling(b, f, true);
	lips(b, f, '#8f1f30', '#b8343f', 1.02);
	// The moustache is fine separate hairs, flicked up at the tips.
	for (const s of sides) {
		const line = (t: number) => -6.74 - 0.95 * t ** 1.4 + 0.4 * ease((t - 0.7) / 0.3);
		b.sweep(
			tones[1],
			steps(6).map((t): Knot => [
				...f.at(s * (0.4 + 4 * t), line(t), -0.06),
				0.02 + 0.19 * Math.sin(Math.PI * (0.18 + 0.82 * t))
			]),
			5
		);
		for (let i = 0; i < 17; i++) {
			const t = i / 16,
				x = 0.35 + 3.75 * t,
				y = line(t);
			b.sweep(
				tones[i % 3],
				[
					[...f.at(s * x, y + 0.25, 0.02), 0.035],
					[...f.at(s * (x + 0.42), y - 0.02, 0.13), 0.085],
					[...f.at(s * (x + 0.85), y - 0.2 + 0.34 * t, 0.05), 0.014]
				],
				4
			);
		}
	}
	b.oval('#2c1316', f.at(-6.2, -6.5, 0.02), 0.22, 0.22, 0.14, 0, 6);
	auricle(b, f);
	// A knowing smile: the corners climb, one further than the other, while
	// the centre of the mouth and both eyes stay exactly where they are.
	b.seal((p) => {
		if (p.z < 0) return;
		const x = Math.abs(p.x),
			corner = bell(x, p.y, 4, -8.5, 1.45, 1.35);
		p.y += (p.x > 0 ? 0.92 : 0.62) * corner + 0.2 * bell(x, p.y, 6.4, -3.8, 1.8, 1.3);
		p.z -= 0.14 * corner;
	});

	// Waved hair across the brow and ringlets massed at the cheeks.
	cap(b, tones[0], [
		[0, 9.9],
		[0.4, 9.4],
		[0.72, 7.9],
		[1, 5.2],
		[1.2, 2.5],
		[1.36, 0.5],
		[1.5, 3.6],
		[1.95, 3.4],
		[2.15, -5],
		[Math.PI, -8]
	]);
	for (const s of sides) {
		for (let i = 0; i < 3; i++) {
			b.ribbon(
				tones[(i + 1) % 3],
				combed(f, s, [
					[0.05, 10.5 + 0.9 * i, 0.2, 0.8],
					[0.35, 10.9 + 0.8 * i, 0.5, 1.25],
					[0.66, 8.9 + 0.95 * i, 0.75, 1.4],
					[0.93, 7.4 + i, 0.6, 1.35],
					[1.17, 4.9 + 1.1 * i, 1, 1.2],
					[1.36, 3 + i, 1.2, 0.3]
				])
			);
			b.ribbon(
				tones[i],
				combed(f, s, [
					[0.06, 13.4 + 0.9 * i, 0.2, 0.9],
					[0.7 + 0.25 * i, 13.2 + 0.6 * i, 0.5, 1.6],
					[1.25 + 0.3 * i, 10.5 + 0.8 * i, 0.6, 1.7],
					[1.7 + 0.3 * i, 7 + i, 0.7, 1.2]
				])
			);
		}
		for (let i = 0; i < 8; i++) {
			const outer = i > 4,
				k = outer ? i - 5 : i;
			const q = outer ? 1.36 + 0.36 * k : 1.2 + 0.3 * k,
				reach = outer ? 14.9 : 13.1,
				top = outer ? 8.6 : 7.8,
				low = outer ? -4.6 - 1.1 * k : [-5.8, -9.4, -10.2, -9.6, -8.8][k],
				turns = (outer ? 2.3 : 3) * TAU;
			const path = steps(outer ? 17 : 23).map((t): Knot => {
				const swing = 1.3 * ease(t * 4) * (1 - 0.3 * t),
					a = turns * t + i * 1.9,
					out = mix(11.2, reach, ease(t * 2.4));
				return [
					s * (out * Math.sin(q) + swing * Math.cos(a)),
					mix(top, low, t),
					-0.6 + out * Math.cos(q) + swing * Math.sin(a),
					1.2 * (1 - t ** 5) * (0.55 + 0.45 * ease(t * 5)) + 0.05
				];
			});
			b.ribbon(tones[i % 3], path, 6, 0.8);
		}
		// The Qajar love-lock, coiled flat before each ear.
		b.ribbon(
			tones[1],
			steps(15).map((t): Knot => {
				const r = mix(1.7, 0.42, t),
					a = 0.9 - t * 7.6;
				return [
					...f.around(s * (1 + (r * Math.cos(a)) / 11), -1.7 + r * Math.sin(a), 0.22),
					0.46 * (1 - 0.7 * t)
				];
			}),
			5,
			0.7
		);
	}
	b.hairTones = [];
	headscarf(b, '#d8628a');

	// Tiara: a rose enamel band under climbing arches, each crowned by a pearl.
	const tiara = (q: number, h: number, out: number): V3 => {
		const [x, , z] = f.around(q, 10, 1.9 + out + 0.1 * Math.max(0, h));
		return [x, 10.5 - 1.15 * q * q + h, z];
	};
	const rail = (h: number, r: number, out: number) =>
		steps(24).map((t): Knot => [...tiara(mix(-1.42, 1.42, t), h, out), r]);
	b.ribbon('#8f1f4b', rail(1, 1, -0.1), 6, 0.35);
	b.sweep(gold, rail(0, 0.42, 0), 5);
	b.sweep(shine, rail(2, 0.36, 0), 5);
	for (let i = -6; i <= 6; i++) {
		if (!i) continue;
		const q = i * 0.22;
		if (i % 2) pearl(b, tiara(q, 1, 0.35), 0.66);
		else {
			b.oval(shine, tiara(q, 1, 0.25), 0.82, 0.86, 0.82, 0, 6);
			b.oval(i % 4 ? ruby : gem, tiara(q, 1, 0.62), 0.58, 0.62, 0.58, 0, 6);
		}
	}
	for (let i = -4; i <= 4; i++) {
		const q = i * 0.29,
			h = 2 + 5 * Math.exp(-((i / 2.1) ** 2));
		for (const s of sides)
			b.sweep(
				i % 2 ? gold : shine,
				curve([
					[...tiara(q + s * 0.125, 2, 0), 0.32],
					[...tiara(q + s * 0.115, 2 + h * 0.5, 0), 0.36],
					[...tiara(q, 2 + h, 0), 0.2]
				]),
				5
			);
		pearl(b, tiara(q, 2.4 + h, 0), i ? 0.72 : 0.98);
		if (i % 2) pearl(b, tiara(q, 2 + h * 0.36, 0.1), 0.44);
		else b.oval(i ? gem : ruby, tiara(q, 2 + h * 0.42, 0.1), 0.52, 0.2 * h, 0.42, 0, 6);
	}
	const [, cy, cz] = tiara(0, 1, 0.55);
	jewel(b, [0, cy, cz], 1.55, ruby);

	// Great pearl drops hang clear of the ringlets.
	for (const s of sides) {
		b.sweep(
			gold,
			[
				[s * 12.1, -4.2, 0.4, 0.2],
				[s * 12.5, -5.6, 2.2, 0.22],
				[s * 12.3, -7, 3.3, 0.22]
			],
			4
		);
		b.oval(gold, [s * 12.3, -7.2, 3.4], 0.62, 0.55, 0.62, 0, 6);
		pearl(b, [s * 12.3, -8.4, 3.4], 0.85, 8);
		b.oval(PEARL, [s * 12.3, -10.5, 3.4], 1.1, 1.4, 1.1, 0, 8);
	}
	return b;
}

export function femaleHead(id: 'fatemeh-khanum' | 'rudabeh'): Sculpt {
	return id === 'rudabeh' ? rudabehHead() : fatemehHead();
}
