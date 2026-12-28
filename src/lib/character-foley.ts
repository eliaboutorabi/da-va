import type { FighterId } from './game/types';

// Short, isolated gestures in characters.mp3. Offsets exclude the guard silence.
export const gestures = {
	rostam: [0.1, 0.31],
	zahak: [0.51, 0.81],
	gordafarid: [1.42, 0.46],
	'ibn-sina': [1.98, 1.46],
	kaveh: [3.54, 0.61],
	anahita: [4.25, 0.83],
	'div-e-sepid': [5.18, 1.13],
	sudabeh: [6.41, 0.69],
	jamshid: [7.2, 1.06],
	akvan: [8.36, 1.33],
	barbad: [9.79, 1.12],
	'fatemeh-khanum': [11.01, 0.46],
	ezhdeha: [11.57, 1.17],
	rudabeh: [12.84, 0.31],
	simurgh: [13.25, 1.42],
	manticore: [14.77, 0.84]
} as const satisfies Record<FighterId, readonly [start: number, duration: number]>;
