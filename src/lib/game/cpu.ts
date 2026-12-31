import {
	basics,
	isSignature,
	jumpPunch,
	jumpKick,
	MIRAGE_REACH,
	moves,
	runningCross,
	sweep,
	weapons,
	type Move
} from './moves';
import { holdFrame, windTicks } from './weapon-charge';
import { linkButton } from './strings';
import { AIR_RECOVERY_COST, SUPER_FREEZE } from './combat';
import {
	neutral,
	type Controls,
	type Difficulty,
	type FighterState,
	type Match,
	type Side
} from './types';

// Decisions are based on visible poses, spacing and the same timing prompts
// the player sees. Each level commits to its choices for a different duration.
const levels = {
	easy: { reaction: 14, caution: 0.26, confirm: 0.18, pause: 20 },
	normal: { reaction: 11, caution: 0.44, confirm: 0.42, pause: 16 },
	hard: { reaction: 8, caution: 0.6, confirm: 0.63, pause: 11 }
};

// Leave a little clearance at the end of a step when choosing between punches.
const punchReach = (move: Move) => move.reach + (move.advance ?? 0) - 0.01;
const jabRange = punchReach(basics.punch);
const crossRange = punchReach(basics.cross);
const runningRange = punchReach(runningCross);

function readAttack(f: FighterState) {
	if (f.move) return f.move;
	const move = f.action;
	if (isSignature(move)) return moves[f.id][move];
	if (move === 'weapon') return weapons[f.id];
	if (move === 'punch' && f.airborne) return jumpPunch;
	if (move === 'kick' && f.airborne) return jumpKick;
	if (move === 'kick' && f.crouching) return sweep;
	if (move in basics) return basics[move as keyof typeof basics];
}

// A crouch may be a low guard. Read the stance without inspecting inputs.
function looksGuarded(foe: FighterState) {
	return (
		foe.action === 'block' || foe.action === 'crouch' || (foe.action === 'walk' && foe.moving < 0)
	);
}

function wantsDownSpecial(me: FighterState, foe: FighterState) {
	const blocking = looksGuarded(foe);
	switch (me.id) {
		case 'rostam':
			return blocking && !foe.crouching;
		case 'zahak':
			return foe.airborne || readAttack(foe)?.height === 'high';
		case 'gordafarid':
			return foe.action === 'dash' || (foe.action === 'walk' && foe.moving > 0);
		case 'ibn-sina':
			return !!foe.zone || foe.meter > 70;
		case 'kaveh':
			return !me.heat && blocking;
		case 'anahita':
			return foe.airborne || foe.action === 'dash';
		case 'div-e-sepid':
			return !!foe.chill || (blocking && foe.crouching);
		case 'sudabeh':
			return Math.abs(me.x) > 2.9 || foe.action === 'dash';
		case 'jamshid':
			return foe.crouching || (blocking && me.mark === undefined);
		case 'akvan':
			return foe.airborne || readAttack(foe)?.height === 'high';
		case 'barbad':
			return foe.airborne;
		case 'fatemeh-khanum':
		case 'rudabeh':
			return blocking && !foe.crouching;
		case 'ezhdeha':
			return !!readAttack(foe) && foe.action !== 'super';
		case 'simurgh':
			return foe.action === 'dash' || (foe.action === 'walk' && foe.moving > 0);
		case 'manticore':
			return me.mark === undefined && blocking !== foe.crouching;
	}
}

