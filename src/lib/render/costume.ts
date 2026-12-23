import type { FighterId } from '../game/types';
import { Sculpt, band, jewel, ivory, gold, bronze, shine, dark, ink, sides } from './sculpt';

const ruby = '#b50929',
	lapis = '#104cc9',
	emerald = '#09d2bd',
	brass = '#d1842b',
	hair = '#211829';
export const palettes = {
	rostam: {
		skin: '#bd6741',
		base: '#864423',
		trim: lapis,
		pants: '#423047',
		gem: '#00abb9',
		build: 1.15
	},
	zahak: {
		skin: '#b96544',
		base: '#273051',
		trim: '#8d0c28',
		pants: '#302439',
		gem: '#93ec21',
		build: 1.02
	},
	gordafarid: {
		skin: '#df8553',
		base: '#a2122c',
		trim: '#722039',
		pants: '#493453',
		gem: ruby,
		build: 0.89
	},
	'ibn-sina': {
		skin: '#cd7646',
		base: '#037676',
		trim: '#3f2c80',
		pants: '#fff0ca',
		gem: emerald,
		build: 0.93
	}
};
export function head(id: FighterId) {
	const b = new Sculpt();
	const { skin, gem } = palettes[id];
	const woman = id === 'gordafarid',
		rostam = id === 'rostam';
	// Jaw and brow planes. Darken at the temples, beneath nose and at hairline.
	b.loft(
		skin,
		[
			[-16, 4, 5, 0, 6, 0.65],
			[-14, 8, 9, 0, 4],
			[-9, 12, 12, 0, 1],
			[-3, 14, 14, 0, 0, 1.12],
			[2, 13.7, 13.6, 0, -0.3, 0.76],
			[6, 14, 14, 0, 0],
			[12, 13, 12, 0, 0, 0.55],
			[16, 9, 9]
		],
		16
	);
	b.loft(
		skin,
		[
			[-6, 1.8, 1.4, 0, 14, 0.61],
			[-4, 2.2, 3.2, 0, woman ? 14 : 15.6],
			[-2, 1.65, 2.6, 0, 15, 1.1],
			[6, 1.7, 1.4, 0, 12]
		],
		8
	);
	for (const s of sides) {
		b.oval(skin, [s * 13.4, -1, 0], 2.4, 4.3, 2.1, -s * 0.3);
		b.oval('#8a3926', [s * 14.6, -1, 0.6], 1.1, 2.7, 1.3);
		if (!rostam) b.oval(gold, [s * 14.3, -6, 1], 1.3, 2.1, 1.2);
		b.oval('#a44c31', [s * 6.1, 0.8, 11.4], 5.5, 3.8, 1.8, s * 0.21);
		b.oval(ink, [s * 6.2, 0.8, 12.1], 4.8, woman ? 2.8 : 2.15, 2.2, s * 0.25);
		b.oval('#fff5e9', [s * 5.9, 0.4, 12.5], 4.6, woman ? 2.53 : 2.03, 2.47, s * 0.25);
		b.oval(ink, [s * 4.1, 0.6, 14.45], 1.4, woman ? 1.95 : 1.57, 0.84, s * 0.09);
		b.oval(ivory, [s * 4.1 - 0.44, 1.2, 15.27], 0.42, 0.44, 0.22, 0, 6);
		b.sweep(
			ink,
			[
				[s * 2, 1.05, 14, 0.2],
				[s * 6, 2.35, 14.4, 0.48],
				[s * 9, 2.9, 12, 0.64],
				[s * 11.8, 4.4, 10, 0.1]
			],
			6
		);
		b.sweep(hair, [
			[s * 0.7, 2.3, 14.4, 0.7],
			[s * 3.5, 3.45, 14.5, woman ? 1.45 : 2.35],
			[s * 8, 6, 12, woman ? 1.7 : 2.7],
			[s * 12.6, 5.9, 8, 0.12]
		]);
	}
	if (woman) {
		b.sweep('#97122a', [
			[-5, -8, 12.25, 0.1],
			[-1.2, -8, 13.4, 1.12],
			[1.2, -8, 13.4, 1.12],
			[5, -8, 12.25, 0.1]
		]);
		b.oval('#fa6848', [0, -9, 13.15], 3.4, 0.78, 0.84);
	} else {
		const reach = rostam ? 27 : 22;
		b.loft(
			hair,
			[
				[-reach, 0.35, 0.3, 0, 11],
				[-reach + 4, rostam ? 11 : 6, 6, 0, 9],
				[-14, 14, 11.7, 0, 4],
				[-9, 14.8, 12.6, 0, 1.5],
				[-6, 13.6, 10.5, 0, 0]
			],
			14
		);
		b.oval('#481626', [0, -10.4, 15], 5, 1.5, 1.4);
		for (const s of sides) {
			b.sweep(ink, [
				[s * 12, -10, 5, 4],
				[s * 13, -6, 6, 3.2],
				[s * 13, 1, 5, 2.6],
				[s * 12, 11, 5, 3.8]
			]);
			b.sweep(
				id === 'ibn-sina' ? '#35242c' : '#241623',
				[
					[s * 1, -7, 15, 2.1],
					[s * 5, -7.7, 14.8, 2.65],
					[s * 9, -9.4, 13, 2.1],
					[s * 13, -9.5, 10, 0.24]
				],
				9,
				0.3
			);
			for (let i = 0; i < 3; i++)
				b.sweep(
					'#2c2235',
					[
						[s * (2 + i * 4), -12, 14 - i, 2.8],
						[s * (2 + i * 4), -16, 14 - i, 3.3],
						[s * (2 + i * 3), -reach + i * 3, 10, 0]
					],
					8,
					0.45
				);
		}
	}
	b.oval(hair, [0, 5, -5], 15.2, 15.7, 12);
	if (rostam) {
		// White leopard pelt wrapped over a lion's brow.
		const fur = '#e1b283';
		b.oval('#ffe2ad', [0, 13, -1], 19.3, 14, 21.4, 0, 24);
		// Inset each spot slightly into the ellipsoid so the rosettes follow the pelt.
		for (let j = 0; j < 4; j++) {
			const count = 16 - j * 3;
			for (let i = 0; i < count; i++) {
				const a = (2 * Math.PI * (i + 0.5 * j)) / count;
				const u = 0.2 + j * 0.32 + 0.07 * Math.sin(i * 7 + j);
				if (j === 0 && Math.abs(Math.sin(a)) < 0.58) continue;
				const z = Math.cos(a) * Math.cos(u);
				b.oval(
					'#452025',
					[17.9 * Math.sin(a) * Math.cos(u), 13 + 12.8 * Math.sin(u), -1 + 20 * z],
					2.38,
					2.13,
					2.37,
					0.2,
					8
				);
			}
		}
		b.oval(ivory, [0, -1, -10], 17.6, 23, 12.4, 0, 12);
		for (const s of sides) {
			b.oval('#5e3020', [s * 13, 23, 1], 6.1, 7, 4, -s * 0.3);
			b.oval(ivory, [s * 13, 23, 3.1], 3.7, 5.5, 3, -s * 0.3);
			b.oval(ink, [s * 7.7, 12, 18.5], 4.6, 2.2, 2.2, s * 0.33);
			b.oval(gold, [s * 7.6, 12, 20.1], 2.1, 1.43, 1.4, s * 0.33);
			b.oval(ink, [s * 7.6, 12, 21.3], 0.52, 1.22, 0.5);
			b.oval(ivory, [s * 3.65, 8.3, 18], 5.6, 3.52, 5.7);
			b.sweep(fur, [
				[s * 2, 13, 21, 1],
				[s * 8, 15, 18, 2],
				[s * 12, 17, 14, 0.15]
			]);
			b.sweep(ivory, [
				[s * 7, 7, 19, 1.45],
				[s * 7, -1.7, 18, 0.16]
			]);
			for (let i = 0; i < 4; i++) {
				b.sweep(
					i % 2 ? ivory : fur,
					[
						[s * 13, 12, 3 - i * 5, 6],
						[s * 15, 2, 6 - i * 5, 7.3],
						[s * (17 + i), -8 - i * 4, 5 - i * 4, 6.2],
						[s * (22 + i), -22 - i * 3, 4 - i * 4, 0]
					],
					8,
					0.2
				);
				b.oval('#40212a', [s * 20.7, 4 - i * 2, 6 - i * 5], 2, 2.3, 2.35);
				b.oval('#40212a', [s * (21.5 + i), -6 - i * 3, 6 - i * 5], 2, 2.8, 2.25);
			}
		}
		b.oval(ink, [0, 10.2, 22], 3.55, 2.55, 2.4);
	} else if (id === 'ibn-sina') {
		b.oval('#ffe1b2', [0, 16, -2], 19, 11.5, 19, 0, 16);
		b.oval('#e5af76', [0, 20, 0], 19, 8, 20, 0.27, 18);
		b.oval(ivory, [0, 18, -1], 20, 8.5, 21.4, 0.32, 18);
		b.oval('#ffdfaf', [0, 14, -1], 21.5, 6.8, 20.5, -0.28, 16);
		b.oval('#ce8b54', [0, 12, -2], 21.7, 4.95, 19.5, 0.28, 18);
		b.oval('#fff2db', [0, 10, -2], 21.7, 4.95, 19.9, 0.28, 18);
		jewel(b, [1, 11, 18], 4.4, gem);
	} else {
		b.loft(woman ? brass : hair, [
			[6, 16.2, 16.2],
			[12, 16, 16],
			[19, 12, 12],
			[23, 1, 1]
		]);
		band(b, 8, 16.8, 16.8, 4);
		jewel(b, [0, 8, 16], 3.7, gem);
		if (woman) {
			for (const s of sides) {
				b.oval(bronze, [s * 14.7, 4, 3], 3, 11, 6, s * 0.25);
				for (let i = 0; i < 4; i++) {
					b.sweep(
						i % 2 ? shine : gold,
						[
							[s * 16, 1 + i * 3, 5, 2.4],
							[s * (19 + i), 7 + i * 3, 1, 3.5],
							[s * (21 + i), 10 + i * 4, -5, 2.7],
							[s * (22 + i), 14 + i * 4, -9, 0.1]
						],
						8,
						0.3
					);
				}
				b.oval(ruby, [s * 17, 4, 4], 2.4, 3, 3.8);
			}
			b.sweep(shine, [
				[0, 8, 17, 2.2],
				[0, 14, 15, 2],
				[0, 21, 10, 2],
				[0, 24, 0, 1.7],
				[0, 20, -9, 1.4]
			]);
		} else {
			band(b, 13, 16.6, 16.6, 7, brass);
			for (let i = 0; i < 10; i++) {
				const a = (i * Math.PI) / 5,
					x = Math.sin(a),
					z = Math.cos(a);
				b.sweep(
					gold,
					[
						[16 * x, 13, 16 * z, 3.85],
						[16 * x, 17, 16 * z, 2.7],
						[20 * x, i % 2 ? 24 : 30, 20 * z, 0.14]
					],
					6,
					0.3
				);
			}
			for (const s of sides)
				for (let i = 0; i < 3; i++)
					b.sweep(
						hair,
						[
							[s * 13, 7, 2 - i * 5, 4],
							[s * 16, 1, 4 - i * 6, 4],
							[s * 15, -10, -1 - i * 8, 4.5],
							[s * 20, -20, -7 - i * 7, 3.6],
							[s * 19, -27, -17 - i * 7, 0.3]
						],
						10,
						0.5
					);
		}
	}
	return b;
}

