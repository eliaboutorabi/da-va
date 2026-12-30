// ACCAD Male 2, 30 Hz. End frames are inclusive. The lead foot must
// match the in-game stance. Mirroring swaps limbs as well as coordinates.
export const original = {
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
// The CMU takes are indexed here after removing the calibration frame
// and sampling every fourth frame (120 Hz -> 30 Hz). Source +Z faces
// the opponent. Rotate the diagonal walks before measuring the balance.
export const women = {
	transfer: { source: 'A02_Sway', start: 68, end: 188, yaw: 0 },
	step: { source: 'B03_Walk1', start: 110, end: 147, yaw: -133 },
	back: { source: 'B05_WalkBackwards', start: 84, end: 124, yaw: 43 },
	stance: { source: '144_06', start: 84, end: 142, yaw: 0 },
	lunge: { source: '144_11', start: 40, end: 72, yaw: 0 },
	parry: { source: '144_07', start: 503, end: 527, yaw: 2 },
	deflect: { source: '144_07', start: 286, end: 311, yaw: -18 },
	right: { source: '144_20', start: 56, contact: 65, release: 66, end: 74, yaw: 4 },
	left: { source: '144_13', start: 84, contact: 93, release: 94, end: 101, yaw: 0 },
	body: { source: '144_20', start: 282, contact: 292, release: 293, end: 301, yaw: 4 },
	front: { source: '144_05', start: 66, contact: 90, release: 92, end: 109, yaw: 3 },
	highKick: { source: '144_05', start: 121, contact: 145, release: 147, end: 165, yaw: 4 }
} as const;
export const takes = { ...original, ...women };
export type Take = keyof typeof takes;
export const bodyChannels = 12;
export const kickChannels = bodyChannels + 6;

export function stride(name: Take) {
	if (name === 'kick' || name === 'roundhouse' || name === 'front' || name === 'highKick')
		return kickChannels;
	return name === 'transfer' || name === 'step' || name === 'back'
		? bodyChannels + 1
		: bodyChannels;
}

// Centimetres for distances, radians for angles and unit-vector projections.
export function precision(c: number) {
	return (c >= 1 && c <= 3) || c === 7 || c === 11 || c >= 15 ? 10000 : 100;
}
