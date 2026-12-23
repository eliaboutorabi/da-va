import { describe, expect, it } from 'vitest';
import {
	AIR_RECOVERY_COST,
	createMatch,
	FPS,
	FIRST_INTRO_FRAMES,
	KO_FRAMES,
	VICTORY_FRAMES,
	READY_FRAMES,
	SUPER_FREEZE,
	step,
	type Battle
} from './combat';
import { createCpu } from './cpu';
import { moves } from './moves';
import { ids, neutral, type Controls, type FighterId } from './types';

const none = neutral();
const presses = (keys: Partial<Controls>) => ({ ...neutral(), ...keys });
const punch = presses({ punch: true });
const kick = presses({ kick: true });
const special = presses({ special: true });
const forward = presses({ special: true, right: true });
const guard = presses({ block: true });
const duck = presses({ down: true });
const lowGuard = presses({ block: true, down: true });
const downSpecial = presses({ down: true, special: true });
function ticks(m: Battle, count: number, a = none, b = none) {
	for (let i = 0; i < count; i++) step(m, [a, b]);
}
function duel(id: FighterId = 'rostam', spacing = 1, opponent: FighterId = 'zahak') {
	const m = createMatch(id, opponent);
	ticks(m, FIRST_INTRO_FRAMES);
	m.fighters[0].x = -spacing / 2;
	m.fighters[1].x = spacing / 2;
	return m;
}

