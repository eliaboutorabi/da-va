import type { Action, FighterId } from './types';

export type Basic = 'punch' | 'cross' | 'uppercut' | 'kick' | 'roundhouse';
export type Signature = 'special' | 'forward' | 'down' | 'super';
export type Attack = Basic | Signature | 'throw';

export const MIRAGE_REACH = 2.32;

export function isSignature(action: Action): action is Signature {
	return action === 'special' || action === 'forward' || action === 'down' || action === 'super';
}

export type Move = {
	startup: number;
	active: number;
	recovery: number;
	damage: number;
	reach: number;
	height?: 'mid' | 'high' | 'low' | 'overhead';
	advance?: number;
	lift?: number;
	counter?: boolean;
	trap?: number;
	grab?: boolean;
	armor?: boolean;
	launch?: number;
	antiAir?: boolean;
	// Evade direct strikes during [start, end) ticks. Lows and supers still connect.
	evade?: readonly [number, number];
	// Retreat this distance first, then apply advance over remaining startup.
	retreat?: readonly [distance: number, ticks: number];
	// Subsequent impacts are measured relative to initial contact. Each pulse
	// tests distance and defense independently. Damage is the total before scaling.
	pulses?: number;
	interval?: number;
};

// Durations in 60 Hz ticks. Distances include the opponent's hurt radius.
export const basics: Record<Basic | 'throw', Move> = {
	punch: { startup: 6, active: 3, recovery: 8, damage: 4, reach: 1.3, advance: 0.08 },
	cross: { startup: 8, active: 4, recovery: 11, damage: 5, reach: 1.4, advance: 0.3 },
	kick: { startup: 10, active: 4, recovery: 13, damage: 6, reach: 1.46, advance: 0.16 },
	uppercut: {
		startup: 12,
		active: 4,
		recovery: 18,
		damage: 7,
		reach: 1.42,
		advance: 0.24,
		launch: 0.098
	},
	roundhouse: {
		startup: 15,
		active: 5,
		recovery: 20,
		damage: 9,
		reach: 1.63,
		advance: 0.47,
		height: 'overhead',
		launch: 0.056
	},
	throw: { startup: 8, active: 3, recovery: 18, damage: 12, reach: 1.37, grab: true }
};
export const jumpPunch: Move = { ...basics.punch, height: 'overhead', damage: 5 };
export const jumpKick: Move = { ...basics.kick, height: 'overhead', damage: 7 };
export const sweep: Move = { ...basics.kick, height: 'low', launch: 0.053 };
export const runningCross: Move = { ...basics.cross, damage: 7, advance: 0.5 };
export const runningKick: Move = { ...basics.roundhouse, damage: 11, advance: 0.7, launch: 0.079 };
export const counter: Move = {
	startup: 0,
	active: 15,
	recovery: 16,
	damage: 9,
	reach: 1.7,
	counter: true
};
export const riposte: Move = {
	startup: 8,
	active: 5,
	recovery: 13,
	damage: 9,
	reach: 1.85,
	advance: 0.35
};
export const hotSwing: Move = {
	startup: 14,
	active: 5,
	recovery: 20,
	damage: 15,
	reach: 1.73,
	advance: 0.77,
	launch: 0.095,
	pulses: 2,
	interval: 6
};

