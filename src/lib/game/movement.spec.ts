import { describe, expect, it } from 'vitest';
import { createMatch, step, type Battle } from './combat';
import { decodePad, Input } from './input';
import { neutral, type Controls } from './types';

function arena() {
	const m = createMatch('rostam', 'zahak');
	m.phase = 'fight';
	m.fighters[0].x = -2.6;
	m.fighters[1].x = 2.6;
	return m;
}

function frames(
	m: Battle,
	count: number,
	left: Partial<Controls> = {},
	right: Partial<Controls> = {}
) {
	const input: [Controls, Controls] = [
		{ ...neutral(), ...left },
		{ ...neutral(), ...right }
	];
	for (let i = 0; i < count; i++) step(m, input);
}

describe('Directional jumps', () => {
	it.each([-4, 0, 1, 5])('accepts forward %i ticks after up on both keyboards', (delay) => {
		const m = arena();
		const input = new Input();
		const [a, b] = m.fighters;
		for (let tick = Math.min(0, delay); tick < 10; tick++) {
			if (!tick) {
				input.key('KeyW', true);
				input.key('ArrowUp', true);
			}
			if (tick === delay) {
				input.key('KeyD', true);
				input.key('ArrowLeft', true);
			}
			step(m, [input.take(0), input.take(1)]);
			if (!tick) expect(a.airborne && b.airborne).toBe(true);
		}
		expect(a.x).toBeGreaterThan(-2.2);
		expect(b.x).toBeLessThan(2.2);
		expect(a.vx).toBeGreaterThan(0.08);
		expect(a.vx).toBe(-b.vx);
	});

	it('lets an analog stick roll from vertical to diagonal but never reverse mid-flight', () => {
		const m = arena();
		const controls = (x: number) =>
			decodePad({ axes: [x, -0.7], buttons: [] } as unknown as Gamepad).controls;
		frames(m, 3, controls(0.34), controls(-0.34));
		frames(m, 2, controls(0.7), controls(-0.7));
		frames(m, 11, controls(-0.7), controls(0.7));
		expect(m.fighters[0].x).toBeGreaterThan(-1.5);
		expect(m.fighters[1].x).toBeLessThan(1.5);
	});

	it('recognizes a light diagonal on the stick', () => {
		const m = arena();
		const pad = { axes: [0.5, -0.5], buttons: [] } as unknown as Gamepad;
		frames(m, 1, decodePad(pad).controls);
		expect(m.fighters[0].airborne).toBe(true);
		expect(m.fighters[0].vx).toBeGreaterThan(0);
	});

	it('preserves the rolled direction even when hitstop covers the entire tap', () => {
		const m = arena();
		m.freeze = 5;
		frames(m, 1, { up: true });
		frames(m, 1, { right: true, up: true });
		frames(m, 3);
		expect(m.fighters[0].airborne).toBe(false);
		frames(m, 1);
		expect(m.fighters[0].vx).toBeGreaterThan(0);
	});

	it('jumps on the first free tick after a held diagonal outlives the input buffer', () => {
		const m = arena();
		frames(m, 1, { punch: true });
		frames(m, 16, { up: true, right: true });
		expect(m.fighters[0].action).toBe('punch');
		frames(m, 1, { up: true, right: true });
		expect(m.fighters[0].airborne).toBe(true);
		expect(m.fighters[0].vx).toBeGreaterThan(0);
	});

	it('lands in roughly half a second, repeats held up and stops on release', () => {
		const m = arena();
		const f = m.fighters[0];
		frames(m, 16, { up: true });
		expect(f.y).toBeGreaterThan(1.1);
		frames(m, 16, { up: true });
		expect(f.airborne).toBe(false);
		frames(m, 1, { up: true });
		expect(m.events.map((e) => e.type)).toEqual(['jump']);
		frames(m, 40);
		expect(f.action).toBe('idle');
	});

	it('makes a quick up-forward tap a shorter hop than holding the diagonal', () => {
		const m = arena();
		frames(m, 2, { up: true, right: true }, { up: true, left: true });
		frames(m, 20, {}, { up: true, left: true });
		expect(m.fighters[0].airborne).toBe(false);
		expect(m.fighters[1].airborne).toBe(true);
		expect(m.fighters[0].x).toBeLessThan(-1);
	});
});

describe('Directional defense', () => {
	function corner() {
		const m = arena();
		m.fighters[0].x = 2.82;
		m.fighters[1].x = 4;
		return m;
	}

	it('blocks while retreating with either facing, without parrying', () => {
		for (const side of [0, 1]) {
			const m = arena();
			m.fighters[0].x = -0.59;
			m.fighters[1].x = 0.59;
			const defense = { left: !side, right: !!side };
			const attack = { kick: true };
			const move = (n: number) => frames(m, n, side ? attack : defense, side ? defense : attack);
			move(10);
			expect(m.fighters[side].action).toBe('walk');
			expect(Math.abs(m.fighters[side].x)).toBeGreaterThan(0.65);
			move(1);
			expect(m.events).toMatchObject([{ type: 'block', side }]);
			expect(m.fighters[side].health).toBe(100);
		}
	});

	it('requires down-back for lows and standing back for mids', () => {
		for (const low of [false, true]) {
			for (const down of [false, true]) {
				const m = corner();
				frames(m, 11, { kick: true, down: low }, { right: true, down });
				expect(m.fighters[1].action).toBe(low === down ? 'block' : 'hit');
			}
		}
	});

	it('blocks a high jab standing and ducks it crouching', () => {
		const m = corner();
		frames(m, 7, { punch: true }, { right: true });
		expect(m.events).toMatchObject([{ type: 'block', side: 1 }]);
		const crouched = corner();
		frames(crouched, 10, { punch: true }, { right: true, down: true });
		expect(crouched.fighters[0].strikes).toBe(0);
		expect(crouched.fighters[1].health).toBe(100);
	});

	it('still lets the guard button parry while back is held', () => {
		const m = corner();
		frames(m, 6, { punch: true }, { right: true });
		frames(m, 1, {}, { right: true, block: true });
		expect(m.events).toMatchObject([{ type: 'parry', side: 1 }]);
	});

	it('does not guard when attacking, walking forward or letting go during a backdash', () => {
		for (const last of [{ right: true, kick: true }, { left: true }, {}]) {
			const m = corner();
			frames(m, 1, { punch: true }, { right: true });
			frames(m, 1);
			frames(m, 4, {}, { right: true });
			frames(m, 1, {}, last);
			expect(m.fighters[1].action).toBe('hit');
		}
	});

	it('allows braking a forward dash into guard after its committed start', () => {
		const m = corner();
		frames(m, 1, { punch: true }, { left: true });
		frames(m, 1);
		frames(m, 4, {}, { left: true });
		frames(m, 1, {}, { right: true });
		expect(m.events).toMatchObject([{ type: 'block', side: 1 }]);
	});
});
