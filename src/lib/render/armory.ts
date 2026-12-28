import type { MeshPhongMaterial } from 'three';
import type { FighterId } from '../game/types';
import { handleRadius, fits, gripSpacing } from './hand-fit';
import { hand as forgeHammer } from './smith';
import { Sculpt, alloys, highlights } from './sculpt';

const { gold, shine, silver, silverDeep, silverLit, iron, bronze, brassOld } = alloys;
const { ice, frost, venom, amber, glint } = highlights;
const wood = '#652c1e',
	lacquer = '#270f16',
	turquoise = '#10c1bb',
	bone = '#eed1a1',
	rose = '#c82055',
	ruby = '#f63132';
const tau = Math.PI * 2;
type Knot = [number, number, number, number];

// Extra length above the grip and breadth of the striking end. Keep the
// first 9 cm and the pommel in the palm's coordinate space. A long spear
// needs a wider, readable point, while the fan is broad to begin with.
const proportions: Record<FighterId, [extension: number, breadth: number]> = {
	rostam: [1.34, 1.43],
	zahak: [1.23, 1.34],
	gordafarid: [1.18, 1.46],
	'ibn-sina': [1.21, 1.38],
	kaveh: [1.6, 1.53],
	anahita: [1.21, 1.37],
	'div-e-sepid': [1.27, 1.39],
	sudabeh: [1.3, 1.42],
	jamshid: [1.19, 1.3],
	akvan: [1.24, 1.47],
	barbad: [1.24, 1.3],
	'fatemeh-khanum': [1.24, 1.17],
	ezhdeha: [1.21, 1.35],
	rudabeh: [1.15, 1.35],
	simurgh: [1.18, 1.3],
	manticore: [1.2, 1.5]
};

// Dimensions in cm. Every grip shares the hammer's +Y shaft, with the
// cutting edge along +X. The tip also anchors the sweep on the posed mesh.
export function weapon(id: FighterId, material: MeshPhongMaterial) {
	const b = id === 'kaveh' ? forgeHammer() : new Sculpt();
	const [x, y, z] = shape(b, id);
	const [extension, breadth] = proportions[id];
	const support = gripSpacing(id);
	if (support) {
		// Leave a leather section between the brass rings for the second hand.
		const center = 9 + (support - 9) / extension;
		const radius = handleRadius(id) / breadth;
		for (let i = -3; i <= 3; i++) {
			const h = center + i * 1.58;
			b.loft(
				lacquer,
				[
					[h - 0.8, radius * 0.95],
					[h, radius],
					[h + 0.8, radius * 0.95]
				],
				12
			);
		}
	}
	const mesh = b.mesh(material);
	const span = (h: number) => 1 + Math.min(1, Math.max(0, (h - 9) / 12)) * (breadth - 1);
	const length = (h: number) => h + Math.max(0, h - 9) * (extension - 1);
	const positions = mesh.geometry.attributes.position;
	// Size the leather wrap independently of the blade and put the
	// ferrules beyond the little finger on broad hands. The strike point
	// stays unchanged, including on Kaveh's separately sculpted hammer.
	const grip = handleRadius(id) / (id === 'kaveh' ? 3.15 : 2.48);
	const widthOfPalm = fits[id].size[0];
	const extra = Math.max(0, widthOfPalm - 1.11) * 4;
	for (let i = 0; i < positions.count; i++) {
		const h = positions.getY(i);
		const taper = Math.max(0, Math.min(1, (Math.abs(h) - 6.1) / 3));
		const width = span(h) * (grip + (1 - grip) * taper);
		const extend =
			Math.max(-1, Math.min(1, h / 9)) * extra * Math.max(0, Math.min(1, (29 - h) / 20));
		positions.setXYZ(i, positions.getX(i) * width, length(h) + extend, positions.getZ(i) * width);
	}
	mesh.geometry.computeVertexNormals();
	mesh.geometry.computeBoundingSphere();
	mesh.name = 'weapon';
	mesh.userData.tip = [x * span(y), length(y), z * span(y)];
	return mesh;
}

