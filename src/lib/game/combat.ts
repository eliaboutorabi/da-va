import type {
	Action,
	Controls,
	EventKind,
	FighterId,
	FighterState,
	Match,
	Pose,
	Side
} from './types';
import {
	basics,
	hotSwing,
	isSignature,
	jumpKick,
	jumpPunch,
	MIRAGE_REACH,
	moves,
	riposte,
	runningCross,
	runningKick,
	speeds,
	sweep,
	weapons,
	type Attack,
	type Height,
	type Move
} from './moves';

import { technique, type Bearing, type Button, type Technique } from './techniques';
import { bearingOf, followStrike, forms, linkButton, type StrokeData } from './strings';

import { holdFrame, RELEASE_TICKS, releaseWeapon, weaponPush, windTicks } from './weapon-charge';

import {
	offLine,
	pursuit,
	RUN_STRIDE,
	RUN_TICKS,
	runningGrab,
	STEP_REACH,
	STEP_TICKS,
	stepTravel
} from './footwork';

export const FPS = 60;
export const FIRST_INTRO_FRAMES = 320;
export const SUPER_FREEZE = 30;
export const READY_FRAMES = 75;
export const KO_FRAMES = 110;
// Hold the final close-up through the spoken victory line and the return to silence.
export const VICTORY_FRAMES = 150;
const ROUND_TIME = 60;
const CONFIRM = 21;
const BEAT_WINDOW = 11;
const EDGE = 4;
const BODY = 1.18;
const GRAVITY = 0.006;
// Ordinary jumps use a quicker arc than launches, throws and character dives.
const JUMP_SPEED = 0.145;
const JUMP_GRAVITY = 0.0096;
const JUMP_ROLL = 5;
const VERTICAL_SPEED = 0.1835;
const VERTICAL_GRAVITY = 0.0151;
type Command = Attack | 'jump' | 'dash' | 'sidestep';
const ESCAPE_WINDOW = 10;
const DASH_WINDOW = 13;
// A dash commits for four ticks. A backstep slips direct attacks in that span.
const DASH_COMMIT = 4;
export const AIR_RECOVERY_COST = 20;

interface Actor extends FighterState {
	side: Side;
	weaponTicks?: number;
	releasedWeapon?: boolean;
	vx: number;
	vy: number;
	jumpTicks: number;
	age: number;
	duration: number;
	strikes: number;
	evaded: boolean;
	nextImpact: number;
	juggles: number;
	knocked: boolean;
	rebound?: boolean;
	recoveryDirection: number;
	bounced: boolean;
	comboTime: number;
	throwBreak: boolean;
	chordAge: number;
	tapDirection: number;
	tapAge: number;
	verticalTap: number;
	verticalAge: number;
	gather: number;
	spring: boolean;
	suppressUp: boolean;
	stepStart: number;
	brake?: number;
	z: number;
	dashSpeed: number;
	grapple?: { damage: number; command: boolean; timed: boolean };
	armored: boolean;
	perfect: boolean;
	chargedTrap: boolean;
	mirrorDirection: number;
	queue?: {
		command: Command;
		low: boolean;
		timed: boolean;
		direction: number;
		button?: Button;
		bearing?: Bearing;
	};
	buffer: number;
	pressed: number;
	guardTime: number;
	confirm: number;
}

export interface Battle extends Match {
	fighters: [Actor, Actor];
	freeze: number;
	clock: number;
	phaseFrame: number;
}

function spawn(id: FighterId, side: Side, wins = 0): Actor {
	const facing = side === 0 ? 1 : -1;
	return {
		id,
		side,
		wins,
		facing,
		action: 'idle',
		time: 0,
		progress: 0,
		moving: 0,
		airborne: false,
		crouching: false,
		x: -1.23 * facing,
		y: 0,
		vx: 0,
		vy: 0,
		jumpTicks: 0,
		health: 100,
		meter: 20,
		timing: 0,
		age: 0,
		duration: 0,
		strikes: 0,
		evaded: false,
		nextImpact: 0,
		juggles: 0,
		knocked: false,
		recoveryDirection: 0,
		bounced: false,
		comboTime: 0,
		combo: 0,
		comboDamage: 0,
		heat: 0,
		chill: 0,
		throwBreak: false,
		chordAge: 0,
		tapDirection: 0,
		tapAge: 0,
		verticalTap: 0,
		verticalAge: 0,
		suppressUp: false,
		gather: 0,
		spring: false,
		stepStart: 0,
		z: 0,
		dashSpeed: 0,
		armored: false,
		perfect: false,
		chargedTrap: false,
		mirrorDirection: facing,
		buffer: 0,
		pressed: 0,
		guardTime: 0,
		confirm: 0
	};
}

export function createMatch(a: FighterId, b: FighterId): Battle {
	return {
		fighters: [spawn(a, 0), spawn(b, 1)],
		frame: 0,
		seconds: ROUND_TIME,
		round: 1,
		phase: 'ready',
		winner: null,
		events: [],
		freeze: 0,
		clock: ROUND_TIME * FPS,
		phaseFrame: 0
	};
}

function emit(
	m: Battle,
	type: EventKind,
	f: Actor,
	x = f.x,
	y = f.y + 1,
	punish = false,
	strike?: Attack
) {
	m.events.push({
		type,
		action: f.action,
		side: f.side,
		x,
		y,
		...(strike && { strike }),
		...(punish && { punish })
	});
}

// Juggles restart hitstun but the body is already partway through a fall.
// Carry the angle on the simulation tick so the lens and rig agree even
// when the renderer skips the final frame before contact.
export function tumble(f: Pose) {
	if (f.action !== 'ko' && !(f.action === 'hit' && f.knocked)) return 0;
	const start = f.tumbleStart ?? 0;
	if (f.weaponFall) {
		// The blow rolls the shoulders first, then accelerates the heels
		// overhead. Carry the last of the rotation all the way to the floor.
		const p = f.progress;
		return start + (1 - start) * p * (0.61 + p * (0.9 - 0.51 * p));
	}
	const phase = f.action === 'ko' ? f.progress * 1.62 : (f.progress - 0.21) / 0.76;
	const t = Math.max(0, Math.min(1, phase));
	return start + (1 - start) * t * t * (3 - 2 * t);
}

// Aim for the tucked legs and hip once a launched opponent rotates
// beyond shoulder height. This only guides the visuals, never the hit test.
export function juggleHeight(f: Pose & { y: number }) {
	return Math.max(0.91, Math.min(1.61, f.y + 1.12 - 0.4 * tumble(f)));
}

function change(f: Actor, action: Action, duration = 0) {
	f.tumbleStart = action === 'hit' || action === 'ko' ? tumble(f) : undefined;
	if (action !== 'hit' && action !== 'ko') f.weaponFall = undefined;
	f.running = f.runningStrike = false;
	f.runWeight = f.runPhase = f.brake = f.depthStep = f.aimDepth = undefined;
	f.gather = 0;
	f.action = action;
	f.duration = duration;
	f.age = f.progress = 0;
	f.moving = 0;
	f.crouching = false;
	f.move = undefined;
	f.weaponTicks = f.weaponCharge = f.weaponGuardAt = undefined;
	f.weaponPerfect = f.weaponHolding = f.releasedWeapon = false;
	f.route = f.technique = f.chainStep = f.bearing = undefined;
	f.reaction = undefined;
	f.perfect = f.armored = f.recovering = false;
	f.beat = undefined;
	f.rebound = false;
	f.evaded = false;
	f.strikes = f.nextImpact = 0;
	f.grapple = undefined;
}

