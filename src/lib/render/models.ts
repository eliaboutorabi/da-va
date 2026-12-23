import * as court from './court';
import * as mythic from './mythic';
import type { FighterId } from '../game/types';
import * as smith from './smith';
import * as original from './armor';
import * as white from './white';
import * as queens from './queens';
import { head as bust } from './heads';

type Part = 'head' | 'torso' | 'sash' | 'upperArm' | 'forearm' | 'thigh' | 'shin' | 'foot';

function part(id: FighterId, which: Part) {
	if (id === 'jamshid' || id === 'barbad' || id === 'fatemeh-khanum' || id === 'rudabeh')
		return court[which](id);
	if (id === 'akvan' || id === 'ezhdeha' || id === 'simurgh' || id === 'manticore')
		return mythic[which](id);
	if (id === 'kaveh') return smith[which]();
	if (id === 'div-e-sepid') return white[which]();
	if (id === 'anahita' || id === 'sudabeh') return queens[which](id);
	return which === 'head' ? bust(id) : original[which](id);
}

export const head = (id: FighterId) => part(id, 'head');
export const torso = (id: FighterId) => part(id, 'torso');
export const sash = (id: FighterId) => part(id, 'sash');
export const upperArm = (id: FighterId) => part(id, 'upperArm');
export const forearm = (id: FighterId) => part(id, 'forearm');
export const thigh = (id: FighterId) => part(id, 'thigh');
export const shin = (id: FighterId) => part(id, 'shin');
export const foot = (id: FighterId) => part(id, 'foot');