function haft(b: Sculpt, h: number, base = wood, trim = gold, socket = 0) {
	b.loft(
		base,
		[
			[-13, 2],
			[-12, 2.55],
			[-8, 2.25],
			[9, 2.14],
			...(socket
				? ([
						[socket - 8, 2.18],
						[socket - 6, 1.44],
						[socket + 6, 1.44],
						[socket + 8, 2.23]
					] as [number, number][])
				: [[Math.max(11, h * 0.65), 2.48] as [number, number]]),
			[h, 2.77]
		],
		10
	);
	for (let y = -9; y <= 8; y += 2)
		b.loft(
			lacquer,
			[
				[y, 2.36],
				[y + 0.83, 2.48],
				[y + 1.91, 2.31]
			],
			8
		);
	for (const y of [-12, 9, h - 2]) {
		b.loft(
			trim,
			[
				[y - 1.2, 2.65],
				[y, 3.5],
				[y + 0.9, 3.31],
				[y + 1.5, 2.56]
			],
			12
		);
	}
	b.oval(trim, [0, -14, 0], 3.51, 3.23, 3.51);
	b.oval(brassOld, [0, -18, 0], 1.74, 2, 1.74);
}
function crossguard(b: Sculpt, jewel: string, reach = 13) {
	for (const s of [-1, 1]) {
		b.sweep(
			gold,
			[
				[0, 12, 0, 3.21],
				[s * reach * 0.52, 12.5, 0, 1.57],
				[s * reach, 15, 0, 1.43],
				[s * reach, 18, 0, 0.31]
			],
			9
		);
		b.oval(brassOld, [0, 13, 2 * s], 4.83, 6.19, 1.87);
		b.oval(jewel, [0, 13, 3 * s], 3.05, 4.3, 2);
	}
}
// A raised, faceted centre, contrasting edge and inlaid blood groove.
function blade(
	b: Sculpt,
	h: number,
	curve: number,
	tint: string,
	trim: string,
	width: number,
	hook = false
) {
	haft(b, 13);
	crossguard(b, tint);
	const steps = 16;
	const path = (t: number) => curve * t * t * (hook ? 2.31 * t - 1.31 : 1);
	const w = (t: number) => width * (1 + 0.21 * Math.sin(t * 4.9) - 0.96 * t ** 6);
	for (let i = 0; i < 2; i++) {
		b.strip(i ? trim : tint, steps + 1, 8, (j, a, p) => {
			const t = j / steps,
				r = Math.max(0.035, w(t));
			const s = Math.sin(a);
			p.set(
				path(t) + (i ? 0.81 + 0.28 * s : s) * r,
				14 + h * t,
				Math.cos(a) * Math.min(i ? 0.64 : 1.88, 0.52 * r)
			);
			return 0.8 + 0.16 * s + 0.15 * Math.cos(t * 18);
		});
	}
	const water = tint === ice;
	const fillet = water ? frost : hook ? amber : alloys.giltLit;
	const enamel = water ? '#163a69' : hook ? '#2b1722' : '#4b0a27';
	for (const side of [-1, 1]) {
		const seam: Knot[] = [];
		for (let i = 0; i < steps; i++) {
			const t = i / steps;
			seam.push([
				path(t) - 0.12 * w(t),
				14 + h * t,
				side * Math.min(1.87, w(t) * 0.49),
				0.53 - 0.42 * t
			]);
		}
		b.sweep(fillet, seam, 5);
		// Dark champlevé beside a fine wire inlay. Hooked blades carry
		// teeth of flame, the water sword carries an undulating silver wave.
		const inlay: Knot[] = [];
		for (let i = 0; i < 25; i++) {
			const t = (i / 24) * 0.64 + 0.04;
			const u = water
				? 0.32 * Math.sin(t * 24)
				: hook
					? 0.12 + 0.33 * Math.cos(t * 35)
					: 0.33 * Math.cos(t * 17);
			inlay.push([path(t) + u * w(t), 14 + h * t, side * 1.78, (1 - i / 28) * 1.11]);
		}
		b.sweep(enamel, inlay, 6);
		b.sweep(
			fillet,
			inlay.map(([x, y, z, r]): Knot => [x, y, z + side * r * 0.94, r * 0.31]),
			5
		);
		b.oval(lacquer, [0, 13, side * 4.72], 2.55, 3.28, 0.68, 0, 8);
		b.oval(hook ? amber : water ? frost : ruby, [0, 13, side * 5.3], 1.37, 2.63, 0.62, 0, 7);
		// The guard rises out of the hand and forks away from the blade.
		b.sweep(
			hook ? bronze : silverDeep,
			[
				[side * 3, 13, 0, 2.58],
				[side * 9, 16, 0, 2.52],
				[side * (water ? 12 : 10), 20, 0, 1.62],
				[side * (hook ? 16 : water ? 10 : 8), hook ? 25 : 22, 0, 0.1]
			],
			7
		);
		b.oval(fillet, [side * 10.7, 16, 0], 1.45, 1.4, 2.05, 0, 7);
		if (hook && side === 1) {
			for (let i = 0; i < 4; i++) {
				const t = 0.16 + i * 0.11;
				const x = path(t) - w(t);
				b.sweep(
					i % 2 ? alloys.dragonMid : alloys.dragonLit,
					[
						[x + 2, 14 + h * t, 0, 2.85],
						[x - 1.6, 18 + h * t, 0, 2.26],
						[x - 4, 23 + h * t, 0, 0.05]
					],
					6
				);
			}
		}
	}
	return [curve, h + 14, 0];
}

