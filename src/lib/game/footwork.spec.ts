import { expect, test } from 'vitest';
import { createMatch, step, stringPrompt, type Battle } from './combat';
import { ids, neutral, type Controls, type FighterId } from './types';
import { weapons } from './moves';
import { STEP_REACH, STEP_TICKS } from './footwork';
import { holdFrame, windTicks } from './weapon-charge';
import { decodePad } from './input';
import { createCpu } from './cpu';

function scene(id: FighterId = 'rostam', gap = 1.29) {
	const m = createMatch(id, id);
	m.phase = 'fight';
	m.fighters[0].x = -gap / 2;
	m.fighters[1].x = gap / 2;
	return m;
}
function tick(m: Battle, left: Partial<Controls> = {}, right: Partial<Controls> = {}) {
	step(m, [
		{ ...neutral(), ...left },
		{ ...neutral(), ...right }
	]);
}
function run(m: Battle) {
	tick(m, { right: true });
	tick(m);
	tick(m, { right: true });
	expect(m.fighters[0].running).toBe(true);
}
test.each(ids)('%s can step either way around a committed blade from either side', (id) => {
	for (const who of [0, 1])
		for (const dir of [-1, 1]) {
			const m = scene(id, 1.56);
			const dodger = m.fighters[who],
				foe = m.fighters[1 - who];
			const tap = weapons[id].startup - 9;
			let peak = 0;
			for (let t = 0; t < tap + STEP_TICKS + 4; t++) {
				const evade = decodePad({
					axes: [0, t === tap || t === tap + 3 ? dir : 0],
					buttons: []
				} as unknown as Gamepad).controls;
				const swing = { weapon: t === 0 };
				tick(m, who ? swing : evade, who ? evade : swing);
				peak = Math.max(peak, dodger.z * dir);
				expect(m.events.some((e) => e.type === 'parry' || e.type === 'jump')).toBe(false);
			}
			expect(peak).toBeCloseTo(STEP_REACH);
			expect(foe.evaded).toBe(true);
			expect(dodger).toMatchObject({ health: 100, z: 0, airborne: false, action: 'idle' });
		}
});
test('a sidestep avoids committed straights and throws, but a sweep or late dodge still connects', () => {
	for (const key of ['punch', 'grab', 'sweep', 'roundhouse', 'late'] as const) {
		const m = scene();
		for (let i = 0; i < 43; i++) {
			const strike =
				key === 'sweep'
					? { kick: true, down: true }
					: key === 'roundhouse'
						? { kick: true, right: true }
						: key === 'grab'
							? { grab: true }
							: { punch: true };
			tick(m, i === 0 ? strike : {}, { down: i === 0 || i === (key === 'late' ? 5 : 2) });
		}
		expect(m.fighters[1].health < 100, key).toBe(['sweep', 'roundhouse', 'late'].includes(key));
	}
});
test('stepping behind a straight weapon allows a counter on the return', () => {
	const m = scene();
	for (let t = 0; t < 37; t++)
		tick(m, { weapon: t === 0 }, { up: t === 3 || t === 6, punch: t === 17 });
	expect(m.fighters[1].health).toBe(100);
	expect(m.fighters[0].health).toBeLessThan(100);
});
test('one tap can become an aerial strike and holding the second tap does not cause a jump', () => {
	const m = scene('anahita', 5);
	for (let t = 0; t < 26; t++) {
		tick(m, { up: t === 0, kick: t === 2 }, { up: t === 0 || t >= 4 });
		if (t === 9) expect(m.fighters[0].y).toBeGreaterThan(0.6);
		if (t === 13) expect(m.fighters[1].z).toBeCloseTo(-STEP_REACH);
	}
	expect(m.fighters[1].airborne).toBe(false);
});
test.each(ids)('%s can chase from across the arena and confirm all three running strings', (id) => {
	for (const button of ['punch', 'kick', 'weapon'] as const) {
		const m = scene(id, 6.7);
		const [a, b] = m.fighters;
		run(m);
		for (let t = 0; t < 52 && b.x - a.x > 1.8; t++) tick(m);
		expect(a.running).toBe(true);
		tick(m, { [button]: true });
		expect(a.runningStrike).toBe(true);
		const inputs: string[] = [button];
		for (let t = 0; t < 100; t++) {
			const prompt = stringPrompt(m, 0);
			if (prompt && m.freeze === 2) {
				inputs.push(prompt.next);
				tick(m, { [prompt.next]: true });
			} else tick(m);
			if (a.combo === 3) break;
		}
		expect([inputs.length, a.combo], inputs.join(' ')).toEqual([3, 3]);
	}
});
test('run can be checked with guard or back, auto-brakes and allows a throw, low or signature', () => {
	for (const input of ['block', 'left', 'special', 'grab', 'low', 'stop'] as const) {
		const m = scene('rostam', 5);
		const [a, b] = m.fighters;
		run(m);
		for (let i = 0; i < 40 && b.x - a.x > 1.64; i++) tick(m);
		tick(
			m,
			input === 'low' ? { down: true, kick: true } : input === 'stop' ? {} : { [input]: true }
		);
		if (input === 'stop') for (let i = 0; i < 11; i++) tick(m);
		expect(a.action, input).toBe(
			{
				low: 'kick',
				grab: 'throw',
				special: 'forward',
				block: 'block',
				left: 'walk',
				stop: 'idle'
			}[input]
		);
		if (input === 'low') expect(a.move?.height).toBe('low');
		expect(a.running).toBe(false);
		expect(b.x - a.x).toBeGreaterThan(1.17);
	}
});
test('double forward during weapon hitstop queues a chase after impact, never on block', () => {
	for (const block of [false, true]) {
		const m = scene('kaveh', 2.45);
		const [a, b] = m.fighters;
		for (let i = 0; i < 85 && !m.freeze; i++)
			tick(m, { weapon: i < holdFrame(a.id) + windTicks(a.id) + 2 }, { block });
		expect(m.freeze).toBeGreaterThan(3);
		let ran = false;
		for (let i = 0; i < 43; i++) {
			tick(m, { right: i === 0 || i === 3 }, { block });
			ran ||= !!a.running;
		}
		expect(ran).toBe(!block);
		if (!block) expect(b.x - a.x).toBeLessThan(2);
	}
});

test('a throw can be chased on the release frame even from the right side', () => {
	const m = scene('rostam', 1.21);
	const [victim, thrower] = m.fighters;
	tick(m, {}, { grab: true });
	for (let i = 0; i < 50 && !victim.knocked; i++) tick(m);
	expect(victim.knocked).toBe(true);
	for (let i = 0; i < 13; i++) tick(m, {}, { left: i === 0 || i === 3 });
	expect(thrower.running).toBe(true);
	expect(thrower.x).toBeLessThan(0.4);
});

test('hard CPU reads a charged weapon and can evade in either direction', () => {
	const observed = new Set<number>();
	for (let seed = 1; seed <= 256 && observed.size < 2; seed++) {
		const m = scene('kaveh', 2.55);
		const cpu = createCpu('hard', seed);
		const [, b] = m.fighters;
		for (let t = 0; t < 70; t++) {
			tick(m, { weapon: t < holdFrame('kaveh') + windTicks('kaveh') + 2 }, cpu(m, 1));
			if (b.depthStep && m.fighters[0].evaded) observed.add(b.depthStep);
		}
	}
	expect(observed).toEqual(new Set([-1, 1]));
});
