import type { Vector3 } from 'three';
import type { FighterId, Pose } from '../game/types';
import type { Wrist } from './stance';
import { ease } from './direction';
import { stature } from './stature';

// Distances in the fighter's local centimetres. A positive arc comes down
// over the guard. A negative one slips under an elbow and rises to meet it.
// The free arm and the balance arm are measured from the moving hip.
type Stroke = {
	arc: readonly [lift: number, outside: number, follow: number];
	// The checking hand leads, folds to cover on a punch and stays
	// extended to balance a kick. The other arm opens behind the hip.
	check: Wrist;
	cover: Wrist;
	// Vertical compression (cm), shoulder pitch and rotation (rad)
	// on entry, then the chest angle at the full extension of a kick.
	loadIn: readonly [sink: number, pitch: number, coil: number, tilt: number];
	balance: Wrist;
	kick: readonly [heel: number, instep: number, turn: number];
	drive: number;
};

const strokes: Record<FighterId, Stroke> = {
	// Rostam brings his weight over the lead knee and boxes from the ribs.
	rostam: {
		arc: [-11, 10, 6],
		check: [52, 71, 42],
		loadIn: [9, 0.12, -0.21, 0.15],
		cover: [37, 67, 33],
		balance: [-46, 22, 43],
		kick: [108, 142, 0.09],
		drive: 0.087
	},
	// A high feint, narrow contact, then a serpentine return.
	zahak: {
		arc: [17, 4, -16],
		check: [72, 15, 34],
		loadIn: [-4, -0.21, 0.29, -0.22],
		cover: [54, 29, 32],
		balance: [-25, 37, 45],
		kick: [122, 154, -0.09],
		drive: -0.023
	},
	// Keep the same compact line as a short spear thrust.
	gordafarid: {
		arc: [3, 1, 0],
		check: [63, 60, 15],
		loadIn: [6, 0.09, -0.35, 0.16],
		cover: [28, 72, 22],
		balance: [-50, 13, 37],
		kick: [134, 163, 0.2],
		drive: 0.042
	},
	'ibn-sina': {
		arc: [-6, 2, -5],
		check: [52, 28, 25],
		loadIn: [-1, -0.12, 0.15, 0.28],
		cover: [17, 34, 37],
		balance: [-18, 18, 40],
		kick: [109, 142, -0.13],
		drive: -0.034
	},
	// The shoulders turn behind the weight of the hammer.
	kaveh: {
		arc: [25, 12, -10],
		check: [41, 80, 34],
		loadIn: [8, 0.17, 0.22, 0.07],
		cover: [6, 33, 46],
		balance: [-35, 22, 50],
		kick: [104, 139, 0.06],
		drive: 0.068
	},
	anahita: {
		arc: [-19, 13, 17],
		check: [68, 92, 37],
		loadIn: [2, -0.21, -0.32, -0.28],
		cover: [52, 69, 34],
		balance: [-87, 14, 43],
		kick: [125, 158, -0.03],
		drive: -0.029
	},
	'div-e-sepid': {
		arc: [22, 19, -15],
		check: [56, 16, 60],
		loadIn: [11, 0.18, 0.31, 0.21],
		cover: [50, 23, 50],
		balance: [-39, 9, 60],
		kick: [99, 134, 0.13],
		drive: 0.017
	},
	sudabeh: {
		arc: [9, 17, -12],
		check: [27, 97, 27],
		loadIn: [-3, -0.26, -0.32, -0.19],
		cover: [15, 54, 35],
		balance: [-31, 11, 48],
		kick: [128, 160, -0.18],
		drive: -0.052
	},
	// Keep the cup level on the rear side. The free arm does the striking.
	jamshid: {
		arc: [10, 3, 6],
		check: [32, 52, 45],
		loadIn: [-2, -0.15, 0.25, 0.32],
		cover: [13, 36, 43],
		balance: [-8, 32, 48],
		kick: [113, 147, -0.1],
		drive: -0.047
	},
	akvan: {
		arc: [-21, 23, 13],
		check: [39, 100, 49],
		loadIn: [14, 0.25, -0.32, -0.19],
		cover: [44, 41, 41],
		balance: [-82, 3, 47],
		kick: [114, 145, 0.23],
		drive: 0.04
	},
	// A lifted downbeat and a shorter answering stroke.
	barbad: {
		arc: [13, 10, 11],
		check: [78, 53, 27],
		loadIn: [1, -0.14, 0.38, 0.07],
		cover: [24, 31, 28],
		balance: [-44, 18, 39],
		kick: [120, 150, -0.03],
		drive: 0.004
	},
	'fatemeh-khanum': {
		arc: [-10, 18, 8],
		check: [34, 33, 54],
		loadIn: [4, 0.02, 0.08, 0.15],
		cover: [21, 33, 49],
		balance: [1, 30, 57],
		kick: [113, 140, 0.09],
		drive: 0.031
	},
	ezhdeha: {
		arc: [9, 22, -17],
		check: [77, 32, 46],
		loadIn: [8, 0.23, -0.31, -0.1],
		cover: [34, 43, 49],
		balance: [-49, 32, 52],
		kick: [110, 137, 0.18],
		drive: 0.072
	},
	rudabeh: {
		arc: [-16, 6, -7],
		check: [34, 85, 28],
		loadIn: [7, -0.12, 0.19, -0.16],
		cover: [26, 61, 28],
		balance: [-55, 6, 33],
		kick: [126, 157, 0.15],
		drive: 0.026
	},
	simurgh: {
		arc: [24, 13, -21],
		check: [16, 94, 71],
		loadIn: [-6, -0.25, 0.41, -0.35],
		cover: [17, 16, 53],
		balance: [-91, 6, 50],
		kick: [128, 164, -0.18],
		drive: -0.013
	},
	manticore: {
		arc: [-9, 24, -5],
		check: [74, 11, 45],
		loadIn: [12, 0.24, 0.36, 0.29],
		cover: [57, 53, 46],
		balance: [-26, 7, 61],
		kick: [100, 134, 0.21],
		drive: 0.124
	}
};

