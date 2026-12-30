import { stances } from './stance';
import type { FighterId } from '../game/types';

// Profiles describe a silhouette and its movement envelope, not a fixed
// skeleton. The guard, hand shape, prop constraints and finish are personal.
export const templates = {
	power: {
		recordings: 'accad',
		width: 1,
		reach: 0,
		lift: 0,
		shoulder: 0,
		transfer: 0,
		tempo: 1,
		extension: 1,
		counter: 0.48
	},
	upright: {
		recordings: 'accad',
		width: 1,
		reach: 0,
		lift: 0,
		shoulder: 0,
		transfer: 0,
		tempo: 0.87,
		extension: 0.54,
		counter: 0.64
	},
	agile: {
		recordings: 'cmu',
		width: 0.8,
		reach: 21,
		lift: 1,
		shoulder: -0.29,
		transfer: 0.31,
		tempo: 0.94,
		extension: 0.95,
		counter: 0.22
	},
	flowing: {
		recordings: 'cmu',
		width: 0.86,
		reach: 16,
		lift: -7,
		shoulder: -0.18,
		transfer: 0.42,
		tempo: 0.83,
		extension: 0.81,
		counter: 0.17
	},
	compact: {
		recordings: 'cmu',
		width: 0.92,
		reach: 9,
		lift: -4,
		shoulder: -0.22,
		transfer: 0.26,
		tempo: 0.74,
		extension: 0.65,
		counter: 0.27
	}
} as const;
export type Template = keyof typeof templates;
type Fit = {
	template: Template;
	// A constrained hand follows its existing cup, hammer or instrument.
	rear?: number;
	lead?: number;
	tempo?: number;
};
export const movementFits: Partial<Record<FighterId, Fit>> = {
	rostam: { template: 'power' },
	kaveh: { template: 'power', rear: 0, lead: 0.59, tempo: 0.85 },
	zahak: { template: 'upright', rear: 0.67, lead: 0.53 },
	'ibn-sina': { template: 'upright', rear: 0.36, lead: 0.53, tempo: 0.8 },
	jamshid: { template: 'upright', rear: 0, lead: 0.48 },
	barbad: { template: 'upright', rear: 0, lead: 0 },
	gordafarid: { template: 'agile' },
	rudabeh: { template: 'agile', tempo: 0.83 },
	anahita: { template: 'flowing' },
	sudabeh: { template: 'flowing', tempo: 0.85 },
	'fatemeh-khanum': { template: 'compact', rear: 0 }
};

export function motionStance(id: FighterId, enabled: boolean) {
	const fit = enabled && movementFits[id];
	const base = stances[id];
	if (!fit) return base;
	const width = templates[fit.template].width;
	if (width === 1) return base;
	const [step, lift, rock] = base.feet;
	// Sudabeh's base is already narrow. Bringing the lead foot any closer
	// pulls her off the ball of the foot as she turns into a roundhouse.
	const stride = id === 'sudabeh' ? base.stride : base.stride * width;
	return { ...base, glide: true, stride, feet: [step * 0.846, lift * 0.61, rock * 0.72] as const };
}
