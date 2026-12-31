import { weapons, type Move } from './moves';
import { forms } from './strings';
import type { FighterId } from './types';

// 60 Hz simulation ticks, excluding hitstop. Faster blades load sooner than
// clubs. The release cue lasts the same fifth of a second for every fighter.
export const RELEASE_TICKS = 12;
export const holdFrame = (id: FighterId) => Math.floor(weapons[id].startup / 2);
export const windTicks = (id: FighterId) => 22 + (weapons[id].startup - 12) * 3;

// World units per simulation tick. A hammer sends the hips out from
// under the target, while the fan and wing carry the body up first.
// Every fully wound weapon takes the feet off the ground, even on timeout.
const impulse: Record<FighterId, readonly [lift: number, push: number]> = {
	rostam: [0.082, 0.204],
	zahak: [0.061, 0.177],
	gordafarid: [0.066, 0.191],
	'ibn-sina': [0.065, 0.178],
	kaveh: [0.057, 0.218],
	anahita: [0.072, 0.178],
	'div-e-sepid': [0.066, 0.224],
	sudabeh: [0.055, 0.161],
	jamshid: [0.066, 0.193],
	akvan: [0.059, 0.217],
	barbad: [0.062, 0.209],
	'fatemeh-khanum': [0.077, 0.174],
	ezhdeha: [0.069, 0.231],
	rudabeh: [0.064, 0.173],
	simurgh: [0.084, 0.162],
	manticore: [0.061, 0.192]
};

export function weaponPush(id: FighterId, perfect: boolean) {
	const speed = impulse[id][1];
	if (!perfect) return speed;
	if (forms[id].impact === 'tether') return -0.075;
	return speed + (forms[id].impact === 'drive' ? 0.042 : 0.012);
}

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
		launch: perfect && impact === 'launch' ? 0.108 : strength === 1 ? impulse[id][0] : undefined
	};
}
