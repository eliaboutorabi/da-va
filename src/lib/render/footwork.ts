import type { Vector3 } from 'three';
import { RUN_STRIDE, STEP_TICKS, STEP_REACH } from '../game/footwork';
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
			[5, 28, 57],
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
			[-42, 9, 48],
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
export function footwork(id: FighterId, stance = stances[id]) {
	const style = styles[id];
	const [charge, pitch, turn, swing, dip] = style.drive;
	const [stride, height] = stance.feet;
	const cm = 100 / stature(id);
	// A smaller travelling stance reduces splay without changing the
	// displacement of the planted foot. Keep its centre close to rest.
	const glideStep = 'glide' in stance && stance.glide;
	const width = glideStep
		? 22.5 + 0.07 * stance.stride
		: Math.min(59 - stride, 29 + 0.14 * stance.stride);
	// A stance foot stays fixed relative to the ground. During the other
	// half of the stride the ankle accelerates, passes the body and brakes
	// into contact. The plateau is long enough for a quick, low shuffle.
	function pass(u: number) {
		const edge = glideStep ? 0.16 : 0.22;
		const t = Math.min(u, 1 - u);
		const reach = (t < edge ? (t * t) / (2 * edge) : t - edge / 2) / (1 - edge);
		return u < 0.5 ? reach : 1 - reach;
	}
	const feet = [-1, 1].map((sign) => ({
		at: stance.stride * sign,
		up: 0,
		roll: 0,
		moving: false,
		from: 0,
		lift: 0
	}));
	let striding = false,
		stopping = 0,
		started = 0;
	let leadLift = false;
	let stridePhase = 0;
	let active = false;
	let close = 0;
	let toeDirection = 1;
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
	let chase = 0,
		cycleRun = 0,
		lateral = 0,
		sideAge = 0,
		stateDepth = 0;
	let wasDash = false,
		backwards = false;
	function advance(state: Pose, dt: number, x?: number) {
		if (state.action !== 'dash' || state.running) wasDash = false;
		if (dt === 0) return gait;
		const walking = state.action === 'walk';
		const ticks = dt < 0 ? Infinity : dt * FPS;
		const back = state.moving < 0;
		// Roll through neutral if the moving foot changes direction in air.
		const direction = back ? -1 : 1;
		toeDirection +=
			(direction - toeDirection) * (glideStep && striding && dt >= 0 ? 1 - Math.exp(-dt * 19) : 1);
		const elapsed = dt > 0 && dt < 0.25;
		const ground =
			x !== undefined && previousX !== undefined && elapsed
				? (x - previousX) * state.facing * cm
				: undefined;
		previousX = x;
		// Use actual displacement in the arena, not the desired speed.
		// This also covers a shortened step against another body or a wall.
		const pace = elapsed ? speeds[id] * ticks * (back ? -0.78 : 1) * cm : 0;
		const strideDelta =
			ground !== undefined && Math.abs(ground) < 1.65 * Math.abs(pace) ? ground : pace;
		const walkingSpeed = walking
			? unit(Math.abs(strideDelta) / (speeds[id] * ticks * cm * 0.72))
			: 0;
		const stepping = walking && walkingSpeed > 0.001;
		if (stepping && !striding) {
			started = 0;
			const anchor = feet[back ? 1 : 0];
			const offset = Math.max(-1, Math.min(1, (Math.abs(anchor.at) - width) / stride));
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
		// Keep the supporting shoe planted when movement stops. Set
		// down the airborne foot, then make a separate adjustment step.
		if (striding && !stepping) {
			for (const foot of feet) {
				foot.from = foot.at;
				foot.lift = foot.up;
			}
			stopping = 14;
		}
		striding = stepping;
		if (striding) {
			stopping = 0;
			started = Math.min(1, started + ticks / 5);
			gait.gait = (gait.gait + strideDelta / stride + 4) % 4;
			const half = ((gait.gait + 1) % 4) * 0.5;
			leadLift = half < 1;
			stridePhase = half % 1;
			gait.footSpan = width + stride * (1 - 2 * Math.abs(half - 1));
		} else {
			gait.footSpan = stance.stride;
			stopping = walking || state.action === 'idle' ? Math.max(0, stopping - ticks) : 0;
		}
		const rhythm = Math.sin(gait.gait * Math.PI * 0.5);
		gait.step = 0.21 * gait.walkWeight * rhythm;
		if (state.action === 'dash' && !state.running) {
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
			if (!wasDash) {
				// The first dash displacement has already been simulated.
				// Start on the shoe positions from the previous frame.
				const push = ground !== undefined && Math.abs(ground) <= speed * 1.7 ? ground : 0;
				dashStart = (x ?? 0) - (push * state.facing) / cm;
			}
			walked =
				x === undefined
					? p * 13 * (1.2 - 0.325 * p) * speed * sign
					: (x - dashStart) * state.facing * cm;
			remaining = sign * velocity * count * speedLeft;
			wasDash = true;
		}
		return gait;
	}

	function pose(state: Pose, dash: number, jump: number, evade: number, entry: number, inside = 0) {
		const { action, progress: p } = state;
		chase = state.runWeight ?? 0;
		cycleRun = state.runPhase ?? 0;
		sideAge = p * STEP_TICKS + 1;
		lateral = state.depthStep ?? 0;
		stateDepth = (state.z ?? 0) * lateral;
		const walking = action === 'walk' || action === 'idle' ? 1 - entry : 0;
		travel = gait.walkWeight * walking;
		guard = retreat * walking;
		phase = p;
		active = walking > 0;
		close = walking * inside;
		const power = dash * (1 - evade);
		const armLag = ease((p - 0.03) / 0.48) * (1 - ease((p - 0.53) / 0.45));
		const landing = wasDash ? ease((p - 0.47) / 0.28) * (1 - ease((p - 0.75) / 0.23)) : 0;
		const impetus = wasDash ? ease(p / 0.24) * (1 - ease((p - 0.24) / 0.38)) : 0;
		const glide = ease((p - 0.19) / 0.21) * (1 - ease((p - 0.44) / 0.3));
		air = jump;
		burst = wasDash ? armLag * (1 - evade) : 0;
		run = backwards ? -power : power;
		const cycle = gait.gait * Math.PI * 0.5;
		swingPhase = Math.sin(cycle - 0.6) * travel;
		lift = Math.cos(cycle - 0.17) * travel;
		launch = air * (1 - 2 * p);
		// Load one hip at a time. Compression follows foot contact, while
		// the shoulder is already drifting toward the next support.
		const compression = 0.5 - 0.5 * Math.cos(2 * cycle - 0.63);
		const motion = walking * (1 - gait.walkWeight);
		const breathing = state.time * stance.tempo;
		const drift = Math.sin(0.81 * breathing + 0.65 * turn);
		const brace = motion * inside;
		torso.shift =
			-3 * guard -
			0.16 * swing * lift +
			(2.5 + charge * 9) * run +
			7 * launch +
			(1.7 * drift - 2.1 * inside) * motion;
		torso.rise =
			-(1.8 + 0.38 * dip + (1.1 + 0.35 * dip) * compression) * travel -
			0.35 * dip * guard -
			(1.4 + 0.26 * dip) * brace +
			power * 3.2 * glide -
			3.5 * impetus -
			4.7 * landing;
		if (id === 'div-e-sepid') torso.rise += 4.5 * travel;
		torso.lean =
			charge * run * 0.64 +
			pitch * air +
			0.08 * launch +
			charge * 0.31 * travel -
			0.071 * guard -
			0.042 * brace +
			0.013 * motion * Math.sin(breathing - 0.9);
		torso.turn =
			turn * (air + 0.65 * run) +
			0.0036 * swing * lift -
			0.055 * guard +
			0.033 * motion * Math.sin(0.81 * breathing - 0.56);
		if (chase) {
			const angle = cycleRun * Math.PI * 2;
			torso.rise -= chase * (5 + 3.2 * Math.cos(2 * angle - 1.55));
			torso.lean += chase * (0.1 + 0.038 * Math.cos(2 * angle - 1));
			torso.turn += chase * 0.19 * Math.sin(angle + 0.8);
		}
		if (lateral) {
			const load = Math.sin(Math.PI * unit(sideAge / STEP_TICKS));
			torso.rise -= load * (9 + 1.5 * Math.cos(sideAge * 0.76));
			torso.turn += lateral * load * 0.31;
			torso.lean += load * 0.114;
			torso.shift -= load * 6;
		}
		return torso;
	}

	function leg(limb: Limb, near: boolean) {
		const sign = near ? -1 : 1;
		const foot = feet[near ? 0 : 1];
		foot.roll = 0;
		if (active && striding) {
			foot.moving = near !== leadLift;
			const u = stridePhase;
			// Subtract the body's own travel on both legs. The moving
			// foot covers one full stride as the planted shoe stays still.
			const arc = 16 * u * u * (1 - u) * (1 - u);
			foot.at = sign * gait.footSpan + (foot.moving ? started * 4 * stride * (pass(u) - u) : 0);
			foot.up = foot.moving ? arc * height * (1.15 - 0.3 * u) * travel : 0;
			foot.roll = foot.moving
				? toeDirection * (0.5 - u) * arc * (glideStep ? 0.56 : 0.95) * travel
				: 0;
			limb.target.x = foot.at;
			limb.target.y = 9.9 + foot.up;
		} else if (active && stopping) {
			const u = unit((14 - stopping - (foot.moving ? 0 : 7)) / 7);
			const distance = limb.target.x - foot.from;
			foot.at = foot.from + ease(u) * distance;
			foot.up =
				(1 - ease(u)) * foot.lift +
				Math.min(glideStep ? 3.3 : 5, Math.abs(distance) * 0.23) * 16 * u * u * (1 - u) * (1 - u);
			limb.target.x = foot.at;
			limb.target.y = 9.9 + foot.up;
		} else if (active) {
			foot.at = limb.target.x;
			foot.up = 0;
			limb.target.y = 9.9;
		}
		if (air) {
			const [rx, ry, lx, ly] = style.ankles;
			limb.aim(
				air,
				(near ? rx : lx) + sign * 10 * launch,
				(near ? ry : ly) + sign * 12 * launch,
				-sign * (19 + dip)
			);
		}
		if (lateral) {
			// Open with the foot on the travel side, then bring the other
			// underneath to brake and start the return to the fighting line.
			const first = near === lateral > 0;
			const at = (sideAge - (first ? 0 : 3)) / 9;
			const back = (sideAge - (first ? 14 : 10)) / 7;
			const lift = Math.sin(Math.PI * unit(at)) + Math.sin(Math.PI * unit(back));
			const open = ease(at) - ease(back);
			limb.target.z += lateral * (open * STEP_REACH - stateDepth) * cm;
			limb.target.x -= (first ? 1 : -1) * lateral * 8 * lift;
			limb.target.y += lift * (first ? 12 : 9);
			foot.roll = 0.18 * lift;
		}
		if (chase) {
			// One cycle spans a full left/right stride. During support the
			// ankle travels backwards by precisely the root's displacement.
			const u = (cycleRun + (near ? 0 : 0.51)) % 1;
			const flight = unit((u - 0.31) / 0.69);
			const arc = Math.sin(flight * Math.PI);
			const travel = (0.155 - u + ease(flight)) * RUN_STRIDE * cm;
			const height = arc * (32 + 9 * Math.cos(Math.PI * flight));
			limb.aim(chase, travel, 9.9 + height, near ? 16 : -13);
			foot.roll = chase * arc * (0.76 - 1.05 * flight);
		}
		if (!wasDash) return;
		const first = backwards ? near : !near;
		const push = ease((phase - 0.07) / 0.47);
		const settle = ease((phase - 0.38) / 0.5);
		const rise = first ? ease(phase / 0.31) : ease((phase - 0.12) / 0.32);
		const descend = first ? 1 - ease((phase - 0.32) / 0.33) : 1 - ease((phase - 0.46) / 0.43);
		const arc = rise * descend;
		const start = sign * Math.min(65, sign * (foot.at - walked));
		const end = sign * Math.min(66, stance.stride + sign * remaining);
		const apex = sign * (backwards ? 43 : 47);
		const x = first ? start + (end - start) * ease(phase / 0.47) : start + (apex - start) * push;
		limb.target.x = first ? x : x + (end - x) * settle;
		limb.target.y = 9.9 + arc * (first ? 11 + dip * 0.56 : 8 + swing * 0.38);
		foot.roll = arc * (first ? -0.11 : 0.21);
	}

	function arm(limb: Limb, near: boolean, x: number, y: number) {
		const side = near ? 0 : 1;
		const sign = near ? 1 : -1;
		const occupied = near && (id === 'jamshid' || id === 'fatemeh-khanum' || id === 'kaveh');
		if (close && !near) {
			// Check the approach with a bent elbow instead of touching
			// palms with the opponent before a strike begins.
			limb.target.x -= 0.17 * close * (limb.target.x - x);
			limb.target.z -= 6 * close;
		}
		if (travel) {
			const weight = occupied ? 0.13 : 0.39;
			limb.target.x += sign * swing * swingPhase * weight;
			limb.target.y -= sign * (0.53 * swing * lift - 3 * swingPhase) * weight;
			limb.target.z += sign * 5 * travel;
		}
		if (guard || (backwards && burst)) {
			const [forward, high, width] = stance.block[side];
			const w = backwards ? Math.max(0.46 * guard, 0.87 * burst) : 0.46 * guard;
			limb.aim(w, x + forward - (near ? 6 : 1), y + high - (near ? 0 : 5), sign * (width + 4));
		}
		if (chase) {
			const [forward, high, width] = style.run[side];
			const pumping = sign * Math.cos(cycleRun * Math.PI * 2 + 0.77);
			const dx = occupied ? forward : 18 + 0.25 * forward - (27 + swing) * pumping;
			limb.aim(
				chase,
				x + dx,
				y + high * 0.56 + 19 - (occupied ? 3 : 13) * pumping,
				sign * (width * 0.38 + 23)
			);
		}
		if (lateral) {
			const slip = Math.sin(Math.PI * unit(sideAge / STEP_TICKS));
			const [forward, high, width] = stance.block[side];
			limb.aim(
				slip * (occupied ? 0.28 : 0.71),
				x + forward + sign * 8 * lateral,
				y + high - 9,
				sign * (width + 11) - lateral * 9
			);
		}
		if (burst && !backwards) {
			const [forward, high, width] = style.run[side];
			limb.aim(0.78 * burst, x + forward, y + high + sign * 13 * (phase - 0.5), sign * width);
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
	return { advance, pose, leg, arm, ankle: (near: boolean) => feet[near ? 0 : 1].roll };
}
