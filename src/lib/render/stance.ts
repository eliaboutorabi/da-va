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
			[24, 21, 49],
			[70, 40, 39]
		],
		ready: [
			[30, 45, 49],
			[76, 59, 39]
		],
		block: [
			[48, 45, 47],
			[74, 66, 43]
		],
		gesture: [
			[-5, 8, 2],
			[11, 7, -6]
		],
		tempo: 2.61,
		feet: [28, 10, 4.2]
	},
	// Let the snakes threaten first. The king extends a single commanding hand.
	zahak: {
		hips: 103,
		stride: 37,
		lean: -0.014,
		twist: 0.63,
		load: [99, 0.3, 0.74],
		rest: [
			[-3, -11, 42],
			[60, 23, 24]
		],
		ready: [
			[20, 32, 32],
			[73, 56, 15]
		],
		block: [
			[44, 53, 31],
			[74, 66, 16]
		],
		gesture: [
			[8, 6, 1],
			[5, 18, 7]
		],
		tempo: 1.86,
		feet: [25, 6, 1.4]
	},
	// Long, bladed spear stance. Probe off the lead foot while guarding the ribs.
	gordafarid: {
		hips: 98,
		stride: 45,
		lean: 0.114,
		twist: 0.54,
		load: [98, 0.2, 0.81],
		rest: [
			[14, 26, 30],
			[70, 46, 20]
		],
		ready: [
			[38, 44, 33],
			[73, 63, 19]
		],
		block: [
			[45, 61, 28],
			[76, 59, 19]
		],
		gesture: [
			[-4, 5, 3],
			[9, -6, 1]
		],
		tempo: 3.36,
		feet: [27, 11, 5.4]
	},
	// Check the pulse at the chest, then reach with the empty palm.
	'ibn-sina': {
		hips: 103,
		stride: 32,
		lean: 0.018,
		twist: 0.89,
		load: [101, 0.12, 0.69],
		rest: [
			[25, 46, 31],
			[48, 4, 35]
		],
		ready: [
			[26, 57, 34],
			[61, 31, 31]
		],
		block: [
			[41, 49, 34],
			[65, 70, 27]
		],
		gesture: [
			[-4, 6, 6],
			[13, 15, -7]
		],
		tempo: 2.08,
		feet: [24, 8, 2]
	},
	// Carry the hammer clear of the face. A short downswing precedes a step.
	kaveh: {
		hips: 98,
		stride: 45,
		lean: 0.128,
		twist: 0.64,
		load: [95, 0.24, 0.86],
		rest: [
			[-13, 12, 43],
			[57, 28, 29]
		],
		ready: [
			[-1, 29, 44],
			[64, 54, 22]
		],
		block: [
			[4, 42, 49],
			[59, 69, 22]
		],
		gesture: [
			[4, 9, -3],
			[-8, 6, -4]
		],
		tempo: 2.44,
		feet: [28, 11, 3.1]
	},
	// The hands follow opposite arcs like the rise and fall of the tide.
	anahita: {
		hips: 104,
		stride: 34,
		lean: -0.025,
		twist: 0.89,
		load: [102, 0.04, 0.95],
		rest: [
			[-8, -5, 42],
			[60, 36, 22]
		],
		ready: [
			[13, 29, 37],
			[71, 54, 23]
		],
		block: [
			[22, 47, 31],
			[64, 76, 26]
		],
		gesture: [
			[12, 18, -7],
			[4, -13, 12]
		],
		tempo: 2.22,
		feet: [26, 5, 2.6]
	},
	// A low lumbering base carries the horns, heavy knuckles and mane.
	'div-e-sepid': {
		hips: 97,
		stride: 51,
		lean: 0.298,
		twist: 0.95,
		load: [92, 0.39, 0.65],
		rest: [
			[-14, -7, 61],
			[75, 23, 43]
		],
		ready: [
			[19, 31, 61],
			[84, 43, 46]
		],
		block: [
			[60, 53, 57],
			[87, 67, 46]
		],
		gesture: [
			[8, 9, -4],
			[-7, 13, 8]
		],
		tempo: 2.01,
		feet: [28, 9, 4.8]
	},
	// Beckon with a high leading hand, then turn coyly away.
	sudabeh: {
		hips: 104,
		stride: 29,
		lean: -0.056,
		twist: 0.58,
		load: [103, -0.04, 0.7],
		rest: [
			[-5, -7, 39],
			[46, 53, 18]
		],
		ready: [
			[20, 27, 34],
			[57, 69, 15]
		],
		block: [
			[40, 49, 23],
			[57, 76, 17]
		],
		gesture: [
			[-6, 9, 6],
			[7, 11, -5]
		],
		tempo: 1.93,
		feet: [23, 8, 1.5]
	},
	// Shield the royal cup with the body and direct the lead hand outwards.
	jamshid: {
		hips: 104,
		stride: 35,
		lean: -0.023,
		twist: 0.85,
		load: [103, 0.06, 0.74],
		rest: [
			[15, 32, 34],
			[56, 8, 29]
		],
		ready: [
			[7, 40, 41],
			[73, 46, 20]
		],
		block: [
			[-3, 36, 40],
			[70, 68, 19]
		],
		gesture: [
			[-2, 4, -2],
			[9, 11, -5]
		],
		tempo: 1.74,
		feet: [26, 7, 1.8]
	},
	// Akvan fakes a high rake with the short arm, keeping the long one low.
	akvan: {
		hips: 95,
		stride: 49,
		lean: 0.232,
		twist: 0.81,
		load: [96, 0.33, 0.71],
		rest: [
			[11, 32, 48],
			[84, 14, 35]
		],
		ready: [
			[22, 56, 43],
			[76, 41, 34]
		],
		block: [
			[56, 54, 41],
			[76, 70, 35]
		],
		gesture: [
			[6, 14, 6],
			[-14, -6, 5]
		],
		tempo: 3.15,
		feet: [27, 13, 5.8]
	},
	// Count time against the chest. The leading arm marks a second beat.
	barbad: {
		hips: 103,
		stride: 36,
		lean: 0.029,
		twist: 0.93,
		load: [101, 0.09, 0.87],
		rest: [
			[22, 26, 28],
			[51, 49, 19]
		],
		ready: [
			[26, 44, 26],
			[65, 58, 18]
		],
		block: [
			[35, 64, 26],
			[56, 76, 16]
		],
		gesture: [
			[6, -9, -2],
			[11, 6, 4]
		],
		tempo: 2.92,
		feet: [26, 14, 3.6]
	},
	// Lean back from the teacup. Keep the rear elbow out of the brocade.
	'fatemeh-khanum': {
		hips: 100,
		stride: 31,
		lean: -0.04,
		twist: 0.95,
		load: [99, 0.02, 0.72],
		rest: [
			[30, 39, 48],
			[33, 6, 52]
		],
		ready: [
			[21, 45, 48],
			[55, 43, 41]
		],
		block: [
			[8, 40, 52],
			[62, 71, 30]
		],
		gesture: [
			[-4, 6, 3],
			[11, 6, 6]
		],
		tempo: 2.39,
		feet: [26, 9, 3.9]
	},
	// Coil before extending the talons. The tail balances the lifted shoulder.
	ezhdeha: {
		hips: 96,
		stride: 49,
		lean: 0.23,
		twist: 0.79,
		load: [95, 0.28, 0.69],
		rest: [
			[-11, 5, 55],
			[57, 39, 34]
		],
		ready: [
			[7, 34, 52],
			[74, 50, 36]
		],
		block: [
			[44, 63, 48],
			[77, 73, 39]
		],
		gesture: [
			[-4, 16, 8],
			[12, 7, -7]
		],
		tempo: 2.46,
		feet: [27, 9, 4.4]
	},
	// Draw one hand back alongside the braid and turn through the waist.
	rudabeh: {
		hips: 101,
		stride: 39,
		lean: 0.026,
		twist: 0.56,
		load: [100, 0.14, 0.89],
		rest: [
			[-8, -5, 42],
			[58, 20, 21]
		],
		ready: [
			[16, 34, 42],
			[71, 55, 22]
		],
		block: [
			[32, 68, 30],
			[61, 54, 17]
		],
		gesture: [
			[6, 14, 7],
			[2, 10, -6]
		],
		tempo: 2.59,
		feet: [28, 10, 4.2]
	},
	// Lift the elbows in a wingbeat, gathering the hands on approach.
	simurgh: {
		hips: 104,
		stride: 35,
		lean: 0.042,
		twist: 1.08,
		load: [102, 0.08, 0.66],
		rest: [
			[-16, 13, 60],
			[49, 25, 57]
		],
		ready: [
			[20, 35, 52],
			[61, 53, 44]
		],
		block: [
			[32, 59, 40],
			[65, 75, 33]
		],
		gesture: [
			[-3, 11, 8],
			[6, 11, 7]
		],
		tempo: 1.94,
		feet: [26, 6, 2.3]
	},
	// Track prey close to the floor, alternating which paw bears the weight.
	manticore: {
		hips: 89,
		stride: 51,
		lean: 0.41,
		twist: 0.97,
		load: [92, 0.39, 0.72],
		rest: [
			[17, 1, 56],
			[84, 16, 39]
		],
		ready: [
			[32, 30, 48],
			[88, 48, 37]
		],
		block: [
			[59, 48, 46],
			[84, 71, 32]
		],
		gesture: [
			[-11, 10, -3],
			[-9, 8, -7]
		],
		tempo: 3.47,
		feet: [28, 7, 6.4]
	}
};
