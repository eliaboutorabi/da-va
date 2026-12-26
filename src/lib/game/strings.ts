import { basics, weapons, type Basic, type Move } from './moves';
import type { Bearing, Button, Motion, Technique } from './techniques';
import type { FighterId } from './types';

export const bearings: Bearing[] = ['in', 'out', 'low', 'inLow', 'outLow'];
export const buttons: Button[] = ['punch', 'kick', 'weapon', 'special'];
export const directionNames: Record<Bearing, string> = {
	in: 'جلو',
	out: 'عقب',
	low: 'پایین',
	inLow: 'پایین و جلو',
	outLow: 'پایین و عقب'
};

export function bearingOf(relative: number, low: boolean): Bearing | undefined {
	if (relative > 0) return low ? 'inLow' : 'in';
	if (relative < 0) return low ? 'outLow' : 'out';
	return low ? 'low' : undefined;
}

type Impact = 'drive' | 'launch' | 'switch' | 'drain' | 'heat' | 'frost' | 'tether' | 'mark';
type Stroke = [Basic | 'weapon', Motion];
type Form = { fist: Stroke; foot: Stroke; blade: Motion; power: Stroke; impact: Impact };

// Distinct follow-throughs after a directional hit. The final impact also
// determines the spacing, resource or stance to play around after the string.
export const forms: Record<FighterId, Form> = {
	rostam: {
		fist: ['cross', 'drive'],
		foot: ['kick', 'heel'],
		blade: 'cleave',
		power: ['uppercut', 'rise'],
		impact: 'launch'
	},
	zahak: {
		fist: ['punch', 'hook'],
		foot: ['kick', 'crescent'],
		blade: 'draw',
		power: ['weapon', 'cut'],
		impact: 'tether'
	},
	gordafarid: {
		fist: ['cross', 'palm'],
		foot: ['roundhouse', 'crescent'],
		blade: 'thrust',
		power: ['roundhouse', 'heel'],
		impact: 'switch'
	},
	'ibn-sina': {
		fist: ['punch', 'palm'],
		foot: ['kick', 'heel'],
		blade: 'thrust',
		power: ['cross', 'palm'],
		impact: 'drain'
	},
	kaveh: {
		fist: ['cross', 'hammer'],
		foot: ['kick', 'heel'],
		blade: 'cleave',
		power: ['weapon', 'cleave'],
		impact: 'heat'
	},
	anahita: {
		fist: ['punch', 'palm'],
		foot: ['kick', 'crescent'],
		blade: 'cut',
		power: ['uppercut', 'rise'],
		impact: 'switch'
	},
	'div-e-sepid': {
		fist: ['cross', 'hook'],
		foot: ['kick', 'heel'],
		blade: 'cleave',
		power: ['cross', 'hammer'],
		impact: 'frost'
	},
	sudabeh: {
		fist: ['punch', 'palm'],
		foot: ['kick', 'crescent'],
		blade: 'draw',
		power: ['weapon', 'thrust'],
		impact: 'drain'
	},
	jamshid: {
		fist: ['cross', 'drive'],
		foot: ['roundhouse', 'crescent'],
		blade: 'cut',
		power: ['weapon', 'thrust'],
		impact: 'mark'
	},
	akvan: {
		fist: ['cross', 'hook'],
		foot: ['roundhouse', 'heel'],
		blade: 'cleave',
		power: ['uppercut', 'rise'],
		impact: 'switch'
	},
	barbad: {
		fist: ['punch', 'hook'],
		foot: ['kick', 'crescent'],
		blade: 'cut',
		power: ['cross', 'palm'],
		impact: 'drive'
	},
	'fatemeh-khanum': {
		fist: ['punch', 'palm'],
		foot: ['kick', 'heel'],
		blade: 'draw',
		power: ['weapon', 'draw'],
		impact: 'launch'
	},
	ezhdeha: {
		fist: ['cross', 'hammer'],
		foot: ['roundhouse', 'crescent'],
		blade: 'cut',
		power: ['cross', 'drive'],
		impact: 'drive'
	},
	rudabeh: {
		fist: ['punch', 'hook'],
		foot: ['kick', 'crescent'],
		blade: 'draw',
		power: ['weapon', 'draw'],
		impact: 'tether'
	},
	simurgh: {
		fist: ['cross', 'palm'],
		foot: ['roundhouse', 'crescent'],
		blade: 'cut',
		power: ['roundhouse', 'crescent'],
		impact: 'launch'
	},
	manticore: {
		fist: ['punch', 'drive'],
		foot: ['kick', 'crescent'],
		blade: 'thrust',
		power: ['weapon', 'thrust'],
		impact: 'mark'
	}
};

export type StrokeData = Pick<Technique, 'action' | 'motion' | 'move'>;
export function linkButton(route: Technique, step: 1 | 2) {
	return step === 1 ? route.next : route.finish;
}

// The weapon is already in motion on a link, so its follow-up is faster
// than drawing from idle. Each link still has startup, range and recovery.
export function followStrike(id: FighterId, route: Technique, step: 1 | 2): StrokeData {
	const f = forms[id];
	const button = linkButton(route, step);
	const last = step === 2;
	const rising = !last && button === 'punch' && route.action === 'cross';
	const [action, motion]: Stroke = rising
		? ['uppercut', 'rise']
		: button === 'punch'
			? f.fist
			: button === 'kick'
				? f.foot
				: button === 'weapon'
					? ['weapon', f.blade]
					: f.power;
	const startup = rising
		? basics.uppercut.startup
		: (last ? 9 : 6) + (action === 'weapon' ? 2 : button === 'punch' ? 0 : 1);
	const move: Move = {
		startup,
		active: 4,
		recovery: last ? 21 : 12,
		advance: last ? 0.46 : 0.58,
		damage: last ? (button === 'special' ? 11 : 10) : 5,
		reach: action === 'weapon' ? weapons[id].reach : button === 'kick' ? 1.57 : 1.46,
		antiAir: true,
		launch: last
			? f.impact === 'launch'
				? 0.1
				: f.impact === 'drive'
					? 0.052
					: undefined
			: rising
				? 0.073
				: undefined
	};
	return { action, motion, move };
}
