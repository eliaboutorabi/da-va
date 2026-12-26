import { asset } from '$app/paths';
import type { FighterId } from '../lib/game/types';

export function portrait(id: FighterId) {
	return id === 'rostam' || id === 'zahak' || id === 'gordafarid' || id === 'ibn-sina'
		? asset(`art/${id}-ii.webp`)
		: asset(`art/${id}.webp`);
}