export function torso(id: FighterId) {
	const b = new Sculpt();
	const { base, gem, skin, trim } = palettes[id];
	const scholar = id === 'ibn-sina',
		king = id === 'zahak',
		hero = id === 'rostam';
	b.loft(skin, [
		[48, 13],
		[58, 11],
		[66, 10],
		[75, 10]
	]);
	b.loft(
		base,
		[
			[-10, 18, 14],
			[-3, 23, 15],
			[7, 19, 13],
			[17, 17, 12.5],
			[30, 22, 15],
			[42, 28, 18, 0, 1],
			[50, 29, 16],
			[56, 24, 13],
			[60, 12, 11]
		],
		16
	);
	if (hero) {
		// Overlapping locks fan out across his shoulders.
		for (let i = -5; i <= 5; i++) {
			const x = i * 5.5;
			b.sweep(
				i % 2 ? '#c58a55' : '#f3c083',
				[
					[x * 0.65, 57, -7, 5.2],
					[x, 50, -14, 7],
					[x * 1.16, 43, -18, 5.3],
					[x * 1.22, 29 + Math.abs(i) * 2, -18, 0]
				],
				9,
				0.36
			);
		}
		for (const s of sides) {
			// Tiger stripes converge at the sternum.
			b.oval('#cf7933', [s * 13, 43, 10], 14, 10, 10, s * 0.12);
			for (let i = 0; i < 3; i++) {
				b.sweep('#351d1e', [
					[s * (11 + i * 7), 52, 12, 1.9],
					[s * (9 + i * 7), 47, 18 - i, 2.5],
					[s * (5 + i * 6), 39, 20, 0.15]
				]);
				b.sweep('#321820', [
					[s * 20, 19 + i * 5, 4, 2.5],
					[s * 13, 18 + i * 6, 11, 2.3],
					[s * 2, 16 + i * 7, 14 + i, 0.15]
				]);
			}
			for (let i = 0; i < 5; i++) {
				b.sweep(
					i % 2 ? '#db995a' : '#f1cf91',
					[
						[s * 13, 58, 7 - i * 5, 7],
						[s * 25, 55, 9 - i * 5, 8],
						[s * 34, 49, 9 - i * 5, 5.8],
						[s * (38 + i), 39, 9 - i * 5, 0.2]
					],
					8,
					0.3
				);
			}
		}
		b.sweep(dark, [
			[-22, 53, 13, 5],
			[-10, 43, 17, 5],
			[2, 33, 15, 5],
			[17, 21, 8, 5]
		]);
		for (let i = 0; i < 6; i++)
			b.oval(gold, [-17 + i * 6, 49 - i * 5, 22 - Math.abs(i - 1) * 2], 0.9);
	} else if (!scholar) {
		// Overlapping hammered scales.
		for (let j = 0; j < 4; j++) {
			const w = 19 + j * 2.1,
				d = 14 + j * 1.5;
			for (let i = -3; i <= 3; i++) {
				const t = i * 0.36;
				b.oval(
					king ? (j % 2 ? '#454865' : '#333856') : j % 2 ? '#c67535' : '#a34623',
					[Math.sin(t) * w, 20 + j * 8 + Math.abs(i) * 0.65, Math.cos(t) * d],
					5.3,
					6.3,
					2.75,
					0,
					8
				);
			}
		}
		b.loft(trim, [
			[46, 29, 19],
			[52, 29, 17],
			[59, 16, 14]
		]);
		band(b, 46, 29.5, 20, 2.8);
	} else {
		b.sweep(trim, [
			[-13, 57, 10, 6],
			[-4, 44, 15, 7],
			[6, 28, 13, 7],
			[14, 12, 7, 6]
		]);
		b.sweep(gold, [
			[11, 59, 10, 1.7],
			[9, 50, 17, 1.8],
			[-1, 36, 20, 1.7],
			[-14, 13, 11, 1.3]
		]);
		for (let i = 0; i < 5; i++)
			b.oval(shine, [-10 + i * 4, 51 - i * 7, 21 - i], 1.8, 2.2, 1.3, 0.5, 6);
	}
	if (!scholar) {
		for (const s of sides) jewel(b, [s * 18, 51, 14], 5.7, hero ? brass : gem);
		b.sweep(gold, [
			[-19, 53, 14, 1.35],
			[0, 48, 19, 1.4],
			[19, 53, 14, 1.35]
		]);
		jewel(b, [0, 47, 19], 6, gem);
	}
	b.loft(dark, [
		[3, 21, 15],
		[14, 20, 15]
	]);
	band(b, 4, 22, 16);
	band(b, 14, 21, 16);
	jewel(b, [0, 9, 16], 7.6, gem);
	for (const s of sides) {
		jewel(b, [s * 13, 9, 12], 3.2, brass);
		if (scholar) {
			b.oval(s === 1 ? '#29ddad' : '#bf4fa1', [s * 16, 1, 12], 3.7, 5, 4);
			b.oval(bronze, [s * 16, 6, 12], 2.5, 1.7, 2.4);
		}
	}
	return b;
}
export function sash(id: FighterId) {
	const b = new Sculpt(),
		{ trim, base } = palettes[id];
	const shade = id === 'ibn-sina' ? base : trim;
	const w = id === 'rostam' ? 8 : 12;
	b.loft(shade, [
		[-33, w + 1, 2, 0, 7],
		[-14, w, 2, 0, 4],
		[0, w - 1, 1.4]
	]);
	for (const s of sides)
		b.sweep(gold, [
			[s * (w - 2), 0, 1, 1],
			[s * (w - 1), -14, 6, 0.9],
			[s * w, -33, 9, 0.9]
		]);
	b.sweep(shine, [
		[-w - 1, -31, 9, 1.1],
		[w + 1, -31, 9, 1.1]
	]);
	for (let i = 0; i < 3; i++) b.oval(gold, [0, -7 - 8 * i, 4 + 1.8 * i], 2.35, 3.4, 1, 0, 4);
	return b;
}

