import type { FighterId } from '../game/types';
type Shape = 'open' | 'seal' | 'silk' | 'claw' | 'loose';
export type Fit = {
	// Width across the metacarpals, reach and palm thickness measured
	// independently against the wrist and the forearm of this costume.
	size: [number, number, number];
	radius: number;
	skin: string;
	band: string;
	rim: string;
	// Openness, roll and flexion in rear and lead hands.
	pose: Shape;
	// On this beat deliver a palm heel or rake. The other blows use
	// the knuckles. This only changes the presentation of a hit.
	openStrike?: 'punch' | 'cross';
	rear: [number, number, number];
	lead: [number, number, number];
};

export const fits: Record<FighterId, Fit> = {
	rostam: {
		size: [1.36, 1.21, 1.22],
		radius: 7.1,
		skin: '#ae6446',
		band: '#392d29',
		rim: '#d1914d',
		pose: 'loose',
		rear: [0.2, 0.17, 0.04],
		lead: [0.68, -0.36, 0.17]
	},
	zahak: {
		size: [1.19, 1.16, 1.09],
		radius: 5.85,
		skin: '#a56149',
		band: '#391922',
		rim: '#dea254',
		pose: 'claw',
		rear: [0.69, 0.37, -0.03],
		lead: [0.93, 0.44, 0.13]
	},
	gordafarid: {
		size: [0.95, 0.97, 0.89],
		radius: 4.15,
		skin: '#b37255',
		band: '#5a2a22',
		rim: '#c28c52',
		pose: 'loose',
		rear: [0.19, 0.15, 0.08],
		lead: [0.89, -0.07, 0.24]
	},
	'ibn-sina': {
		openStrike: 'punch',
		size: [1.05, 1.11, 0.97],
		radius: 4.85,
		skin: '#bb775a',
		band: '#163b39',
		rim: '#d6a353',
		pose: 'seal',
		rear: [0.91, 0.12, 0.09],
		lead: [0.89, 0.2, 0.1]
	},
	kaveh: {
		size: [1.32, 1.19, 1.22],
		radius: 7.25,
		skin: '#76432d',
		band: '#3a211a',
		rim: '#95633c',
		pose: 'loose',
		rear: [0, 0, 0],
		lead: [0.2, -0.09, 0.08]
	},
	anahita: {
		openStrike: 'cross',
		size: [0.82, 0.94, 0.8],
		radius: 3.8,
		skin: '#d49371',
		band: '#395860',
		rim: '#e1e3dc',
		pose: 'silk',
		rear: [0.79, 0.19, 0.08],
		lead: [0.95, 0.43, 0.24]
	},
	'div-e-sepid': {
		openStrike: 'cross',
		size: [1.88, 1.63, 1.74],
		radius: 10.2,
		skin: '#635962',
		band: '#412826',
		rim: '#b38752',
		pose: 'claw',
		rear: [0.49, -0.15, 0.05],
		lead: [0.82, -0.23, 0.23]
	},
	sudabeh: {
		openStrike: 'punch',
		size: [0.84, 0.95, 0.83],
		radius: 3.96,
		skin: '#c98969',
		band: '#28372f',
		rim: '#d49647',
		pose: 'silk',
		rear: [0.69, 0.44, 0.09],
		lead: [0.92, -0.26, 0.32]
	},
	jamshid: {
		openStrike: 'cross',
		size: [1.08, 1.11, 1.03],
		radius: 4.96,
		skin: '#b47354',
		band: '#202f5b',
		rim: '#e8b356',
		pose: 'open',
		rear: [0, 0, 0],
		lead: [0.88, 0.56, 0.13]
	},
	akvan: {
		openStrike: 'cross',
		size: [1.59, 1.38, 1.48],
		radius: 8.1,
		skin: '#633a69',
		band: '#411f36',
		rim: '#d49f4d',
		pose: 'claw',
		rear: [0.52, -0.13, 0.17],
		lead: [0.9, 0.42, 0.26]
	},
	barbad: {
		openStrike: 'cross',
		size: [0.98, 1.03, 0.93],
		radius: 4.47,
		skin: '#b6704b',
		band: '#074443',
		rim: '#dcac59',
		pose: 'silk',
		rear: [0.68, 0.21, 0.15],
		lead: [0.94, 0.84, 0.18]
	},
	'fatemeh-khanum': {
		openStrike: 'punch',
		size: [1.04, 0.96, 1.02],
		radius: 5.55,
		skin: '#db9776',
		band: '#762137',
		rim: '#eda94d',
		pose: 'silk',
		rear: [0, 0, 0],
		lead: [0.82, 0.44, 0.22]
	},
	ezhdeha: {
		openStrike: 'punch',
		size: [1.56, 1.4, 1.41],
		radius: 7.84,
		skin: '#784637',
		band: '#291817',
		rim: '#b37b49',
		pose: 'claw',
		rear: [0.54, 0.37, 0.1],
		lead: [0.86, 0.16, 0.23]
	},
	rudabeh: {
		openStrike: 'punch',
		size: [0.81, 0.94, 0.79],
		radius: 3.8,
		skin: '#d88c6c',
		band: '#932837',
		rim: '#e1ae60',
		pose: 'silk',
		rear: [0.77, 0.35, 0.12],
		lead: [0.91, 0.46, 0.22]
	},
	simurgh: {
		openStrike: 'cross',
		size: [1.09, 1.13, 0.99],
		radius: 5.39,
		skin: '#bd702d',
		band: '#1a4a4c',
		rim: '#f6c059',
		pose: 'claw',
		rear: [0.74, 0.26, 0.1],
		lead: [0.94, -0.19, 0.27]
	},
	manticore: {
		openStrike: 'cross',
		size: [1.56, 1.4, 1.43],
		radius: 7.66,
		skin: '#892f25',
		band: '#23324d',
		rim: '#d3975b',
		pose: 'claw',
		rear: [0.52, 0.25, 0.17],
		lead: [0.78, 0.1, 0.26]
	}
};

// Radius of the closed grip varies with the scan, not the
// weapon's length. Limit the largest clubs to a usable handle.
export function handleRadius(id: FighterId) {
	const [, y, z] = fits[id].size;
	return Math.min(3.37, 2.45 * Math.sqrt(y * z));
}

export const gripAngle = 0.48;

// Distances above the lower hand in the finished (extended) mesh.
export function gripSpacing(id: FighterId) {
	return id === 'gordafarid' ? 52 : id === 'jamshid' ? 41 : id === 'ibn-sina' ? 42 : 0;
}
