import type { Vector3 } from 'three';
import { FPS } from '../game/combat';
import { speeds } from '../game/moves';
import type { FighterId, Pose } from '../game/types';
import { ease, unit } from './direction';
import { stances, type Wrist } from './stance';
import { stature } from './stature';

// Distances are in local centimetres. Arms are measured from the hip,
// ankles from the floor. Pairs always run from the rear side to the lead.
type Arms = readonly [Wrist, Wrist];
type Style = {
	run: Arms;
	air: Arms;
	ankles: readonly [rearX: number, rearY: number, leadX: number, leadY: number];
	// Torso angles in radians. The last two weights change the amplitude
	// of the arm swing and the compression on each footfall.
	drive: readonly [attack: number, flight: number, turn: number, swing: number, dip: number];
};

const styles: Record<FighterId, Style> = {
	// Wrestler. Close behind a low shoulder and reach to clasp a collar.
	rostam: {
		run: [
			[-8, 25, 57],
			[75, 42, 42]
		],
		air: [
			[14, 77, 55],
			[75, 50, 46]
		],
		ankles: [-59, 31, 21, 70],
		drive: [0.12, 0.06, 0.12, 14, 4.6]
	},
	// Let the serpents pass overhead as the lead hand checks the distance.
	zahak: {
		run: [
			[-43, 9, 49],
			[67, 53, 26]
		],
		air: [
			[-57, 14, 46],
			[54, 65, 29]
		],
		ankles: [-28, 21, 50, 44],
		drive: [-0.23, -0.22, -0.2, 8, 1.1]
	},
	// A fencer's advance with the trailing hand beating back.
	gordafarid: {
		run: [
			[-59, 33, 35],
			[78, 59, 18]
		],
		air: [
			[-46, 23, 42],
			[78, 35, 22]
		],
		ankles: [-58, 58, 42, 58],
		drive: [0.03, 0.1, 0.22, 12, 3.8]
	},
	// Short, deliberate placement. The physician protects the sternum.
	'ibn-sina': {
		run: [
			[29, 56, 35],
			[71, 19, 27]
		],
		air: [
			[52, 29, 43],
			[64, 77, 34]
		],
		ankles: [-40, 47, 28, 35],
		drive: [-0.21, -0.06, -0.27, 6, 1.3]
	},
	// Keep the haft away from the jaw. Lead with the unarmed elbow.
	kaveh: {
		run: [
			[-34, 8, 55],
			[55, 64, 25]
		],
		air: [
			[-31, 39, 52],
			[60, 36, 38]
		],
		ankles: [-43, 32, 16, 81],
		drive: [0.1, 0.15, 0.05, 11, 5.1]
	},
	// Hands on opposite currents. Drop the trailing leg under the body.
	anahita: {
		run: [
			[-68, 6, 45],
			[69, 28, 23]
		],
		air: [
			[-55, 98, 44],
			[67, 3, 43]
		],
		ankles: [-27, 17, 35, 64],
		drive: [-0.13, -0.17, 0.27, 21, 1.6]
	},
	// Scoop from below the mane, both fists outside the horns.
	'div-e-sepid': {
		run: [
			[-9, -4, 63],
			[74, 18, 51]
		],
		air: [
			[-38, 13, 65],
			[83, 51, 58]
		],
		ankles: [-60, 53, 35, 65],
		drive: [0.09, 0.17, 0.18, 19, 3.1]
	},
	sudabeh: {
		run: [
			[12, 37, 44],
			[52, 70, 22]
		],
		air: [
			[-26, 3, 39],
			[47, 98, 28]
		],
		ankles: [-18, 25, 21, 60],
		drive: [-0.32, -0.24, -0.36, 9, 0.6]
	},
	// Turn the free shoulder into the lead, shielding the cup.
	jamshid: {
		run: [
			[4, 36, 52],
			[73, 46, 19]
		],
		air: [
			[-17, 39, 54],
			[74, 65, 18]
		],
		ankles: [-42, 20, 44, 57],
		drive: [-0.25, -0.16, -0.32, 5, 0.7]
	},
	// A feint from the short claw, then pounce behind the long arm.
	akvan: {
		run: [
			[12, 72, 51],
			[77, 6, 42]
		],
		air: [
			[-54, 98, 64],
			[88, 24, 50]
		],
		ankles: [-65, 41, 5, 86],
		drive: [0.16, 0.23, 0.34, 18, 5.5]
	},
	barbad: {
		run: [
			[25, 45, 33],
			[58, 6, 37]
		],
		air: [
			[-40, 16, 38],
			[72, 70, 26]
		],
		ankles: [-38, 62, 32, 41],
		drive: [-0.13, -0.1, 0.23, 17, 3.7]
	},
	'fatemeh-khanum': {
		run: [
			[21, 45, 55],
			[67, 11, 44]
		],
		air: [
			[-5, 45, 61],
			[28, 84, 38]
		],
		ankles: [-38, 32, 46, 36],
		drive: [-0.19, -0.14, -0.22, 10, 3.5]
	},
	ezhdeha: {
		run: [
			[-42, 14, 65],
			[78, 13, 49]
		],
		air: [
			[-47, -3, 62],
			[80, 50, 44]
		],
		ankles: [-65, 47, 26, 61],
		drive: [0.04, 0.13, -0.25, 15, 3.9]
	},
	rudabeh: {
		run: [
			[-50, 51, 47],
			[70, 40, 25]
		],
		air: [
			[-58, 12, 55],
			[74, 34, 24]
		],
		ankles: [-65, 33, 21, 54],
		drive: [-0.09, -0.11, 0.25, 16, 3.6]
	},
	// Lift both arms from a low, rearward sweep into a broad wingbeat.
	simurgh: {
		run: [
			[-68, 24, 67],
			[35, 14, 70]
		],
		air: [
			[-56, 103, 79],
			[46, 79, 72]
		],
		ankles: [-58, 32, -10, 24],
		drive: [-0.11, -0.1, 0.41, 24, 1.7]
	},
	manticore: {
		run: [
			[14, -4, 60],
			[77, 2, 48]
		],
		air: [
			[-19, 17, 67],
			[88, 39, 48]
		],
		ankles: [-64, 44, 49, 40],
		drive: [0.17, 0.24, 0.18, 22, 6]
	}
};

