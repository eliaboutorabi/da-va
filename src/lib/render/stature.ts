import type { FighterId } from '../game/types';

// Fraction of the standard upright rig, measured at the soles.
const heights: Partial<Record<FighterId, number>> = {
	'fatemeh-khanum': 0.8,
	rudabeh: 0.91,
	sudabeh: 0.92,
	anahita: 0.93,
	gordafarid: 0.94
};

export function stature(id: FighterId) {
	return heights[id] ?? 1;
}