function timeSpecial(m: Battle, f: Actor) {
	f.perfect = true;
	f.beat = undefined;
	f.timing = 0;
	const move = f.move;
	if (move?.beat && (f.id === 'barbad' || f.id === 'fatemeh-khanum')) {
		// The second note or skipped slipper has its own hit window, even if
		// the opponent ducked the first. Keep the original animation length.
		f.move = {
			...move,
			active: 12,
			recovery: move.recovery + move.active - 12,
			score: [[0], [11, f.id === 'barbad' ? 'mid' : 'low']]
		};
	}
	emit(m, 'perfect', f);
}

function capture(m: Battle, f: Actor, input: Controls) {
	// Sample releases even during hitstop. A second press must never
	// convert a buffered tap into a held attack.
	if (f.weaponTicks !== undefined && !input.weapon) f.releasedWeapon = true;
	// Buffer direction and timing with the button, even during hitstop.
	const mask =
		+input.up |
		(+input.punch << 1) |
		(+input.kick << 2) |
		(+input.special << 3) |
		(+input.super << 4) |
		(+input.left << 5) |
		(+input.right << 6) |
		(+input.block << 7) |
		(+input.weapon << 8) |
		(+input.grab << 9) |
		(+input.down << 10);
	const edges = mask & ~f.pressed;
	const releasedSpecial = (f.pressed & ~mask & 8) !== 0;
	f.pressed = mask;
	const direction = +input.right - +input.left;
	// Finish a diagonal that began during hitstop, even if both keys are
	// released before the first live tick.
	if (f.queue?.command === 'jump' && !f.queue.direction && direction) f.queue.direction = direction;
	// A fresh guard press during launch or hitstop arms an air recovery.
	if (f.knocked && !f.weaponFall && edges & 128 && f.meter >= AIR_RECOVERY_COST)
		f.recoveryDirection = direction || -f.facing;
	const forward = direction === f.facing;
	if (!input.up) f.suppressUp = false;
	const vertical = +input.down - +input.up;
	const verticalEdge = vertical && !direction && edges & 1025 && !(mask & ~1025);
	const lateral = !!verticalEdge && f.verticalTap === vertical && f.verticalAge > 0;
	if (direction || input.block || edges & ~1025) f.verticalAge = 0;
	if (verticalEdge) {
		f.verticalTap = vertical;
		f.verticalAge = lateral ? 0 : DASH_WINDOW;
		f.tapAge = 0;
	}
	const tap = direction !== 0 && !!(edges & 96) && !input.up && !input.down;
	const dash = tap && f.tapDirection === direction && f.tapAge > 0;
	if (tap) {
		f.tapDirection = direction;
		f.tapAge = dash ? 0 : DASH_WINDOW;
	}
	// A new kick with a long-held punch is still a kick. Allow two ticks
	// of separation for the throw chord, including during impact freezes.
	f.throwBreak =
		!!(edges & 512) || (edges & 6) === 6 || (!!(edges & 6) && (mask & 6) === 6 && f.chordAge > 0);
	f.chordAge = edges & 6 ? 2 : Math.max(0, f.chordAge - 1);
	if ((f.beat === 'tap' && edges & 8) || (f.beat === 'release' && releasedSpecial)) {
		timeSpecial(m, f);
		return;
	}
	let command: Command | undefined;
	if (edges & 16 && f.meter === 100) command = 'super';
	else if (edges & 8) command = input.down ? 'down' : forward ? 'forward' : 'special';
	else if (f.throwBreak && !f.airborne) command = 'throw';
	else if (edges & 256) command = 'weapon';
	else if (edges & 4) command = forward && !input.down && !f.airborne ? 'roundhouse' : 'kick';
	else if (edges & 2)
		command = f.airborne
			? 'punch'
			: input.down
				? 'uppercut'
				: forward || (f.action === 'punch' && f.confirm > 0)
					? 'cross'
					: 'punch';
	else if (lateral && (!f.airborne || f.gather)) command = 'sidestep';
	else if (edges & 1 && !f.suppressUp) command = 'jump';
	else if (
		dash &&
		!f.airborne &&
		(!f.duration || f.duration - f.age <= 8 || (forward && f.move && f.strikes))
	)
		command = 'dash';
	if (command) {
		// Remember the physical button separately. The same punch may become
		// a cross, a new opener, or the second hit of a connected string.
		const button =
			command === 'throw' || command === 'super'
				? undefined
				: edges & 8
					? 'special'
					: edges & 256
						? 'weapon'
						: edges & 4
							? 'kick'
							: edges & 2
								? 'punch'
								: undefined;
		const bearing =
			button && !f.airborne && !input.up ? bearingOf(direction * f.facing, input.down) : undefined;
		f.queue = { command, low: input.down, timed: f.confirm > 0, direction, button, bearing };
		f.buffer = 8;
	}
}

type Link = { route: Technique; bearing: Bearing; step: 1 | 2 | 3; stroke: StrokeData };
function attack(m: Battle, f: Actor, key: Attack, low: boolean, cancel: boolean, link?: Link) {
	const perfect = cancel && key !== 'super' && isSignature(key);
	const running = f.action === 'dash' && f.moving > 0 && !low;
	const returning = f.action === 'dash' && f.moving < 0 && cancel;
	if ((running || returning) && key === 'punch') key = 'cross';
	if (running && key === 'kick') key = 'roundhouse';
	let data = link
		? link.stroke.move
		: isSignature(key)
			? moves[f.id][key]
			: key === 'weapon'
				? weapons[f.id]
				: key === 'kick' && low
					? sweep
					: basics[key];
	if (perfect && data.counter) data = riposte;
	if ((running || returning) && key === 'cross') data = runningCross;
	if (running && key === 'throw') data = runningGrab;
	if (running && key === 'roundhouse') data = runningKick;
	if (f.airborne && key === 'kick') data = jumpKick;
	if (f.airborne && key === 'punch') data = jumpPunch;
	if (f.id === 'kaveh' && key === 'forward' && f.heat > 0) {
		f.heat--;
		data = hotSwing;
	}
	if (f.id === 'manticore' && key === 'forward') {
		if (f.mark === undefined) data = { ...data, beat: undefined };
		f.mark = undefined;
	}
	change(f, key, data.startup + data.active + data.recovery);
	f.move = data;
	f.runningStrike = running;
	f.aimDepth = m.fighters[1 - f.side].z;
	// Only a standalone strike can be delayed. Never stretch a link,
	// dash or directional technique past the opponent's hit reaction.
	if (key === 'weapon' && !link && !cancel && !running && !returning)
		f.weaponCharge = f.weaponTicks = 0;
	if (link) {
		f.route = link.route;
		f.bearing = link.bearing;
		f.chainStep = link.step;
		if (!running) f.technique = link.stroke.motion;
	}
	f.armored = key === 'super' || !!data.armor;
	f.crouching =
		(link ? data.height === 'low' : low && key === 'kick') ||
		(f.id === 'anahita' && key === 'special') ||
		(f.id === 'barbad' && key === 'forward');
	f.confirm = 0;
	if (key === 'super') {
		f.meter = 0;
		m.freeze = SUPER_FREEZE;
	}
	if (data.lift && !f.airborne) f.vy = data.lift;
	const sound =
		key === 'roundhouse'
			? 'kick'
			: key === 'throw' || key === 'uppercut' || key === 'cross' || key === 'weapon'
				? 'punch'
				: key;
	emit(m, sound === 'down' ? 'special' : sound, f);
	if (perfect) timeSpecial(m, f);
}

