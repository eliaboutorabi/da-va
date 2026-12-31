import { expect, test } from 'vitest';
import { step, tumble } from './combat';
import { weapons } from './moves';
import { forms } from './strings';
import { practicePair, spar } from './training';
import { ids, neutral, type FighterId, type Controls, type Side } from './types';
import { holdFrame, RELEASE_TICKS, windTicks } from './weapon-charge';

const hold = { weapon: true };
const block = { block: true };
function drill(id: FighterId, side: Side = 0) {
	const m = practicePair(id, id);
	const me = m.fighters[side],
		other = m.fighters[1 - side];
	const tick = (n: number, mine: Partial<Controls> = {}, theirs: Partial<Controls> = {}) => {
		const a = { ...neutral(), ...mine },
			b = { ...neutral(), ...theirs };
		for (let i = 0; i < n; i++) step(m, side ? [b, a] : [a, b]);
	};
	return {
		m,
		me,
		other,
		tick,
		gold: holdFrame(id) + windTicks(id),
		swing: weapons[id].startup - holdFrame(id) + 1
	};
}

test.each(ids)(
	'%s holds at a fixed distance and delivers one timed strike on either side',
	(id) => {
		for (const side of [0, 1] as const) {
			const { m, me, other, tick, gold, swing } = drill(id, side);
			const { reach, advance, damage } = weapons[id];
			other.x = me.x + me.facing * (reach + advance + 0.32);
			tick(gold, hold);
			expect(m.events.map((e) => e.type)).toEqual(['weaponReady']);
			expect(me).toMatchObject({ weaponCharge: 1, weaponHolding: true });
			const position = me.x;
			tick(RELEASE_TICKS - 1, hold);
			expect(me.x).toBe(position);
			expect(other.health).toBe(100);
			expect(m.events).toHaveLength(0);
			tick(1);
			expect(m.events.map((e) => e.type)).toEqual(['weaponSwing']);
			expect(me.weaponPerfect).toBe(true);
			tick(swing - 1);
			expect(other.health).toBe(100 - damage - 7);
			expect(m.freeze).toBe(12);
			expect(me.timing).toBe(0);
			tick(60);
			expect(other.health).toBe(100 - damage - 7);
			expect(me.weaponCharge).toBeUndefined();
		}
	}
);

test.each(ids)(
	'%s auto-releases without the precision bonus and never repeats while held',
	(id) => {
		const { me, other, tick } = drill(id);
		tick(180, hold);
		expect(me.action).toBe('idle');
		expect(other.health).toBe(100 - weapons[id].damage - 4);
	}
);

test.each(ids)('%s demonstrates the precision strike with normal training inputs', (id) => {
	const { m } = drill(id);
	let hits = 0;
	for (let i = 0; i < 110; i++) {
		step(m, [neutral(), spar(m, 'Weapon release', neutral())]);
		if (m.events.some((e) => e.type === 'heavy' && e.side === 1)) {
			expect(m.fighters[1].weaponPerfect).toBe(true);
			hits++;
		}
	}
	expect(hits).toBe(1);
});

test('a held attack can be interrupted, feinted or parried and never damages a standing guard', () => {
	for (const mode of ['interrupt', 'feint', 'parry', 'guard', 'miss']) {
		const { m, me, other, tick, gold, swing } = drill('rostam');
		if (mode === 'miss') other.x = 3.6;
		if (mode === 'interrupt') {
			tick(15, hold);
			tick(7, hold, { punch: true });
			expect(me.action).toBe('hit');
		} else if (mode === 'feint') {
			tick(14, hold);
			tick(1, { ...hold, ...block });
			expect(me.duration).toBe(6);
			expect(me.weaponCharge).toBeUndefined();
		} else {
			tick(gold, hold, mode === 'guard' ? block : {});
			tick(swing - 1, {}, mode === 'guard' ? block : {});
			tick(1, {}, block);
			expect(m.events.map((e) => e.type)).toEqual(
				mode === 'miss' ? [] : [mode === 'guard' ? 'block' : 'parry']
			);
		}
		tick(75);
		expect(other.health).toBe(100);
		expect(me.weaponHolding).toBe(false);
	}
});

test('a partial release scales without a precision effect', () => {
	const { me, other, tick, gold, swing } = drill('kaveh');
	tick(gold - 17, hold);
	tick(swing);
	expect(me.weaponCharge).toBe(0.5);
	expect(me.weaponPerfect).toBe(false);
	expect(other.health).toBe(88);
	expect(me.heat).toBe(0);
});

test('a release captured during hitstop stays released, even if re-pressed', () => {
	const { m, me, tick, gold } = drill('kaveh');
	tick(gold, hold);
	m.freeze = 4;
	tick(1);
	tick(4, hold);
	expect(me.weaponPerfect).toBe(true);
	expect(m.events.map((e) => e.type)).toEqual(['weaponSwing']);
});

test('holding a direction plus weapon never pauses an opener or a combo', () => {
	const { me, other, tick } = drill('rostam');
	tick(1, { ...hold, right: true });
	expect(me.chainStep).toBe(1);
	tick(me.move!.startup, hold);
	expect(other.health).toBeLessThan(100);
	expect(me.weaponHolding).toBe(false);
});