type Limb = {
	target: Vector3;
	aim(weight: number, x: number, y: number, z: number): void;
};

// Reused per fighter. All inputs belong to the pose clock, so hitstop and
// duplicate draws cannot advance a step or replay a landing.
export function footwork(id: FighterId) {
	const style = styles[id],
		stance = stances[id];
	const [charge, pitch, turn, swing, dip] = style.drive;
	const [stride] = stance.feet;
	const cm = 100 / stature(id);
	const width = Math.min(63 - stride, stride + 10);
	const gait = { step: 0, gait: 0, footSpan: stance.stride, walkGuard: 0, walkWeight: 0 };
	const torso = { shift: 0, rise: 0, lean: 0, turn: 0 };
	let previousX: number | undefined;
	let retreat = 0,
		travel = 0,
		guard = 0,
		air = 0,
		burst = 0,
		run = 0,
		phase = 0,
		lift = 0,
		swingPhase = 0;
	let dashStart = 0,
		walked = 0,
		remaining = 0,
		launch = 0;
	let wasDash = false,
		backwards = false;
	function advance(state: Pose, dt: number, x?: number) {
		if (state.action !== 'dash') wasDash = false;
		if (dt === 0) return gait;
		const walking = state.action === 'walk';
		const ticks = dt < 0 ? Infinity : dt * FPS;
		const back = state.moving < 0;
		const elapsed = dt > 0 && dt < 0.25;
		const ground =
			x !== undefined && previousX !== undefined && elapsed
				? (x - previousX) * state.facing * cm
				: undefined;
		previousX = x;
		// Use actual displacement in the arena, not the desired speed.
		// This also covers a shortened step against another body or a wall.
		const strideDelta = ground ?? (elapsed ? speeds[id] * ticks * (back ? -0.78 : 1) * cm : 0);
		const walkingSpeed = walking
			? unit(Math.abs(strideDelta) / (speeds[id] * ticks * cm * 0.72))
			: 0;
		if (walking && walkingSpeed && !gait.walkWeight) {
			const offset = (gait.footSpan - width) / stride;
			gait.gait = back ? 2 - offset : offset;
		}
		gait.walkWeight += Math.max(
			-0.105 * ticks,
			Math.min(0.17 * ticks, walkingSpeed - gait.walkWeight)
		);
		const blend = dt < 0 ? 1 : 1 - Math.exp(-dt * 9);
		// The airborne guard is still up when the boots touch down. Let
		// the wrists ease back into their resting height over the next step.
		const ready = walking
			? back
				? 0.91
				: 0.54
			: state.action === 'jump' && state.airborne
				? 0.67
				: 0;
		gait.walkGuard += (ready - gait.walkGuard) * blend;
		retreat += ((walking && back ? 1 : 0) - retreat) * blend;
		if (walking && elapsed)
			gait.gait = (gait.gait + Math.max(-3, Math.min(3, strideDelta / stride)) + 4) % 4;
		const amount = 1 - Math.abs(((gait.gait + 1) % 4) - 2);
		gait.step = gait.walkWeight * amount;
		const span = walking && walkingSpeed ? width + stride * amount : stance.stride;
		gait.footSpan += Math.max(-7 * ticks, Math.min(7 * ticks, span - gait.footSpan));
		if (state.action === 'dash') {
			backwards = back;
			const p = state.progress;
			const sign = back ? -1 : 1;
			const speed = (back ? 0.078 : 0.093) * cm;
			// The simulation takes thirteen decelerating steps. Reserve the
			// last few centimetres for the landing foot to plant in world space.
			const count = Math.max(0, 12 - 13 * p);
			const speedNow = 1.2 - 0.65 * p;
			const speedLeft = speedNow - (0.65 * (count + 1)) / 26;
			const velocity =
				ground === undefined ? speed : Math.min(speed, Math.abs(ground) / (speedNow * ticks));
			if (!wasDash) dashStart = x ?? 0;
			walked =
				x === undefined
					? p * 13 * (1.2 - 0.325 * p) * speed * sign
					: (x - dashStart) * state.facing * cm;
			remaining = sign * velocity * count * speedLeft;
			wasDash = true;
		}
		return gait;
	}

	function pose(state: Pose, dash: number, jump: number, evade: number, entry: number) {
		const { action, progress: p } = state;
		const walking = action === 'walk' || action === 'idle' ? 1 - entry : 0;
		travel = gait.walkWeight * walking;
		guard = retreat * walking;
		phase = p;
		air = jump;
		burst = dash * (1 - evade);
		run = backwards ? -burst : burst;
		const cycle = gait.gait * Math.PI * 0.5;
		swingPhase = Math.sin(cycle - 0.42) * travel;
		lift = Math.cos(cycle) * travel;
		launch = air * (1 - 2 * p);
		torso.shift = -5 * guard + 0.23 * swing * lift + (4 * run + charge * 11 * burst) + 7 * launch;
		torso.rise =
			-dip * (1 - 0.53 * Math.cos(2 * cycle)) * travel - 0.48 * dip * guard + burst * (3 - dip);
		// Keep the long shin guards of the White Div clear of the floor.
		if (id === 'div-e-sepid') torso.rise += 5.5 * travel;
		torso.lean = charge * run + pitch * air + 0.08 * launch + charge * 0.48 * travel - 0.09 * guard;
		torso.turn = turn * (air + run) + 0.006 * swing * lift - 0.12 * guard;
		return torso;
	}

	function leg(limb: Limb, near: boolean) {
		const sign = near ? -1 : 1;
		if (air) {
			const [rx, ry, lx, ly] = style.ankles;
			limb.aim(
				air,
				(near ? rx : lx) + sign * 10 * launch,
				(near ? ry : ly) + sign * 12 * launch,
				-sign * (19 + dip)
			);
		}
		if (!wasDash) return;
		const first = backwards ? near : !near;
		const push = ease((phase - 0.1) / 0.37);
		const landing = ease((phase - 0.42) / 0.43);
		const rise = first ? ease(phase / 0.27) : ease((phase - 0.1) / 0.34);
		const descend = first ? 1 - ease((phase - 0.4) / 0.25) : 1 - ease((phase - 0.53) / 0.39);
		const arc = rise * descend;
		const start = sign * Math.min(65, stance.stride - sign * walked);
		const end = sign * Math.min(66, stance.stride + sign * remaining);
		const apex = sign * 54;
		const x = first ? start + (end - start) * rise : start + (apex - start) * push;
		limb.target.x = first ? x : x + (end - x) * landing;
		limb.target.y = 9.9 + arc * (first ? 15 + dip : 11 + swing * 0.56);
	}

	function arm(limb: Limb, near: boolean, x: number, y: number) {
		const side = near ? 0 : 1;
		const sign = near ? 1 : -1;
		const occupied = near && (id === 'jamshid' || id === 'fatemeh-khanum' || id === 'kaveh');
		if (travel) {
			const weight = occupied ? 0.25 : 1;
			limb.target.x += sign * swing * swingPhase * weight;
			limb.target.y -= sign * (0.53 * swing * lift - 3 * swingPhase) * weight;
			limb.target.z += sign * 5 * travel;
		}
		if (guard || (backwards && burst)) {
			const [forward, high, width] = stance.block[side];
			const w = backwards ? Math.max(0.68 * guard, burst) : 0.68 * guard;
			limb.aim(w, x + forward - (near ? 6 : 1), y + high - (near ? 0 : 5), sign * (width + 4));
		}
		if (burst && !backwards) {
			const [forward, high, width] = style.run[side];
			limb.aim(burst, x + forward, y + high + sign * 8 * (phase - 0.5), sign * width);
		}
		if (air) {
			const [forward, high, width] = style.air[side];
			// Raise a sweeping arm before it passes the shoulder, then
			// bring it forward before lowering the hand into the guard.
			const sweep = near && high > 90 && forward < 0;
			const vertical = sweep ? air * (2 - air) : air;
			const reaching = sweep ? air * air : air;
			limb.target.x += (x + forward + sign * 11 * launch - limb.target.x) * reaching;
			limb.target.y += (y + high - sign * (sweep ? 7 : 19) * launch - limb.target.y) * vertical;
			limb.target.z += (sign * width - limb.target.z) * air;
		}
	}
	return { advance, pose, leg, arm };
}