// The crown's ruby and twin vipers continue onto the two quillons.
// Preserve the existing cutting arc and tip used for combat and trails.
function royalSword(b: Sculpt) {
	haft(b, 13, '#3f2020', alloys.gilt);
	const steps = 40;
	const path = (t: number) => 18 * t * t * (2.31 * t - 1.31);
	const width = (t: number) => 5.51 * (1 + 0.24 * Math.sin(t * 4.9)) * (1 - 0.995 * t ** 5);
	// A dark central ridge and a ground silver bevel.
	for (const edge of [false, true]) {
		b.strip(edge ? silverLit : silverDeep, steps + 1, 12, (j, a, p) => {
			const t = j / steps,
				r = width(t),
				k = Math.sin(a);
			const x = edge ? 0.8 + 0.34 * k : k;
			p.set(path(t) + x * r, 14 + 68 * t, Math.cos(a) * Math.min(edge ? 0.87 : 1.56, r * 0.45));
			return edge ? 0.84 + 0.32 * k : 1.25 - 0.6 * Math.abs(k) + 0.16 * Math.sin(19 * t);
		});
	}
	for (const side of [-1, 1]) {
		// Two gilt vines meet at the point of the fuller.
		for (const curl of [-1, 1]) {
			const line: Knot[] = [];
			for (let i = 0; i <= 46; i++) {
				const t = 0.035 + (0.72 * i) / 46;
				const u = -0.22 + curl * 0.23 * Math.sin((i / 46) * Math.PI * 5);
				line.push([
					path(t) + u * width(t),
					14 + 68 * t,
					side * 1.48 * Math.sqrt(1 - u * u),
					0.29 - 0.15 * t
				]);
			}
			b.sweep(alloys.giltLit, line, 5);
		}
		b.sweep(
			alloys.gilt,
			[
				[0, 12, 0, 3.45],
				[5 * side, 12, 0, 2.24],
				[9 * side, 13, 0, 1.68],
				[12 * side, 15.2, 0, 1.35],
				[12.4 * side, 18.4, 0, 1.02],
				[11 * side, 20, 0, 1.28]
			],
			14,
			0.09
		);
		b.oval(brassOld, [10.6 * side, 19.7, 0], 2.46, 1.42, 1.25, -side * 0.32, 14);
		for (const z of [-1, 1]) b.oval(venom, [10 * side, 20, 1.12 * z], 0.4, 0.27, 0.22);
		b.oval(alloys.courtDeep, [0, 13, side * 1.6], 5.08, 6.5, 1.96, 0, 18);
		b.oval(alloys.giltLit, [0, 13, side * 2.1], 4.5, 5.79, 1.86, 0, 20);
		b.oval(lacquer, [0, 13, side * 2.75], 3.47, 4.57, 1.42, 0, 16);
		b.oval(ruby, [0, 13, side * 3.32], 2.97, 4.11, 1.49, 0, 10);
		b.oval(shine, [-0.91, 14.65, side * 4.51], 0.51, 0.84, 0.12, -0.43);
		for (let i = 0; i < 14; i++) {
			const a = (i * tau) / 14;
			b.oval(
				gold,
				[3.87 * Math.sin(a), 13 + 5.14 * Math.cos(a), side * 3.04],
				0.36,
				0.36,
				0.35,
				0,
				6
			);
		}
	}
	return [18, 82, 0];
}

// Eight-point rosettes on the barbat soundboard and forged metalwork.
// Relief follows the face on both player sides, in the existing draw.
function rosette(b: Sculpt, x: number, y: number, z: number, r: number, trim = shine) {
	const line: Knot[] = [];
	for (let i = 0; i <= 16; i++) {
		const a = (i * tau) / 16;
		const reach = i % 2 ? r * 0.51 : r;
		line.push([x + Math.sin(a) * reach, y + Math.cos(a) * reach, z, r * 0.074]);
	}
	b.sweep(trim, line, 5);
}

function cuff(b: Sculpt, y: number, r: number, trim = gold, ground = lacquer) {
	b.loft(
		ground,
		[
			[y - 2.85, r - 0.95],
			[y - 2, r],
			[y + 2, r],
			[y + 2.85, r - 0.95]
		],
		12
	);
	for (const sign of [-1, 1]) {
		const center = y + sign * 2.1;
		b.loft(
			trim,
			[
				[center - 0.69, r],
				[center, r + 0.54],
				[center + 0.61, r]
			],
			12
		);
	}
}

