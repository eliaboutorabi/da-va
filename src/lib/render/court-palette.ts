export const courtPalettes = {
	jamshid: {
		skin: '#b97149',
		base: '#1a469f',
		trim: '#f4e0ba',
		pants: '#ead4ae',
		gem: '#21bcdf',
		build: 1.08
	},
	barbad: {
		skin: '#b87147',
		base: '#09655e',
		trim: '#9e2758',
		pants: '#602b51',
		gem: '#37dfb7',
		build: 0.94
	},
	'fatemeh-khanum': {
		skin: '#e3a47b',
		base: '#2c2878',
		trim: '#da3267',
		pants: '#4c2137',
		gem: '#ff6996',
		build: 1.12
	},
	rudabeh: {
		skin: '#ce865d',
		base: '#561442',
		trim: '#ae2148',
		pants: '#e99a91',
		gem: '#f43b51',
		build: 0.89
	}
};
export type CourtId = keyof typeof courtPalettes;
