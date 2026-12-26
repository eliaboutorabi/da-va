import { ids, type FighterId } from './types';

/** Sample the reveal once so animation timing never changes the result. */
export function drawFighters(current: FighterId, opponent: FighterId, random = Math.random) {
	const pool = ids.filter((id) => id !== current && id !== opponent);
	const run: FighterId[] = [];
	for (let i = 0; i < 7; i++) {
		const n = Math.floor(random() * pool.length);
		run.push(pool[n]);
		pool[n] = pool[pool.length - 1];
		pool.pop();
	}
	return run;
}
