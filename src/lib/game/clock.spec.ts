import { expect, test } from 'vitest';
import { FightClock } from './clock';
import { FPS } from './combat';

test('60 Hz timestamp rounding cannot alternate skipped and double updates', () => {
	const clock = new FightClock();
	for (const offset of [0, 0.25, 8.33, 8.38, 16.4]) {
		clock.reset(offset);
		for (let i = 1; i <= 600; i++) {
			const n = clock.advance(Math.round((i * 10000) / FPS) / 10);
			if (i > 1) expect(n).toBe(1);
		}
	}
});

test.each([24, 30, 50, 59.94, 60, 90, 120, 144, 165, 240])('keeps real time at %s Hz', (hz) => {
	const clock = new FightClock();
	let ticks = 0;
	const frames = Math.round(hz * 60);
	for (let i = 1; i <= frames; i++) ticks += clock.advance((i * 1000) / hz);
	expect(Math.abs(ticks - (frames * FPS) / hz)).toBeLessThan(0.6);
});

test('limits catch-up and discards the pause gap', () => {
	const clock = new FightClock();
	expect(clock.advance(5000)).toBe(6);
	clock.reset(10000);
	expect(clock.advance(9999)).toBe(0);
	expect(clock.advance(10017)).toBe(1);
	expect(clock.drawMs).toBe(17);
});
