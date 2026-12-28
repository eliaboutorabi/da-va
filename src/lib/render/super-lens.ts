import type { FighterId } from '../game/types';

// Portrait choreography for the half-second before the hit. Angles stay
// on the audience side of the stage. Heights are in upright rig metres.
type Lens = {
	from: number;
	to: number;
	elevation: number;
	rise: number;
	center: number;
	field: number;
	lead: number;
};
export const lenses: Record<FighterId, Lens> = {
	rostam: {
		from: 0.49,
		to: 0.91,
		elevation: -0.31,
		rise: 0.12,
		center: 1.5,
		field: 1.42,
		lead: 0.1
	},
	zahak: {
		from: 0.94,
		to: 0.55,
		elevation: 0.04,
		rise: -0.12,
		center: 1.59,
		field: 1.51,
		lead: 0.1
	},
	gordafarid: {
		from: 0.24,
		to: 0.59,
		elevation: -0.14,
		rise: 0.23,
		center: 1.37,
		field: 1.61,
		lead: 0.22
	},
	'ibn-sina': {
		from: 0.91,
		to: 0.62,
		elevation: 0.09,
		rise: 0.12,
		center: 1.52,
		field: 1.29,
		lead: 0.25
	},
	kaveh: {
		from: 0.73,
		to: 0.34,
		elevation: -0.33,
		rise: 0.18,
		center: 1.43,
		field: 1.66,
		lead: 0.08
	},
	anahita: {
		from: 0.38,
		to: 0.78,
		elevation: -0.19,
		rise: 0.21,
		center: 1.56,
		field: 1.65,
		lead: 0.16
	},
	'div-e-sepid': {
		from: 0.96,
		to: 0.53,
		elevation: -0.46,
		rise: 0.22,
		center: 1.62,
		field: 1.78,
		lead: 0.08
	},
	sudabeh: {
		from: 0.57,
		to: 1.02,
		elevation: 0.11,
		rise: -0.09,
		center: 1.53,
		field: 1.21,
		lead: 0.19
	},
	jamshid: {
		from: 0.55,
		to: 0.24,
		elevation: -0.37,
		rise: 0.2,
		center: 1.64,
		field: 1.69,
		lead: 0.15
	},
	akvan: {
		from: 0.37,
		to: 0.83,
		elevation: -0.21,
		rise: -0.38,
		center: 0.88,
		field: 1.66,
		lead: 0.27
	},
	barbad: {
		from: 0.24,
		to: 0.68,
		elevation: 0.12,
		rise: -0.11,
		center: 1.46,
		field: 1.31,
		lead: 0.14
	},
	'fatemeh-khanum': {
		from: 0.77,
		to: 0.41,
		elevation: -0.18,
		rise: 0.08,
		center: 1.49,
		field: 1.59,
		lead: 0.23
	},
	ezhdeha: {
		from: 0.84,
		to: 0.33,
		elevation: -0.28,
		rise: 0.16,
		center: 1.44,
		field: 1.68,
		lead: 0.06
	},
	rudabeh: {
		from: 0.42,
		to: 0.92,
		elevation: -0.05,
		rise: 0.1,
		center: 1.51,
		field: 1.44,
		lead: 0.14
	},
	simurgh: {
		from: 0.51,
		to: 0.98,
		elevation: -0.26,
		rise: 0.27,
		center: 1.48,
		field: 1.9,
		lead: 0.02
	},
	manticore: {
		from: 0.78,
		to: 0.31,
		elevation: -0.16,
		rise: -0.23,
		center: 0.97,
		field: 1.62,
		lead: 0.05
	}
};