describe('Fixed-step rules', () => {
	it('gates the intro and advances the clock exactly once per live tick', () => {
		const m = createMatch('rostam', 'zahak');
		ticks(m, FIRST_INTRO_FRAMES, punch, special);
		expect(m.events.map((e) => e.type)).toEqual(['fight']);
		expect(m.fighters.map((f) => f.action)).toEqual(['idle', 'idle']);
		ticks(m, FPS - 1);
		expect(m.seconds).toBe(60);
		ticks(m, 1);
		expect(m.seconds).toBe(59);
	});
	it('locks one hit to the first active frame, never the startup or hitstop', () => {
		const m = duel();
		ticks(m, 6, punch);
		expect(m.fighters[1].health).toBe(100);
		ticks(m, 1, punch);
		expect(m.events.map((e) => e.type)).toEqual(['hit']);
		const { clock, freeze } = m;
		const hp = m.fighters[1].health;
		expect(hp).toBeLessThan(100);
		ticks(m, freeze, punch);
		expect(m.events).toEqual([]);
		expect(m.clock).toBe(clock);
		ticks(m, 45, punch);
		expect(m.fighters[1].health).toBe(hp);
	});
	it('allows a jump over the other fighter and turns on landing', () => {
		const m = duel();
		ticks(m, 20, presses({ right: true, up: true }));
		expect(m.fighters[0].y).toBeGreaterThan(1);
		ticks(m, 24);
		expect(m.fighters[0].x).toBeGreaterThan(m.fighters[1].x);
		expect(m.fighters[0]).toMatchObject({ airborne: false, facing: -1, y: 0 });
		expect(m.fighters[1].facing).toBe(1);
	});
	it('keeps both bodies inside the arena when one pushes into a corner', () => {
		const m = duel();
		ticks(m, 250, presses({ right: true }));
		expect(m.fighters[1].x).toBe(4);
		expect(m.fighters[1].x - m.fighters[0].x).toBeCloseTo(1.18);
	});
	it('resolves trades symmetrically before deciding the round', () => {
		const m = duel();
		ticks(m, 7, punch, punch);
		expect(m.fighters[0].health).toBe(m.fighters[1].health);
		expect(m.fighters.map((f) => f.timing)).toEqual([0, 0]);
		ticks(m, 30);
		for (const f of m.fighters) f.health = 1;
		ticks(m, 11, kick, kick);
		expect(m.phase).toBe('ko');
		expect(m.winner).toBeNull();
		expect(m.fighters.map((f) => f.health)).toEqual([0, 0]);
		expect(m.fighters.map((f) => f.wins)).toEqual([0, 0]);
	});
	it('supports a time win and a KO in a first-to-two match with one ready call per round', () => {
		const m = duel();
		m.fighters[1].health = 50;
		ticks(m, FPS * 60);
		expect(m.phase).toBe('ko');
		expect(m.fighters[0].wins).toBe(1);
		ticks(m, KO_FRAMES);
		expect(m.round).toBe(2);
		expect(m.phase).toBe('ready');
		expect(m.fighters[1].health).toBe(100);
		let calls = 0;
		for (let i = 0; i < READY_FRAMES; i++) {
			ticks(m, 1);
			if (m.events.some((e) => e.type === 'ready')) calls++;
		}
		expect(calls).toBe(1);
		m.fighters[1].health = 1;
		ticks(m, 17, forward);
		expect(m.winner).toBe(0);
		ticks(m, KO_FRAMES);
		expect(m.phase).toBe('ko');
		ticks(m, VICTORY_FRAMES - KO_FRAMES);
		expect(m.phase).toBe('over');
		expect(m.events.map((e) => e.type)).toEqual(['win']);
		ticks(m, 1);
		expect(m.events).toEqual([]);
	});
});
describe('Timing and defense', () => {
	it('requires a new special press after impact, not a pre-buffered guess', () => {
		const m = duel();
		ticks(m, 1, punch);
		ticks(m, 1, special);
		ticks(m, 5);
		expect(m.fighters[0].timing).toBe(1);
		ticks(m, m.freeze + 1);
		expect(m.fighters[0].action).toBe('punch');
		expect(m.events).toEqual([]);
	});
	it('keeps an airborne super victim inside the normal jump envelope', () => {
		const m = duel();
		m.fighters[0].meter = 100;
		ticks(m, 1, presses({ super: true }), presses({ up: true }));
		expect(m.freeze).toBe(SUPER_FREEZE);
		ticks(m, SUPER_FREEZE + 18);
		expect(m.fighters[1].action).toBe('hit');
		ticks(m, 28);
		expect(m.fighters[1].y).toBeLessThan(1.25);
	});
	it('uses identical counter stun when a previously laid mist hits simultaneously on either side', () => {
		for (const side of [0, 1]) {
			const m = duel('ibn-sina', 1, 'ibn-sina');
			const guard = m.fighters[side],
				puncher = m.fighters[1 - side];
			const inputs: [Controls, Controls] = side === 0 ? [special, punch] : [punch, special];
			ticks(m, 6, ...inputs);
			guard.zone = { x: puncher.x, radius: 1, life: 1 };
			ticks(m, 1, ...inputs);
			expect(puncher.duration).toBe(22);
			expect(puncher.health).toBe(83);
			expect(guard.health).toBe(100);
		}
	});
	it('buffers a directional follow-up during hitstop and consumes the prompt exactly once', () => {
		const m = duel();
		ticks(m, 7, punch);
		expect(m.fighters[0].timing).toBe(1);
		ticks(m, 1, forward);
		ticks(m, m.freeze + 1);
		expect(m.events.map((e) => e.type)).toEqual(['forward', 'perfect']);
		expect(m.fighters[0].timing).toBe(0);
		ticks(m, 16);
		expect(m.fighters[1].health).toBe(100 - 4 - 9 - 4);
	});
	it('expires the bonus if a player waits too long', () => {
		const m = duel();
		ticks(m, 7, punch);
		ticks(m, m.freeze + 21);
		expect(m.fighters[0].timing).toBe(0);
		ticks(m, 1, forward);
		expect(m.events.map((e) => e.type)).toEqual(['forward']);
	});
	it('rewards a last-moment block, leaves a held guard intact, and allows low sweeps', () => {
		const m = duel();
		ticks(m, 11, kick, guard);
		expect(m.events[0].type).toBe('block');
		expect(m.fighters[1].health).toBe(100);
		const p = duel();
		ticks(p, 9, kick);
		ticks(p, 2, kick, guard);
		expect(p.events[0]).toMatchObject({ type: 'parry', side: 1 });
		expect(p.fighters[1].timing).toBe(1);
		const sweep = presses({ kick: true, down: true });
		const high = duel();
		ticks(high, 11, sweep, guard);
		expect(high.fighters[1].health).toBeLessThan(100);
		const low = duel();
		ticks(low, 11, sweep, lowGuard);
		expect(low.fighters[1].health).toBe(100);
	});
	it.each(['rostam', 'ibn-sina'] as const)('%s times a counter against a kick', (id) => {
		const m = duel(id);
		ticks(m, 11, special, kick);
		expect(m.events[0].type).toBe('parry');
		expect(m.fighters[0].health).toBe(100);
		expect(m.fighters[1].health).toBeLessThan(100);
	});
	it('lets Rostam absorb light hits in startup but punishes his recovery', () => {
		const m = duel();
		ticks(m, 7, forward, punch);
		expect(m.fighters[0].action).toBe('forward');
		expect(m.fighters[0].health).toBe(98);
		const blocked = duel();
		ticks(blocked, 17, forward, guard);
		ticks(blocked, blocked.freeze + 10);
		ticks(blocked, 7, none, punch);
		expect(blocked.fighters[0].action).toBe('hit');
	});
	it('supports dodging Fang Strike and a lingering Coil Snare at the same range', () => {
		const m = duel('zahak', 2.5);
		ticks(m, 1, special, duck);
		ticks(m, 39, none, duck);
		expect(m.fighters[1].health).toBe(100);
		ticks(m, 16, forward);
		expect(m.fighters[0].zone).toBeDefined();
		ticks(m, 10, none, presses({ left: true }));
		expect(m.fighters[1].health).toBeLessThan(100);
		expect(m.fighters[0].zone).toBeUndefined();
	});
	it('expires missed traps and cancels opposing hazards with Vital Pulse', () => {
		const m = duel('ibn-sina', 5, 'ibn-sina');
		ticks(m, 17, forward);
		expect(m.fighters[0].zone).toBeDefined();
		ticks(m, 90);
		expect(m.fighters[0].zone).toBeUndefined();
		ticks(m, 17, forward);
		m.fighters[1].meter = 100;
		ticks(m, SUPER_FREEZE + 18, none, presses({ super: true }));
		expect(m.fighters[0].zone).toBeUndefined();
	});
	it('mixes overhead and low attacks for Gordafarid', () => {
		const high = duel('gordafarid');
		ticks(high, 13, special, lowGuard);
		expect(high.fighters[1].health).toBeLessThan(100);
		const low = duel('gordafarid');
		ticks(low, 12, forward, guard);
		expect(low.fighters[1].health).toBeLessThan(100);
	});
	it.each(ids)('%s spends full meter once for a super', (id) => {
		const m = duel(id, 2.45);
		const power = presses({ super: true });
		ticks(m, 1, power);
		expect(m.events).toEqual([]);
		ticks(m, 1);
		m.fighters[0].meter = 100;
		ticks(m, 1, power);
		expect(m.fighters[0].meter).toBe(0);
		ticks(m, SUPER_FREEZE + 80, power);
		expect(m.fighters[1].health).toBeGreaterThanOrEqual(75);
		expect(m.fighters[1].health).toBeLessThanOrEqual(80);
	});
});
describe('CPU and deterministic replay', () => {
	it('reads Zahak’s high bite and can duck or backstep into a punish at hard difficulty', () => {
		const replies = new Set<string>();
		for (let seed = 1; seed <= 64; seed++) {
			const m = createMatch('zahak', 'rostam');
			m.phaseFrame = FIRST_INTRO_FRAMES - 1;
			m.fighters[0].x = -0.6;
			m.fighters[1].x = 0.6;
			const cpu = createCpu('hard', seed);
			let defense = '';
			for (let t = 0; t < 40; t++) {
				const input = cpu(m, 1);
				if (t <= 8) expect(input).toEqual(none);
				step(m, [t === 1 ? special : none, input]);
				if (m.fighters[1].action === 'crouch') defense = 'duck';
				for (const e of m.events) {
					if (e.type === 'parry' && e.action === 'dash') defense = 'dodge';
					if (e.side === 1 && e.punish) replies.add(defense + '-' + e.action);
				}
			}
		}
		expect(replies.has('dodge-cross')).toBe(true);
		expect(replies.has('duck-punch')).toBe(true);
	});

	it.each(['easy', 'normal', 'hard'] as const)(
		'plays an entire %s match from seeded inputs and can replay it',
		(difficulty) => {
			const m = createMatch('ibn-sina', 'gordafarid');
			const replay = createMatch('ibn-sina', 'gordafarid');
			const ai = [createCpu(difficulty, 12), createCpu(difficulty, 42)];
			while (m.phase !== 'over' && m.frame < 16000) {
				const a = ai[0](m, 0),
					b = ai[1](m, 1);
				step(m, [a, b]);
				step(replay, [a, b]);
				if (m.frame % 120 === 0) expect(m).toEqual(replay);
			}
			expect(m.phase).toBe('over');
			expect(m).toEqual(replay);
		}
	);
});

