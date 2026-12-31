import type { Attack, Move } from './moves';
import type { Bearing, Motion, Technique } from './techniques';

export const ids = [
	'rostam',
	'zahak',
	'gordafarid',
	'ibn-sina',
	'kaveh',
	'anahita',
	'div-e-sepid',
	'sudabeh',
	'jamshid',
	'akvan',
	'barbad',
	'fatemeh-khanum',
	'ezhdeha',
	'rudabeh',
	'simurgh',
	'manticore'
] as const;
export type FighterId = (typeof ids)[number];
export type Difficulty = 'easy' | 'normal' | 'hard';
export type Action =
	| 'idle'
	| 'walk'
	| 'dash'
	| 'sidestep'
	| 'jump'
	| 'crouch'
	| 'block'
	| 'punch'
	| 'cross'
	| 'uppercut'
	| 'roundhouse'
	| 'weapon'
	| 'throw'
	| 'thrown'
	| 'downed'
	| 'rise'
	| 'kick'
	| 'special'
	| 'forward'
	| 'down'
	| 'super'
	| 'hit'
	| 'ko'
	| 'victory';
export type Controls = Record<
	| 'left'
	| 'right'
	| 'up'
	| 'down'
	| 'punch'
	| 'kick'
	| 'weapon'
	| 'grab'
	| 'block'
	| 'special'
	| 'super',
	boolean
>;
export const neutral = (): Controls => ({
	left: false,
	right: false,
	up: false,
	down: false,
	punch: false,
	kick: false,
	weapon: false,
	grab: false,
	block: false,
	special: false,
	super: false
});
export type Pose = {
	/** Metres perpendicular to the fighting line. Positive is toward the camera. */
	z?: number;
	aimDepth?: number;
	depthStep?: 1 | -1;
	running?: boolean;
	runPhase?: number;
	runWeight?: number;
	runningStrike?: boolean;
	/** A held neutral weapon pauses at half wind-up. Power lasts through recovery. */
	weaponHolding?: boolean;
	weaponCharge?: number;
	weaponPerfect?: boolean;
	/** Move-local frame at which the other fighter caught this weapon on guard. */
	weaponGuardAt?: number;
	/** Forced knockdown from a fully wound weapon, including the landing tick. */
	weaponFall?: boolean;
	move?: Move;
	technique?: Motion;
	chainStep?: 1 | 2 | 3;
	action: Action;
	progress: number;
	time: number;
	facing: 1 | -1;
	moving: number;
	airborne: boolean;
	crouching: boolean;
	timing?: number;
	reaction?: 'body' | 'sweep' | 'cross' | 'rising' | 'high';
	perfect?: boolean;
	knocked?: boolean;
	/** Fraction of a fall already completed before an airborne follow-up. */
	tumbleStart?: number;
	recovering?: boolean;
	heat?: number;
	chill?: number;
};
export interface FighterState extends Pose {
	route?: Technique;
	bearing?: Bearing;
	id: FighterId;
	x: number;
	y: number;
	health: number;
	meter: number;
	wins: number;
	timing: number;
	/** Extra special input available on the current beat. */
	beat?: 'tap' | 'release';
	/** Star location or marked quarry, in stage coordinates. */
	mark?: number;
	combo: number;
	comboDamage: number;
	heat: number;
	chill: number;
	zone?: { x: number; radius: number; life: number };
}
export type Side = 0 | 1;
export type EventKind =
	| 'weaponSwing'
	| 'weaponReady'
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
export type GameEvent = {
	type: EventKind;
	action?: Action;
	/** Original attack, even when the emitting actor is the guard or has traded hits. */
	strike?: Attack;
	side: Side;
	x: number;
	y: number;
	/** A direct punch or kick caught the opponent recovering from a miss. */
	punish?: boolean;
};
export interface Match {
	fighters: [FighterState, FighterState];
	frame: number;
	seconds: number;
	round: number;
	phase: 'ready' | 'fight' | 'ko' | 'over';
	winner: Side | null;
	events: GameEvent[];
}
