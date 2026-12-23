import { createMatch, type Battle } from './combat';
import { moves } from './moves';
import { neutral, type Controls, type FighterId } from './types';

const partners = [
	['Free', 'آزاد'],
	['High guard', 'دفاع ایستاده'],
	['Low guard', 'دفاع نشسته'],
	['Jab', 'مشت'],
	['Sweep', 'زیرپا'],
	['Throw', 'پرتاب'],
	['Jump kick', 'لگد پرشی'],
	['Launcher', 'پرتاب به هوا'],
	['Running mix-up', 'خیز و ضربه'],
	['Dodge and punish', 'جا خالی و پاسخ'],
	['Signature', 'زمان‌بندیِ ویژه'],
	['Weapon combo', 'مشت، مستقیم و سلاح']
] as const;
export const drills = partners.map(([mode]) => mode);
export const drillNames = partners.map(([, name]) => name);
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
	if (m.phase !== 'fight' || m.freeze) return input;
	const distance = Math.abs(rival.x - player.x);
	const toward = player.x < rival.x ? 'left' : 'right';
	const away = toward === 'left' ? 'right' : 'left';
	const beat = m.phaseFrame % 90;

	if (mode === 'Weapon combo' && rival.timing > 0) {
		// Confirm each hit before continuing. A block ends the string.
		input.punch = rival.action === 'punch';
		input.weapon = rival.action === 'cross';
		return input;
	}
	if (mode === 'Signature') {
		// Alternate neutral and advancing specials. A counter has nothing
		// to catch against an idle player, so demonstrate the attack instead.
		const { special, forward } = moves[rival.id];
		if (rival.move?.beat) {
			const respond = rival.timing > 0 && rival.timing <= 0.5;
			input.special = rival.move.beat === 'tap' ? respond : !respond && !rival.perfect;
		} else if (!rival.duration && !rival.airborne) {
			const advance = special.counter || rival.mark !== undefined || m.phaseFrame % 180 === 0;
			const move = advance ? forward : special;
			if (distance > Math.min(1.8, move.reach + (move.advance ?? 0))) input[toward] = true;
			else if (!beat) {
				input.special = true;
				input[toward] = !!advance;
			}
		}
		return input;
	}
	if (mode === 'Jump kick' && rival.action === 'jump') {
		input.up = rival.vy > 0;
		input.kick = !rival.recovering && rival.vy <= 0;
		return input;
	}
	if (mode === 'Launcher' && rival.action === 'uppercut') {
		// Wait until the victim is rising before committing to the kick.
		// A guard tap during launch can then evade the second hit at the apex.
		input.kick = rival.timing > 0 && player.knocked && player.age >= 8;
		return input;
	}
	if (mode === 'Running mix-up' && rival.action === 'dash') {
		if (rival.moving > 0 && rival.age >= 6) {
			input.kick = true;
			input.down = Math.floor(m.phaseFrame / 90) % 2 === 1;
		}
		return input;
	}
	if (rival.duration || rival.airborne) return input;
	if (mode === 'Dodge and punish') {
		// Approach, wait a beat, then commit to a long overhead. Leave enough
		// range for a last-second backstep to pass through its reach.
		if (distance > 1.42) input[toward] = true;
		else if (!beat) input[toward] = input.kick = true;
	} else if (mode === 'Running mix-up') {
		// Leave space for a real dash. Release before and between both taps.
		if (beat === 0 || beat === 3) input[toward] = distance <= 2.18;
		else if (beat > 3 && beat < 86) {
			if (distance > 2.05) input[toward] = true;
			else if (distance < 1.8) input[away] = true;
		}
	} else if (mode === 'Jump kick') {
		// At close range a forward leap would sail over the player.
		const leap = distance >= 2.25 && distance <= 2.95;
		if (!leap && distance > 1.35) input[toward] = true;
		else if (!beat) {
			input.up = true;
			input[toward] = leap;
		}
	} else if (distance > 1.26) input[toward] = true;
	else if (!beat) {
		input.grab = mode === 'Throw';
		input.punch = mode === 'Jab' || mode === 'Weapon combo' || mode === 'Launcher';
		input.kick = mode === 'Sweep';
		input.down = mode === 'Sweep' || mode === 'Launcher';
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
