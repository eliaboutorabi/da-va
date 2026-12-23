import type { FighterId } from '../game/types';
import { stature } from './stature';

// The menu occupies one side in landscape and the lower half in portrait.
// Frame the gesture as well as the face, including Kaveh's raised hammer.
export function victoryLens(id: FighterId, aspect: number) {
	const stacked = aspect <= 1;
	const size = stature(id);
	return {
		center: size * (id === 'kaveh' ? 1.52 : 1.34),
		field: Math.max((stacked ? 4.18 : 2.34) * size, (stacked ? 1.38 : 2.2) / aspect),
		yaw: 0.74,
		elevation: -0.23
	};
}

// Wrist targets relative to the hip line in centimetres. Each gesture has
// an anticipation and a held pose, linked by the same two-bone IK as combat.
type Gesture = readonly [x: number, y: number, depth: number, open: number];
type Salute = {
	rear: Gesture;
	lead: Gesture;
	lift?: Gesture;
	reach?: Gesture;
	lean: number;
	pitch: number;
	turn: number;
};

export const salutations: Record<FighterId, Salute> = {
	rostam: {
		rear: [-6, 18, 33, 0],
		lead: [44, 106, -22, 0],
		reach: [34, 47, -5, 0],
		lean: -0.095,
		pitch: -0.075,
		turn: 0.37
	},
	zahak: {
		rear: [13, 66, 71, 0.9],
		lead: [57, 71, -38, 0.88],
		lift: [30, 23, 29, 0.22],
		reach: [43, 37, -11, 0.2],
		lean: -0.07,
		pitch: -0.083,
		turn: 0.58
	},
	gordafarid: {
		rear: [30, 58, 12, 0],
		lead: [30, 12, -30, 0.43],
		lift: [17, 12, 35, 0.42],
		lean: 0.035,
		pitch: 0.075,
		turn: 0.58
	},
	'ibn-sina': {
		rear: [27, 37, 23, 0.79],
		lead: [56, 61, -18, 0.88],
		reach: [33, 31, -14, 0.55],
		lean: 0.035,
		pitch: 0.09,
		turn: 0.72
	},
	kaveh: {
		rear: [-7, 96, 52, 0],
		lead: [40, 12, -22, 0],
		lift: [11, 23, 42, 0],
		lean: -0.105,
		pitch: -0.065,
		turn: 0.37
	},
	anahita: {
		rear: [16, 24, 69, 0.88],
		lead: [61, 82, -24, 0.9],
		reach: [58, 15, -22, 0.45],
		lean: -0.07,
		pitch: -0.048,
		turn: 0.67
	},
	'div-e-sepid': {
		rear: [34, 94, 69, 0.76],
		lead: [66, 68, -47, 0.73],
		lift: [42, 41, 22, 0.14],
		reach: [48, 45, -18, 0.16],
		lean: -0.03,
		pitch: -0.215,
		turn: 0.3
	},
	sudabeh: {
		rear: [18, 47, 28, 0.67],
		lead: [68, 44, -18, 0.91],
		lift: [15, 12, 34, 0.58],
		reach: [32, 62, -12, 0.42],
		lean: -0.04,
		pitch: 0.108,
		turn: 0.59
	},
	jamshid: {
		rear: [9, 70, 55, 0],
		lead: [19, 18, -31, 0.38],
		lift: [21, 31, 39, 0],
		lean: -0.05,
		pitch: -0.037,
		turn: 0.51
	},
	barbad: {
		rear: [26, 31, 38, 0.16],
		lead: [64, 48, -9, 0.65],
		lean: 0.06,
		pitch: 0.14,
		turn: 0.45
	},
	'fatemeh-khanum': {
		rear: [15, 53, 58, 0],
		lead: [22, 19, -30, 0.43],
		lift: [37, 30, 47, 0],
		reach: [65, 58, -32, 0.74],
		lean: -0.055,
		pitch: -0.045,
		turn: 0.57
	},
	rudabeh: {
		rear: [8, 15, 33, 0.4],
		lead: [29, 52, -13, 0.71],
		reach: [69, 46, -17, 0.85],
		lean: 0.017,
		pitch: 0.03,
		turn: 0.54
	},
	akvan: {
		rear: [8, 109, 40, 0.02],
		lead: [73, 27, -34, 0.88],
		lift: [28, 23, 46, 0.63],
		lean: 0.19,
		pitch: 0.014,
		turn: 0.38
	},
	simurgh: {
		rear: [-57, 84, 61, 0.96],
		lead: [74, 90, -38, 0.88],
		lift: [-19, 15, 44, 0.17],
		reach: [53, 16, -28, 0.18],
		lean: -0.04,
		pitch: -0.12,
		turn: 0.5
	},
	ezhdeha: {
		rear: [22, 19, 58, 0.72],
		lead: [81, 49, -16, 0.91],
		reach: [35, 75, -28, 0.3],
		lean: 0.159,
		pitch: 0.065,
		turn: 0.63
	},
	manticore: {
		rear: [22, 52, 44, 0.82],
		lead: [74, 78, -21, 0.78],
		lift: [4, 14, 42, 0],
		reach: [44, 17, -37, 0.12],
		lean: 0.04,
		pitch: -0.11,
		turn: 0.39
	}
};
