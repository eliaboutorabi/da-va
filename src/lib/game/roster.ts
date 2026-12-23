import type { FighterId } from './types';
export const roster = {
	rostam: {
		name: 'Rostam',
		title: 'Champion of Sistan',
		color: '#ffb633',
		moves: [
			['Sun Guard', 'Catch an incoming strike and throw your rival back.'],
			['Lion Rush', 'Charge shoulder first through a light strike.'],
			['Seven Trials', 'Shatter the ground with a golden shockwave.']
		]
	},
	zahak: {
		name: 'Zahak',
		title: 'The Serpent King',
		color: '#9cfd48',
		moves: [
			['Fang Strike', 'Send a serpent forward at head height.'],
			['Coil Snare', 'Lay a low trap that roots a grounded rival.'],
			['Twin Eclipse', 'Strike with both serpents at long range.']
		]
	},
	gordafarid: {
		name: 'Gordafarid',
		title: 'Guardian of the White Fortress',
		color: '#ff6439',
		moves: [
			['Falcon Heel', 'Leap over a low guard with a flying kick.'],
			['Gate Sweep', 'Sweep the legs under a high guard.'],
			['Skybreaker', 'Launch a blazing rising kick from close range.']
		]
	},
	'ibn-sina': {
		name: 'Ibn Sina',
		title: 'The Great Physician',
		color: '#39ffdc',
		moves: [
			['Star Mirror', 'Counter an attack with a mirrored pulse.'],
			['Violet Mist', 'Set a cloud of mist in your opponent’s path.'],
			['Vital Pulse', 'Clear enemy traps and unleash a shockwave.']
		]
	}
} as const satisfies Record<FighterId, unknown>;
