import type { FighterId } from '../game/types';

// Anatomical right (near the camera) followed by left. Targets in local
// centimetres relative to the belt. Depth is measured outwards on either side.
export type Wrist = readonly [reach: number, height: number, depth: number];
type Arms = readonly [rear: Wrist, lead: Wrist];
type Stance = {
	hips: number;
	stride: number;
	lean: number;
	twist: number;
	load: readonly [hips: number, lean: number, twist: number];
	rest: Arms;
	ready: Arms;
	block: Arms;
	// Travel of each hand during one signature gesture, in the same axes.
	gesture: Arms;
	tempo: number;
	feet: readonly [halfStep: number, lift: number, rock: number];
};

export const stances: Record<FighterId, Stance> = {
	// A broad wrestler's base. Reach for a collar, brace with the other hand.
	rostam: {
		hips: 99,
		stride: 43,
		lean: 0.155,
		twist: 0.84,
		load: [93, 0.27, 0.51],
		rest: [
			[18, 13, 43],
			[53, 22, 35]
		],
		ready: [
			[30, 45, 49],
			[62, 49, 35]
		],
		block: [
			[48, 45, 47],
			[74, 66, 43]
		],
		gesture: [
			[-3, 5, 1],
			[7, 4, -4]
		],
		tempo: 2.61,
		feet: [24, 7, 3.35]
	},
	// Let the snakes threaten first. The king extends a single commanding hand.
	zahak: {
		hips: 103,
		stride: 37,
		lean: -0.014,
		twist: 0.63,
		load: [99, 0.3, 0.74],
		rest: [
			[-6, -13, 40],
			[43, 16, 27]
		],
		ready: [
			[20, 32, 32],
			[59, 49, 18]
		],
		block: [
			[44, 53, 31],
			[74, 66, 16]
		],
		gesture: [
			[5, 4, 1],
			[3, 12, 4]
		],
		tempo: 1.86,
		feet: [23, 5, 1.35]
	},
	// Long, bladed spear stance. Probe off the lead foot while guarding the ribs.
	gordafarid: {
		hips: 98,
		stride: 45,
		lean: 0.114,
		twist: 0.54,
		load: [98, 0.2, 0.81],
		rest: [
			[8, 11, 33],
			[47, 21, 24]
		],
		ready: [
			[38, 44, 33],
			[58, 59, 22]
		],
		block: [
			[45, 61, 28],
			[76, 59, 19]
		],
		gesture: [
			[-3, 3, 2],
			[6, -4, 1]
		],
		tempo: 3.36,
		feet: [24, 8, 3.75]
	},
	// Check the pulse at the chest, then reach with the empty palm.
	'ibn-sina': {
		hips: 103,
		stride: 32,
		lean: 0.018,
		twist: 0.89,
		load: [101, 0.12, 0.69],
		rest: [
			[24, 35, 30],
			[34, -2, 34]
		],
		ready: [
			[26, 57, 34],
			[51, 24, 34]
		],
		block: [
			[41, 49, 34],
			[65, 70, 27]
		],
		gesture: [
			[-3, 4, 4],
			[8, 10, -4]
		],
		tempo: 2.08,
		feet: [24, 6, 1.9]
	},
	// Carry the hammer clear of the face. A short downswing precedes a step.
	kaveh: {
		hips: 98,
		stride: 45,
		lean: 0.128,
		twist: 0.64,
		load: [95, 0.24, 0.86],
		rest: [
			[-17, 7, 44],
			[46, 17, 28]
		],
		ready: [
			[-1, 29, 44],
			[53, 53, 26]
		],
		block: [
			[4, 42, 49],
			[59, 69, 22]
		],
		gesture: [
			[3, 6, -2],
			[-5, 4, -3]
		],
		tempo: 2.44,
		feet: [24, 7, 2.7]
	},
	// The hands follow opposite arcs like the rise and fall of the tide.
	anahita: {
		hips: 104,
		stride: 34,
		lean: -0.025,
		twist: 0.89,
		load: [102, 0.04, 0.95],
		rest: [
			[-9, -10, 40],
			[40, 17, 24]
		],
		ready: [
			[13, 29, 37],
			[59, 47, 24]
		],
		block: [
			[22, 47, 31],
			[64, 76, 26]
		],
		gesture: [
			[8, 12, -4],
			[3, -8, 8]
		],
		tempo: 2.22,
		feet: [26, 5, 2.35]
	},
	// A low lumbering base carries the horns, heavy knuckles and mane.
	'div-e-sepid': {
		hips: 97,
		stride: 51,
		lean: 0.298,
		twist: 0.95,
		load: [92, 0.39, 0.65],
		rest: [
			[-16, -10, 63],
			[62, 15, 45]
		],
		ready: [
			[19, 31, 61],
			[73, 39, 45]
		],
		block: [
			[60, 53, 57],
			[87, 67, 46]
		],
		gesture: [
			[5, 6, -3],
			[-4, 8, 5]
		],
		tempo: 2.01,
		feet: [23, 7, 3.6]
	},
	// Beckon with a high leading hand, then turn coyly away.
	sudabeh: {
		hips: 104,
		stride: 29,
		lean: -0.056,
		twist: 0.58,
		load: [103, -0.04, 0.7],
		rest: [
			[4, -7, 35],
			[30, 29, 24]
		],
		ready: [
			[20, 27, 34],
			[50, 57, 21]
		],
		block: [
			[40, 49, 23],
			[57, 76, 17]
		],
		gesture: [
			[-4, 6, 4],
			[4, 7, -3]
		],
		tempo: 1.93,
		feet: [24, 6, 1.5]
	},
	// Shield the royal cup with the body and direct the lead hand outwards.
	jamshid: {
		hips: 104,
		stride: 35,
		lean: -0.023,
		twist: 0.85,
		load: [103, 0.06, 0.74],
		rest: [
			[15, 29, 39],
			[39, 2, 31]
		],
		ready: [
			[7, 40, 41],
			[61, 41, 24]
		],
		block: [
			[-3, 36, 40],
			[70, 68, 19]
		],
		gesture: [
			[-1, 3, -1],
			[6, 7, -3]
		],
		tempo: 1.74,
		feet: [23, 5, 1.65]
	},
	// Akvan fakes a high rake with the short arm, keeping the long one low.
	akvan: {
		hips: 95,
		stride: 49,
		lean: 0.232,
		twist: 0.81,
		load: [96, 0.33, 0.71],
		rest: [
			[10, 21, 50],
			[64, 8, 37]
		],
		ready: [
			[22, 56, 43],
			[66, 32, 35]
		],
		block: [
			[56, 54, 41],
			[76, 70, 35]
		],
		gesture: [
			[4, 9, 4],
			[-9, -4, 3]
		],
		tempo: 3.15,
		feet: [23, 8, 4.2]
	},
	// Count time against the chest. The leading arm marks a second beat.
	barbad: {
		hips: 103,
		stride: 36,
		lean: 0.029,
		twist: 0.93,
		load: [101, 0.09, 0.87],
		rest: [
			[20, 16, 29],
			[36, 26, 27]
		],
		ready: [
			[26, 44, 26],
			[52, 53, 24]
		],
		block: [
			[35, 64, 26],
			[56, 76, 16]
		],
		gesture: [
			[4, -6, -1],
			[7, 4, 3]
		],
		tempo: 2.92,
		feet: [24, 7, 2.7]
	},
	// Lean back from the teacup. Keep the rear elbow out of the brocade.
	'fatemeh-khanum': {
		hips: 100,
		stride: 31,
		lean: -0.04,
		twist: 0.95,
		load: [99, 0.02, 0.72],
		rest: [
			[30, 36, 49],
			[29, 4, 53]
		],
		ready: [
			[21, 45, 48],
			[53, 38, 42]
		],
		block: [
			[8, 40, 52],
			[62, 71, 30]
		],
		gesture: [
			[-3, 4, 2],
			[7, 4, 4]
		],
		tempo: 2.39,
		feet: [24, 6, 2.6]
	},
	// Coil before extending the talons. The tail balances the lifted shoulder.
	ezhdeha: {
		hips: 96,
		stride: 49,
		lean: 0.23,
		twist: 0.79,
		load: [95, 0.28, 0.69],
		rest: [
			[-13, -6, 56],
			[49, 19, 37]
		],
		ready: [
			[7, 34, 52],
			[64, 42, 37]
		],
		block: [
			[44, 63, 48],
			[77, 73, 39]
		],
		gesture: [
			[-3, 10, 5],
			[8, 4, -4]
		],
		tempo: 2.46,
		feet: [24, 6, 3.9]
	},
	// Draw one hand back alongside the braid and turn through the waist.
	rudabeh: {
		hips: 101,
		stride: 39,
		lean: 0.026,
		twist: 0.56,
		load: [100, 0.14, 0.89],
		rest: [
			[-5, -9, 37],
			[39, 17, 24]
		],
		ready: [
			[16, 34, 42],
			[58, 46, 25]
		],
		block: [
			[32, 68, 30],
			[61, 54, 17]
		],
		gesture: [
			[4, 9, 4],
			[1, 6, -4]
		],
		tempo: 2.59,
		feet: [25, 7, 3.25]
	},
	// Lift the elbows in a wingbeat, gathering the hands on approach.
	simurgh: {
		hips: 104,
		stride: 35,
		lean: 0.042,
		twist: 1.08,
		load: [102, 0.08, 0.66],
		rest: [
			[-17, 4, 56],
			[39, 15, 53]
		],
		ready: [
			[20, 35, 52],
			[53, 44, 44]
		],
		block: [
			[32, 59, 40],
			[65, 75, 33]
		],
		gesture: [
			[-2, 7, 5],
			[4, 7, 4]
		],
		tempo: 1.94,
		feet: [26, 5, 2.15]
	},
	// Track prey close to the floor, alternating which paw bears the weight.
	manticore: {
		hips: 89,
		stride: 51,
		lean: 0.41,
		twist: 0.97,
		load: [92, 0.39, 0.72],
		rest: [
			[13, -4, 59],
			[69, 11, 45]
		],
		ready: [
			[32, 30, 48],
			[78, 38, 40]
		],
		block: [
			[59, 48, 46],
			[84, 71, 32]
		],
		gesture: [
			[-7, 6, -2],
			[-6, 5, -4]
		],
		tempo: 3.47,
		feet: [25, 6, 4.6]
	}
};
