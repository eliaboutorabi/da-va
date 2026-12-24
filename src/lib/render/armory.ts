import type { MeshPhongMaterial } from 'three';
import type { FighterId } from '../game/types';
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

// Dimensions in cm. Every grip shares the hammer's +Y shaft, with the
// cutting edge along +X. The tip also anchors the sweep on the posed mesh.
export function weapon(id: FighterId, material: MeshPhongMaterial) {
	const b = id === 'kaveh' ? forgeHammer() : new Sculpt();
	const tip = shape(b, id);
	const mesh = b.mesh(material);
	mesh.name = 'weapon';
	mesh.userData.tip = tip;
	return mesh;
}

function haft(b: Sculpt, h: number, base = wood, trim = gold) {
	b.loft(
		base,
		[
			[-13, 2],
			[-12, 2.55],
			[-8, 2.25],
			[9, 2.14],
			[h * 0.65, 2.48],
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
	for (const side of [-1, 1]) {
		const seam: Knot[] = [];
		for (let i = 0; i < steps; i++) {
			const t = i / steps;
			seam.push([
				path(t) - 0.16 * w(t),
				14 + h * t,
				side * Math.min(1.87, w(t) * 0.5),
				0.43 - 0.38 * t
			]);
		}
		b.sweep(shine, seam, 5);
	}
	return [curve, h + 14, 0];
}

// The crown's ruby and twin vipers continue onto the two quillons.
// Preserve the existing cutting arc and tip used for combat and trails.
function royalSword(b: Sculpt) {
	haft(b, 13, '#3f2020', alloys.gilt);
	const steps = 40;
	const path = (t: number) => 18 * t * t * (2.31 * t - 1.31);
	const width = (t: number) => 4.9 * (1 + 0.24 * Math.sin(t * 4.9)) * (1 - 0.995 * t ** 5);
	// A dark central ridge and a ground silver bevel.
	for (const edge of [false, true]) {
		b.strip(edge ? silverLit : silverDeep, steps + 1, 12, (j, a, p) => {
			const t = j / steps,
				r = width(t),
				k = Math.sin(a);
			const x = edge ? 0.8 + 0.34 * k : k;
			p.set(path(t) + x * r, 14 + 68 * t, Math.cos(a) * Math.min(edge ? 0.76 : 1.56, r * 0.45));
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
					0.18 - 0.08 * t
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

function shape(b: Sculpt, id: FighterId): number[] {
	switch (id) {
		case 'kaveh':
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
			return [19, 61, 0];
		case 'gordafarid':
			haft(b, 67, wood, silver);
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
					[side * 7, 43, 3, 0.23]
				]);
			}
			return [0, 102, 0];
		case 'ibn-sina':
		case 'jamshid': {
			const sage = id === 'ibn-sina';
			haft(b, 61, sage ? lacquer : gold);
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
				for (let i = 0; i < 26; i++)
					coil.push([
						Math.cos(i * 0.46) * 4.44,
						19 + i * 1.42,
						Math.sin(i * 0.46) * 4.44,
						0.16 + i * 0.081
					]);
				b.sweep(gold, coil);
			}
			return [0, sage ? 83 : 90, 0];
		}
		case 'akvan':
		case 'div-e-sepid': {
			const frozen = id === 'div-e-sepid';
			haft(b, 49, frozen ? silverDeep : '#332327', iron);
			b.loft(
				frozen ? ice : bone,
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
					y = 47 + i * 2.1;
				const r = 13 + (i % 4) * 3;
				b.sweep(
					frozen ? (i % 2 ? frost : ice) : i % 2 ? '#af835d' : bone,
					[
						[4 * dx, y, 4 * dz, 4],
						[11 * dx, y + 4, 11 * dz, 5],
						[r * dx, y + (frozen ? 16 : 7), r * dz, 0.1]
					],
					5
				);
			}
			b.loft(
				iron,
				[
					[49, 8],
					[50, 9.2],
					[54, 9.22],
					[55, 8]
				],
				9
			);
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
			for (let i = -2; i <= 2; i++) {
				b.sweep(
					shine,
					[
						[i * 0.55, 8, 2, 0.24],
						[i * 1.16, 44, 19.66, 0.29],
						[i * 1.3, 66, 16, 0.24]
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
				b.oval(tint, [x * l * 0.62, 12 + y * l * 0.62, z], bird ? 6.12 : 5.42, l * 0.49, 1.25, -a);
				b.sweep(
					i % 3 ? gold : shine,
					[
						[0, 11, 0, 1.37],
						[x * l * 0.61, 12 + y * l * 0.61, z + 1.54, 0.72],
						[x * l, 12 + y * l, z + 0.87, 0.31]
					],
					6
				);
				b.oval(gold, [x * l * 0.93, 12 + y * l * 0.93, z + 1.06], 2.63, 3.83, 1.42, -a);
				b.oval(
					bird ? '#0a5d87' : glint,
					[x * l * 0.93, 12 + y * l * 0.93, z + 1.91],
					1.68,
					2.14,
					1.54,
					-a
				);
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
			b.oval(rose, [0, 99, 0], 3.2, 4, 3.2);
			return [0, 99, 0];
		case 'manticore':
			haft(b, 25, iron, silverDeep);
			for (let i = 0; i < 5; i++) {
				const x = -Math.sin(i * 0.6) * 5;
				b.oval(i % 2 ? silverDeep : '#573447', [x, 27 + i * 7, 0], 6 + i * 0.65, 7, 6.6);
				b.oval(venom, [x, 27 + i * 7, 0], 6.5 + i * 0.65, 1.6, 6.76);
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
			return [18, 77, 0];
	}
}
