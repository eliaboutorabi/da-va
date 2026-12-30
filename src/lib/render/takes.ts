// ACCAD Male 2, 30 Hz. End frames are inclusive. The lead foot must
// match the in-game stance. Mirroring swaps limbs as well as coordinates.
export const takes = {
	ready: { source: 'D1_StandToReady', start: 11, end: 88, mirror: true },
	bounce: { source: 'E8_Bounce', start: 77, end: 149, mirror: true },
	advance: { source: 'E3_Advance', start: 28, end: 58, mirror: true },
	retreat: { source: 'E5_Retreat', start: 132, end: 162, mirror: true },
	high: { source: 'E17_BlockMiddleHigh', start: 8, end: 40, mirror: true },
	low: { source: 'E18_BlockMiddleLow', start: 13, end: 48, mirror: true },
	surge: { source: 'E4_QuickAdvance', start: 16, end: 36, mirror: true },
	slip: { source: 'E19_DodgeLeft', start: 12, end: 56, mirror: true },
	duck: { source: 'E22_DuckRight', start: 8, end: 24, mirror: true },
	kick: {
		source: 'G2_FrontKick',
		start: 12,
		contact: 23,
		release: 24,
		end: 36,
		mirror: false,
		yaw: -45
	},
	roundhouse: {
		source: 'G8_RoundhouseLeft',
		start: 4,
		contact: 21,
		release: 24,
		end: 45,
		mirror: true,
		yaw: 4
	},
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
export type Take = keyof typeof takes;
export const bodyChannels = 12;
export const kickChannels = bodyChannels + 6;

export function stride(name: Take) {
	return name === 'kick' || name === 'roundhouse' ? kickChannels : bodyChannels;
}

// Centimetres for distances, radians for angles and unit-vector projections.
export function precision(c: number) {
	return (c >= 1 && c <= 3) || c === 7 || c === 11 || c >= 15 ? 10000 : 100;
}