describe('Movement, strings and grappling', () => {
	const grab = presses({ punch: true, kick: true });
	const west = presses({ left: true });
	const east = presses({ right: true });
	const upper = presses({ down: true, punch: true });
	const roundhouse = presses({ right: true, kick: true });

	it('double taps in either direction and cancels a forward dash into a running cross', () => {
		const m = duel('rostam', 2.2);
		ticks(m, 1, east, east);
		ticks(m, 3);
		ticks(m, 1, east, east);
		expect(m.fighters[0]).toMatchObject({ action: 'dash', moving: 1 });
		expect(m.fighters[1]).toMatchObject({ action: 'dash', moving: -1 });
		ticks(m, 5);
		ticks(m, 1, presses({ right: true, punch: true }));
		expect(m.fighters[0].action).toBe('cross');
		const slow = duel();
		ticks(slow, 1, west);
		ticks(slow, 16);
		ticks(slow, 1, west);
		expect(slow.fighters[0].action).toBe('walk');
	});

	it('carries momentum into a running strike or brakes into guard after four ticks', () => {
		for (const input of [punch, kick, guard]) {
			const m = duel('rostam', 2);
			ticks(m, 1, east);
			ticks(m, 1);
			ticks(m, 1, east);
			ticks(m, 3);
			expect(m.fighters[0].action).toBe('dash');
			ticks(m, 1, input);
			const action = input === punch ? 'cross' : input === kick ? 'roundhouse' : 'block';
			expect(m.fighters[0].action).toBe(action);
			ticks(m, 15, input);
			expect(m.fighters[1].health).toBe(input === punch ? 93 : input === kick ? 89 : 100);
		}
	});

	it('links two punches, a kick and a special, then clears the HUD count', () => {
		const m = duel();
		ticks(m, 1, punch);
		ticks(m, 5);
		ticks(m, 1, punch); // buffered just before impact
		ticks(m, m.freeze + 1);
		expect(m.fighters[0].action).toBe('cross');
		ticks(m, 8);
		expect(m.fighters[0].combo).toBe(2);
		ticks(m, 1, kick);
		ticks(m, m.freeze + 1 + 10);
		expect(m.fighters[0].combo).toBe(3);
		ticks(m, 1, special);
		ticks(m, m.freeze + 1 + 8);
		const [a, b] = m.fighters;
		expect(a.combo).toBe(4);
		expect(a.comboDamage).toBe(100 - b.health);
		expect(a.comboDamage).toBeLessThan(4 + 5 + 6 + 13);
		ticks(m, 64);
		expect(a.combo).toBe(0);
	});

	it('keeps an input chord distinct from a held punch and a late kick', () => {
		const m = duel();
		ticks(m, 7, punch);
		ticks(m, m.freeze + 1, grab);
		expect(m.fighters[0].action).toBe('kick');
		const t = duel();
		ticks(t, 1, punch);
		ticks(t, 1, grab);
		expect(t.fighters[0].action).toBe('throw');
	});

	it('launches, juggles, lands, and lets the defender roll toward safety', () => {
		const m = duel();
		ticks(m, 13, upper);
		ticks(m, 1, kick);
		ticks(m, m.freeze + 11);
		const [a, b] = m.fighters;
		expect(a.combo).toBe(2);
		expect(b.airborne).toBe(true);
		for (let i = 0; i < 65 && b.action !== 'downed'; i++) ticks(m, 1);
		expect(b.action).toBe('downed');
		const before = b.x;
		ticks(m, 17, punch, east);
		expect(b.action).toBe('rise');
		expect(b.x).toBeGreaterThan(before);
		ticks(m, 14, none, guard);
		expect(b.action).toBe('block');
	});

	it('beats low guard with a forward kick, bounces once off a near wall and leaves space to recover', () => {
		const m = duel();
		const [a, b] = m.fighters;
		a.x = 2.7;
		b.x = 3.98;
		ticks(m, 16, roundhouse, lowGuard);
		expect(b.health).toBe(91);
		ticks(m, m.freeze + 1);
		expect(b.bounced).toBe(true);
		expect(b.vx).toBeLessThan(0);
		expect(m.events.map((e) => e.type)).toEqual(['heavy']);
		ticks(m, 70);
		expect(b.action).toBe('idle');
		expect(b.bounced).toBe(false);
	});

	it('resolves simultaneous throws and late throw breaks without damage', () => {
		const m = duel();
		ticks(m, 9, grab, grab);
		expect(m.fighters.map((f) => f.action)).toEqual(['block', 'block']);
		expect(m.events[0].type).toBe('parry');
		const t = duel();
		ticks(t, 9, grab, guard);
		expect(t.fighters[1].action).toBe('thrown');
		ticks(t, t.freeze + 7);
		ticks(t, 1, none, grab);
		expect(t.events[0].type).toBe('parry');
		expect(t.fighters[1].health).toBe(100);
	});

	it('punishes held guard with a throw and allows a jump to evade one', () => {
		const m = duel();
		ticks(m, 30, grab, guard);
		expect(m.fighters[1].health).toBe(88);
		expect(m.fighters[1].action).toBe('thrown');
		const jump = duel();
		ticks(jump, 30, grab, presses({ up: true }));
		expect(jump.fighters[1].health).toBe(100);
	});
});