// Primary attacks can only cancel up the chain on a clean hit. A pressed
// special after contact can always take the shorter route out of the string.
function canChain(f: Actor, to: Attack) {
	const from = f.action;
	if (isSignature(to)) return true;
	if (to === 'weapon')
		return from === 'punch' || from === 'cross' || from === 'kick' || from === 'uppercut';
	if (from === 'punch') return to === 'cross' || to === 'kick' || to === 'uppercut';
	if (from === 'cross') return to === 'uppercut' || to === 'roundhouse' || to === 'kick';
	if (f.move === basics.kick) return to === 'roundhouse';
	return from === 'uppercut' && (to === 'kick' || to === 'cross');
}

// Neutral taps can follow the same routes as directional attacks. Resolve
// them at the instant the command is consumed so an early tap in the input
// buffer still needs a clean hit. No automatic hits, cancel on block or
// extension of hitstun. A deliberate directional input always wins.
export function comboLink(m: Battle, side: Side) {
	const f = m.fighters[side];
	const defender = m.fighters[1 - side];
	if (
		!f.confirm ||
		f.airborne ||
		f.crouching ||
		f.combo >= 5 ||
		defender.action !== 'hit' ||
		defender.juggles >= 2
	)
		return;
	if (f.action === 'cross') return 'uppercut';
	if (f.action === 'uppercut') return 'cross';
	if (f.move === basics.kick && !defender.knocked) return 'roundhouse';
}

function jumpVelocity(f: Actor, direction: number) {
	return direction * (direction === f.facing ? 0.092 : 0.07);
}

function launchHop(m: Battle, f: Actor, direction: number) {
	f.spring = !direction;
	f.gather = f.verticalAge = 0;
	f.jumpTicks = 1;
	f.vy = direction ? JUMP_SPEED : VERTICAL_SPEED;
	f.vx = jumpVelocity(f, direction);
	emit(m, 'jump', f);
}

function takeOff(m: Battle, f: Actor, direction: number) {
	change(f, 'jump');
	f.confirm = f.tapAge = 0;
	f.jumpTicks = 1;
	f.spring = false;
	// A vertical hop loads the ankles before extending. A second up tap
	// in the load redirects it laterally. Diagonals leave immediately.
	if (!direction && f.verticalAge) f.gather = 1;
	f.vy = JUMP_SPEED;
	f.vx = jumpVelocity(f, direction);
	if (!f.gather) emit(m, 'jump', f);
}

// Hitstop does not consume the follow-up window. A late tap must never
// be advertised as a guaranteed hit after an opponent can guard or rise.
export function stringPrompt(m: Battle, side: Side) {
	const f = m.fighters[side],
		opponent = m.fighters[1 - side];
	const { route, chainStep } = f;
	if (
		!route ||
		!chainStep ||
		chainStep === 3 ||
		!f.confirm ||
		f.airborne ||
		opponent.action !== 'hit' ||
		opponent.juggles >= 2 ||
		f.combo >= 5
	)
		return;
	const strike = followStrike(f.id, route, chainStep);
	const window = Math.min(
		f.duration - f.age + opponent.age - 1,
		opponent.duration - strike.move.startup - 1
	);
	if (opponent.age >= window) return;
	return {
		next: linkButton(route, chainStep),
		timing: (window - opponent.age) / window,
		stroke: strike,
		step: chainStep === 1 ? (2 as const) : (3 as const)
	};
}

function queuedLink(m: Battle, f: Actor): Link | undefined {
	const queued = f.queue;
	if (!queued?.button || !f.route || !f.bearing || (queued.bearing && queued.bearing !== f.bearing))
		return;
	const follow = stringPrompt(m, f.side);
	if (follow?.next === queued.button)
		return { route: f.route, bearing: f.bearing, step: follow.step, stroke: follow.stroke };
}

function command(m: Battle, f: Actor, follow?: Link) {
	const pending = f.queue;
	if (!pending) return;
	const { low, timed, direction, button, bearing } = pending;
	let key =
		pending.command === 'punch' && f.action === 'punch' && f.confirm > 0 && !f.airborne
			? 'cross'
			: pending.command;
	if (!direction && !low && (key === 'punch' || key === 'kick')) {
		const link = comboLink(m, f.side);
		if (link && (link === 'roundhouse' ? key === 'kick' : key === 'punch')) key = link;
	}
	const free =
		!f.duration ||
		(f.action === 'dash' && f.age >= DASH_COMMIT) ||
		(f.action === 'sidestep' && f.age >= 10);
	if (key === 'sidestep') {
		if (!free || (f.airborne && !f.gather)) return;
		f.airborne = false;
		f.jumpTicks = f.vx = f.vy = f.y = f.confirm = 0;
		change(f, 'sidestep', STEP_TICKS);
		f.depthStep = low ? 1 : -1;
		f.stepStart = f.z;
		f.suppressUp = !low;
	} else if (key === 'dash') {
		// A confirmed hit can cancel the tail of recovery into pursuit.
		// Do not allow a blocked or missed weapon to bypass recovery.
		const chase =
			direction === f.facing &&
			!!f.move &&
			f.strikes &&
			f.age >= f.move.startup + f.move.active &&
			(m.fighters[1 - f.side].knocked || m.fighters[1 - f.side].action === 'downed');
		if ((!free && !chase) || f.airborne) return;
		const run =
			direction === f.facing && (chase || Math.abs(f.x - m.fighters[1 - f.side].x) > 2.58);
		change(f, 'dash', run ? RUN_TICKS : 13);
		f.running = !!run;
		if (run) f.runPhase = 0;
		f.moving = direction * f.facing;
		f.dashSpeed = (f.chill > 0 ? 0.46 : 1) * (f.moving > 0 ? 0.093 : 0.078);
		f.chill = 0;
		f.confirm = 0;
	} else if (key === 'jump') {
		if (!free || f.airborne) return;
		takeOff(m, f, direction);
	} else {
		// Holding the opener's direction and releasing it both work. Deliberate
		// changes of direction keep the ordinary launch and signature cancels.
		let link = follow;
		if (!link && f.action === 'dash' && f.moving > 0 && !low) {
			if (button && button !== 'special') {
				const route = pursuit(f.id, button);
				link = { route, bearing: 'in', step: 1, stroke: route };
			} else if (key === 'special') key = 'forward';
		}
		if (!link && free && f.action !== 'dash' && !f.airborne && bearing && button && !f.confirm) {
			const route = technique(f.id, bearing, button);
			if (route) link = { route, bearing, step: 1, stroke: route };
		}
		if (link) key = link.stroke.action;
		const cancel =
			(!!link && link.step > 1) ||
			(f.confirm > 0 &&
				((canChain(f, key) && (timed || !isSignature(key))) ||
					(f.action === 'dash' && timed && !isSignature(key) && key !== 'throw')));
		// The two throw buttons need not share the exact same display frame.
		const chord =
			key === 'throw' &&
			f.age <= 2 &&
			(f.action === 'punch' ||
				f.action === 'kick' ||
				f.action === 'cross' ||
				f.action === 'roundhouse' ||
				f.action === 'uppercut');
		if (!free && !cancel && !chord) return;
		if (f.airborne && key !== 'punch' && key !== 'kick') return;
		// Pressing an aerial attack commits a pending hop immediately.
		if (f.gather) launchHop(m, f, direction);
		if (key === 'super' && f.meter < 100) return;
		attack(m, f, key, low && !f.airborne, cancel, link);
	}
	f.queue = undefined;
}