export const moves: Record<FighterId, Record<Signature, Move>> = {
	rostam: {
		special: counter,
		forward: {
			startup: 16,
			active: 6,
			recovery: 24,
			damage: 9,
			reach: 1.48,
			advance: 1.06,
			armor: true
		},
		down: {
			startup: 17,
			active: 6,
			recovery: 19,
			damage: 10,
			reach: 2.48,
			height: 'low',
			launch: 0.1
		},
		super: { startup: 18, active: 10, recovery: 22, damage: 23, reach: 3.35 }
	},
	zahak: {
		special: { startup: 12, active: 5, recovery: 16, damage: 7, reach: 2.67, height: 'high' },
		forward: {
			startup: 15,
			active: 5,
			recovery: 18,
			damage: 9,
			reach: 1.55,
			height: 'low',
			trap: 0.78
		},
		down: {
			startup: 9,
			active: 5,
			recovery: 22,
			damage: 6,
			reach: 1.52,
			launch: 0.068,
			antiAir: true,
			pulses: 2,
			interval: 6
		},
		super: { startup: 18, active: 8, recovery: 23, damage: 21, reach: 3.65, pulses: 2, interval: 7 }
	},
	gordafarid: {
		special: {
			startup: 12,
			active: 6,
			recovery: 21,
			damage: 8,
			reach: 1.65,
			advance: 0.72,
			lift: 0.076,
			height: 'overhead'
		},
		forward: {
			startup: 11,
			active: 6,
			recovery: 20,
			damage: 6,
			reach: 1.57,
			advance: 0.55,
			height: 'low',
			launch: 0.046
		},
		down: {
			startup: 19,
			active: 5,
			recovery: 16,
			damage: 11,
			reach: 1.68,
			retreat: [0.66, 7],
			advance: 1.03,
			evade: [1, 12]
		},
		super: {
			startup: 15,
			active: 8,
			recovery: 18,
			damage: 22,
			reach: 1.8,
			advance: 1.1,
			lift: 0.093
		}
	},
	'ibn-sina': {
		special: counter,
		forward: { startup: 16, active: 4, recovery: 18, damage: 8, reach: 2.06, trap: 0.95 },
		down: { startup: 14, active: 5, recovery: 18, damage: 9, reach: 2.04 },
		super: { startup: 17, active: 9, recovery: 21, damage: 21, reach: 3.35 }
	},
	kaveh: {
		special: { ...counter, damage: 8 },
		forward: { ...hotSwing, damage: 10, pulses: 1 },
		down: {
			startup: 19,
			active: 5,
			recovery: 20,
			damage: 11,
			reach: 1.74,
			advance: 0.35,
			armor: true
		},
		super: { startup: 19, active: 9, recovery: 24, damage: 22, reach: 3.64 }
	},
	anahita: {
		special: {
			startup: 13,
			active: 6,
			recovery: 18,
			damage: 8,
			reach: 1.45,
			advance: 1.14,
			height: 'low'
		},
		forward: { startup: 16, active: 6, recovery: 16, damage: 8, reach: 2.95, height: 'low' },
		down: {
			startup: 9,
			active: 6,
			recovery: 26,
			damage: 6,
			reach: 1.46,
			lift: 0.087,
			launch: 0.077,
			antiAir: true,
			evade: [0, 9]
		},
		super: { startup: 17, active: 7, recovery: 28, damage: 24, reach: 3.65, pulses: 4, interval: 5 }
	},
	'div-e-sepid': {
		special: {
			startup: 13,
			active: 4,
			recovery: 22,
			damage: 13,
			reach: 1.56,
			advance: 0.53,
			grab: true
		},
		forward: { startup: 14, active: 6, recovery: 19, damage: 9, reach: 2.65 },
		down: {
			startup: 21,
			active: 6,
			recovery: 20,
			damage: 12,
			reach: 1.89,
			advance: 0.67,
			armor: true,
			height: 'overhead'
		},
		super: {
			startup: 20,
			active: 8,
			recovery: 27,
			damage: 25,
			reach: 2.7,
			advance: 0.58,
			height: 'overhead'
		}
	},
	sudabeh: {
		special: { ...counter, damage: 8, active: 17 },
		forward: { startup: 15, active: 6, recovery: 22, damage: 8, reach: 2.45, trap: 0.49 },
		down: {
			startup: 16,
			active: 6,
			recovery: 20,
			damage: 11,
			reach: 1.72,
			evade: [5, 10]
		},
		super: { startup: 18, active: 7, recovery: 25, damage: 22, reach: 3.55, pulses: 2, interval: 8 }
	}
};

export const speeds: Record<FighterId, number> = {
	rostam: 0.046,
	zahak: 0.05,
	gordafarid: 0.055,
	'ibn-sina': 0.052,
	kaveh: 0.046,
	anahita: 0.059,
	'div-e-sepid': 0.042,
	sudabeh: 0.054
};