describe('Backstep timing and missed attacks', () => {
	const back = presses({ right: true });
	const overhead = presses({ right: true, kick: true });

	function evade(m: Battle, attack: Controls, impactTick: number, lead = 0) {
		ticks(m, impactTick - 3 - lead, attack);
		ticks(m, 1, none, back);
		ticks(m, 1);
		ticks(m, 1 + lead, none, back);
	}

	it.each([0, 1, 2, 3, 4])(
		'checks a backstep %i ticks before impact even in the corner',
		(lead) => {
			const m = duel();
			const [attacker, defender] = m.fighters;
			attacker.x = 2.82;
			defender.x = 4;
			evade(m, overhead, 16, lead);
			if (lead === 4) {
				// Still holding away after the dodge window grants an ordinary block.
				expect(defender).toMatchObject({ action: 'block', timing: 0, health: 100 });
				return;
			}
			expect(m.events).toMatchObject([{ type: 'parry', action: 'dash', side: 1 }]);
			expect(defender).toMatchObject({ timing: 1, meter: 30, health: 100 });
			// Later active ticks at the same range cannot hit or award meter again.
			ticks(m, m.freeze + 22);
			expect(defender).toMatchObject({ timing: 0, meter: 30, health: 100 });
			expect(attacker.strikes).toBe(0);
		}
	);

	it('slips a throw, then accepts a fresh special during the dodge freeze', () => {
		const m = duel('zahak', 1.18, 'rostam');
		evade(m, presses({ punch: true, kick: true }), 9);
		expect(m.events).toMatchObject([{ type: 'parry', action: 'dash' }]);
		ticks(m, 1, none, special);
		ticks(m, m.freeze + 1);
		expect(m.events.map((e) => e.type)).toEqual(['special', 'perfect']);
		ticks(m, 8);
		expect(m.fighters[0].health).toBe(87);
		expect(m.fighters[1].health).toBe(100);
	});

	it('offers no meter or opening when a backstep occurs outside attack range', () => {
		const m = duel('rostam', 3);
		evade(m, overhead, 16);
		expect(m.fighters[1]).toMatchObject({ action: 'dash', meter: 20, timing: 0 });
		expect(m.events).toEqual([]);
	});

	it('leaves a backstep vulnerable to lows, traps, and supers', () => {
		const sweep = duel();
		evade(sweep, presses({ kick: true, down: true }), 11);
		const trap = duel('ibn-sina', 1.95);
		evade(trap, forward, 17);
		const power = duel();
		power.fighters[0].meter = 100;
		evade(power, presses({ super: true }), SUPER_FREEZE + 19);
		for (const m of [sweep, trap, power]) {
			expect(m.fighters[1]).toMatchObject({ action: 'hit', timing: 0 });
			expect(m.fighters[1].health).toBeLessThan(100);
		}
	});

	it('rewards ducking a bite and catching recovery, excluding a guard or a late reply', () => {
		for (const defense of ['duck', 'block', 'late'] as const) {
			const m = duel('zahak', 1.18);
			const timely = defense === 'duck';
			const wait = { duck: 18, block: 27, late: 34 }[defense];
			ticks(m, wait, special, defense === 'block' ? guard : duck);
			ticks(m, 7, none, punch);
			expect(m.fighters[0]).toMatchObject({
				health: timely ? 94 : 96,
				duration: timely ? 20 : 16
			});
			expect(!!m.events[0].punish).toBe(timely);
		}
	});
});

