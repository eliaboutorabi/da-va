import * as court from './court';
import * as smith from './smith';
import * as white from './white';
import * as queens from './queens';
import type { FighterId } from '../game/types';
import type { Sculpt } from './sculpt';
export function equipment(id: FighterId): { back?: Sculpt; hand?: Sculpt; hair?: Sculpt } {
	if (id === 'jamshid') return { back: court.back(id), hand: court.prop(id) };
	if (id === 'barbad') return { back: court.back(id) };
	if (id === 'rudabeh') return { hair: court.hair(id) };
	if (id === 'fatemeh-khanum') return { hand: court.prop(id) };
	if (id === 'kaveh') return { back: smith.back(), hand: smith.hand() };
	if (id === 'div-e-sepid') return { back: white.back(), hair: white.hair() };
	if (id === 'anahita' || id === 'sudabeh') return { back: queens.back(id), hair: queens.hair(id) };
	return {};
}
