import type { FighterId } from '../game/types';

// Rig centimetres. Hand height follows the hip and depth points away from
// the ribs. Let IK choose the elbow rather than authoring joint rotations.
type Palm = [x: number, height: number, depth: number, spread: number];
type Body = [shift: number, height: number, lean: number, turn: number, chin: number];
type Feet = [rearX: number, leadX: number, kneeLift?: number];
type Tableau = {
	body: Body;
	feet: Feet;
	rear: Palm;
	lead: Palm;
	// Omitted limbs stay on the calibrated hammer, string, kick or grapple trajectory.
	finish?: Body;
	right?: Palm;
	left?: Palm;
};

export const finales: Record<FighterId, Tableau> = {
	rostam: {
		body: [-14, 76, 0.16, 0.29, -0.02],
		feet: [-53, 49],
		rear: [-20, 97, 53, 0],
		lead: [87, 26, 28, 0.93],
		left: [-12, 48, 64, 0.56]
	},
	zahak: {
		body: [-9, 84, 0.075, 0.52, 0.12],
		feet: [-44, 44],
		rear: [-89, 33, 49, 0.82],
		lead: [34, 60, 19, 0.58],
		finish: [15, 81, 0.39, 1.28, 0.21],
		right: [95, 53, 20, 0.84],
		left: [70, 22, 34, 0.76]
	},
	gordafarid: {
		body: [-12, 99, -0.03, 0.26, 0.12],
		feet: [-19, 30, 63],
		rear: [-108, 74, 32, 0.84],
		lead: [91, 69, 25, 0.91],
		right: [-49, 16, 47, 0.68],
		left: [36, 98, 27, 0.57]
	},
	'ibn-sina': {
		body: [-4, 93, -0.04, 1.35, -0.03],
		feet: [-33, 39],
		rear: [62, 28, 19, 1],
		lead: [59, 97, 9, 0.88],
		finish: [16, 87, 0.2, 1.24, 0.04],
		right: [110, 50, 15, 1],
		left: [95, 69, 15, 0.86]
	},
	kaveh: {
		body: [-14, 81, -0.02, 0.36, -0.03],
		feet: [-48, 41],
		rear: [-36, 82, 46, 0],
		lead: [90, 50, 29, 0.9]
	},
	anahita: {
		body: [-9, 92, -0.12, 0.33, 0.2],
		feet: [-27, 43],
		rear: [-11, 117, 33, 0.96],
		lead: [94, 36, 22, 0.97],
		finish: [8, 90, 0.11, 0.87, 0.09],
		right: [43, 72, 33, 0.89],
		left: [80, 53, 24, 1]
	},
	'div-e-sepid': {
		body: [-5, 77, 0.23, 0.57, 0.28],
		feet: [-53, 58],
		rear: [-19, 124, 48, 0.74],
		lead: [72, 104, 37, 0.78],
		finish: [14, 73, 0.6, 1.13, 0.02],
		right: [118, 7, 29, 0.62],
		left: [104, 23, 34, 0.66]
	},
	sudabeh: {
		body: [-9, 95, -0.13, 0.62, 0.22],
		feet: [-24, 45],
		rear: [-8, 52, 41, 0.68],
		lead: [96, 51, 24, 1],
		finish: [8, 87, 0.23, 1.05, 0.04],
		right: [86, 61, 16, 1],
		left: [65, 40, 21, 0.95]
	},
	jamshid: {
		body: [-5, 99, -0.085, 1.44, 0.39],
		feet: [-27, 30],
		rear: [83, 95, 13, 0],
		lead: [18, 14, 34, 0.24],
		finish: [12, 91, 0.09, 0.7, 0.05],
		right: [35, 55, 39, 0],
		left: [108, 67, 16, 1]
	},
	akvan: {
		body: [-6, 58, 0.72, 0.33, 0.16],
		feet: [-63, 60],
		rear: [0, -48, 57, 0.86],
		lead: [89, -51, 41, 0.9]
	},
	barbad: {
		body: [-10, 86, -0.08, 0.56, 0.19],
		feet: [-38, 45],
		rear: [12, 32, 46, 0.39],
		lead: [59, 54, 20, 0.26],
		finish: [2, 89, 0.03, 0.91, -0.13]
	},
	'fatemeh-khanum': {
		body: [-5, 94, -0.12, 0.89, 0.25],
		feet: [-34, 38],
		rear: [40, 61, 32, 0],
		lead: [61, 95, 52, 1],
		right: [36, 41, 45, 0],
		left: [97, 33, 39, 0.21]
	},
	ezhdeha: {
		body: [-14, 89, -0.33, 0.33, 0.68],
		feet: [-49, 39],
		rear: [-101, 1, 59, 0.76],
		lead: [59, 21, 42, 0.84],
		finish: [8, 73, 0.56, 0.66, -0.24],
		right: [-7, 8, 70, 0.85],
		left: [79, -2, 43, 0.92]
	},
	rudabeh: {
		body: [-9, 87, -0.01, 0.28, 0.11],
		feet: [-43, 46],
		rear: [-63, 90, 41, 0.15],
		lead: [94, 39, 31, 0.83]
	},
	simurgh: {
		body: [0, 97, -0.17, 0.24, 0.38],
		feet: [-28, 31],
		rear: [-72, 100, 38, 0.88],
		lead: [78, 88, 45, 0.82],
		finish: [4, 83, 0.25, 0.47, 0.03],
		right: [-57, 13, 58, 1],
		left: [91, 31, 48, 1]
	},
	manticore: {
		body: [-6, 61, 0.72, 0.52, 0.03],
		feet: [-61, 55],
		rear: [42, -49, 58, 0.73],
		lead: [114, 47, 31, 0.95],
		finish: [9, 88, -0.11, 0.74, 0.41],
		right: [2, 106, 46, 0.86],
		left: [71, 103, 27, 0.88]
	}
};