describe('New signature moves', () => {
	it('Kaveh converts counter heat into one double impact', () => {
		const m = duel('kaveh');
		ticks(m, 11, special, kick);
		expect(m.fighters[0].heat).toBe(1);
		ticks(m, 56);
		const before = m.fighters[1].health;
		ticks(m, 50, forward);
		expect(m.fighters[0].heat).toBe(0);
		expect(m.fighters[0].combo).toBe(2);
		expect(m.fighters[1].health).toBe(before - 15);
	});

	it('Anahita changes sides on a timed slide and pulls grounded opponents inward', () => {
		const m = duel('anahita');
		ticks(m, 7, punch);
		ticks(m, 1, special);
		ticks(m, m.freeze + 14);
		expect(m.fighters[0].facing).toBe(-1);
		expect(m.fighters[0].x).toBeGreaterThan(m.fighters[1].x);
		const pull = duel('anahita', 2.8);
		ticks(pull, 40, forward);
		expect(pull.fighters[1].x - pull.fighters[0].x).toBeLessThan(1.5);
		const jump = duel('anahita', 2.8);
		ticks(jump, 40, forward, presses({ up: true }));
		expect(jump.fighters[1].health).toBe(100);
	});

	it('the white Div grabs through a held guard and frost weakens one dash', () => {
		const grab = duel('div-e-sepid');
		ticks(grab, 32, special, guard);
		expect(grab.fighters[1].health).toBeLessThanOrEqual(87);
		const cold = duel('div-e-sepid', 2.3);
		ticks(cold, 48, forward);
		const f = cold.fighters[1];
		expect(f.chill).toBeGreaterThan(0);
		for (const c of [presses({ left: true }), none, presses({ left: true })])
			ticks(cold, 1, none, c);
		expect(f.action).toBe('dash');
		expect(f.dashSpeed).toBeLessThan(0.06);
		expect(f.chill).toBe(0);
	});

	it('Sudabeh switches with a dashing rival and loses the veil counter to a sweep', () => {
		const m = duel('sudabeh', 2.2);
		ticks(m, 20, forward);
		expect(m.fighters[0].zone).toBeDefined();
		const left = presses({ left: true });
		ticks(m, 1, none, left);
		ticks(m, 1);
		ticks(m, 10, none, left);
		expect(m.fighters[0].x).toBeGreaterThan(m.fighters[1].x);
		expect(m.fighters[0].zone).toBeUndefined();
		const sweep = duel('sudabeh');
		ticks(sweep, 11, special, presses({ kick: true, down: true }));
		expect(sweep.fighters[0].health).toBeLessThan(100);
	});

	it('Anahita’s cinematic freeze retains guard inputs and Four Rivers deals four hits', () => {
		const m = duel('anahita');
		m.fighters[0].meter = 100;
		ticks(m, 1, presses({ super: true }));
		const clock = m.clock;
		ticks(m, SUPER_FREEZE);
		expect(m.clock).toBe(clock);
		ticks(m, 46);
		expect(m.fighters[0]).toMatchObject({ combo: 4, comboDamage: 24, meter: 0 });
		const blocked = duel('anahita');
		blocked.fighters[0].meter = 100;
		ticks(blocked, 1, presses({ super: true }));
		ticks(blocked, SUPER_FREEZE + 50, none, guard);
		expect(blocked.fighters[1].health).toBeGreaterThan(90);
	});
});