function recover(f: Actor, c: Controls) {
	if (f.action === 'downed') {
		change(f, 'rise', 12);
		f.moving = (+c.right - +c.left) * f.facing;
		return;
	}
	if (f.knocked) {
		// Launched fighters stay vulnerable to juggle attacks until landing.
		if (f.airborne) return;
		change(f, 'downed', 15);
		f.knocked = false;
		f.recoveryDirection = 0;
		f.vx = 0;
		f.bounced = false;
		f.juggles = 0;
		return;
	}
	change(f, 'idle');
}

function airRecover(m: Battle, f: Actor, c: Controls) {
	if (f.weaponFall) return;
	// A launch can still be juggled on the way up. On descent, spend meter
	// to break the fall and steer clear of the next attack.
	if (!f.recoveryDirection || !f.knocked || !f.airborne || f.vy > 0 || f.meter < AIR_RECOVERY_COST)
		return;
	change(f, 'jump', 8);
	f.recovering = true;
	f.meter -= AIR_RECOVERY_COST;
	f.knocked = f.bounced = false;
	f.juggles = 0;
	f.queue = undefined;
	f.vx = (+c.right - +c.left || f.recoveryDirection) * 0.067;
	f.recoveryDirection = 0;
	f.vy = f.y > 1.15 ? 0 : 0.024;
	emit(m, 'parry', f);
}

function windWeapon(m: Battle, f: Actor, c: Controls) {
	if (f.weaponTicks === undefined || f.age !== holdFrame(f.id)) return;
	const full = windTicks(f.id);
	const ready = f.weaponTicks >= full;
	if (f.weaponHolding && c.block && !ready) {
		// A feint still costs six exposed ticks. No instant parry or attack
		// from a stored input, and no charge carried into the next strike.
		change(f, 'idle', 6);
		f.queue = undefined;
		return;
	}
	const timeout = f.weaponTicks >= full + RELEASE_TICKS;
	if (c.weapon && !f.releasedWeapon && !timeout) {
		f.weaponHolding = true;
		f.weaponCharge = Math.min(1, ++f.weaponTicks / full);
		if (f.weaponTicks === full) emit(m, 'weaponReady', f);
		return;
	}
	f.weaponHolding = false;
	f.weaponTicks = undefined;
	if (f.weaponCharge) {
		f.weaponPerfect = ready && !timeout;
		const move = releaseWeapon(f.id, f.weaponCharge, f.weaponPerfect);
		f.move = move;
		f.duration = move.startup + move.active + move.recovery;
	}
	emit(m, 'weaponSwing', f);
}

function act(m: Battle, f: Actor, c: Controls, follow?: Link) {
	f.time += 1 / FPS;
	if (!f.weaponHolding) f.age++;
	if (f.weaponTicks !== undefined) windWeapon(m, f, c);
	f.guardTime = c.block ? f.guardTime + 1 : 0;
	if (f.tapAge) f.tapAge--;
	if (f.verticalAge) f.verticalAge--;
	if (f.chill) f.chill--;
	if (f.comboTime && --f.comboTime === 0) f.combo = f.comboDamage = 0;
	airRecover(m, f, c);
	// Preserve the dive pose for every frozen frame of the impact.
	if (f.rebound) change(f, 'jump', 4);
	if (f.duration && f.age >= f.duration) recover(f, c);
	const direction = +c.right - +c.left;
	if (f.queue) command(m, f, follow);
	else if (c.up && !f.suppressUp && !f.airborne && !f.duration) takeOff(m, f, direction);
	if (f.buffer > 0 && --f.buffer === 0) f.queue = undefined;
	if (f.confirm > 0) f.confirm--;
	// Start rising immediately. Lock the horizontal direction as soon as the
	// second key/stick axis arrives. A quick forward tap gives a short hop.
	if (f.gather) {
		if (direction || !f.verticalAge || (c.up && f.gather >= 7)) {
			launchHop(m, f, direction);
		} else {
			f.gather++;
			f.vy = 0;
		}
	}
	if (!f.gather && f.jumpTicks > 1 && f.jumpTicks <= JUMP_ROLL + 1) {
		if (!f.vx && direction) f.vx = jumpVelocity(f, direction);
		if (!c.up && f.jumpTicks <= 4 && f.vx * f.facing > 0) {
			f.vy = Math.min(f.vy, 0.068);
			f.vx = f.facing * 0.067;
		}
	}
	// Brake a run with back. Down-back also plants a low guard mid-retreat.
	if (
		f.action === 'dash' &&
		f.age >= DASH_COMMIT &&
		(c.block || (direction === -f.facing && (f.moving > 0 || c.down)))
	)
		change(f, 'idle');
	if (f.action === 'sidestep') {
		const ticks = f.age + 1;
		const reach = STEP_REACH * f.depthStep!;
		f.z = f.stepStart * Math.max(0, 1 - ticks / 8) + reach * stepTravel(ticks);
	} else if (f.z) {
		// A counter or interruption carries the hips back onto the fighting line.
		f.z = Math.sign(f.z) * Math.max(0, Math.abs(f.z) - 0.13);
	}
	if (f.running) {
		const gap = Math.abs(f.x - m.fighters[1 - f.side].x);
		if (gap < 1.65 && f.brake === undefined) f.brake = f.age;
		const easeIn = Math.min(1, 0.67 + f.age / 24);
		const brake = f.brake === undefined ? 1 : Math.max(0, 1 - (f.age - f.brake) / 7);
		const distance = Math.min(Math.max(0, gap - BODY), f.dashSpeed * 1.36 * easeIn * brake);
		f.x += distance * f.facing;
		f.runWeight = Math.min(1, (f.age + 1) / 5) * brake;
		f.runPhase = ((f.runPhase ?? 0) + distance / RUN_STRIDE) % 1;
		if (!brake) change(f, 'idle');
	} else if (f.action === 'dash' || f.action === 'rise') {
		const velocity = f.action === 'dash' ? f.dashSpeed : 0.062;
		f.x += velocity * f.moving * f.facing * (1.2 - (f.age / f.duration) * 0.65);
	} else if (!f.duration && !f.gather && !f.airborne && f.vy <= 0) {
		const action = c.block ? 'block' : c.down ? 'crouch' : direction ? 'walk' : 'idle';
		if (f.action !== action) change(f, action);
		f.crouching = c.down;
		if (action === 'walk') {
			f.moving = direction * f.facing;
			f.x += direction * speeds[f.id] * (f.moving < 0 ? 0.78 : 1);
		}
	} else if (!f.duration && f.action !== 'jump') change(f, 'jump');
	if (f.zone) {
		if (f.id === 'sudabeh') f.zone.x = clamp(f.zone.x + 0.052 * f.mirrorDirection);
		if (f.id === 'akvan') f.zone.x = clamp(f.zone.x + 0.103 * f.mirrorDirection);
		if ((f.zone.life -= 1 / 84) <= 0) f.zone = undefined;
	}
	if (f.move) {
		const move = f.move;
		if (f.action === 'down' && (f.id === 'zahak' || f.id === 'akvan'))
			f.crouching = f.age < move.startup;
		if (f.age >= move.startup) f.armored = false;
		if (move.advance && !f.weaponHolding && f.age < move.startup) {
			const retreat = move.retreat;
			const speed =
				retreat && f.age < retreat[1]
					? -retreat[0] / retreat[1]
					: move.advance / (move.startup - (retreat?.[1] ?? 0));
			f.x += f.facing * speed;
		}
		if (f.age === move.startup && move.trap) {
			const reach = f.id === 'sudabeh' ? 0.78 : move.reach;
			f.zone = { x: clamp(f.x + f.facing * reach), radius: move.trap, life: 1 };
			f.mirrorDirection = f.facing;
			f.chargedTrap = f.perfect;
		}
		if (
			f.id === 'jamshid' &&
			f.action === 'forward' &&
			f.mark !== undefined &&
			f.age === move.startup + 11
		) {
			f.zone = { x: f.mark, radius: 0.72, life: 5 / 84 };
			f.mark = undefined;
		}
		if (f.id === 'akvan' && f.action === 'special' && f.perfect && f.age >= 6) {
			// Stop the real div. Only the double can make contact now.
			f.zone = { x: clamp(f.x + f.facing * 0.56), radius: 0.51, life: 21 / 84 };
			f.mirrorDirection = f.facing;
			change(f, 'idle', 6);
		}
	}
	physics(f);
	if (f.knocked && !f.bounced && Math.abs(f.x) >= EDGE && Math.abs(f.vx) > 0.05) {
		f.bounced = true;
		if (f.weaponFall) {
			// Absorb the wall-normal velocity; keep the accumulated rotation.
			// A falling body can slide down the wall without a second launch.
			f.tumbleStart = tumble(f);
			f.age = 0;
			f.vx *= -0.43;
			f.vy = Math.min(f.vy, 0.042);
			f.duration = fallFrames(f);
		} else {
			f.vx = -Math.sign(f.x) * 0.105;
			f.vy = f.y > 0.9 ? 0 : 0.058;
			f.duration = f.age + 18;
		}
		emit(m, 'heavy', m.fighters[1 - f.side], f.x, f.y + 0.95);
		m.freeze = Math.max(m.freeze, 6);
	}
	f.progress = f.gather
		? 0
		: f.duration
			? Math.min(1, f.age / f.duration)
			: f.airborne
				? Math.max(
						0,
						Math.min(
							1,
							0.5 - f.vy / (f.jumpTicks ? 2 * (f.spring ? VERTICAL_SPEED : JUMP_SPEED) : 0.238)
						)
					)
				: 0;
}

