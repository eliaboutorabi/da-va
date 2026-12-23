import { expect, test } from 'vitest';
import { createMatch, FIRST_INTRO_FRAMES } from '../game/combat';
import { Director } from './direction';

test('the camera follows the dialogue cut, pulls back and settles before play', () => {
	const match = createMatch('rostam', 'zahak');
	const director = new Director();
	const at = (frame: number) => {
		match.frame = frame;
		return director.frame(match, false);
	};
	const cut = Math.ceil(FIRST_INTRO_FRAMES * 0.41);
	expect(at(cut - 1).speaker).toBe(0);
	expect(at(cut).speaker).toBe(1);
	expect(at(cut - 1).size).toBeLessThan(at(0).size);
	expect(at(cut * 2 - 1).size).toBeLessThan(at(cut).size);
	expect(at(cut * 2 - 1).opening).toBeGreaterThan(0.9);
	const wide = at(Math.floor(FIRST_INTRO_FRAMES * 0.94));
	expect(wide.weight).toBe(0);
	expect(wide.crane).toBeGreaterThan(0.5);
	expect(at(FIRST_INTRO_FRAMES).crane).toBeCloseTo(0);
});

test('reduced motion and a skipped introduction both use the combat camera', () => {
	const match = createMatch('anahita', 'kaveh');
	const director = new Director(true);
	for (const frame of [0, 150, 285]) {
		match.frame = frame;
		expect(director.frame(match, true)).toMatchObject({ opening: 0, crane: 0, weight: 0 });
	}
	match.frame = 24;
	match.phase = 'fight';
	expect(director.frame(match, false)).toMatchObject({ opening: 0, crane: 0, weight: 0 });
});
