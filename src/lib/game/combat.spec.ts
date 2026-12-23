import { describe, expect, it } from 'vitest';
import { createMatch, FPS, KO_FRAMES, READY_FRAMES, step, type Battle } from './combat';
import { createCpu } from './cpu';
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
function ticks(m: Battle, count: number, a = none, b = none) {
	for (let i = 0; i < count; i++) step(m, [a, b]);
}
function duel(id: FighterId = 'rostam', spacing = 1, opponent: FighterId = 'zahak') {
	const m = createMatch(id, opponent);
	ticks(m, READY_FRAMES);
	m.fighters[0].x = -spacing / 2;
	m.fighters[1].x = spacing / 2;
	return m;
}

describe('Fixed-step rules', () => {
	it('gates the intro and advances the clock exactly once per live tick', () => {
		const m = createMatch('rostam', 'zahak');
		ticks(m, READY_FRAMES, punch, special);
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
		ticks(m, 18);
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
		ticks(m, 18, none, presses({ super: true }));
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
		ticks(m, 65, power);
		expect(m.fighters[1].health).toBeGreaterThanOrEqual(75);
		expect(m.fighters[1].health).toBeLessThanOrEqual(80);
	});
});
describe('CPU and deterministic replay', () => {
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
