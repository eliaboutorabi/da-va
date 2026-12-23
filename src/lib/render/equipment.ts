import * as smith from './smith';
import * as white from './white';
import * as queens from './queens';
import type { FighterId } from '../game/types';
import type { Sculpt } from './sculpt';
export function equipment(id: FighterId): { back?: Sculpt; hand?: Sculpt; hair?: Sculpt } {
	if (id === 'kaveh') return { back: smith.back(), hand: smith.hand() };
	if (id === 'div-e-sepid') return { back: white.back(), hair: white.hair() };
	if (id === 'anahita' || id === 'sudabeh') return { back: queens.back(id), hair: queens.hair(id) };
	return {};
}