// Separate cheeks, brows and cheek guards give the ox an archaic, hammered
// profile. Set its muzzle ring through the bronze nose, clear of the shaft.
function oxTrim(b: Sculpt) {
	cuff(b, 39, 4.37, shine);
	cuff(b, 16, 3.1, gold);
	for (const side of [-1, 1]) {
		b.sweep(
			alloys.giltLit,
			[
				[0, 17, side * 2.13, 0.87],
				[0, 33, side * 2.37, 0.55],
				[0, 41, side * 2.8, 1.08]
			],
			6
		);
		b.sweep(
			iron,
			[
				[1, 60, side * 10.2, 1.29],
				[5, 60, side * 10.05, 1.36],
				[11, 58, side * 9.8, 0.95],
				[12, 56, side * 8.8, 0.24]
			],
			8
		);
		b.sweep(
			shine,
			[
				[0, 62, side * 10.1, 0.4],
				[5, 61.5, side * 10.1, 0.87],
				[12.5, 57, side * 9.2, 0.3]
			],
			6
		);
		b.oval(lacquer, [9.3, 57.1, side * 10.94], 0.81, 1.1, 0.54, -0.4, 7);
		b.oval(alloys.courtDeep, [0, 54, side * 9.33], 5.25, 5.05, 1.23, 0, 12);
		rosette(b, 0, 54, side * 10.54, 4.8);
		b.oval(turquoise, [0, 54, side * 10.65], 1.43, 1.43, 0.71, 0, 7);
		b.sweep(
			alloys.gilt,
			[
				[5, 50, side * 7.8, 1.45],
				[11, 50, side * 8.2, 1],
				[17, 47.4, side * 7.55, 0.31]
			],
			8
		);
		b.sweep(
			iron,
			[
				[14, 49, side * 7.57, 0.4],
				[17, 48, side * 7.52, 0.49],
				[21, 47.9, side * 3.53, 0.58],
				[21.7, 48, 0, 0.4]
			],
			6
		);
		b.sweep(
			alloys.gilt,
			[
				[18.8, 46, side * 2.22, 1],
				[19, 42, side * 3, 0.88],
				[19, 40, side * 1.63, 0.85],
				[19, 39.55, 0, 0.85]
			],
			8
		);
		for (let i = 0; i < 3; i++) {
			b.sweep(
				i === 1 ? lacquer : gold,
				[
					[-4.7 - i * 1.22, 62.9 + i * 1.77, side * (7.6 + i * 1.34), 5.25 - i * 0.3],
					[-5.5 - i * 1.22, 64 + i * 1.72, side * (8.61 + i * 1.34), 5 - i * 0.29]
				],
				12
			);
		}
	}
}

function socket(b: Sculpt, sage: boolean) {
	const gem = sage ? turquoise : ruby;
	cuff(b, 17, 3.55, alloys.giltLit);
	cuff(b, 47, 4.4, gold);
	for (const side of [-1, 1]) {
		// Four pointed petals retain the large uncut jewel.
		for (const sign of [-1, 1]) {
			b.sweep(
				alloys.giltLit,
				[
					[0, 59, side * 3.5, 1.44],
					[sign * 4.7, 63, side * 4.06, 1.54],
					[sign * 6.4, 68, side * 3.87, 1.07],
					[sign * 6.15, 71, side * 3.9, 0.1]
				],
				7
			);
		}
		b.oval(shine, [0, 61, side * 3.98], 2.75, 4, 1.1, 0, 7);
		b.oval(gem, [0, 61.13, side * 4.93], 1.79, 2.6, 0.89, 0, 7);
		b.oval(glint, [-1.51, 75, side * 5.87], 1.13, 2, 0.42, -0.4, 7);
		if (!sage) {
			b.sweep(
				alloys.courtDeep,
				[
					[0, 17, side * 2.74, 0.57],
					[0, 34, side * 2.42, 0.76],
					[0, 47, side * 2.91, 1.18]
				],
				6
			);
			rosette(b, 0, 71, side * 6.94, 6.07);
			b.oval(shine, [0, 71, side * 7.15], 1.61, 1.61, 0.76, 0, 8);
			for (let i = 0; i < 3; i++) {
				const y = 58 - i * 2.32;
				b.sweep(
					i % 2 ? alloys.brassOld : alloys.giltLit,
					[
						[0, y, 0, 2.15],
						[side * (8 - i * 1.22), y + 1, 0, 1.79],
						[side * (15 - i * 1.65), y + 6, 0, 0.18]
					],
					7
				);
			}
		}
	}
	if (sage) {
		// Graduated equatorial arc of a small astrolabe.
		const curve: Knot[] = [];
		for (let i = 0; i <= 32; i++) {
			const a = (tau * i) / 32;
			curve.push([
				15.8 * Math.cos(a),
				71 + 6 * Math.cos(a) + 1.3 * Math.sin(a),
				9.6 * Math.sin(a),
				0.93
			]);
			if (i < 32 && i % 4 === 0)
				b.oval(
					shine,
					[15.8 * Math.cos(a), 71 + 6 * Math.cos(a) + 1.3 * Math.sin(a), 9.6 * Math.sin(a)],
					1.5,
					1.5,
					1.5,
					0,
					6
				);
		}
		b.sweep(silverLit, curve, 6);
	}
}

