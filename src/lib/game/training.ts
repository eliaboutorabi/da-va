import { createMatch, type Battle } from './combat';
import { neutral, type Controls, type FighterId } from './types';

export const drills = ['Free', 'High guard', 'Low guard', 'Jab', 'Sweep', 'Throw'] as const;
export type Drill = (typeof drills)[number];

// Keep the rival on the same input path as a human. Player two can interrupt
// any rehearsal without leaving Training or waiting for the sequence to end.
export function spar(m: Battle, mode: Drill, pad: Controls) {
	if (mode === 'Free' || Object.values(pad).some(Boolean)) return pad;
	const input = neutral();
	if (mode === 'High guard' || mode === 'Low guard') {
		input.block = true;
		input.down = mode === 'Low guard';
		return input;
	}
	const [player, rival] = m.fighters;
	if (Math.abs(rival.x - player.x) > 1.26) {
		input.left = player.x < rival.x;
		input.right = !input.left;
	} else if (m.phaseFrame % 90 === 0) {
		input.punch = mode !== 'Sweep';
		input.kick = mode !== 'Jab';
		input.down = mode === 'Sweep';
	}
	return input;
}

export function replenish(game: Battle) {
	game.clock = 60 * 60;
	for (const f of game.fighters) {
		if (!game.fighters[1 - f.side].combo && !f.duration && !f.airborne) f.health = 100;
		if (f.action !== 'super') f.meter = 100;
	}
}
export function practicePair(a: FighterId, b: FighterId) {
	const game = createMatch(a, b);
	game.phase = 'fight';
	game.phaseFrame = 60;
	game.fighters[0].x = -0.6;
	game.fighters[1].x = 0.6;
	replenish(game);
	return game;
}
