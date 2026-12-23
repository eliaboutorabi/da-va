import { courtPalettes } from './court-palette';
import { mythicPalettes } from './mythic-palettes';

const ruby = '#b50929',
	lapis = '#104cc9',
	emerald = '#09d2bd';
export const palettes = {
	...courtPalettes,
	...mythicPalettes,
	kaveh: {
		skin: '#a65230',
		base: '#532826',
		trim: '#b43427',
		pants: '#362634',
		gem: '#ffbe51',
		build: 1.09
	},
	'div-e-sepid': {
		skin: '#414468',
		base: '#e1d4bf',
		trim: '#813644',
		pants: '#473e58',
		gem: '#66d9ff',
		build: 1.24
	},
	anahita: {
		skin: '#dc9a72',
		base: '#c8dee1',
		trim: '#0d7793',
		pants: '#e7e2dc',
		gem: '#35c5dc',
		build: 0.89
	},
	sudabeh: {
		skin: '#dc9a72',
		base: '#164b37',
		trim: '#b01d25',
		pants: '#2c1027',
		gem: '#248f63',
		build: 0.89
	},
	rostam: {
		skin: '#bd6741',
		base: '#864423',
		trim: lapis,
		pants: '#423047',
		gem: '#00abb9',
		build: 1.15
	},
	zahak: {
		skin: '#b96544',
		base: '#273051',
		trim: '#8d0c28',
		pants: '#302439',
		gem: '#93ec21',
		build: 1.02
	},
	gordafarid: {
		skin: '#df8553',
		base: '#a2122c',
		trim: '#722039',
		pants: '#493453',
		gem: ruby,
		build: 0.89
	},
	'ibn-sina': {
		skin: '#cd7646',
		base: '#037676',
		trim: '#3f2c80',
		pants: '#fff0ca',
		gem: emerald,
		build: 0.93
	}
};