const clamp = (x: number) => Math.max(-EDGE, Math.min(EDGE, x));

// Solve y(n) = y + n*vy - g*n*(n-1)/2 using the same order as physics().
// A short downward chop and a high launcher now reach horizontal at touchdown.
function fallFrames(f: Actor) {
	const speed = f.vy + GRAVITY / 2;
	const t = (speed + Math.sqrt(speed * speed + 2 * GRAVITY * f.y)) / GRAVITY;
	return Math.max(1, Math.ceil(t - 1e-6));
}

function physics(f: Actor) {
	f.x = clamp(f.x + f.vx);
	f.y = Math.max(0, f.y + f.vy);
	if (f.weaponFall && f.y < 1e-6) f.y = 0;
	// Reserve jump controls during the gather without lifting the feet
	// or turning a grounded hit into an aerial juggle.
	f.airborne = f.y > 0 || !!f.gather;
	f.vy = f.airborne
		? f.vy - (f.gather ? 0 : f.jumpTicks ? (f.spring ? VERTICAL_GRAVITY : JUMP_GRAVITY) : GRAVITY)
		: 0;
	if (f.jumpTicks) {
		if (f.airborne) f.jumpTicks++;
		else f.vx = f.jumpTicks = 0;
	}
	const drifting = f.airborne && f.action !== 'hit' && f.action !== 'ko' && f.action !== 'thrown';
	if (!drifting)
		f.vx = f.action === 'jump' ? 0 : f.vx * (f.weaponFall && f.airborne ? 0.927 : 0.82);
}

function makeRoom(left: Actor, right: Actor, gap: number) {
	if (right.x - left.x >= gap) return;
	const mid = Math.max(-EDGE + gap / 2, Math.min(EDGE - gap / 2, (left.x + right.x) / 2));
	left.x = mid - gap / 2;
	right.x = mid + gap / 2;
}

function vaulting(f: Actor) {
	return f.action === 'forward' && f.move?.lift;
}

function separate(a: Actor, b: Actor) {
	const aFirst = a.x < b.x || (a.x === b.x && (a.y <= b.y ? a.facing === 1 : b.facing === -1));
	const left = aFirst ? a : b;
	const right = aFirst ? b : a;
	// Ease out the push boxes near the apex of a jump, provided there is room
	// to land on the other side. Splitting penetration keeps corners symmetric.
	const room = EDGE - Math.max(Math.abs(a.x), Math.abs(b.x));
	const over = Math.max(0, Math.min(1, (Math.abs(a.y - b.y) - 0.3) / 0.59, room / BODY));
	// A dive stays on the near side until it earns a crossover. Keep room
	// for the extended torso even though the feet have left the ground.
	makeRoom(left, right, vaulting(a) || vaulting(b) ? BODY : BODY * (1 - over));
	if (!left.move) left.facing = 1;
	if (!right.move) right.facing = -1;
}

type Outcome = 'counter' | 'armor' | 'parry' | 'evade' | 'block' | 'hit' | 'grab';
interface Contact {
	from: Actor;
	to: Actor;
	result: Outcome;
	key: Attack;
	move: Move;
	height?: Height;
	perfect: boolean;
	zone: boolean;
	pulse: number;
	weaponPerfect: boolean;
	weaponFull: boolean;
	interrupt: boolean;
	punish: boolean;
}

// Only a direct strike or throw that made no contact leaves a punish window.
// A lingering trap and the recovery of a blocked attack have different risks.
function missed(f: Actor) {
	const move = f.move;
	return (
		!!move &&
		!move.trap &&
		!move.counter &&
		!f.strikes &&
		(f.evaded || f.age >= move.startup + move.active)
	);
}

const starlight: Move = { ...moves.jamshid.forward, height: 'high', damage: 5 };
const double: Move = { ...moves.akvan.special, damage: 7 };

