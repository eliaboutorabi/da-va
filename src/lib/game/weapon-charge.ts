import { weapons, type Move } from './moves';
import { forms } from './strings';
import type { FighterId } from './types';

// 60 Hz simulation ticks, excluding hitstop. Faster blades load sooner than
// clubs. The release cue lasts the same fifth of a second for every fighter.
export const RELEASE_TICKS = 12;
export const holdFrame = (id: FighterId) => Math.floor(weapons[id].startup / 2);
export const windTicks = (id: FighterId) => 22 + (weapons[id].startup - 12) * 3;

// Keep the guide tied to the same impact table as the hit resolver.
export const weaponEffects = {
	launch: 'حریف را به هوا پرتاب می‌کنی.',
	tether: 'حریف را به سوی خودت می‌کشی.',
	switch: 'با حریف جا عوض می‌کنی.',
	heat: 'پتک برای «پتک گداخته» داغ می‌شود.',
	frost: 'سرمای یخ، خیز بعدی حریف را کند می‌کند.',
	mark: 'حریف را برای حملهٔ بعدی نشان می‌کنی.',
	drive: 'حریف را به عقب می‌رانی.',
	drain: 'تا ۲۰ واحد از نیروی حریف را می‌گیری.'
} satisfies Record<(typeof forms)[FighterId]['impact'], string>;

export function releaseWeapon(id: FighterId, strength: number, perfect: boolean): Move {
	const base = weapons[id];
	const impact = forms[id].impact;
	// The first half-step has already happened. Put the extra distance
	// into the remaining frames, keeping the hit test on the physical tip.
	return {
		...base,
		advance: base.advance + strength * (perfect ? 0.68 : 0.44),
		recovery: base.recovery + Math.round(4 * strength),
		damage: base.damage + Math.round(4 * strength) + (perfect ? 3 : 0),
		launch: perfect && impact === 'launch' ? 0.108 : undefined
	};
}