export function upperArm(id: FighterId) {
	const b = new Sculpt(),
		{ skin, base, trim } = palettes[id];
	const scholar = id === 'ibn-sina',
		hero = id === 'rostam';
	b.loft(
		scholar ? base : skin,
		[
			[-39, 4],
			[-35, 7],
			[-27, 8],
			[-20, 10, 11],
			[-12, 10, 10],
			[-5, 9.5],
			[3, 10],
			[7, 6]
		],
		12
	);
	if (hero) {
		b.oval(skin, [0, -13, 3], 10.7, 15.1, 11.4);
		b.oval(skin, [0, -11, -3], 10, 14.6, 10);
	}
	b.oval(scholar ? trim : hero ? skin : base, [0, 0, 0], 12.8, 11.5, 12.6);
	if (!hero) {
		b.loft(base, [
			[-15, 12],
			[-11, 13],
			[-1, 14],
			[6, 12],
			[10, 7.5],
			[11, 1]
		]);
		band(b, -14, 13, 13, 2.2);
		band(b, -9, 14, 14, 1.7, scholar ? trim : bronze);
		if (!scholar) {
			band(b, -5, 14.3, 14.3, 2.4);
			band(b, 2, 14, 14, 1.3, bronze);
			for (let i = 0; i < 10; i++)
				b.oval(gold, [13.6 * Math.sin(i * 0.628), -1, 13.6 * Math.cos(i * 0.628)], 1, 1.5, 1, 0, 6);
		}
	}
	band(b, -20, 10.8, 11.6, 2.8);
	return b;
}
export function forearm(id: FighterId) {
	const b = new Sculpt(),
		{ skin, trim, base } = palettes[id],
		scholar = id === 'ibn-sina';
	b.loft(scholar ? base : skin, [
		[-38, 5],
		[-25, 6],
		[-12, 8.3],
		[-6, 8.7],
		[0, 7.5],
		[5, 4.5]
	]);
	if (scholar) {
		b.loft(trim, [
			[-25, 7],
			[-24, 12],
			[-23, 14],
			[-7, 11.2],
			[3, 10]
		]);
		band(b, -22, 14.5, 14.5, 2);
		band(b, -17, 13.6, 13.6, 2);
	} else {
		b.loft(id === 'rostam' ? brass : dark, [
			[-33, 6],
			[-30, 8],
			[-15, 10],
			[-8, 10]
		]);
		for (const s of sides) {
			b.sweep(gold, [
				[s * 8, -9, 0, 1.1],
				[s * 5, -18, 8, 1.25],
				[0, -26, 8, 0.65]
			]);
			b.sweep(gold, [
				[s * 8, -9, 0, 1.1],
				[s * 5, -18, -8, 1.25],
				[0, -26, -8, 0.65]
			]);
		}
		band(b, -29, 9.3, 9.3, 3);
		band(b, -10, 11.3, 11.3, 3);
		band(b, -14, 10.8, 10.8, 1.4);
	}
	return b;
}
export function fist(id: FighterId) {
	const b = new Sculpt(),
		{ skin } = palettes[id];
	b.oval(skin, [0, -4, 0], 7.3, 8.5, 6.5);
	for (let i = 0; i < 4; i++) {
		b.oval(skin, [i * 3.65 - 5.4, -8.4, 2], 2.35, 5.7, 5.1, 0, 8);
	}
	b.oval(skin, [-3, -4.8, 6], 3, 5.8, 3, -0.93);
	return b;
}
export function thigh(id: FighterId) {
	const b = new Sculpt(),
		{ pants, base } = palettes[id];
	b.loft(
		pants,
		[
			[-53, 5],
			[-49, 9],
			[-42, 10],
			[-39, 11.5],
			[-34, 11],
			[-31, 12.4],
			[-21, 14.6],
			[-9, 15],
			[0, 13],
			[8, 7]
		],
		12
	);
	if (id !== 'rostam') {
		b.loft(base, [
			[-25, 15.2],
			[-8, 15.5],
			[1, 13]
		]);
		band(b, -24, 16, 16, 2.3);
		band(b, -20, 16, 16, 1.1, bronze);
		for (let i = 0; i < 9; i++) {
			const a = (i * 2 * Math.PI) / 9;
			b.oval(gold, [15 * Math.sin(a), -15, 15 * Math.cos(a)], 1.6, 3.2, 1.6, 0.1, 5);
		}
	} else {
		b.loft('#c27532', [
			[-26, 16],
			[-20, 16.2],
			[-4, 17.2],
			[2, 14]
		]);
		for (let i = 0; i < 8; i++) {
			const a = (i * Math.PI) / 4;
			b.sweep(
				'#301b20',
				[
					[16 * Math.sin(a), -7, 16 * Math.cos(a), 2.2],
					[16 * Math.sin(a + 0.15), -15, 16 * Math.cos(a + 0.15), 2.1],
					[16 * Math.sin(a + 0.09), -25, 16 * Math.cos(a + 0.09), 0.1]
				],
				6
			);
		}
	}
	return b;
}
export function shin() {
	const b = new Sculpt();
	b.loft(dark, [
		[-49, 6],
		[-43, 7],
		[-39, 8.2],
		[-36, 7.5],
		[-25, 9],
		[-16, 10.6],
		[-6, 9],
		[-2, 8.2]
	]);
	band(b, -39, 9, 9, 2);
	band(b, -8, 11, 11, 3);
	band(b, -13, 11, 11, 1.6, brass);
	b.sweep(brass, [
		[0, -39, 7.7, 1],
		[0, -15, 10.3, 2.1],
		[0, -8, 9, 2.5]
	]);
	return b;
}
export function foot() {
	const b = new Sculpt();
	b.loft('#251521', [
		[-9, 9, 17, 0, 8],
		[-6, 9.8, 17.7, 0, 8],
		[-3, 9.7, 17.7, 0, 8]
	]);
	b.loft('#572d23', [
		[-5, 9.7, 17.7, 0, 8],
		[-1, 9, 17.7, 0, 8],
		[3, 8.4, 13, 0, 4],
		[8, 7.2, 8]
	]);
	band(b, -5, 10, 18, 1.3, brass, 8);
	band(b, 6, 9, 9.4, 2, brass, 0.6);
	b.oval(brass, [0, -1, 18], 8.1, 3.2, 8.1);
	return b;
}

export function palm(id: FighterId) {
	const b = new Sculpt(),
		{ skin } = palettes[id];
	b.oval(skin, [0, 4, 0], 6.7, 7.8, 3.6);
	for (let i = 0; i < 4; i++) {
		const x = i * 3.1 - 4.65;
		b.sweep(
			skin,
			[
				[x, 6, 0, 1.8],
				[x * 1.21, 12, 0, 1.55],
				[x * 1.4, 18 - Math.abs(i - 1), 1.3, 1.24],
				[x * 1.32, 20 - Math.abs(i - 1), 2, 0.35]
			],
			7
		);
	}
	b.sweep(skin, [
		[-3, 2, 0, 2.6],
		[-8, 7, 1, 2.4],
		[-9.5, 11, 2, 0.65]
	]);
	return b;
}
