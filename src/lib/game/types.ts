export const ids = ['rostam', 'zahak', 'gordafarid', 'ibn-sina'] as const;
export type FighterId = (typeof ids)[number];
export type Difficulty = 'easy' | 'normal' | 'hard';
export type Action =
	| 'idle'
	| 'walk'
	| 'jump'
	| 'crouch'
	| 'block'
	| 'punch'
	| 'kick'
	| 'special'
	| 'forward'
	| 'super'
	| 'hit'
	| 'ko'
	| 'victory';
export type Controls = Record<
	'left' | 'right' | 'up' | 'down' | 'punch' | 'kick' | 'block' | 'special' | 'super',
	boolean
>;
export const neutral = (): Controls => ({
	left: false,
	right: false,
	up: false,
	down: false,
	punch: false,
	kick: false,
	block: false,
	special: false,
	super: false
});
export type Pose = {
	action: Action;
	progress: number;
	time: number;
	facing: 1 | -1;
	moving: number;
	airborne: boolean;
	crouching: boolean;
};
export interface FighterState extends Pose {
	id: FighterId;
	x: number;
	y: number;
	health: number;
	meter: number;
	wins: number;
	timing: number;
	zone?: { x: number; radius: number; life: number };
}
export type Side = 0 | 1;
export type EventKind =
	| 'punch'
	| 'kick'
	| 'jump'
	| 'block'
	| 'parry'
	| 'hit'
	| 'heavy'
	| 'special'
	| 'forward'
	| 'super'
	| 'ready'
	| 'fight'
	| 'ko'
	| 'win'
	| 'perfect';
export type GameEvent = { type: EventKind; side: Side; x: number; y: number };
export interface Match {
	fighters: [FighterState, FighterState];
	frame: number;
	seconds: number;
	round: number;
	phase: 'ready' | 'fight' | 'ko' | 'over';
	winner: Side | null;
	events: GameEvent[];
}