function spearHead(b: Sculpt) {
	cuff(b, 63.5, 3.85, shine, alloys.ironDeep);
	cuff(b, 18, 3.2, alloys.giltLit);
	for (const s of [-1, 1]) {
		b.sweep(
			silverDeep,
			[
				[0, 65, 0, 1.8],
				[s * 7.2, 71, 0, 1.55],
				[s * 5.25, 79, 0, 1.2],
				[0, 102, 0, 0.1]
			],
			7
		);
		b.sweep(
			shine,
			[
				[0, 64, 0, 1.65],
				[s * 9.1, 69, 0, 1.3],
				[s * 11.5, 75, 0, 0.25]
			],
			7
		);
		b.sweep(
			lacquer,
			[
				[0, 66, s * 2.32, 1.48],
				[0, 75, s * 2.1, 2.55],
				[0, 88, s * 1.02, 0.15]
			],
			6
		);
		b.oval(shine, [0, 73, s * 4.03], 1.92, 4.76, 0.81, 0, 7);
		b.oval(ruby, [0, 73, s * 4.63], 1.08, 3.67, 0.53, 0, 7);
		for (const face of [-1, 1])
			b.sweep(
				shine,
				[
					[0, 64, face * 2.89, 0.82],
					[s * 5.8, 54, face * 3.1, 0.63],
					[s * 8, 50, 2 + face * 1.6, 0.3]
				],
				6
			);
		b.sweep(
			gold,
			[
				[0, 43, s * 2.61, 0.05],
				[0, 58, s * 2.77, 0.76],
				[0, 64, s * 3.9, 0.61]
			],
			6
		);
	}
}