describe('Fight scenarios', () => {
	it.each([
		[punch, 7, 'high'],
		[kick, 11, 'body'],
		[presses({ down: true, kick: true }), 11, 'sweep'],
		[presses({ right: true, punch: true }), 9, 'cross'],
		[presses({ down: true, punch: true }), 13, 'rising']
	] as const)('carries the hit reaction only through hitstun for %o', (button, count, reaction) => {
		const m = duel();
		ticks(m, count, button);
		expect(m.fighters[1]).toMatchObject({ action: 'hit', reaction });
		ticks(m, 80);
		expect(m.fighters[1].reaction).toBeUndefined();
	});
	it('a descending kick punishes a low guard but a standing guard holds', () => {
		for (const stance of [lowGuard, guard]) {
			const m = duel();
			ticks(m, 1, presses({ up: true }), stance);
			ticks(m, 17, none, stance);
			ticks(m, 12, kick, stance);
			expect(m.fighters[1].health).toBe(stance === lowGuard ? 93 : 100);
		}
	});
	it('a blocked jab never unlocks the follow-up cross', () => {
		const m = duel();
		ticks(m, 8, none, guard);
		ticks(m, 1, punch, guard);
		ticks(m, 6, none, guard);
		expect(m.fighters[0].timing).toBe(0);
		ticks(m, 1, punch, guard);
		ticks(m, m.freeze + 2, none, guard);
		expect(m.fighters[0].action).toBe('punch');
		expect(m.fighters[0].combo).toBe(0);
	});
	it('resolves a clean hit before a grab on the same frame in either direction', () => {
		for (const side of [0, 1]) {
			const m = duel();
			const grab = presses({ punch: true, kick: true });
			const actors: [Controls, Controls] = side ? [none, grab] : [grab, none];
			ticks(m, 2, ...actors);
			actors[1 - side] = punch;
			ticks(m, 7, ...actors);
			expect(m.fighters[side].health).toBe(96);
			expect(m.fighters[1 - side].health).toBe(100);
		}
	});
	it('keeps both knockbacks symmetric when a timed slide trades against a kick', () => {
		for (const side of [0, 1]) {
			const m = duel('anahita', 1, 'anahita');
			const [a, b] = m.fighters;
			m.fighters[side].confirm = 5;
			ticks(m, 3, side === 0 ? special : none, side === 1 ? special : none);
			ticks(m, 11, side === 0 ? none : kick, side === 1 ? none : kick);
			expect(a.action).toBe('hit');
			expect(b.action).toBe('hit');
			expect(a.x).toBeLessThan(b.x);
			expect(a.vx).toBeLessThan(0);
			expect(b.vx).toBeGreaterThan(0);
		}
	});

	it('simulates every matchup with legal positions, prompt values and health', () => {
		const actions = new Set<string>();
		const castDown = new Set<FighterId>();
		let recovered = false;
		for (const [i, a] of ids.entries())
			for (const [j, b] of ids.entries()) {
				if (i === j) continue;
				const m = createMatch(a, b);
				const p1 = createCpu('normal', i * 81 + j),
					p2 = createCpu('hard', j * 213 + i);
				while (m.phase !== 'ko' && m.frame < 6000) {
					step(m, [p1(m, 0), p2(m, 1)]);
					for (const f of m.fighters) {
						actions.add(f.action);
						if (f.action === 'down') castDown.add(f.id);
						if (f.recovering) recovered = true;
						if (!(
							Math.abs(f.x) <= 4.001 &&
							f.y >= 0 &&
							f.y <= 1.25 &&
							f.health >= 0 &&
							f.health <= 100 &&
							f.timing >= 0 &&
							f.timing <= 1 &&
							f.meter >= 0 &&
							f.meter <= 100 &&
							f.progress >= 0 &&
							f.progress <= 1
						)) {
							throw new Error(
								'Invalid fighter state on tick ' +
									m.frame +
									' of ' +
									a +
									' vs ' +
									b +
									': ' +
									JSON.stringify(f)
							);
						}
					}
				}
				expect(m.phase).toBe('ko');
			}
		expect(castDown).toEqual(new Set(ids));
		expect(recovered).toBe(true);
		for (const action of [
			'throw',
			'thrown',
			'dash',
			'cross',
			'uppercut',
			'roundhouse',
			'weapon',
			'downed',
			'rise',
			'super'
		]) {
			expect(actions.has(action), action).toBe(true);
		}
	});
});

