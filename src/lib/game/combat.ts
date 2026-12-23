import type { Action, Controls, EventKind, FighterId, FighterState, Match, Side } from './types';

export const FPS = 60;
export const READY_FRAMES = 75;
export const KO_FRAMES = 110;
const ROUND_TIME = 60;
const CONFIRM = 21;
const EDGE = 4;
const BODY = 1.18;
const GRAVITY = 0.006;

type Attack = 'punch' | 'kick' | 'special' | 'forward' | 'super';
type Command = Attack | 'jump';
type Height = 'mid' | 'high' | 'low' | 'overhead';
type Move = {
	startup: number;
	active: number;
	recovery: number;
	damage: number;
	reach: number;
	height?: Height;
	advance?: number;
	lift?: number;
	counter?: boolean;
	trap?: number;
};

// Ticks, measured from the first frame of the attack. Reach includes the defender's radius.
const punch: Move = { startup: 6, active: 3, recovery: 8, damage: 4, reach: 1.3, advance: 0.08 };
const kick: Move = { startup: 10, active: 4, recovery: 13, damage: 6, reach: 1.46, advance: 0.16 };
const sweep: Move = { ...kick, height: 'low', damage: 6 };
const counter: Move = {
	startup: 0,
	active: 15,
	recovery: 16,
	damage: 9,
	reach: 1.7,
	counter: true
};
const riposte: Move = {
	startup: 8,
	active: 5,
	recovery: 13,
	damage: 9,
	reach: 1.85,
	advance: 0.35
};
const moves: Record<FighterId, Record<'special' | 'forward' | 'super', Move>> = {
	rostam: {
		special: counter,
		forward: { startup: 16, active: 6, recovery: 21, damage: 9, reach: 1.48, advance: 1.06 },
		super: { startup: 18, active: 10, recovery: 22, damage: 23, reach: 3.35 }
	},
	zahak: {
		special: { startup: 13, active: 5, recovery: 18, damage: 8, reach: 2.67, height: 'high' },
		forward: {
			startup: 15,
			active: 5,
			recovery: 20,
			damage: 8,
			reach: 1.55,
			height: 'low',
			trap: 0.78
		},
		super: { startup: 18, active: 8, recovery: 23, damage: 21, reach: 3.65 }
	},
	gordafarid: {
		special: {
			startup: 12,
			active: 6,
			recovery: 15,
			damage: 9,
			reach: 1.65,
			advance: 0.8,
			lift: 0.076,
			height: 'overhead'
		},
		forward: {
			startup: 11,
			active: 6,
			recovery: 15,
			damage: 8,
			reach: 1.57,
			advance: 0.55,
			height: 'low'
		},
		super: {
			startup: 15,
			active: 8,
			recovery: 18,
			damage: 24,
			reach: 1.8,
			advance: 1.1,
			lift: 0.093
		}
	},
	'ibn-sina': {
		special: counter,
		forward: { startup: 16, active: 4, recovery: 21, damage: 8, reach: 2.25, trap: 0.95 },
		super: { startup: 17, active: 9, recovery: 21, damage: 21, reach: 3.35 }
	}
};
const speeds: Record<FighterId, number> = {
	rostam: 0.046,
	zahak: 0.05,
	gordafarid: 0.057,
	'ibn-sina': 0.052
};

