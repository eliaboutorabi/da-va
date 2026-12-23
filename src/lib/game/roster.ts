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
	},
	kaveh: {
		name: 'Kaveh',
		title: 'The Blacksmith',
		color: '#ff782f',
		moves: [
			['Anvil Guard', 'Catch a strike to heat your hammer for a stronger swing.'],
			['Forge Swing', 'Launch your rival with a rising hammer blow. Heat adds a second hit.'],
			['Uprising', 'Plant the banner and send a shockwave across the ground. Heat two swings.']
		]
	},
	anahita: {
		name: 'Anahita',
		title: 'Lady of the Waters',
		color: '#54deff',
		moves: [
			['River Step', 'Slide under a high strike. A timed follow-up changes sides on impact.'],
			['Undertow', 'Pull a grounded rival into striking distance. Jump to escape the current.'],
			['Four Rivers', 'Four surges lift a rival into the air.']
		]
	},
	'div-e-sepid': {
		name: 'Div-e Sepid',
		title: 'The White Demon',
		color: '#b4d6ff',
		moves: [
			['Cave Grip', 'Snatch a nearby rival through their guard and hurl them back.'],
			['Blind Snow', 'Breathe a cone of frost that slows the next dash.'],
			['Peak Crusher', 'Crush a low guard with an overhead slab of ice.']
		]
	},
	sudabeh: {
		name: 'Sudabeh',
		title: 'The Temptress',
		color: '#ff5095',
		moves: [
			['Velvet Lure', 'Catch a high or mid strike in the veil and draw the attacker close.'],
			['Mirror Kiss', 'Cast a reflection ahead. Catch a dash to trade places.'],
			['Trial by Fire', 'Enclose a nearby rival between two advancing walls of flame.']
		]
	}
} as const satisfies Record<FighterId, unknown>;