export function createCpu(difficulty: Difficulty, seed = 1951) {
	const level = levels[difficulty];
	const random = () => {
		seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
		return seed / 0x100000000;
	};
	let held = neutral();
	let until = 0;
	let lastAction = '';
	let lastProgress = 0;
	let react = 0;
	let punishAt = 0;
	let followUp = 0;
	let confirming = false;
	let lastThreat = '';
	let repeats = 0;
	// Two taps, with a neutral input in between. Negative counts retreat.
	let doubleTap = 0;
	let stepTap: 'up' | 'down' | undefined;
	let readWindup = false;
	let wasGrabbed = false;
	let recoveryAt = 0;
	let wasLaunched = false;
	const wait = (frame: number, ticks: number, c: Controls) => {
		until = frame + ticks;
		held = c;
		return c;
	};
	return (match: Match, side: Side): Controls => {
		const now = match.frame;
		if (match.phase !== 'fight') {
			react = punishAt = followUp = doubleTap = repeats = 0;
			lastAction = lastThreat = '';
			stepTap = undefined;
			readWindup = false;
			wasGrabbed = wasLaunched = confirming = false;
			return wait(now, level.reaction * 2, neutral());
		}
		const me = match.fighters[side];
		const foe = match.fighters[1 - side];
		const distance = Math.abs(me.x - foe.x);
		const forward = me.facing === 1 ? 'right' : 'left';
		const back = me.facing === 1 ? 'left' : 'right';
		const reactive = moves[me.id].special.counter;
		const down = moves[me.id].down;
		const withinDown =
			distance <
			(me.id === 'sudabeh'
				? MIRAGE_REACH
				: down.reach + (down.advance ?? 0) - (down.retreat?.[0] ?? 0));
		const tactical = withinDown && wantsDownSpecial(me, foe);
		const weapon = weapons[me.id];
		const withinWeapon = distance < weapon.reach + weapon.advance;
		const attack = readAttack(foe);
		const mobile =
			me.action === 'idle' ||
			me.action === 'walk' ||
			me.action === 'crouch' ||
			(me.action === 'block' && !me.progress);
		const c = neutral();
		// A held weapon is visible long before release. Watch its windup
		// once, then step off the line or stay with the original defence.
		if (!foe.weaponHolding) readWindup = false;
		if (stepTap) {
			if (now < until) return c;
			c[stepTap] = mobile || me.action === 'jump';
			stepTap = undefined;
			return wait(now, 1, c);
		}
		if (
			difficulty !== 'easy' &&
			!readWindup &&
			foe.weaponHolding &&
			(foe.weaponCharge ?? 0) >= 0.95
		) {
			readWindup = true;
			if (
				mobile &&
				!held.down &&
				distance < weapons[foe.id].reach + 1.05 &&
				random() < level.caution
			) {
				doubleTap = react = 0;
				stepTap = random() < 0.5 ? 'up' : 'down';
				c[stepTap] = true;
				until = now + 2;
				return c;
			}
		}
		if (me.action === 'sidestep') {
			if (me.progress >= 0.48 && attack && !foe.weaponHolding && distance < crossRange) {
				c.punch = true;
				c[forward] = distance >= jabRange;
			}
			return wait(now, 1, c);
		}
		if (me.knocked && me.airborne) {
			if (!wasLaunched) {
				wasLaunched = true;
				recoveryAt =
					!me.weaponFall && me.meter >= AIR_RECOVERY_COST && random() < level.caution * 0.65
						? now + level.reaction
						: 0;
			}
			if (recoveryAt && now >= recoveryAt) {
				c.block = true;
				c[Math.abs(me.x) > 3 ? forward : back] = true;
			}
			return wait(now, 1, c);
		}
		wasLaunched = false;
		if (foe.action !== lastAction || foe.progress < lastProgress) {
			lastAction = foe.action;
			punishAt = 0;
			if (attack) {
				repeats = foe.action === lastThreat ? repeats + 1 : 0;
				lastThreat = foe.action;
			}
			const delay = Math.max(level.reaction, (attack?.startup ?? 0) - 6);
			react = now + delay + Math.floor(random() * 4);
		}
		lastProgress = foe.progress;
		if (me.beat) {
			// Make one decision when the visible ring opens. Release attacks
			// need a held button, while a second tap needs a neutral gap.
			if (!confirming) {
				confirming = true;
				followUp = random() < level.confirm ? now + Math.floor(level.reaction * 0.75) : 0;
			}
			const respond = !!followUp && now >= followUp;
			c.special = me.beat === 'release' ? !respond : respond;
			return wait(now, 1, c);
		}
		if (me.timing > 0 && !confirming) {
			confirming = true;
			doubleTap = 0;
			const confidence = level.confirm + (me.action === 'dash' ? 0.2 : 0);
			followUp = random() < confidence ? now + level.reaction : 0;
			// Release the first strike before buffering the next button.
			return wait(now, level.reaction, c);
		}
		if (!me.timing) {
			confirming = false;
			followUp = 0;
		}
		if (followUp && now >= followUp) {
			followUp = 0;
			const choice = random();
			if (me.route && me.chainStep && me.chainStep !== 3 && choice < 0.83)
				c[linkButton(me.route, me.chainStep)] = true;
			else if (me.action === 'dash' && distance < runningRange) c.punch = true;
			else if (me.meter === 100 && choice < 0.3) c.super = true;
			else if (me.action === 'punch' && choice < 0.73) {
				c.punch = true;
				c.down = random() < 0.42;
			} else if (
				withinWeapon &&
				(me.action === 'cross' || me.action === 'uppercut' || me.action === 'kick') &&
				choice < 0.38
			)
				c.weapon = true;
			else if ((me.action === 'cross' || me.action === 'uppercut') && choice < 0.72) {
				c.kick = true;
				c[forward] = me.action === 'cross' && random() < 0.4;
			} else {
				c.special = true;
				c.down = !me.heat && withinDown && (tactical || random() < 0.22);
				c[forward] =
					!c.down &&
					(me.heat > 0 ||
						(me.id === 'div-e-sepid' && (distance > 1.8 || foe.airborne)) ||
						(distance > 1.8 && me.id !== 'zahak'));
			}
			return wait(now, 2, c);
		}

		if (me.action === 'thrown') {
			if (!wasGrabbed && me.progress >= level.reaction / 36) {
				wasGrabbed = true;
				if (random() < level.caution) c.grab = true;
			}
			return wait(now, 1, c);
		}
		wasGrabbed = false;
		if (me.action === 'downed') {
			if (now < until && (held.left || held.right)) return held;
			if (Math.abs(me.x) < 3) c[back] = true;
			else c[forward] = true;
			return wait(now, 16, c);
		}
		if (react && now >= react) {
			react = 0;
			if (
				attack &&
				!attack.counter &&
				distance < attack.reach + (attack.advance ?? 0) + 0.2 &&
				foe.progress < 0.48 &&
				random() < level.caution + Math.min(2, repeats) * 0.08
			) {
				doubleTap = 0;
				if (attack.height === 'high' && mobile && distance < crossRange && random() < 0.58) {
					c.down = true;
					return wait(now, 12, c);
				}
				if (
					mobile &&
					!held[back] &&
					difficulty !== 'easy' &&
					!attack.trap &&
					foe.action !== 'super' &&
					attack.height !== 'low' &&
					attack.startup >= level.reaction + 2 &&
					random() < (attack.grab ? 0.6 : 0.29)
				) {
					c[back] = true;
					doubleTap = -2;
					return wait(now, 1, c);
				} else if (attack.grab) c.up = true;
				else if (
					withinDown &&
					foe.action !== 'super' &&
					(down.evade || down.armor || tactical) &&
					attack.height !== 'low' &&
					random() < 0.27
				)
					c.special = c.down = true;
				else if (
					reactive &&
					foe.action !== 'super' &&
					!(me.id === 'fatemeh-khanum' && attack.height === 'low') &&
					random() < 0.5
				)
					c.special = true;
				else {
					c.block = true;
					c.down = attack.height === 'low' && random() < level.caution + 0.19;
				}
				// The super cut-in freezes combat but continues to poll guard.
				return wait(now, foe.action === 'super' ? SUPER_FREEZE + 17 : 14, c);
			}
		}
		// Read the end of the visible swing, then wait out the reaction delay.
		// A jab has too little recovery to punish this way on reaction.
		if (attack && !attack.counter && !attack.trap && mobile && !doubleTap) {
			const activeEnd = attack.startup + attack.active;
			const recovery = foe.progress >= activeEnd / (activeEnd + attack.recovery);
			if (recovery && !punishAt) punishAt = now + level.reaction;
			if (now === punishAt && distance < crossRange && !held.punch && random() < level.confirm) {
				c.punch = true;
				c[forward] = distance >= jabRange;
				return wait(now, 3, c);
			}
		}
		if (me.running) {
			// Let the stride close the gap before spending a strike. Do not
			// commit to an attack while the opponent is still on the floor.
			if (distance < runningRange - 0.04 && foe.action !== 'downed' && !foe.knocked) {
				const pick = random();
				if (looksGuarded(foe) && pick < level.caution) c.grab = true;
				else if (pick < 0.39) c.punch = true;
				else if (pick < 0.67) c.weapon = true;
				else c.kick = true;
			}
			return wait(now, 1, c);
		}
		if (now < until) return held;
		const pause = level.pause + Math.floor(random() * level.pause);
		if (
			me.action === 'hit' ||
			me.action === 'ko' ||
			(readAttack(me) && me.progress < (difficulty === 'hard' ? 0.88 : 1))
		) {
			doubleTap = 0;
			return wait(now, Math.ceil(pause / 2), c);
		}
		if (me.airborne) {
			if (distance < 1.7 && me.y < 1.15) c.kick = true;
			return wait(now, 4, c);
		}
		if (doubleTap) {
			const retreat = doubleTap < 0;
			doubleTap += retreat ? 1 : -1;
			if (!doubleTap) c[retreat ? back : forward] = true;
			return wait(now, doubleTap ? (retreat ? 1 : 2) : 8, c);
		}
		const trap = foe.zone;
		if (
			trap &&
			Math.abs(trap.x - me.x) < trap.radius + 0.65 &&
			distance > 1.65 &&
			random() < level.caution
		) {
			if (me.id === 'ibn-sina') c.down = c.special = true;
			else c[forward] = c.up = true;
			return wait(now, 9, c);
		}
		if (foe.action === 'downed' || foe.action === 'rise') {
			if (distance > 1.4) c[forward] = true;
			else if (foe.action === 'rise' && random() < level.caution) {
				c.kick = true;
				c.down = random() < 0.5;
				c[forward] = !c.down;
			}
			return wait(now, 6, c);
		}
		if (foe.airborne && distance < 1.75 && random() < level.caution) {
			c.down = true;
			if (down.antiAir && withinDown) c.special = true;
			else c.punch = true;
			return wait(now, 6, c);
		}
		const power = moves[me.id].super;
		if (
			me.meter === 100 &&
			distance < power.reach + (power.advance ?? 0) &&
			(!looksGuarded(foe) || power.grab) &&
			random() < 0.65
		) {
			c.super = true;
			return wait(now, pause, c);
		}
		if (random() < level.pause / 80) return wait(now, pause, c);
		const strike = moves[me.id].forward;
		if (
			me.mark !== undefined &&
			(me.id === 'manticore' || Math.abs(me.mark - foe.x) < 0.5) &&
			distance <= strike.reach + (strike.advance ?? 0) &&
			random() < level.confirm + 0.18
		) {
			c.special = c[forward] = true;
			return wait(now, pause, c);
		}
		// Check an advancing rival with a straight instead of always committing
		// to a slow shoulder or mirror. Kaveh can confirm into the hot hammer.
		const poke =
			(me.heat && difficulty === 'hard') ||
			((me.id === 'rostam' || me.id === 'sudabeh') && distance > 1.54);
		if (poke && distance < crossRange && !looksGuarded(foe) && random() < 0.44) {
			c.punch = true;
			c[forward] = distance >= jabRange;
			return wait(now, pause, c);
		}
		if (withinDown && random() < (tactical ? 0.54 : 0.1)) {
			c.down = c.special = true;
			return wait(now, pause, c);
		}
		if (distance > 1.54) {
			if (withinWeapon && !foe.airborne && random() < (foe.crouching ? 0.5 : 0.21)) {
				c.weapon = true;
				// Commit from outside jab range. An incoming attack can
				// still interrupt this wind-up, just like the player's.
				const load = !attack && distance > jabRange + 0.32 && random() < level.confirm;
				const release = holdFrame(me.id) + windTicks(me.id) + Math.floor(level.reaction / 2);
				return wait(now, load ? release : 2, c);
			}
			const option = moves[me.id].special;
			const close = !reactive && distance < option.reach + (option.advance ?? 0);
			if (distance < 2.56 && random() < 0.36) {
				c.special = true;
				c[forward] = !close || random() < 0.27;
			} else {
				c[forward] = true;
				c.up = distance > 2.55 && random() < 0.18;
				if (!c.up && !me.chill && random() < level.caution * 0.62) {
					doubleTap = 2;
					return wait(now, 2, c);
				}
			}
			return wait(now, Math.min(pause, 14), c);
		}

		if (
			repeats >= 2 &&
			difficulty !== 'easy' &&
			foe.progress > 0.48 &&
			foe.progress < 0.78 &&
			random() < level.caution
		) {
			if (distance < 1.3) c.punch = true;
			else c.kick = true;
			return wait(now, pause, c);
		}
		const choice = random();
		if (looksGuarded(foe) && random() < level.caution + 0.15) {
			if (distance < 1.36 && choice < 0.53) c.grab = true;
			else {
				c.kick = true;
				c[forward] = foe.crouching;
				c.down = !foe.crouching;
			}
		} else if (choice < 0.08 && Math.abs(me.x) < 3.2) c[back] = true;
		else if (choice < 0.17) c.block = true;
		else if (choice < 0.24 && distance < 1.36) c.grab = true;
		else if (choice < 0.42) {
			c.special = true;
			c[forward] = !!reactive || random() < (me.id === 'div-e-sepid' ? 0.2 : 0.55);
		} else if (choice < 0.68) {
			c.kick = true;
			c.down = random() < 0.3;
			c[forward] = !c.down && random() < 0.45;
		} else {
			c.punch = true;
			c.down = random() < 0.25;
			c[forward] = distance > 1.33;
		}
		return wait(now, pause, c);
	};
}
