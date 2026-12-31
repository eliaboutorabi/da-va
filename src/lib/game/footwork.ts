import { basics, runningCross, runningKick, sweep, weapons, type Move } from './moves';
import { forms } from './strings';
import { technique, type Button, type Technique } from './techniques';
import type { FighterId, FighterState } from './types';

// Arena metres. The second foot comes under the hips as the pair square up.
export const STEP_TICKS = 21;
export const STEP_REACH = 0.93;
export const RUN_STRIDE = 2.34;
export const RUN_TICKS = 84;
const smooth = (v: number) => {
	const t = Math.min(1, Math.max(0, v));
	return t * t * (3 - 2 * t);
};
export const stepTravel = (t: number) => smooth(t / 8) * (1 - smooth((t - 12) / 9));

// Compare the line the attacker committed to with the current body position.
// A roundhouse, horizontal reap, trap or ultimate covers the whole lane.
export function offLine(from: FighterState, to: FighterState, move: Move) {
	if (
		from.action === 'super' ||
		from.action === 'roundhouse' ||
		move === sweep ||
		from.technique === 'reap' ||
		from.technique === 'crescent' ||
		move.wave ||
		move.trap
	)
		return false;
	const width =
		from.action === 'weapon'
			? forms[from.id].blade === 'thrust'
				? 0.37
				: 0.56
			: from.action === 'special' || from.action === 'forward' || from.action === 'down'
				? 0.66
				: 0.43;
	return Math.abs((to.z ?? 0) - (from.aimDepth ?? 0)) > width;
}

// Real hit-confirm routes. The initial stride has its own reach and timing,
// then uses this fighter's follow-ups, including special finisher effects.
export function pursuit(id: FighterId, button: Exclude<Button, 'special'>): Technique {
	const school = technique(id, 'in', button)!;
	if (button === 'punch')
		return { ...school, action: 'cross', motion: 'drive', move: runningCross };
	if (button === 'kick')
		return { ...school, action: 'roundhouse', motion: 'crescent', move: runningKick };
	const blade = weapons[id];
	return {
		...school,
		action: 'weapon',
		motion: forms[id].blade,
		move: {
			...blade,
			advance: blade.advance + 0.47,
			damage: blade.damage + 2,
			recovery: blade.recovery + 2
		}
	};
}
export const runningGrab = { ...basics.throw, advance: 0.58, reach: 1.49 };