function detect(from: Actor, to: Actor, defense: Controls): Contact | undefined {
	if (
		to.action === 'downed' ||
		(to.weaponFall && to.progress >= 1) ||
		to.action === 'rise' ||
		to.recovering ||
		to.grapple ||
		to.juggles >= 2
	)
		return;
	const zone =
		!!from.zone &&
		Math.abs(from.zone.x - to.x) <= from.zone.radius &&
		to.y < (from.id === 'zahak' ? 0.35 : 0.7);
	const move = !zone
		? from.move
		: from.id === 'jamshid'
			? starlight
			: from.id === 'akvan'
				? double
				: moves[from.id].forward;
	if (!move || move.counter) return;
	const key = zone ? (from.id === 'akvan' ? 'special' : 'forward') : (from.action as Attack);
	let pulse = zone ? 0 : from.strikes;
	let height = move.height;
	if (!zone) {
		if (move.trap || from.evaded) return;
		const elapsed = from.age - move.startup;
		if (move.score) {
			pulse = move.score.findIndex(([tick]) => tick === elapsed);
			if (pulse === -1) return;
			height = move.score[pulse][1] ?? height;
		} else {
			if (from.strikes >= (move.pulses ?? 1)) return;
			if (from.strikes ? from.age !== from.nextImpact : elapsed < 0 || elapsed >= move.active)
				return;
		}
		const distance = (to.x - from.x) * from.facing;
		// A wave must cross the target before it can trap them in successive
		// eruptions. Its trailing edge never hits someone who jumped over it.
		if (move.wave && !pulse) {
			const front = (move.wave < 0 ? move.reach : 0) + elapsed * move.wave;
			if (Math.abs(front - distance) > 0.47 || (move.wave > 0 && to.y > 0.85)) return;
		}
		const ember = from.id === 'ezhdeha' && key === 'special' && pulse && from.perfect;
		if (
			distance > move.reach + (ember ? 1.06 : 0) ||
			(distance < 0 && !(key === 'super' && from.id === 'ibn-sina' && -distance <= move.reach))
		)
			return;
		if (height === 'low' && to.y > 0.35) return;
		const elevation = from.y - to.y;
		if (
			key !== 'super' &&
			key !== 'uppercut' &&
			!move.antiAir &&
			(elevation > 1.1 || elevation < -1.03)
		)
			return;
		if (key !== 'super' && height !== 'low') {
			const evade = to.move?.evade;
			if (evade && !move.grab && to.age >= evade[0] && to.age < evade[1]) return;
		}
		if (
			move.grab &&
			((to.airborne && !to.gather) ||
				to.knocked ||
				(to.action === 'hit' && !from.perfect && key !== 'super') ||
				(to.action === 'block' && to.duration))
		)
			return;
	}
	if (height === 'high' && to.crouching) return;
	if (!zone && offLine(from, to, move)) {
		// A committed blade cannot turn back and catch a trailing ankle on
		// the next active tick. A fresh attack can face the new line.
		if (!move.score && !move.pulses) from.evaded = true;
		return;
	}
	const low = height === 'low';
	const weaponFull = key === 'weapon' && from.weaponCharge === 1;
	// Re-evaluate away at contact, after any vault or side switch. An attack
	// or hit reaction cannot hide behind a held direction.
	const away = +defense.right - +defense.left === -to.facing;
	const retreat =
		away &&
		(to.action === 'walk' ||
			to.action === 'crouch' ||
			(to.action === 'dash' && to.moving < 0 && to.age >= DASH_COMMIT));
	const guarding = !to.airborne && (to.action === 'block' || retreat) && low === to.crouching;
	const countering =
		to.move?.counter &&
		to.age < to.move.active &&
		!(low && (to.id === 'sudabeh' || to.id === 'fatemeh-khanum'));
	let result: Outcome = 'hit';
	// Award the dodge only after checking reach and height. Retreating at a
	// distance can bait a miss, but never builds meter or opens a free cancel.
	if (
		!zone &&
		!low &&
		key !== 'super' &&
		to.action === 'dash' &&
		to.moving < 0 &&
		to.age < DASH_COMMIT
	)
		result = 'evade';
	else if (move.grab) result = 'grab';
	else if (key !== 'super' && countering) result = 'counter';
	else if (guarding)
		result =
			key !== 'super' && !to.duration && to.guardTime > 0 && to.guardTime <= 7 ? 'parry' : 'block';
	else if (to.armored && !isSignature(key) && !weaponFull) result = 'armor';
	return {
		from,
		to,
		result,
		key,
		move,
		height,
		zone,
		perfect: zone ? from.chargedTrap : from.perfect,
		pulse,
		weaponPerfect: key === 'weapon' && !!from.weaponPerfect,
		weaponFull,
		interrupt: !!to.move && to.age < to.move.startup,
		punish: result === 'hit' && !isSignature(key) && missed(to)
	};
}

function meter(f: Actor, gain: number) {
	f.meter = Math.min(100, f.meter + gain);
}

function damage(from: Actor, to: Actor, amount: number, scale = true) {
	const chained = to.action === 'hit' || to.action === 'thrown';
	if (!chained || !from.comboTime) from.combo = from.comboDamage = 0;
	// Scale long strings gradually. A jab into a perfect special keeps full value.
	const factor = scale ? Math.max(0.43, 1 - 0.15 * Math.max(0, from.combo - 1)) : 1;
	const dealt = Math.min(to.health, Math.max(1, Math.round(amount * factor)));
	to.health -= dealt;
	from.combo++;
	from.comboDamage += dealt;
	from.comboTime = 48;
}

function hurt(f: Actor, stun: number, push: number, lift = 0, weaponFull = false) {
	f.confirm = f.jumpTicks = 0;
	f.vx = push;
	if (f.gather) f.airborne = false;
	if (f.airborne) {
		// Pop low juggles up slightly, but don't stack another launch on a jump.
		if (f.knocked) f.juggles++;
		if (weaponFull && !f.knocked) f.vy = lift * Math.max(0, 1 - f.y / 0.9);
		else f.vy = f.knocked && f.y < 0.6 && f.juggles < 2 ? 0.048 : Math.min(0, f.vy);
	} else f.vy = lift;
	change(f, 'hit', stun);
	f.knocked ||= lift > 0 || f.airborne;
	if (weaponFull) f.weaponFall = true;
	if (f.weaponFall) {
		f.duration = fallFrames(f);
		f.recoveryDirection = 0;
	}
}

function escape(m: Battle, a: Actor, b: Actor) {
	const sign = a.x < b.x ? 1 : -1;
	for (const f of [a, b]) {
		change(f, 'block', 9);
		f.vx = (f === a ? -sign : sign) * 0.076;
		f.queue = undefined;
		f.confirm = 0;
	}
	emit(m, 'parry', b, (a.x + b.x) / 2);
	m.freeze = Math.max(m.freeze, 6);
}

function grapple(m: Battle, from: Actor, to: Actor) {
	const hold = to.grapple;
	if (!hold) return;
	if (!from.move?.grab) {
		change(to, 'idle');
		return;
	}
	if (!hold.command && to.queue?.command === 'throw') {
		escape(m, from, to);
		return;
	}
	if (to.age < ESCAPE_WINDOW) return;
	const power = from.action === 'super';
	if (power) switchSides(from, to);
	const sign = from.x < to.x ? 1 : -1;
	damage(from, to, hold.damage);
	// Preserve the pose clock across release.
	to.grapple = undefined;
	to.knocked = true;
	to.vx = sign * (hold.timed ? 0.49 : hold.command ? 0.27 : 0.175);
	to.vy = hold.command ? 0.091 : 0.071;
	if (!power) meter(from, 12);
	meter(to, power ? 18 : 10);
	emit(m, 'heavy', from, to.x, 1.03);
	m.freeze = Math.max(m.freeze, 9);
}

function switchSides(a: Actor, b: Actor) {
	const x = a.x;
	a.x = b.x;
	b.x = x;
	a.facing = a.x < b.x ? 1 : -1;
	b.facing = a.facing === 1 ? -1 : 1;
	// A vault exchanges sides near the apex, where normal push boxes
	// shrink. Restore landing space before freezing the impact pose.
	if (vaulting(a)) {
		const clearance = a.id === 'manticore' ? 1.62 : BODY;
		if (a.facing === 1) makeRoom(a, b, clearance);
		else makeRoom(b, a, clearance);
	}
}

function castingMirage(f: Actor) {
	return f.id === 'sudabeh' && f.action === 'down' && f.age === 8;
}

function silkMirage(a: Actor, b: Actor) {
	const caster = castingMirage(a) ? a : castingMirage(b) ? b : null;
	if (!caster) return;
	const target = caster === a ? b : a;
	const gap = (target.x - caster.x) * caster.facing;
	if (
		gap < 0 ||
		gap > MIRAGE_REACH ||
		target.airborne ||
		target.knocked ||
		target.action === 'rise' ||
		target.action === 'downed'
	)
		return;
	if (castingMirage(target)) return switchSides(a, b);
	// Emerge behind the opponent. If the corner is occupied, move them
	// just enough to make room. Committed strikes keep their facing.
	if (EDGE - BODY < target.x * caster.facing) target.x = (EDGE - BODY) * caster.facing;
	caster.x = target.x + caster.facing * BODY;
	caster.facing = caster.facing === 1 ? -1 : 1;
}