test.each(ids)('%s earns its weapon effect on a clean release', (id) => {
	const { me, other, tick, gold, swing } = drill(id);
	me.meter = 0;
	other.meter = 50;
	tick(gold, hold);
	tick(swing);
	switch (id) {
		case 'rostam':
		case 'fatemeh-khanum':
		case 'simurgh':
			expect(other.vy).toBeGreaterThan(0);
			break;
		case 'zahak':
		case 'rudabeh':
			expect(other.vx).toBeLessThan(0);
			break;
		case 'gordafarid':
		case 'anahita':
		case 'akvan':
			expect(me.x).toBeGreaterThan(other.x);
			expect(me.facing).toBe(-1);
			break;
		case 'kaveh':
			expect(me.heat).toBe(1);
			break;
		case 'div-e-sepid':
			expect(other.chill).toBe(150);
			break;
		case 'jamshid':
		case 'manticore':
			expect(me.mark).toBe(other.x);
			break;
		case 'ibn-sina':
		case 'sudabeh':
			expect([me.meter, other.meter]).toEqual([30, 37]);
			break;
		case 'barbad':
		case 'ezhdeha':
			expect(other.vx).toBeGreaterThan(0.2);
	}
});

test.each(ids)('%s drives a full release to the floor from both sides, even on timeout', (id) => {
	for (const side of [0, 1] as const) {
		for (const timed of [true, false]) {
			const { me, other, tick, gold, swing } = drill(id, side);
			other.meter = 100;
			tick(gold + (timed ? 0 : RELEASE_TICKS), hold);
			tick(swing, timed ? {} : hold);
			expect(me.weaponPerfect).toBe(timed);
			expect(other).toMatchObject({ action: 'hit', knocked: true, weaponFall: true });
			const start = other.x;
			let angle = 0,
				height = 0;
			for (let n = 0; n < 55; n++) {
				// Pressing guard after the hit cannot cancel a forced fall.
				tick(1, {}, block);
				height = Math.max(height, other.y);
				if (other.action !== 'hit') break;
				const next = tumble(other);
				expect(next).toBeGreaterThanOrEqual(angle);
				angle = next;
				if (other.airborne) expect(angle).toBeLessThan(1);
			}
			expect(height).toBeGreaterThan(0.24);
			expect(angle).toBeCloseTo(1);
			expect(other).toMatchObject({ action: 'downed', airborne: false, y: 0, meter: 100 });
			expect(other.weaponFall).toBeUndefined();
			if (!timed || forms[id].impact !== 'tether')
				expect((other.x - start) * me.facing).toBeGreaterThan(1.55);
			tick(29);
			expect(other).toMatchObject({ action: 'idle', knocked: false });
		}
	}
});

test.each(ids)('%s preserves standing defense, and a nearly full draw is still a stagger', (id) => {
	for (const guard of [false, true]) {
		const { other, tick, gold, swing } = drill(id);
		const input = guard ? block : {};
		tick(gold - (guard ? 0 : 1), hold, input);
		tick(swing, {}, input);
		expect(other.action).toBe(guard ? 'block' : 'hit');
		expect(other.knocked).toBe(false);
		expect(other.weaponFall).toBeUndefined();
		expect(other.vy).toBe(0);
	}
});

test('two fully charged weapons trade without losing the second impulse', () => {
	const { me, other, tick, gold, swing } = drill('kaveh');
	tick(gold, hold, hold);
	tick(swing);
	expect(me.weaponFall).toBe(true);
	expect(other.weaponFall).toBe(true);
	expect(other.vy).toBe(me.vy);
	expect(other.vx).toBe(-me.vx);
	tick(36);
	expect([me.action, other.action]).toEqual(['downed', 'downed']);
});

test('a charged weapon shatters armor and carries the victim into the wall once', () => {
	const { m, me, other, tick, gold, swing } = drill('rostam');
	me.x = 1.25;
	other.x = 3.37;
	tick(gold, hold);
	tick(swing - 1);
	other.armored = true;
	tick(1);
	expect(other.weaponFall).toBe(true);
	let rebounds = 0;
	for (let n = 0; n < 72 && other.action === 'hit'; n++) {
		tick(1);
		if (m.events.some((e) => e.type === 'heavy')) rebounds++;
		expect(other.x).toBeLessThanOrEqual(4);
		expect(other.y).toBeGreaterThanOrEqual(0);
	}
	expect(rebounds).toBe(1);
	expect(other.action).toBe('downed');
});

test('a lethal full strike completes its drop at ground contact', () => {
	const { other, tick, gold, swing } = drill('kaveh');
	other.health = 1;
	tick(gold, hold);
	tick(swing);
	expect(other).toMatchObject({ action: 'ko', weaponFall: true });
	tick(1);
	for (let n = 0; other.airborne && n < 60; n++) {
		expect(tumble(other)).toBeLessThan(1);
		tick(1);
	}
	expect(tumble(other)).toBeCloseTo(1);
});

test('a late trap can juggle a forced fall but cannot hit a body at touchdown', () => {
	for (const beforeLanding of [1, 3]) {
		const { m, me, other, tick, gold, swing } = drill('jamshid');
		tick(gold, hold);
		tick(swing);
		tick(m.freeze + other.duration - beforeLanding);
		expect(other.airborne).toBe(true);
		const angle = tumble(other);
		const hp = other.health;
		me.zone = { x: other.x, radius: 0.45, life: 1 };
		tick(1);
		expect(tumble(other)).toBeGreaterThanOrEqual(angle);
		if (beforeLanding === 1) {
			expect(other.health).toBe(hp);
			expect(other.y).toBe(0);
		} else {
			expect(other.health).toBeLessThan(hp);
			expect(other.weaponFall).toBe(true);
		}
		tick(m.freeze + other.duration - other.age + 1);
		expect(other.action).toBe('downed');
	}
});
