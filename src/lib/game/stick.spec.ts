import { describe, expect, it } from 'vitest';
import { Input } from './input';
import { sector } from './stick';
import { practicePair } from './training';
import { step } from './combat';

describe('Touch pad', () => {
	it('leaves the centre neutral and holds a diagonal until the thumb leaves its sector', () => {
		expect(sector(0.14, 0.1)).toEqual([]);
		expect(sector(0, -0.5)).toEqual(['up']);
		expect(sector(0.8, 0.8)).toEqual(['right', 'down']);
		expect(sector(-1, 0.43)).toEqual(['left']);
		expect(sector(-1, 0.43, ['left', 'down'])).toEqual(['left', 'down']);
		expect(sector(-1, 0.2, ['left', 'down'])).toEqual(['left']);
	});
	it('moves, jumps and attacks with two fingers independently', () => {
		const m = practicePair('rostam', 'zahak');
		const input = new Input();
		input.steer(33, sector(0.84, 0));
		step(m, [input.take(0), input.take(1)]);
		input.steer(33, sector(0.72, -0.72));
		step(m, [input.take(0), input.take(1)]);
		expect(m.fighters[0].vx).toBeGreaterThan(0);
		expect(m.fighters[0].action).toBe('jump');
		input.pointer(72, 'kick');
		input.steer(33, sector(0, 0));
		expect(input.take(0)).toMatchObject({ right: false, up: false, kick: true });
		input.pointer(72);
		expect(input.take(0).kick).toBe(false);
	});
	it('keeps a tap between ticks and discards canceled motion or stale slide directions', () => {
		const input = new Input();
		input.steer(1, sector(-0.98, 0));
		input.steer(1, sector(0.63, 0.81));
		input.steer(1, [], true);
		expect(input.take(0)).toMatchObject({ left: false, right: true, down: true });
		expect(input.take(0).down).toBe(false);
		input.steer(7, sector(0.9, 0));
		input.steer(7, []);
		expect(input.take(0).right).toBe(false);
		input.steer(9, sector(-0.78, 0.68));
		input.reset({ keepDirections: true });
		expect(input.take(0)).toMatchObject({ left: true, down: true });
		input.reset();
		expect(input.take(0)).toMatchObject({ left: false, down: false });
	});
});
