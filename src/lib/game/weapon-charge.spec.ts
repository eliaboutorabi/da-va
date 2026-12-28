import { expect, test } from 'vitest';
import { step } from './combat';
import { weapons } from './moves';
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
