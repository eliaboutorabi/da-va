import { expect, test } from 'vitest';
import { practicePair, drills, replenish, spar } from './training';
import { neutral } from './types';
import { step } from './combat';

test.each(drills)('practice partner obeys %s using normal combat controls', (mode) => {
	const m = practicePair('rostam', 'zahak');
	expect(m.fighters.map((f) => f.meter)).toEqual([100, 100]);
	const human = { ...neutral(), special: true };
	expect(spar(m, mode, human)).toEqual(human);
	let lowest = 100;
	const actions = new Set<string>();
	for (let i = 0; i < 100; i++) {
		replenish(m);
		step(m, [neutral(), spar(m, mode, neutral())]);
		lowest = Math.min(lowest, m.fighters[0].health);
		const rival = m.fighters[1];
		actions.add((rival.crouching ? 'low ' : '') + rival.action);
	}
	const expected = {
		Free: 'idle',
		'High guard': 'block',
		'Low guard': 'low block',
		Jab: 'punch',
		Sweep: 'low kick',
		Throw: 'throw'
	};
	expect(actions.has(expected[mode])).toBe(true);
	if (['Jab', 'Sweep', 'Throw'].includes(mode)) expect(lowest).toBeLessThan(100);
});
