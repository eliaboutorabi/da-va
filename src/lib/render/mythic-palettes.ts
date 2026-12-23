// Kept independent of Sculpt so costume.ts can assign the surface finishes
// before any character geometry is built.
export const mythicPalettes = {
	akvan: {
		skin: '#654486',
		base: '#ed9223',
		trim: '#6b2684',
		pants: '#342336',
		gem: '#b183ff',
		build: 1.24
	},
	ezhdeha: {
		skin: '#453947',
		base: '#373044',
		trim: '#ab4021',
		pants: '#3e3446',
		gem: '#ff471f',
		build: 1.18
	},
	simurgh: {
		skin: '#ca781e',
		base: '#b6301b',
		trim: '#133f80',
		pants: '#16787e',
		gem: '#74d8fb',
		build: 1
	},
	manticore: {
		skin: '#b64532',
		base: '#8d2325',
		trim: '#e0952b',
		pants: '#173577',
		gem: '#a3e753',
		build: 1.16
	}
} as const;

export type MythicId = keyof typeof mythicPalettes;
