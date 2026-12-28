import { moves } from './game/moves';
import type { Action } from './game/types';

// Times are relative to first contact, except for the victory cadence,
// which begins when the winner takes the instrument off his back.
export type Note = readonly [frame: number, rate: number];
const pitches = [1, 1.09, 1.19, 1.33, 1.5, 1.33, 2];
const phrase: Note[] = moves.barbad.super.score!.map(([frame], i) => [frame, pitches[i]]);
export const barbatScore: Partial<Record<Action, readonly Note[]>> = {
	special: [[0, 1]],
	forward: [[0, 0.78]],
	down: [
		[0, 1],
		[moves.barbad.down.interval!, 1.5]
	],
	super: phrase,
	victory: [
		[27, 1],
		[45, 1.33],
		[56, 1.5],
		[73, 1.19],
		[88, 1]
	]
};