function resolve(m: Battle, h: Contact, trade = false) {
	const { from, to, move, height, key, zone, result, perfect, pulse } = h;
	const basic = !isSignature(key);
	const end =
		h.weaponPerfect || (basic && from.chainStep === 3 && !zone) ? forms[from.id].impact : undefined;
	const power = key === 'super';
	const sign = from.x === to.x ? from.facing : from.x < to.x ? 1 : -1;
	const ground = height === 'low' || (power && (from.id === 'rostam' || from.id === 'kaveh'));
	const juggle = to.knocked && (key === 'punch' || key === 'uppercut' || key === 'cross');
	const y = juggle ? juggleHeight(to) : to.y + (ground ? 0.32 : to.crouching ? 0.88 : 1.32);
	const guarding = result === 'block' || result === 'parry' || result === 'counter';
	let x =
		to.x -
		sign *
			(guarding
				? result === 'counter' && to.id === 'ibn-sina'
					? 0.8
					: 0.5
				: juggle
					? 0.12
					: 0.24);
	if (result === 'evade') {
		// Commit the entire swing to the miss so a lingering active frame cannot
		// catch the defender returning. Keep both fighters' animations running.
		if (from.move === move) from.evaded = true;
		to.dashSpeed *= 0.15;
		to.confirm = CONFIRM;
		meter(to, 10);
		emit(m, 'parry', to, x, y, false, key);
		m.freeze = Math.max(m.freeze, 8);
		return;
	}
	if (zone) from.zone = undefined;
	else if (from.move === move) {
		from.strikes++;
		from.nextImpact = from.age + (move.interval ?? 0);
	}
	if (result === 'grab') {
		if (
			key === 'throw' &&
			((to.action === 'throw' && to.age < basics.throw.startup) || to.throwBreak)
		) {
			escape(m, from, to);
			return;
		}
		if (to.action !== 'hit') from.combo = from.comboDamage = 0;
		to.vx = to.vy = to.confirm = 0;
		to.queue = undefined;
		change(to, 'thrown', ESCAPE_WINDOW + 22);
		to.grapple = {
			command: key !== 'throw',
			damage: move.damage + (perfect ? 4 : 0),
			timed: perfect
		};
		m.freeze = Math.max(m.freeze, 3);
		return;
	}
	if (result === 'counter' || result === 'parry') {
		const countering = result === 'counter';
		const reply = moves[to.id].special;
		const pull = countering && to.id === 'sudabeh';
		const sight = countering && to.id === 'jamshid';
		if (countering) damage(to, from, reply.damage);
		if (sight) to.mark = from.x;
		hurt(
			from,
			countering ? 22 : 15,
			sign * (pull ? 0.14 : countering && !sight ? -0.115 : -0.035),
			countering && !pull && !sight ? 0.052 : 0
		);
		if (countering) {
			to.age = reply.active;
			if (to.id === 'kaveh') to.heat = Math.max(1, to.heat);
		} else to.confirm = CONFIRM;
		meter(to, 15);
		emit(m, 'parry', to, x, y, false, key);
		m.freeze = Math.max(m.freeze, 8);
		return;
	}
	const pulses = move.score?.length ?? move.pulses ?? 1;
	const last = pulse === pulses - 1;
	if (key === 'down' && from.id === 'kaveh') from.heat = Math.min(2, from.heat + 1);
	if (result === 'block') {
		if (key === 'weapon') from.weaponGuardAt = from.age;
		const low = to.crouching;
		change(to, 'block', power ? 17 : basic ? 7 : 11);
		to.crouching = low;
		to.vx = sign * (last ? (power ? 0.16 : h.weaponFull ? 0.103 : 0.035) : 0);
		if (!basic && (last || pulse < 3))
			to.health = Math.min(to.health, Math.max(1, to.health - (power && last ? 5 : 1)));
		if (last) {
			meter(to, 7);
			meter(from, power ? 0 : 4);
		}
		emit(m, 'block', to, x, y, false, key);
		m.freeze = Math.max(m.freeze, 4);
		return;
	}
	const portion = Math.floor(move.damage / pulses);
	const echo = perfect && move.beat && (from.id === 'barbad' || from.id === 'fatemeh-khanum');
	const amount = echo
		? last
			? 4
			: move.damage
		: portion + (last ? (move.damage % pulses) + (perfect ? 4 : 0) : 0);
	if (result === 'armor') {
		to.armored = false;
		to.health = Math.max(0, to.health - Math.ceil(amount / 2));
	} else {
		const snared =
			(zone && from.id === 'zahak') || (key === 'down' && from.id === 'fatemeh-khanum');
		const pull =
			(key === 'forward' && from.id === 'anahita') ||
			(from.id === 'rudabeh' && (key === 'down' || (key === 'special' && perfect)));
		const crumple = key === 'down' && from.id === 'div-e-sepid' && to.chill && !to.airborne;
		const vertical = key === 'uppercut' || (key === 'down' && from.id === 'rostam');
		if (crumple) to.chill = 0;
		if (end === 'heat') from.heat = Math.min(2, from.heat + 1);
		if (end === 'frost') to.chill = 150;
		if (end === 'mark') from.mark = to.x;
		if ((end === 'drain' || (key === 'down' && from.id === 'ibn-sina')) && !trade) {
			const stolen = Math.min(20, to.meter, 100 - from.meter);
			to.meter -= stolen;
			meter(from, stolen);
		}
		// Trading a hit stops a side switch. Both knockbacks must use the
		// same orientation, regardless of which side the resolver visits first.
		const swap =
			!trade &&
			((end === 'switch' && !to.knocked && !to.airborne) ||
				(zone && from.id === 'sudabeh' && to.action === 'dash') ||
				(from.id === 'anahita' && key === 'special' && perfect) ||
				(from.id === 'akvan' && (power || (key === 'forward' && to.action === 'dash'))) ||
				(key === 'forward' &&
					perfect &&
					(from.id === 'rudabeh' || (from.id === 'manticore' && move.beat))));
		const tether = pull && key === 'special';
		const stun = !last
			? 13
			: power
				? 32
				: crumple
					? 42
					: tether
						? 26
						: snared
							? 24
							: key === 'punch'
								? 16
								: 19;
		const drive = key === 'down' && (from.id === 'ezhdeha' || from.id === 'simurgh');
		let push = basic ? 0.034 : 0.115;
		// Contact was captured before either fighter could interrupt a trade.
		// A side switch transfers force away from the new front foot.
		if (h.weaponFull) push = (swap ? -1 : 1) * weaponPush(from.id, h.weaponPerfect);
		else if (power && from.id === 'akvan') push = -0.24;
		else if (!last || snared || swap || crumple) push = 0;
		else if (drive) push = 0.29;
		else if (pull) push = -0.34;
		else if (power) push = 0.22;
		else if (end === 'drive') push = 0.24;
		else if (end === 'tether') push = -0.09;
		else if (key === 'weapon' && !from.technique) push = 0.061 + 0.094 * (from.weaponCharge ?? 0);
		else if (from.chainStep && from.chainStep < 3 && key === 'roundhouse') push = 0.068;
		else if (key === 'roundhouse') push = 0.16;
		else if (vertical) push = 0.02;
		else if (
			from.id === 'jamshid' &&
			(key === 'down' || (from.mark !== undefined && key === 'forward'))
		)
			push = 0.042;
		const tail = from.id === 'ezhdeha' && key === 'forward' && Math.abs(from.x - to.x) >= 2.24;
		const lift = !last ? 0 : tail ? 0.061 : (move.launch ?? (power ? 0.095 : 0));
		const opening = (h.interrupt && !power) || h.punish;
		const antiAir = key === 'down' && move.antiAir && from.id === 'zahak' && to.airborne && !pulse;
		damage(from, to, amount + (opening ? 2 : 0) + (antiAir ? 4 : 0), !power);
		hurt(to, stun + (opening ? 4 : 0), sign * push, lift, h.weaponFull);
		if (height === 'low') to.reaction = 'sweep';
		else if (h.weaponFull && end === 'launch') to.reaction = 'rising';
		else if (h.weaponFull && (end === 'tether' || end === 'drain')) to.reaction = 'body';
		else if (key === 'cross' || key === 'roundhouse' || key === 'weapon') to.reaction = 'cross';
		else if (vertical || lift > 0) to.reaction = 'rising';
		else if (key === 'kick' || crumple || (key === 'forward' && from.id === 'rostam'))
			to.reaction = 'body';
		else to.reaction = 'high';
		if (swap) {
			switchSides(from, to);
			x = to.x + sign * 0.24;
		}
		if (from.id === 'jamshid' && key === 'down') from.mark = to.x;
		if (from.id === 'manticore' && (key === 'down' || key === 'special')) from.mark = to.x;
		if (from.id === 'div-e-sepid' && key === 'forward') to.chill = 150;
		// The defender is invulnerable after two airborne follow-ups.
		// Don't invite another attack into the protected landing.
		if (basic && !end && !h.weaponFull && from.action !== 'hit' && to.juggles < 2)
			from.confirm = CONFIRM;
		if (from.action !== 'hit' && perfect && from.id === 'gordafarid' && key === 'special')
			from.vx = -sign * 0.06;
	}
	if (last) {
		meter(from, power ? 0 : basic ? 10 : 13);
		meter(to, power ? 18 : basic ? 7 : 10);
	}
	const heavy = !!end || !basic || key === 'uppercut' || key === 'roundhouse' || key === 'weapon';
	emit(m, heavy ? 'heavy' : 'hit', from, x, y, h.punish, key);
	m.freeze = Math.max(
		m.freeze,
		!last
			? 4
			: power
				? 16
				: h.weaponPerfect
					? 12
					: end || h.weaponFull
						? 11
						: heavy || h.punish
							? 8
							: 5
	);
	if (from.id === 'simurgh' && key === 'forward' && perfect && !trade) {
		from.rebound = true;
		from.vx = -sign * 0.023;
		from.vy = 0.068;
	}
}