type Chain = {
	target: Vector3;
	aim(weight: number, x: number, y: number, z?: number): void;
};

// This is evaluated from the simulation's existing wind-up, contact and
// release boundaries. Hitstop holds the path exactly and no animation
// clock can drift relative to a cancel or the hit test.
export function striking(id: FighterId) {
	const {
		arc: [lift, outside, follow],
		check,
		loadIn: [sink, pitch, coil, tilt],
		cover,
		balance,
		kick,
		drive
	} = strokes[id];
	const cup = id === 'jamshid' || id === 'fatemeh-khanum';
	const princess = id === 'fatemeh-khanum';
	const scale = stature(id);
	const div = id === 'div-e-sepid' || id === 'akvan';
	const hammer = id === 'kaveh';
	// Keep the bracers outside the pelt and mane as the shoulder turns.
	const mantle = id === 'rostam' || id === 'div-e-sepid' ? 17 : 0;
	const guardRoom = id === 'zahak' ? 7 : mantle;
	// The Div opens the elbow around the mane. Ibn Sina chambers higher
	// than the belt to clear his flared coat.
	const chamber: Wrist =
		id === 'div-e-sepid'
			? [48, 13, 60]
			: id === 'ibn-sina'
				? [28, 32, 36]
				: [26 + 0.4 * outside, 9, 29 + 0.48 * outside];
	const body = {
		lean: 0,
		twist: 0,
		roll: 0,
		shift: 0,
		dip: 0,
		knee: 0,
		elbow: 0,
		haft: 0,
		kneeLift: 1,
		press: 0,
		anchor: 0
	};
	let footStep = 0,
		entryX = 0,
		lastPunch = Infinity;
	let physical = false;
	let load = 0,
		release = 0,
		returnArc = 0,
		extend = 0,
		turn = 0,
		catchBlow = 0;
	let jab = false,
		cross = false,
		upper = false,
		heel = false,
		wheel = false;
	let plantX = 0,
		plantZ = 0,
		anchor = 0,
		plantedAt = -1;
	function prepare(
		state: Pose & { x?: number },
		beat: number,
		contactEnd: number,
		strike: number,
		wind: number,
		absorb: number
	) {
		const { action, progress } = state;
		jab = action === 'punch';
		cross = action === 'cross';
		upper = action === 'uppercut';
		heel = state.technique ? state.technique === 'heel' : action === 'kick' && !state.crouching;
		const round = state.technique ? state.technique === 'crescent' : action === 'roundhouse';
		if (wheel !== round || progress < plantedAt) plantedAt = -1;
		wheel = round;
		const fist = jab || cross || upper;
		physical =
			!state.technique &&
			!state.move?.counter &&
			!state.airborne &&
			!state.crouching &&
			(fist || heel || wheel);
		const active = fist || heel || wheel || action === 'weapon';
		const launch = active ? ease(progress / beat) : 0;
		release = active ? ease((progress - contactEnd) / (1 - contactEnd)) : 0;
		load = 4 * launch * (1 - launch);
		returnArc = 4 * release * (1 - release);
		// A six-tick jab already leaves the guard on its first tick.
		extend = jab && progress < beat ? launch : active ? strike : 0;
		turn = active ? ease((progress - beat) / (contactEnd - beat)) : 0;
		catchBlow = absorb;
		const slope = fist ? (cross ? -0.6 : 1) : 0;
		const advancing = fist ? strike * drive : 0;
		const sway = wheel || heel ? kick[2] * strike : 0;
		body.knee = wheel || heel ? (wheel ? 31 : 22) * kick[2] * (load + returnArc) : 0;
		// On the return, fold the kicking leg around the outside of the
		// supporting knee before lowering the heel into stance.
		if (wheel) body.knee += (36 + (div ? 5 : 0) - 27 * release) * returnArc;
		else if (heel) body.knee += (div ? 35 : 16) * load + (div ? 40 : 21) * returnArc;
		body.shift = 35 * advancing;
		body.dip = (fist ? 31 * advancing + Math.abs(lift) * 0.17 * wind : 0) + 2 * Math.abs(sway);
		// Sink into the support leg as the hip reaches over it. Fatemeh
		// takes a short placement step before lifting the kicking knee.
		footStep = 0;
		body.kneeLift = 1;
		if ((heel || wheel) && !state.airborne) {
			body.dip += Math.min(10, wheel ? 4 + (1 / scale - 1) * 88 : (1 / scale - 1) * 24) * extend;
			if (princess) {
				footStep = ease(progress / (beat * 0.34));
				body.kneeLift = ease((progress / beat - 0.34) / 0.34);
			}
		}
		body.lean = advancing - 0.4 * sway - 0.038 * returnArc;
		body.twist =
			-0.009 * outside * load * slope + 0.007 * follow * returnArc + sway + 0.11 * absorb;
		// For a straight strike tuck the elbow. For a hook open it out,
		// letting the shoulder and hips drive the forearm around the guard.
		body.elbow = upper ? -0.19 : (outside - 10) * 0.015;
		if (upper) {
			// Rise from the knees as the fist passes the opponent's chin.
			body.dip += (7 - 10 * turn) * extend;
			body.lean -= 0.17 * turn * extend;
			body.twist += (cup ? -1 : 1) * (0.26 * turn - 0.13) * extend;
		}
		// Swing the head of the hammer out ahead of the face as the
		// wrist comes up from below the belt.
		body.haft = 0;
		if (hammer && upper) {
			const arc = physical ? 1.8 * load + 0.84 * returnArc : 1.13 * load;
			body.haft = arc + 0.37 * extend;
		}
		// The free shoulder opens on a cup strike, keeping the occupied
		// wrist and the vessel clear of the open hand's path.
		if (cup && (jab || upper)) body.twist -= (upper ? 1.12 : 0.98) * strike;
		body.roll = 0.006 * lift * (load - returnArc) * slope + 0.32 * sway - 0.007 * follow * absorb;
		body.press = 0;
		body.anchor = 0;
		if (!physical || !fist) lastPunch = Infinity;
		if (physical) {
			// Settle over the rear foot, unwind through the shoulders, then
			// let the weight travel a little further before taking it back.
			// A jab moves straight out of guard. A cross loads the other side.
			const set = load * (jab ? 0.52 : fist ? 1 : 0.55);
			const settle = fist ? returnArc : 0;
			const rotate = coil * (cross || wheel ? -1 : 1);
			body.dip += sink * set + Math.max(0, sink) * 0.4 * settle;
			body.shift -= (3 + 0.24 * sink) * set;
			body.twist += rotate * (set - 0.55 * settle);
			body.lean += pitch * (set - 0.36 * settle);
			if (fist) {
				// Drive from the ball of the rear foot. Rotate the hips
				// first and let the lead knee compress a little later.
				// The uppercut comes up through the loading knee.
				const phase = progress / beat;
				const power = jab ? 0.54 : 1;
				const press = power * ease((phase - 0.31) / 0.65) * (1 - release);
				const compress = ease((phase - 0.68) / 0.55);
				body.shift += (div ? 1.7 : 4.6) * press;
				body.dip += (upper ? 3 * (1 - compress) : 4.7 * compress) * press;
				body.twist += (cross || cup ? -1 : 1) * (div ? 0.035 : 0.09) * press;
				body.lean += (upper || div ? 0 : 0.051) * press;
				const x = state.x ?? 0;
				if (progress < lastPunch) entryX = x;
				lastPunch = progress;
				const travel = ((x - entryX) * state.facing * 100) / scale;
				body.press = press;
				body.anchor = Math.min(27, Math.max(0, travel)) * (1 - release);
				body.roll += rotate * (0.44 * set - 0.38 * extend);
				body.lean += (hammer || div || id === 'manticore' ? 0 : 0.45) * pitch * extend;
			} else {
				// A low checking kick keeps the head over the supporting
				// knee. A high, arcing kick throws the chest further back.
				body.lean += tilt * extend * extend;
				body.roll += (heel ? 0.38 : -0.51) * coil * extend * extend;
			}
		}
		return body;
	}
	function fistPath(arm: Chain, near: boolean, x: number, y: number, aim: number) {
		const side = near ? 1 : -1;
		if (catchBlow) {
			// Catch on the leading forearm, then deflect towards the outside.
			arm.target.x += (near ? -4 : 5) * catchBlow;
			arm.target.y += (near ? 4 : lift * 0.49) * catchBlow;
			arm.target.z += side * (near ? 3 : outside * 0.67) * catchBlow;
		}
		if (!(jab || cross || upper)) return 0;
		if (near === (cup || cross)) {
			// The other hand checks the chest, chin or outside shoulder.
			const hold = Math.max(extend, load * 0.84, returnArc * 0.44);
			const parry = physical && !cup && !(near && hammer);
			if (parry) {
				// Parry on entry. Check before the fist rises under the guard.
				arm.aim(load * (jab ? 0.44 : 0.68), x + check[0], y + check[1], side * check[2]);
			}
			const brace = !near && id === 'rostam';
			arm.aim(
				parry ? extend : hold,
				x + (brace ? 56 : cover[0]),
				y + (brace ? 47 : cover[1]),
				side * cover[2]
			);
			arm.target.z += side * guardRoom * Math.max(hold, load, returnArc);
			if (cross && !div) arm.target.x -= 4.6 * body.press;
			return 0;
		}
		const reach = cross ? (div ? 102 : 108) : div ? 87 : 92;
		if (upper) {
			const rise = Math.max(-32, Math.min(20, aim - 150));
			const height = (hammer ? 120 : 138) + rise + (64 - rise * 0.55) * turn;
			arm.aim(
				load,
				x + chamber[0],
				y + chamber[1],
				side * (chamber[2] + (hammer && physical ? 16 : 0))
			);
			arm.aim(extend, 94 - (19 + 0.15 * outside) * turn, height, side * (12 + 0.25 * outside));
			// Take the returning forearm down around the cheek, rather
			// than letting it fold straight back over the eyes.
			arm.target.x += 16 * extend * returnArc;
			arm.target.y -= 9 * returnArc;
			// Pass below the chin on both arcs. The hammer head extends
			// another 39 cm above the grip even with the forearm down.
			if (hammer && physical) arm.target.y -= 20 * load + 43 * returnArc;
		} else {
			// A crossing punch cuts underneath a high opener, or comes
			// over the top of a rising one. Continue across the target
			// during the active ticks instead of holding a static fist.
			const arc = cross ? -0.7 * lift : lift;
			const depth = 12 + (1 - turn) * outside * 0.33;
			arm.aim(extend, reach, aim + (cross ? -2 : 0) + arc * (0.38 - 0.71 * turn), side * depth);
			arm.target.x -= 0.41 * outside * load;
			arm.target.y += arc * load;
			arm.target.z += side * outside * load;
		}
		arm.target.y += follow * returnArc;
		arm.target.z += side * (mantle * load + (outside + 4) * returnArc);
		return extend;
	}
	function balanceArm(arm: Chain, near: boolean, x: number, y: number) {
		if (!(heel || wheel)) return;
		// A bent counterbalancing arm trails the knee. The other hand
		// protects the chin throughout the extension.
		if (near) {
			const [reach, height, depth] = balance;
			const angle = wheel ? 1 : 0.56;
			arm.aim(extend, x + reach * angle, y + height + (wheel ? 0 : 11), depth);
			if (heel) {
				// Lift the checking hand out of the rising knee's path.
				arm.target.x -= (id === 'gordafarid' ? 16 : 6) * load;
				arm.target.y +=
					(physical && (div || id === 'manticore' || id === 'gordafarid') ? 24 : 7) * load;
			}
			// Circle the outside of the hip before reaching back. Widen the
			// arc for the large paws of the beasts.
			const radius = div ? 46 : id === 'gordafarid' ? 38 : id === 'manticore' ? 34 : 26;
			const clear = Math.max(
				div ? Math.sqrt(load) : load,
				returnArc,
				(wheel ? 0.44 : 0.1) * extend
			);
			arm.target.z += (0.4 * outside + radius) * clear + (wheel ? 8 * returnArc : 0);
			if (physical) {
				arm.target.z += (hammer ? 16 : 9) * load;
				// Keep the heavy paw behind the hip as the knee folds.
				if (wheel && id === 'manticore') arm.target.x -= 13 * returnArc;
			}
			if (heel && princess) arm.target.y += 7 * returnArc;
			if (wheel && princess) {
				// Lift the cup over the flared skirt as the knee comes up.
				const hold = Math.max(load, extend, returnArc);
				arm.aim(hold, x - 33, y + 79, 67);
			}
		} else {
			if (physical) {
				// Present the checking hand before the knee peaks. Let it
				// fold across the body as the supporting leg unwinds.
				const show = extend + 0.56 * load * (1 - extend);
				arm.aim(show, x + check[0], y + (heel ? Math.max(68, check[1]) : check[1]), -check[2]);
				arm.target.y += lift * 0.5 * load - 0.5 * follow * returnArc;
				arm.target.z -= outside * returnArc;
			} else {
				arm.aim(extend, x + 28 + 0.37 * cover[0], y + 61 + 0.14 * cover[1], -16 - 0.38 * cover[2]);
			}
			const broad = id === 'div-e-sepid' ? 26 : id === 'rostam' ? 16 : 0;
			arm.target.z -= broad * Math.max(load, extend, returnArc);
		}
	}
	// Grounded kicks turn on the ball of the supporting foot. Subtract
	// actual travel (which can stop at a wall), including the extra reach
	// step taken by shorter fighters. Release the plant as the leg folds.
	function pivot(state: Pose & { x?: number }, target: Vector3, yaw: number, step: number) {
		const { x, progress, facing } = state;
		if (state.airborne || !(heel || wheel) || x === undefined) {
			plantedAt = -1;
			return;
		}
		if (plantedAt < 0) {
			// A preview may jump straight to impact and have no plant frame.
			if (progress > 0.1) return;
			anchor = x;
			plantX = target.x;
			plantZ = target.z;
		}
		plantedAt = progress;
		const travel = ((x - anchor) * facing * 100) / scale + step;
		const advance = (wheel ? 26 : 11) * footStep;
		const dx = 12 * (Math.sin(1.62) - Math.sin(yaw));
		const dz = 12 * (Math.cos(1.62) - Math.cos(yaw));
		target.x += (plantX + advance + dx - travel - target.x) * (1 - release);
		target.y += 18 * footStep * (1 - footStep);
		target.z += (plantZ + dz - target.z) * (1 - release);
	}
	return {
		prepare,
		fistPath,
		balanceArm,
		pivot,
		heel: kick[0],
		instep: kick[1],
		counter: -72 - 0.44 * outside
	};
}