describe('Down specials', () => {
	it.each(ids)('%s can buffer a timed down special in a diagonal stance', (id) => {
		const m = duel(id);
		ticks(m, 7, punch);
		ticks(m, 1, presses({ special: true, down: true, right: true }));
		ticks(m, m.freeze + 1);
		expect(m.events).toMatchObject([
			{ type: 'special', action: 'down', side: 0 },
			{ type: 'perfect', action: 'down', side: 0 }
		]);
		const move = moves[id].down;
		expect(m.fighters[0]).toMatchObject({ action: 'down', move, perfect: true });
		ticks(m, move.startup - 1);
		expect(m.fighters[1].health).toBe(96);
		ticks(m, 1);
		expect(m.fighters[1].health).toBeLessThan(96);
	});

	it('Rostam launches a standing guard, while a jump clears the shockwave', () => {
		const held = duel('rostam', 2.2);
		ticks(held, 19, downSpecial, guard);
		expect(held.fighters[1].knocked).toBe(true);
		const airborne = duel('rostam', 2.2);
		ticks(airborne, 26, downSpecial, presses({ up: true }));
		expect(airborne.fighters[1].health).toBe(100);
	});

	it('leaves a narrow window to juggle after a close Fault Line', () => {
		const m = duel('rostam', 1.3);
		ticks(m, 18, downSpecial);
		ticks(m, m.freeze + 24);
		ticks(m, 9, presses({ right: true, punch: true }));
		expect(m.fighters[0]).toMatchObject({ combo: 2, action: 'cross' });
		expect(m.fighters[1].juggles).toBe(1);
	});

	it('Zahak slips under a high strike and catches the apex of a jump with two bites', () => {
		const high = duel('zahak', 1.5, 'zahak');
		ticks(high, 7, none, special);
		ticks(high, 6, downSpecial);
		expect(high.fighters[0]).toMatchObject({ health: 100, crouching: true });
		for (const jump of [false, true]) {
			const m = duel('zahak', 1.5);
			ticks(m, 9, none, presses({ up: jump }));
			ticks(m, 21, downSpecial);
			expect(m.fighters[0].combo).toBe(2);
			expect(m.fighters[0].comboDamage).toBe(jump ? 10 : 6);
		}
	});

	it('Gordafarid evades a jab in retreat and closes distance again for the kick', () => {
		const m = duel('gordafarid', 1.2);
		const [a, b] = m.fighters;
		const start = a.x;
		ticks(m, 7, downSpecial, punch);
		expect(a.x).toBeLessThan(start - 0.5);
		expect(a.health).toBe(100);
		ticks(m, 13);
		expect(a.x).toBeGreaterThan(start);
		expect(b.health).toBeLessThan(100);
	});

	it('Alchemy dispels a distant trap but only a clean hit steals meter', () => {
		for (const stance of [none, guard]) {
			const m = duel('ibn-sina', 1.4);
			const [a, b] = m.fighters;
			b.zone = { x: 3, radius: 0.8, life: 1 };
			b.meter = 75;
			ticks(m, 15, downSpecial, stance);
			expect(b.zone).toBeUndefined();
			expect(a.meter).toBe(stance === guard ? 24 : 53);
			expect(b.meter).toBe(stance === guard ? 82 : 65);
		}
	});

	it('Kaveh builds heat on a block, absorbs one jab, and gains nothing on a whiff', () => {
		const block = duel('kaveh');
		ticks(block, 20, downSpecial, guard);
		expect(block.fighters[0].heat).toBe(1);
		const challenge = duel('kaveh');
		ticks(challenge, 29, downSpecial, punch);
		expect(challenge.fighters[0]).toMatchObject({ heat: 1, health: 98 });
		const miss = duel('kaveh', 3);
		ticks(miss, 46, downSpecial);
		expect(miss.fighters[0].heat).toBe(0);
	});

	it('Anahita rises through a jab but a defender can block and punish her landing', () => {
		const reversal = duel('anahita');
		ticks(reversal, 10, downSpecial, punch);
		expect(reversal.fighters[0]).toMatchObject({ health: 100, airborne: true });
		expect(reversal.fighters[1].knocked).toBe(true);
		const blocked = duel('anahita');
		ticks(blocked, 10, downSpecial, guard);
		ticks(blocked, blocked.freeze + 21);
		ticks(blocked, 9, none, presses({ punch: true, left: true }));
		expect(blocked.fighters[0].action).toBe('hit');
	});

	it('the Div consumes frost to crumple a low guard and link a follow-up', () => {
		const m = duel('div-e-sepid');
		ticks(m, 1, forward);
		ticks(m, 51);
		expect(m.fighters[1].chill).toBeGreaterThan(0);
		ticks(m, 22, downSpecial, lowGuard);
		expect(m.fighters[1]).toMatchObject({ chill: 0, action: 'hit', duration: 42 });
		ticks(m, m.freeze + 26);
		ticks(m, 9, presses({ punch: true, right: true }));
		expect(m.fighters[0].combo).toBe(2);
	});

	it('Sudabeh slips behind a committed strike, even when the defender is cornered', () => {
		const m = duel('sudabeh');
		const [a, b] = m.fighters;
		a.x = 2.3;
		b.x = 4;
		ticks(m, 9, downSpecial, presses({ kick: true, left: true }));
		expect(a.x).toBeGreaterThan(b.x);
		expect(a.x).toBeLessThanOrEqual(4);
		expect(a.facing).toBe(-1);
		expect(b.facing).toBe(-1);
		ticks(m, 8);
		expect(a.health).toBe(100);
		expect(b.health).toBeLessThan(100);
	});
});

describe('Air recovery', () => {
	const launcher = presses({ punch: true, down: true });
	it('banks a guard tap during hitstop, spends meter on descent and skips the knockdown', () => {
		const m = duel();
		const defender = m.fighters[1];
		ticks(m, 13, launcher);
		const before = defender.meter;
		ticks(m, 1, none, presses({ block: true, left: true }));
		ticks(m, m.freeze + 10);
		expect(defender.knocked).toBe(true);
		expect(defender.meter).toBe(before);
		for (let i = 0; i < 16 && !defender.recovering; i++) ticks(m, 1);
		expect(defender).toMatchObject({
			recovering: true,
			knocked: false,
			action: 'jump',
			meter: before - AIR_RECOVERY_COST
		});
		expect(m.events[0]).toMatchObject({ type: 'parry', action: 'jump', side: 1 });
		expect(defender.vx).toBeLessThan(0);
		ticks(m, 25);
		expect(defender).toMatchObject({ action: 'idle', airborne: false, recovering: false });
	});

	it('requires enough meter and a fresh press after the launch', () => {
		const empty = duel();
		empty.fighters[1].meter = 0;
		ticks(empty, 13, launcher);
		ticks(empty, 54, none, guard);
		expect(empty.fighters[1].action).toBe('downed');

		const early = duel();
		const sweep = presses({ down: true, kick: true });
		ticks(early, 38, sweep, guard);
		expect(early.fighters[1].action).toBe('downed');
		expect(early.fighters[1].meter).toBeGreaterThanOrEqual(AIR_RECOVERY_COST);
	});
});