function finish(m: Battle) {
	const [a, b] = m.fighters;
	m.winner = a.health === b.health ? null : a.health > b.health ? 0 : 1;
	if (m.winner !== null) m.fighters[m.winner].wins++;
	m.phase = 'ko';
	m.phaseFrame = m.freeze = 0;
	for (const f of m.fighters) {
		change(f, m.winner === f.side ? 'victory' : 'ko');
		if (f.weaponFall) f.duration = fallFrames(f);
		f.zone = undefined;
		f.mark = undefined;
		f.timing = f.confirm = 0;
	}
	emit(m, 'ko', m.fighters[m.winner ?? 0]);
}

function betweenRounds(m: Battle) {
	if (m.phase === 'ready') {
		if (m.phaseFrame === 1) emit(m, 'ready', m.fighters[0]);
		if (m.phaseFrame >= (m.round === 1 ? FIRST_INTRO_FRAMES : READY_FRAMES)) {
			m.phase = 'fight';
			m.phaseFrame = 0;
			emit(m, 'fight', m.fighters[0]);
		}
		return;
	}
	for (const f of m.fighters) {
		physics(f);
		f.progress = Math.min(1, m.phaseFrame / (f.weaponFall ? f.duration : 38));
	}
	const complete = m.winner !== null && m.fighters[m.winner].wins >= 2;
	if (m.phaseFrame === (complete ? VICTORY_FRAMES : KO_FRAMES)) {
		const [a, b] = m.fighters;
		if (complete && m.winner !== null) {
			m.phase = 'over';
			emit(m, 'win', m.fighters[m.winner]);
		} else {
			m.round++;
			m.phase = 'ready';
			m.phaseFrame = 0;
			m.winner = null;
			m.clock = ROUND_TIME * FPS;
			m.seconds = ROUND_TIME;
			m.fighters = [spawn(a.id, 0, a.wins), spawn(b.id, 1, b.wins)];
		}
	}
}

/** One simulation tick. Consume events before advancing again, including on catch-up frames. */
export function step(m: Battle, inputs: [Controls, Controls]): void {
	m.events.length = 0;
	if (m.phase === 'over') return;
	m.frame++;
	m.phaseFrame++;
	const [a, b] = m.fighters;
	if (m.phase !== 'fight') {
		for (const f of m.fighters) f.time += 1 / FPS;
		betweenRounds(m);
		return;
	}
	capture(m, a, inputs[0]);
	capture(m, b, inputs[1]);
	if (m.freeze > 0) {
		m.freeze--;
		return;
	}
	// Judge both prompts before either hit reaction has advanced a tick.
	// Otherwise the fighter on the right loses the last frame of each link.
	const leftLink = queuedLink(m, a),
		rightLink = queuedLink(m, b);
	act(m, a, inputs[0], leftLink);
	act(m, b, inputs[1], rightLink);
	silkMirage(a, b);
	separate(a, b);
	for (const f of m.fighters) {
		if ((f.action === 'super' || f.action === 'down') && f.age === f.move?.startup) {
			if (f.id === 'ibn-sina') m.fighters[1 - f.side].zone = undefined;
			if (f.id === 'kaveh' && f.action === 'super') f.heat = 2;
		}
		if (f.grapple) grapple(m, m.fighters[1 - f.side], f);
	}
	// Snapshot BOTH contacts before changing either actor. This preserves trades and double KOs.
	const left = detect(a, b, inputs[1]);
	const right = detect(b, a, inputs[0]);
	// A clean strike beats a throw. Simultaneous grabs push both fighters apart.
	if (left?.result === 'grab' && right?.result === 'grab') {
		escape(m, a, b);
	} else if (right?.result === 'grab' && left) resolve(m, left);
	else if (left?.result === 'grab' && right) resolve(m, right);
	else {
		// Apply counters after old traps so their knockback wins either way.
		if (left && left.result !== 'counter' && left.result !== 'parry') resolve(m, left, !!right);
		if (right) resolve(m, right, !!left);
		if (left && (left.result === 'counter' || left.result === 'parry')) resolve(m, left, !!right);
	}
	for (const f of m.fighters) {
		if (f.id === 'manticore' && f.mark !== undefined) f.mark = m.fighters[1 - f.side].x;
		const remaining = (f.move?.startup ?? 0) - f.age;
		const beat = f.move?.beat;
		f.beat =
			!f.perfect &&
			remaining > 0 &&
			remaining <= BEAT_WINDOW &&
			(beat !== 'release' || f.pressed & 8)
				? beat
				: undefined;
		f.timing = f.beat ? remaining / BEAT_WINDOW : f.confirm / CONFIRM;
	}
	m.seconds = Math.ceil(--m.clock / FPS);
	if (!a.health || !b.health || !m.clock) finish(m);
}