interface Actor extends FighterState {
	side: Side;
	vx: number;
	vy: number;
	age: number;
	duration: number;
	move?: Move;
	connected: boolean;
	armored: boolean;
	perfect: boolean;
	chargedTrap: boolean;
	queue?: { command: Command; low: boolean; timed: boolean };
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
		health: 100,
		meter: 20,
		timing: 0,
		age: 0,
		duration: 0,
		connected: false,
		armored: false,
		perfect: false,
		chargedTrap: false,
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

function emit(m: Battle, type: EventKind, f: Actor, x = f.x, y = f.y + 1) {
	m.events.push({ type, side: f.side, x, y });
}

function change(f: Actor, action: Action, duration = 0) {
	f.action = action;
	f.duration = duration;
	f.age = f.progress = 0;
	f.moving = 0;
	f.crouching = false;
	f.move = undefined;
	f.perfect = f.connected = f.armored = false;
}

function capture(f: Actor, input: Controls) {
	// Buffer the direction with the button so releasing the stick during hitstop
	// cannot turn a forward special into a neutral one.
	const mask =
		+input.up |
		(+input.punch << 1) |
		(+input.kick << 2) |
		(+input.special << 3) |
		(+input.super << 4);
	const edges = mask & ~f.pressed;
	f.pressed = mask;
	const forward = f.facing === 1 ? input.right : input.left;
	let command: Command | undefined;
	if (edges & 16 && f.meter === 100) command = 'super';
	else if (edges & 8) command = forward ? 'forward' : 'special';
	else if (edges & 4) command = 'kick';
	else if (edges & 2) command = 'punch';
	else if (edges & 1) command = 'jump';
	if (command) {
		f.queue = { command, low: input.down, timed: f.confirm > 0 };
		f.buffer = 8;
	}
}

function attack(m: Battle, f: Actor, key: Attack, low: boolean, perfect: boolean) {
	const basic = key === 'punch' || key === 'kick';
	let data = key === 'punch' ? punch : key === 'kick' ? (low ? sweep : kick) : moves[f.id][key];
	if (perfect && data.counter) data = riposte;
	change(f, key, data.startup + data.active + data.recovery);
	f.move = data;
	f.perfect = perfect;
	f.armored = key === 'super' || (key === 'forward' && f.id === 'rostam');
	f.crouching = low && basic;
	f.confirm = 0;
	if (key === 'super') f.meter = 0;
	if (data.lift && !f.airborne) f.vy = data.lift;
	emit(m, key, f);
	if (perfect) emit(m, 'perfect', f);
}

function act(m: Battle, f: Actor, c: Controls) {
	f.time += 1 / FPS;
	f.age++;
	f.guardTime = c.block ? f.guardTime + 1 : 0;
	if (f.duration && f.age >= f.duration) change(f, 'idle');
	const direction = +c.right - +c.left;
	const pending = f.queue;
	if (pending) {
		const { command, low, timed } = pending;
		// A blind buffer before impact cannot earn a perfect follow-up.
		const cancel = timed && f.confirm > 0 && (command === 'special' || command === 'forward');
		if (command === 'jump') {
			if (!f.duration && !f.airborne) {
				change(f, 'jump');
				f.confirm = 0;
				f.vy = 0.119;
				f.vx = direction * 0.057;
				f.queue = undefined;
				emit(m, 'jump', f);
			}
		} else if (
			cancel ||
			(!f.duration && (!f.airborne || command === 'punch' || command === 'kick'))
		) {
			attack(m, f, command, low && !f.airborne, cancel);
			f.queue = undefined;
		}
	}
	if (f.buffer > 0 && --f.buffer === 0) f.queue = undefined;
	if (f.confirm > 0) f.confirm--;
	if (!f.duration && f.vy <= 0 && !f.airborne) {
		const action = c.block ? 'block' : c.down ? 'crouch' : direction ? 'walk' : 'idle';
		if (f.action !== action) change(f, action);
		f.crouching = c.down;
		if (action === 'walk') {
			f.moving = direction * f.facing;
			f.x += direction * speeds[f.id] * (f.moving < 0 ? 0.78 : 1);
		}
	} else if (!f.duration && f.action !== 'jump') change(f, 'jump');
	if (f.zone && (f.zone.life -= 1 / 84) <= 0) f.zone = undefined;
	if (f.move) {
		const move = f.move;
		if (f.age >= move.startup) f.armored = false;
		if (move.advance && f.age < move.startup) {
			f.x += (f.facing * move.advance) / move.startup;
		}
		if (f.age === move.startup && move.trap) {
			f.zone = { x: clamp(f.x + f.facing * move.reach), radius: move.trap, life: 1 };
			f.chargedTrap = f.perfect;
		}
	}
	physics(f);
	f.progress = f.duration
		? f.age / f.duration
		: f.airborne
			? Math.max(0, Math.min(1, 0.5 - f.vy / 0.238))
			: 0;
}

const clamp = (x: number) => Math.max(-EDGE, Math.min(EDGE, x));
function physics(f: Actor) {
	f.x = clamp(f.x + f.vx);
	f.y = Math.max(0, f.y + f.vy);
	f.airborne = f.y > 0;
	f.vy = f.airborne ? f.vy - GRAVITY : 0;
	const drifting = f.airborne && f.action !== 'hit' && f.action !== 'ko';
	if (!drifting) f.vx = f.action === 'jump' ? 0 : f.vx * 0.82;
}

function separate(a: Actor, b: Actor) {
	const aFirst = a.x < b.x || (a.x === b.x && (a.y <= b.y ? a.facing === 1 : b.facing === -1));
	const left = aFirst ? a : b;
	const right = aFirst ? b : a;
	// Ease out the push boxes near the apex of a jump, provided there is room
	// to land on the other side. Splitting penetration keeps corners symmetric.
	const room = EDGE - Math.max(Math.abs(a.x), Math.abs(b.x));
	const over = Math.max(0, Math.min(1, (Math.abs(a.y - b.y) - 0.3) / 0.59, room / BODY));
	const gap = BODY * (1 - over);
	if (right.x - left.x < gap) {
		const mid = Math.max(-EDGE + gap / 2, Math.min(EDGE - gap / 2, (left.x + right.x) / 2));
		left.x = mid - gap / 2;
		right.x = mid + gap / 2;
	}
	if (!left.move) left.facing = 1;
	if (!right.move) right.facing = -1;
}

type Outcome = 'counter' | 'armor' | 'parry' | 'block' | 'hit';
interface Contact {
	from: Actor;
	to: Actor;
	result: Outcome;
	key: Attack;
	move: Move;
	perfect: boolean;
	zone: boolean;
}

function detect(from: Actor, to: Actor): Contact | undefined {
	const zone =
		!!from.zone &&
		Math.abs(from.zone.x - to.x) <= from.zone.radius &&
		to.y < (from.id === 'zahak' ? 0.35 : 0.7);
	const move = zone ? moves[from.id].forward : from.move;
	if (!move || move.counter) return;
	const key = zone ? 'forward' : (from.action as Attack);
	if (!zone) {
		if (
			move.trap ||
			from.connected ||
			from.age < move.startup ||
			from.age >= move.startup + move.active
		)
			return;
		const distance = (to.x - from.x) * from.facing;
		const height = from.y - to.y;
		if (
			distance > move.reach ||
			(distance < 0 && !(key === 'super' && from.id === 'ibn-sina' && -distance <= move.reach))
		)
			return;
		if (move.height === 'high' && to.crouching) return;
		if (move.height === 'low' && to.y > 0.35) return;
		if (key !== 'super' && move.height !== 'overhead' && (height > 0.95 || height < -1.03)) return;
	}
	const guarding =
		to.action === 'block' &&
		!((move.height === 'low' && !to.crouching) || (move.height === 'overhead' && to.crouching));
	const countering = to.move?.counter && to.age < to.move.active;
	let result: Outcome = 'hit';
	if (key !== 'super' && countering) result = 'counter';
	else if (guarding)
		result = key !== 'super' && !to.duration && to.guardTime <= 7 ? 'parry' : 'block';
	else if (to.armored && (key === 'kick' || key === 'punch')) result = 'armor';
	return { from, to, result, key, move, zone, perfect: zone ? from.chargedTrap : from.perfect };
}

function meter(f: Actor, gain: number) {
	f.meter = Math.min(100, f.meter + gain);
}
function hurt(f: Actor, hp: number, stun: number, push: number, lift = 0) {
	f.health = Math.max(0, f.health - hp);
	f.confirm = 0;
	f.vx = push;
	// Never stack a launch on top of a jump and send the model out of frame.
	f.vy = f.airborne ? Math.min(0, f.vy) : lift;
	change(f, 'hit', stun);
}

function resolve(m: Battle, h: Contact) {
	const { from, to, move, key, zone, result, perfect } = h;
	const basic = key === 'punch' || key === 'kick';
	const power = key === 'super';
	const sign = from.x === to.x ? from.facing : from.x < to.x ? 1 : -1;
	const ground = move.height === 'low' || (power && from.id === 'rostam');
	const y = to.y + (ground ? 0.32 : to.crouching ? 0.88 : 1.32);
	const guarding = result === 'block' || result === 'parry' || result === 'counter';
	const x =
		to.x - sign * (guarding ? (result === 'counter' && to.id === 'ibn-sina' ? 0.8 : 0.5) : 0.24);
	if (zone) from.zone = undefined;
	else from.connected = true;
	if (result === 'counter' || result === 'parry') {
		const countering = result === 'counter';
		hurt(
			from,
			countering ? counter.damage : 0,
			countering ? 22 : 15,
			-sign * (countering ? 0.115 : 0.035),
			countering ? 0.052 : 0
		);
		if (countering) to.age = counter.active;
		else to.confirm = CONFIRM;
		meter(to, 15);
		emit(m, 'parry', to, x, y);
		m.freeze = Math.max(m.freeze, 8);
		return;
	}
	if (result === 'block') {
		const low = to.crouching;
		change(to, 'block', power ? 17 : basic ? 7 : 11);
		to.crouching = low;
		to.vx = sign * (power ? 0.16 : 0.035);
		if (!basic) to.health = Math.min(to.health, Math.max(1, to.health - (power ? 5 : 1)));
		meter(to, 7);
		meter(from, power ? 0 : 4);
		emit(m, 'block', to, x, y);
		m.freeze = Math.max(m.freeze, 4);
		return;
	}
	const damage = move.damage + (perfect ? 4 : 0);
	if (result === 'armor') {
		to.armored = false;
		to.health = Math.max(0, to.health - Math.ceil(damage / 2));
	} else {
		const snared = zone && from.id === 'zahak';
		const stun = power ? 32 : snared ? 24 : basic ? (key === 'punch' ? 12 : 16) : 19;
		const push = snared ? 0 : power ? 0.22 : basic ? 0.046 : 0.115;
		const lift = power ? 0.095 : move.height === 'low' && !snared ? 0.046 : 0;
		hurt(to, damage, stun, sign * push, lift);
		if (basic && from.action !== 'hit') from.confirm = CONFIRM;
		if (from.action !== 'hit' && !zone && perfect && from.id === 'gordafarid' && key === 'special')
			from.vx = -sign * 0.06;
	}
	meter(from, power ? 0 : basic ? 10 : 13);
	meter(to, power ? 18 : basic ? 7 : 10);
	emit(m, basic ? 'hit' : 'heavy', from, x, y);
	m.freeze = Math.max(m.freeze, power ? 12 : basic ? 5 : 8);
}

function finish(m: Battle) {
	const [a, b] = m.fighters;
	m.winner = a.health === b.health ? null : a.health > b.health ? 0 : 1;
	if (m.winner !== null) m.fighters[m.winner].wins++;
	m.phase = 'ko';
	m.phaseFrame = m.freeze = 0;
	for (const f of m.fighters) {
		change(f, m.winner === f.side ? 'victory' : 'ko');
		f.zone = undefined;
		f.timing = f.confirm = 0;
	}
	emit(m, 'ko', m.fighters[m.winner ?? 0]);
}

function betweenRounds(m: Battle) {
	if (m.phase === 'ready') {
		if (m.phaseFrame === 1) emit(m, 'ready', m.fighters[0]);
		if (m.phaseFrame === READY_FRAMES) {
			m.phase = 'fight';
			m.phaseFrame = 0;
			emit(m, 'fight', m.fighters[0]);
		}
		return;
	}
	for (const f of m.fighters) {
		physics(f);
		f.progress = Math.min(1, m.phaseFrame / 38);
	}
	if (m.phaseFrame === KO_FRAMES) {
		const [a, b] = m.fighters;
		if (m.winner !== null && m.fighters[m.winner].wins >= 2) {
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
	capture(a, inputs[0]);
	capture(b, inputs[1]);
	if (m.freeze > 0) {
		m.freeze--;
		return;
	}
	act(m, a, inputs[0]);
	act(m, b, inputs[1]);
	separate(a, b);
	for (const f of m.fighters) {
		if (f.action === 'super' && f.id === 'ibn-sina' && f.age === f.move?.startup)
			m.fighters[1 - f.side].zone = undefined;
	}
	// Snapshot BOTH contacts before changing either actor. This preserves trades and double KOs.
	const left = detect(a, b);
	const right = detect(b, a);
	// A counter and its owner's previously laid trap can both land on one tick.
	// Apply the counter last so it always supplies the resulting knockback.
	if (left && left.result !== 'counter' && left.result !== 'parry') resolve(m, left);
	if (right) resolve(m, right);
	if (left && (left.result === 'counter' || left.result === 'parry')) resolve(m, left);
	for (const f of m.fighters) f.timing = f.confirm / CONFIRM;
	m.seconds = Math.ceil(--m.clock / FPS);
	if (!a.health || !b.health || !m.clock) finish(m);
}