describe('Court and creature signatures', () => {
	it('Jamshid records a point, not the opponent, and consumes the star after one beam', () => {
		for (const leave of [true, false]) {
			const m = duel('jamshid', 1.25);
			const [king, foe] = m.fighters;
			ticks(m, 7, special, punch);
			const star = foe.x;
			expect(king.mark).toBe(star);
			ticks(m, 40, none, leave ? presses({ right: true }) : none);
			expect(king.mark).toBe(star);
			ticks(m, 52, forward);
			expect(king.mark).toBeUndefined();
			expect(foe.health).toBe(
				100 - moves.jamshid.special.damage - moves.jamshid.forward.damage - (leave ? 0 : 5)
			);
		}
	});

	it('Akvan stops mid-run and sends a moving double that can still be guarded', () => {
		const m = duel('akvan', 2.55);
		ticks(m, 1, special, guard);
		ticks(m, 8, none, guard);
		const [div, foe] = m.fighters;
		expect(div.beat).toBe('tap');
		ticks(m, 1, special, guard);
		const stop = div.x;
		const shadow = div.zone!.x;
		ticks(m, 3, none, guard);
		expect(div.zone!.x).toBeGreaterThan(shadow);
		ticks(m, 28, none, guard);
		expect(div.x).toBe(stop);
		expect(div.zone).toBeUndefined();
		expect(foe.health).toBe(99);
	});

	it('Barbad echoes only on a second tap and pauses after the fourth mode', () => {
		const m = duel('barbad', 2);
		ticks(m, 1, special);
		ticks(m, 9);
		ticks(m, 45, special);
		expect(m.fighters[0].combo).toBe(2);
		const score = duel('barbad', 2);
		score.fighters[0].meter = 100;
		const beats: number[] = [];
		for (let i = 0; i < 110; i++) {
			ticks(score, 1, presses({ super: true }));
			if (score.events.some((e) => e.type === 'heavy')) beats.push(score.fighters[0].age);
		}
		expect(beats.map((t) => t - beats[0])).toEqual([0, 5, 10, 15, 27, 30, 33]);
	});

	it('Fatemeh can skip the slipper past a duck and loses her tea break to a sweep', () => {
		const m = duel('fatemeh-khanum', 2);
		ticks(m, 10, forward, duck);
		expect(m.fighters[0].beat).toBe('release');
		ticks(m, 35, none, duck);
		expect(m.fighters[1].health).toBe(96);
		const sweep = duel('fatemeh-khanum');
		ticks(sweep, 12, special, presses({ down: true, kick: true }));
		expect(sweep.fighters[0].knocked).toBe(true);
	});

	it('Ezhdeha extends only the last ember and trips with the tip of the tail', () => {
		for (const release of [false, true]) {
			const m = duel('ezhdeha', 2.72);
			ticks(m, 12, special);
			ticks(m, 10, release ? none : special);
			expect(m.fighters[1].health).toBe(100);
			ticks(m, 6, release ? none : special);
			expect(m.fighters[1].health < 100).toBe(release);
		}
		for (const spacing of [1.5, 2.72]) {
			const m = duel('ezhdeha', spacing);
			ticks(m, 20, forward);
			expect(m.fighters[1].knocked).toBe(spacing > 2);
		}
	});

	it('Rudabeh vaults on release and throws through a standing guard', () => {
		const m = duel('rudabeh', 2);
		ticks(m, 12, forward);
		ticks(m, 12);
		expect(m.fighters[0].x - m.fighters[1].x).toBeGreaterThan(1.1);
		const bind = duel('rudabeh', 2.4);
		bind.fighters[0].meter = 100;
		ticks(bind, 65, presses({ super: true }), guard);
		expect(bind.fighters[0].x).toBeGreaterThan(bind.fighters[1].x);
		expect(bind.fighters[0].meter).toBe(0);
		expect(bind.fighters[1].health).toBe(77);
	});

	it('Simurgh quills change height independently and a timed dive reopens aerial attacks', () => {
		const fan = duel('simurgh', 2);
		ticks(fan, 42, special, duck);
		expect(fan.fighters[0].combo).toBe(2);
		const m = duel('simurgh', 2);
		ticks(m, 1, forward);
		ticks(m, 10);
		ticks(m, 5, special);
		expect(m.fighters[0]).toMatchObject({ action: 'forward', airborne: true });
		ticks(m, m.freeze + 5);
		expect(m.fighters[0]).toMatchObject({ action: 'jump', airborne: true });
		ticks(m, 1, kick);
		expect(m.fighters[0]).toMatchObject({ action: 'kick', airborne: true });
	});

	it('Manticore only vaults after a barb has marked the prey and consumes the mark', () => {
		for (const marked of [false, true]) {
			const m = duel('manticore', 1.5);
			ticks(m, 57, special, marked ? none : duck);
			const [hunter, prey] = m.fighters;
			expect(hunter.mark).toBe(marked ? prey.x : undefined);
			ticks(m, 1);
			ticks(m, 1, forward);
			ticks(m, 10);
			expect(hunter.mark).toBeUndefined();
			expect(hunter.beat).toBe(marked ? 'tap' : undefined);
			ticks(m, 10, special);
			expect(hunter.x > prey.x).toBe(marked);
			if (marked) expect(hunter.x - prey.x).toBeGreaterThan(1.1);
		}
	});

	it('the eruption travels out while venom rain sweeps in', () => {
		const impact = (id: FighterId, spacing: number) => {
			const m = duel(id, spacing);
			m.fighters[0].meter = 100;
			for (let t = 0; t < 80; t++) {
				ticks(m, 1, presses({ super: true }));
				if (m.fighters[1].health < 100) return t;
			}
			throw new Error('No wave contact');
		};
		expect(impact('ezhdeha', 1.3)).toBeLessThan(impact('ezhdeha', 3.9));
		expect(impact('manticore', 1.3)).toBeGreaterThan(impact('manticore', 3.9));
	});
});
