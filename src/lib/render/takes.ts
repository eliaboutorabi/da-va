// ACCAD Male 2, 30 Hz. End frames are inclusive. The lead foot must
// match the in-game stance. Mirroring swaps limbs as well as coordinates.
export const takes = {
	ready: { source: 'D1_StandToReady', start: 11, end: 88, mirror: true },
	bounce: { source: 'E8_Bounce', start: 77, end: 149, mirror: true },
	advance: { source: 'E3_Advance', start: 28, end: 58, mirror: true },
	retreat: { source: 'E5_Retreat', start: 132, end: 162, mirror: true },
	high: { source: 'E17_BlockMiddleHigh', start: 8, end: 40, mirror: true },
	low: { source: 'E18_BlockMiddleLow', start: 13, end: 48, mirror: true },
	punch: { source: 'E4_CrossRight', start: 6, contact: 21, release: 23, end: 50, mirror: false },
	cross: { source: 'E1_JabLeft', start: 23, contact: 35, release: 37, end: 60, mirror: false },
	uppercut: {
		source: 'E7_UppercutLeft',
		start: 10,
		contact: 26,
		release: 30,
		end: 56,
		mirror: true
	}
} as const;
export const channels = 12;
