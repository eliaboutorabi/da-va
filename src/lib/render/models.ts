import type { FighterId } from '../game/types';
import * as smith from './smith';
import * as original from './armor';
import * as white from './white';
import * as queens from './queens';
import { head as bust } from './heads';

type Part =
	'head' | 'torso' | 'sash' | 'upperArm' | 'forearm' | 'fist' | 'palm' | 'thigh' | 'shin' | 'foot';

function part(id: FighterId, which: Part) {
	if (id === 'kaveh') return which === 'palm' ? original.palm('rostam') : smith[which]();
	if (id === 'div-e-sepid') return white[which]();
	if (id === 'anahita' || id === 'sudabeh') return queens[which](id);
	return which === 'head' ? bust(id) : original[which](id);
}

export const head = (id: FighterId) => part(id, 'head');
export const torso = (id: FighterId) => part(id, 'torso');
export const sash = (id: FighterId) => part(id, 'sash');
export const upperArm = (id: FighterId) => part(id, 'upperArm');
export const forearm = (id: FighterId) => part(id, 'forearm');
export const fist = (id: FighterId) => part(id, 'fist');
export const palm = (id: FighterId) => part(id, 'palm');
export const thigh = (id: FighterId) => part(id, 'thigh');
export const shin = (id: FighterId) => part(id, 'shin');
export const foot = (id: FighterId) => part(id, 'foot');