function shape(b: Sculpt, id: FighterId): number[] {
	switch (id) {
		case 'kaveh':
			for (const side of [-1, 1]) {
				for (const face of [-1, 1]) {
					b.sweep(
						alloys.giltLit,
						[
							[side * 10.5, 25, face * 8.7, 0.59],
							[side * 10.5, 29, face * 10.95, 0.63],
							[side * 10.5, 41, face * 10.95, 0.63],
							[side * 10.5, 44, face * 8.7, 0.59]
						],
						6
					);
				}
			}
			return [11, 44, 0];
		case 'zahak':
			return royalSword(b);
		case 'sudabeh':
			return blade(b, 45, 13, rose, silverLit, 4.7);
		case 'anahita':
			return blade(b, 67, -14, ice, frost, 5.3);
		case 'ezhdeha':
			return blade(b, 70, -21, alloys.dragon, amber, 7.4, true);
		case 'rostam':
			haft(b, 51);
			b.loft(
				bronze,
				[
					[39, 3],
					[44, 6],
					[50, 9]
				],
				14
			);
			// Bull's head faces down the striking axis, horns arch above it.
			b.oval(brassOld, [0, 56, 0], 12, 13, 10, 0, 18);
			b.oval(bronze, [10, 53, 0], 10, 8, 8, -0.35, 16);
			b.oval(gold, [17, 50, 0], 5, 6, 8, 0, 14);
			b.oval(shine, [1, 65, 0], 10, 4, 9);
			for (const side of [-1, 1]) {
				b.oval(iron, [19, 51, 5 * side], 2, 1.4, 1.51);
				b.oval(gold, [7, 57, 7 * side], 5.7, 3.72, 2.72, -0.43);
				b.oval(lacquer, [9, 57, 8.94 * side], 3, 2, 1.41);
				b.oval(amber, [9, 57, 9.71 * side], 1.95, 1.24, 1.47);
				b.oval(gold, [-8, 56, 7 * side], 6.3, 3.2, 4.1, -0.54);
				b.sweep(
					shine,
					[
						[-3, 61, 6 * side, 5],
						[-8, 67, 11 * side, 4.38],
						[-9, 73, 12 * side, 3.4],
						[-5, 79, 12 * side, 2.3],
						[3, 83, 10 * side, 0.08]
					],
					10,
					0.05
				);
				b.sweep(gold, [
					[18, 55, 2 * side, 1.1],
					[10, 62, 4 * side, 1.5],
					[0, 68, 1 * side, 1.4]
				]);
			}
			oxTrim(b);
			return [19, 61, 0];
		case 'gordafarid':
			haft(b, 67, wood, silver, 45.4);
			b.loft(
				silverLit,
				[
					[65, 2],
					[71, 7, 2],
					[78, 5, 2],
					[102, 0.04, 0.04]
				],
				6
			);
			for (const side of [-1, 1]) {
				b.sweep(gold, [
					[0, 66, side * 2.5, 1.51],
					[0, 77, side * 2, 0.9],
					[0, 94, side * 0.55, 0.06]
				]);
				b.sweep('#b71428', [
					[0, 63, 0, 3],
					[side * 6, 54, 0, 3.32],
					[side * 8, 50, 2, 1.81],
					[side * 7, 49, 3, 0.23]
				]);
			}
			spearHead(b);
			return [0, 102, 0];
		case 'ibn-sina':
		case 'jamshid': {
			const sage = id === 'ibn-sina';
			haft(b, 61, sage ? lacquer : gold, gold, 36.1);
			b.loft(bronze, [
				[44, 3],
				[54, 3.2],
				[58, 6.42],
				[60, 5],
				[63, 3]
			]);
			const y = 71;
			b.oval(sage ? turquoise : ruby, [0, y, 0], 7, 8.93, 7);
			for (let i = 0; i < 2; i++) {
				const ring: Knot[] = [];
				for (let j = 0; j < 32; j++) {
					const a = (j * tau) / 31;
					ring.push([Math.cos(a) * (12 - i * 4), y + 12 * Math.sin(a), i * Math.cos(a) * 11, 1.18]);
				}
				b.sweep(i ? shine : gold, ring);
			}
			if (!sage)
				for (let i = -5; i <= 5; i++) {
					const a = (i * tau) / 14,
						x = Math.sin(a),
						dy = Math.cos(a);
					b.sweep(i % 2 ? gold : shine, [
						[x * 11, y + dy * 11, 0, 2.35],
						[x * 14, y + dy * 14, 0, 1.51],
						[x * 19, y + dy * 19, 0, 0.04]
					]);
				}
			else {
				const coil: Knot[] = [];
				for (let i = 0; i < 26; i++) {
					const radius = 2.28 + 2.16 * Math.min(1, i / 6);
					coil.push([
						Math.cos(i * 0.46) * radius,
						42.7 + i * 0.47,
						Math.sin(i * 0.46) * radius,
						0.16 + i * 0.081
					]);
				}
				b.sweep(gold, coil);
			}
			socket(b, sage);
			return [0, sage ? 83 : 90, 0];
		}
		case 'akvan':
		case 'div-e-sepid': {
			const frozen = id === 'div-e-sepid';
			haft(b, 49, frozen ? silverDeep : '#332327', iron);
			cuff(b, 16, 3.43, frozen ? frost : alloys.brassOld);
			cuff(b, 43, 4.54, frozen ? silverLit : bronze, iron);
			b.loft(
				frozen ? '#14508a' : '#825442',
				[
					[42, 3],
					[51, 8],
					[68, 13],
					[76, 8],
					[79, 2]
				],
				8
			);
			for (let i = 0; i < 11; i++) {
				const a = i * 2.4,
					dx = Math.cos(a),
					dz = Math.sin(a),
					y = 55 + i * 1.31;
				const r = 15 + (i % 4) * 3.41;
				b.sweep(
					frozen ? (i % 2 ? frost : ice) : i % 2 ? '#af835d' : bone,
					[
						[4 * dx, y, 4 * dz, 4],
						[11 * dx, y + 4, 11 * dz, 5],
						[r * dx, y + (frozen ? 19 : 6), r * dz, 0.1]
					],
					5
				);
			}
			for (let i = 0; i < 8; i++) {
				const a = (tau * i) / 8;
				const x = Math.sin(a),
					z = Math.cos(a);
				const tint = frozen ? (i % 2 ? ice : frost) : i % 2 ? bone : alloys.brassOld;
				// Taper the crown toward the apex, taller over the front edge.
				b.sweep(
					tint,
					[
						[x * 8, 63, z * 8, 4.1],
						[x * 11.2, 71, z * 11.2, 4.4],
						[x * (frozen ? 12 : 13), 77 + (i % 2) * 3, z * (frozen ? 12 : 13), 2.86],
						[x * (frozen ? 11 : 17), 80 + (i % 2) * 5, z * (frozen ? 11 : 17), 0.1]
					],
					6
				);
				b.sweep(
					frozen ? silverDeep : iron,
					[
						[x * 3, 42, z * 3, 1.43],
						[x * 13, 55, z * 13, 2.8],
						[x * 13, 66, z * 13, 0.1]
					],
					7
				);
			}
			cuff(b, 52, 11.82, frozen ? silverLit : alloys.gilt, alloys.ironDeep);
			for (const side of [-1, 1]) {
				b.oval(brassOld, [0, 53.5, side * 14.78], 3.88, 6.15, 2.45, 0, 8);
				b.oval(frozen ? frost : ruby, [0, 53.5, side * 16.72], 2.4, 4.16, 1.34, 0, 7);
				b.sweep(
					frozen ? silverLit : bronze,
					[
						[side * 2.6, 17, 0, 0.54],
						[side * 2.4, 33, 0, 0.7],
						[side * 3.3, 44, 0, 1.36]
					],
					6
				);
			}
			return [5, 77, 0];
		}
		case 'barbad':
			haft(b, 46);
			b.loft(
				wood,
				[
					[25, 3],
					[34, 6],
					[48, 14],
					[59, 16.5],
					[67, 14],
					[74, 8],
					[77, 2]
				],
				18
			);
			b.oval(gold, [0, 53, 9], 15.8, 22.9, 7.71);
			b.oval('#f8be7c', [0, 53, 10], 15, 22, 7.92);
			b.oval(wood, [0, 51, 16.9], 6.6, 6.6, 2.03);
			b.oval(lacquer, [0, 51, 17.5], 4.7, 4.7, 1.9);
			b.oval(bronze, [0, 66, 15.4], 7, 1.23, 2);
			// Barbat shell ribs, rosette and the two smaller sound holes.
			for (let i = -3; i <= 3; i++) {
				const a = i * 0.44,
					x = Math.sin(a),
					z = -Math.cos(a);
				b.sweep(
					i % 2 ? alloys.brassOld : alloys.giltLit,
					[
						[x * 2, 25, z * 2, 0.34],
						[x * 6, 34, z * 6, 0.4],
						[x * 14, 48, z * 14, 0.51],
						[x * 16.5, 59, z * 16.5, 0.55],
						[x * 14, 67, z * 14, 0.52],
						[x * 8, 74, z * 8, 0.42],
						[x * 2, 77, z * 2, 0.14]
					],
					5
				);
			}
			rosette(b, 0, 51, 19.48, 4.56);
			b.oval(gold, [0, 51, 19.52], 0.9, 0.9, 0.27, 0, 6);
			for (const side of [-1, 1]) {
				b.oval(gold, [side * 5.7, 42, 15.3], 3.42, 3.12, 1, 0, 8);
				b.oval(lacquer, [side * 5.7, 42, 16.1], 2.65, 2.4, 1, 0, 8);
				rosette(b, side * 5.7, 42, 17, 2.48);
				b.sweep(
					lacquer,
					[
						[0, 12, 0, 2.94],
						[side * 1.7, 33, 6.4, 2.26],
						[side * 2, 41, 10.17, 1.63]
					],
					8
				);
			}
			for (let i = -2; i <= 2; i++) {
				b.sweep(
					shine,
					[
						[i * 0.55, 8, 2, 0.24],
						[i * 1.16, 44, 20.3, 0.2],
						[i * 1.24, 54, 20.45, 0.2],
						[i * 1.3, 66, 16.51, 0.2]
					],
					5
				);
				b.oval(gold, [i * 2, -13, 0], 1.62, 1.32, 2.3);
			}
			return [0, 75, 0];
		case 'fatemeh-khanum':
		case 'simurgh': {
			const bird = id === 'simurgh';
			haft(b, 20, wood, gold);
			const layers = bird ? 9 : 13;
			for (let i = 0; i < layers; i++) {
				const a = (i / (layers - 1) - 0.5) * (bird ? 0.96 : 1.46),
					x = Math.sin(a),
					y = Math.cos(a);
				const z = i * 0.42 - 2.62;
				const l = bird ? 67 - Math.abs(i - 4) * 5 : 48;
				const tint = bird ? (i % 2 ? turquoise : frost) : i % 2 ? rose : '#9f0d4f';
				b.oval(
					tint,
					[x * l * 0.62, 12 + y * l * 0.62, z],
					bird ? 6.12 : 5.42,
					l * 0.49,
					1.25,
					-a,
					8
				);
				b.sweep(
					i % 3 ? gold : shine,
					[
						[0, 11, 0, 1.37],
						[x * l * 0.61, 12 + y * l * 0.61, z + 1.54, 0.72],
						[x * l, 12 + y * l, z + 0.87, 0.31]
					],
					6
				);
				b.oval(gold, [x * l * 0.93, 12 + y * l * 0.93, z + 1.06], 2.63, 3.83, 1.42, -a, 8);
				b.oval(
					bird ? '#0a5d87' : glint,
					[x * l * 0.93, 12 + y * l * 0.93, z + 1.91],
					1.68,
					2.14,
					1.54,
					-a,
					7
				);
				b.sweep(
					bird ? '#134077' : alloys.giltLit,
					[
						[0, 12, 0, 1.06],
						[x * l * 0.61, 12 + y * l * 0.61, z - 1.61, 0.78],
						[x * l, 12 + y * l, z - 0.8, 0.33]
					],
					6
				);
				b.oval(
					bird ? gold : alloys.giltLit,
					[x * l * 0.93, 12 + y * l * 0.93, z - 1.2],
					2.67,
					3.82,
					0.99,
					-a,
					7
				);
				b.oval(
					bird ? '#275882' : rose,
					[x * l * 0.93, 12 + y * l * 0.93, z - 1.89],
					1.65,
					2.36,
					0.85,
					-a,
					6
				);
			}
			for (const s of [-1, 1]) {
				b.oval(gold, [0, 16, 3.6 * s], 6, 6, 1.77, 0, 8);
				b.oval(lacquer, [0, 16, 4.72 * s], 5.07, 5.07, 1.54, 0, 7);
				rosette(b, 0, 16, s * 6.14, 4.8);
				b.oval(bird ? turquoise : ruby, [0, 16, s * 6.6], 1.42, 1.42, 0.64, 0, 6);
			}
			return [0, bird ? 85 : 63, 0];
		}
		case 'rudabeh':
			haft(b, 18);
			for (let j = 0; j < 3; j++) {
				const strand: Knot[] = [];
				for (let i = 0; i < 43; i++) {
					const a = i * 0.61 + (j * tau) / 3,
						t = i / 42;
					const dx = Math.sin(t * tau) * 11;
					strand.push([dx + Math.sin(a) * (2 - t), 17 + 82 * t, Math.cos(a) * (2 - t), 2.37 - t]);
					if (!j && i % 10 === 3) b.oval(gold, [dx, 17 + t * 82, 0], 4.3 - t, 2.25, 4.3 - t);
				}
				b.sweep(j === 2 ? '#794142' : lacquer, strand, 6);
			}
			cuff(b, 16.5, 4.24, gold);
			for (const sign of [-1, 1]) {
				const ribbon: Knot[] = [];
				for (let i = 0; i < 43; i++) {
					const a = i * 0.61,
						t = i / 42;
					ribbon.push([
						Math.sin(t * tau) * 11 + sign * (3.74 - 2 * t) * Math.sin(a),
						17 + 82 * t,
						sign * (4.08 - 1.73 * t) * Math.cos(a),
						0.68 - 0.31 * t
					]);
				}
				b.sweep(sign > 0 ? alloys.giltLit : rose, ribbon, 6);
				b.sweep(
					gold,
					[
						[-3.14, 95, 0, 1.24],
						[4.5 * sign - 1, 99, 0, 1.34],
						[2.61 * sign, 103, 0, 0.72],
						[0, 106, 0, 0.03]
					],
					7
				);
			}
			b.oval(rose, [0, 99, 0], 3.38, 5.21, 3.36);
			return [0, 99, 0];
		case 'manticore':
			haft(b, 25, iron, silverDeep);
			for (let i = 0; i < 5; i++) {
				const x = -Math.sin(i * 0.6) * 5;
				b.oval(i % 2 ? silverDeep : '#573447', [x, 27 + i * 7, 0], 6 + i * 0.65, 7, 6.6);
				b.oval(venom, [x, 27 + i * 7, 0], 6.5 + i * 0.65, 1.6, 6.76);
				const y = 27 + i * 7;
				for (const sign of [-1, 1]) {
					b.sweep(
						alloys.silverDeep,
						[
							[x + 2, y, sign * 4, 2.25],
							[x - 3, y + 0.28, sign * 6.6, 2],
							[x - 9 - i * 0.7, y + 5, sign * 6.76, 0.81],
							[x - 12 - i * 0.93, y + 11, sign * 8, 0.04]
						],
						7
					);
					b.oval(amber, [x, y, sign * 7.3], 1.28, 1, 0.72, 0, 6);
				}
			}
			b.sweep(
				venom,
				[
					[-2, 57, 0, 7],
					[-2, 65, 0, 6.1],
					[3, 72, 0, 4.2],
					[9, 76, 0, 2.1],
					[18, 77, 0, 0.05]
				],
				8
			);
			b.sweep(
				alloys.silverDeep,
				[
					[-6, 57, 0, 4.7],
					[-6.8, 65, 0, 3.73],
					[-1, 73, 0, 2.55],
					[8, 78, 0, 1.41],
					[18, 77, 0, 0.06]
				],
				8
			);
			cuff(b, 17, 3.72, silverLit);
			return [18, 77, 0];
	}
}
