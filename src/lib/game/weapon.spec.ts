import { describe, expect, it } from 'vitest';
import { step, type Battle } from './combat';
import { weapons } from './moves';
import { practicePair, spar } from './training';
import { ids, neutral, type Controls } from './types';

function ticks(m: Battle, frames: number, p1: Partial<Controls> = {}, p2: Partial<Controls> = {}) {
	const inputs: [Controls, Controls] = [
		{ ...neutral(), ...p1 },
		{ ...neutral(), ...p2 }
	];
	for (let i = 0; i < frames; i++) step(m, inputs);
}
const weapon = { weapon: true };
const grab = { grab: true };
const chord = { punch: true, kick: true };

describe('Weapon strikes', () => {
	it.each(ids)('%s taps once at the weapon tip, with a recovery players can punish', (id) => {
		const m = practicePair(id, 'kaveh');
		const [a, b] = m.fighters;
		const { startup, active, recovery, reach, advance, damage } = weapons[id];
		b.x = a.x + reach + advance - 0.01;
		ticks(m, 1, weapon);
		ticks(m, startup - 1);
		expect(a.action).toBe('weapon');
		expect(b.health).toBe(100);
		expect(b.x - a.x).toBeCloseTo(reach - 0.01);
		ticks(m, 1);
		expect(m.events).toMatchObject([{ type: 'heavy', action: 'weapon', side: 0 }]);
		expect(b.health).toBe(100 - damage);
		expect(a.progress).toBeGreaterThan(0.35);
		expect(a.progress).toBeLessThan(0.39);
		ticks(m, m.freeze + active + recovery + 1);
		expect(a.action).toBe('idle');
		expect(b.health).toBe(100 - damage);
	});

	it.each(ids)('%s demonstrates a true jab, cross, weapon combo on normal inputs', (id) => {
		const m = practicePair('rostam', id);
		const hits = [];
		for (let i = 0; i < 100; i++) {
			step(m, [neutral(), spar(m, 'Weapon combo', neutral())]);
			for (const event of m.events)
				if (event.type === 'hit' || event.type === 'heavy') hits.push(event.action);
		}
		expect(hits).toEqual(['punch', 'cross', 'weapon']);
		expect(m.fighters[1].combo).toBe(3);
	});

	it('lets a standing guard stop the weapon and denies a special cancel on block', () => {
		const m = practicePair('rostam', 'zahak');
		ticks(m, 1, weapon, { block: true });
		ticks(m, weapons.rostam.startup, {}, { block: true });
		expect(m.events).toMatchObject([{ type: 'block', side: 1 }]);
		expect(m.fighters[0].timing).toBe(0);
		ticks(m, m.freeze + 1, { special: true });
		expect(m.fighters[0].action).toBe('weapon');
		expect(m.fighters[1].health).toBe(100);
	});

	it('can juggle a launcher with a weapon and confirm into a special without looping', () => {
		const m = practicePair('rostam', 'zahak');
		const [a, b] = m.fighters;
		ticks(m, 13, { down: true, punch: true });
		ticks(m, m.freeze + 1, weapon);
		expect(a.action).toBe('weapon');
		ticks(m, weapons.rostam.startup);
		expect(b.airborne).toBe(true);
		expect(a.combo).toBe(2);
		ticks(m, m.freeze + 1, weapon);
		expect(a.age).toBeGreaterThan(weapons.rostam.startup);
		ticks(m, 1, { special: true });
		expect(a).toMatchObject({ action: 'special', perfect: true });
		ticks(m, 8);
		expect(a.combo).toBe(3);
	});

	it('allows a missed swing to be punished even with a lighter weapon', () => {
		const m = practicePair('kaveh', 'sudabeh');
		const [a, b] = m.fighters;
		const { startup, active } = weapons.kaveh;
		b.x = a.x + 2.2;
		ticks(m, 1, weapon);
		ticks(m, startup + active - 1);
		expect(a.strikes).toBe(0);
		ticks(m, 1, {}, weapon);
		ticks(m, weapons.sudabeh.startup);
		expect(m.events).toMatchObject([{ type: 'heavy', action: 'weapon', side: 1, punish: true }]);
	});
});

describe('Dedicated grab', () => {
	it('throws a guarding opponent and does not auto-repeat while held', () => {
		const m = practicePair('kaveh', 'rostam');
		ticks(m, 90, grab, { block: true });
		expect(m.fighters[0].action).toBe('idle');
		expect(m.fighters[1].health).toBe(88);
	});

	it.each([
		[grab, chord],
		[chord, grab],
		[grab, grab]
	])('accepts either break input during the throw escape window', (attack, escape) => {
		const m = practicePair('kaveh', 'rostam');
		ticks(m, 9, attack);
		expect(m.fighters[1].action).toBe('thrown');
		ticks(m, m.freeze + 4);
		ticks(m, 1, {}, escape);
		expect(m.events).toMatchObject([{ type: 'parry' }]);
		ticks(m, 30);
		expect(m.fighters.map((f) => f.health)).toEqual([100, 100]);
	});
});
