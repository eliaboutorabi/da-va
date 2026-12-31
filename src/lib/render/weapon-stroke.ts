import type { FighterId, Pose } from '../game/types';
import { ease, unit } from './direction';
import { stature } from './stature';

// Distances in the rig's local centimetres, angles in radians. Positive
// lift clears the shoulder on a chop, negative lift scoops under a guard.
type Stroke = {
	load: [sitBack: number, sink: number, turn: number, roll: number];
	cast: [lift: number, outside: number, step: number, pivot: number];
	finish: [x: number, y: number, z: number, angle: number];
};

const strokes: Record<FighterId, Stroke> = {
	// The mace starts behind the crown. Carry its weight into the front knee.
	rostam: { load: [9, 8, 0.26, 0.14], cast: [10, 8, 11, 0.35], finish: [54, 8, 33, -0.65] },
	// Scimitar and water blade trace opposing arcs.
	zahak: { load: [6, 3, 0.39, 0.04], cast: [11, 15, 10, 0.42], finish: [39, 24, 38, -0.29] },
	gordafarid: { load: [7, 8, 0.16, -0.05], cast: [20, 18, 17, 0.13], finish: [77, 29, 19, -0.12] },
	'ibn-sina': { load: [4, 4, 0.12, 0.06], cast: [-12, 10, 10, 0.16], finish: [65, 38, 27, -0.09] },
	kaveh: { load: [6, 10, 0.21, 0.13], cast: [16, 6, 9, 0.18], finish: [57, 4, 29, -0.81] },
	anahita: { load: [5, 5, 0.31, -0.12], cast: [-13, -6, 12, 0.38], finish: [48, 13, 26, -0.43] },
	'div-e-sepid': { load: [8, 12, 0.24, 0.18], cast: [14, 11, 8, 0.27], finish: [49, 4, 53, -0.73] },
	// A close stab withdraws quickly. The sceptre stays extended.
	sudabeh: { load: [8, 6, 0.22, -0.08], cast: [-7, 3, 15, 0.15], finish: [34, 40, 37, -0.04] },
	jamshid: { load: [7, 5, 0.22, 0.01], cast: [-10, 12, 10, 0.12], finish: [70, 40, 23, -0.14] },
	akvan: { load: [12, 9, 0.35, 0.11], cast: [5, 16, 8, 0.44], finish: [38, 15, 48, -0.42] },
	barbad: { load: [5, 5, 0.28, -0.03], cast: [-8, -17, 9, 0.3], finish: [52, 19, 32, -0.25] },
	'fatemeh-khanum': {
		load: [4, 3, 0.32, 0.1],
		cast: [10, 10, 7, 0.36],
		finish: [33, 44, 37, 0.13]
	},
	ezhdeha: { load: [8, 7, 0.43, -0.06], cast: [-9, 17, 10, 0.46], finish: [40, 18, 49, -0.34] },
	rudabeh: { load: [6, 6, 0.29, 0.17], cast: [-10, 12, 11, 0.31], finish: [52, 15, 35, -0.48] },
	simurgh: { load: [3, 6, 0.19, -0.14], cast: [-14, 7, 14, 0.19], finish: [59, 47, 31, 0.09] },
	manticore: { load: [8, 9, 0.28, 0.09], cast: [-14, 10, 15, 0.27], finish: [51, 27, 52, -0.21] }
};

// Distal weight relative to the grip. Two weapons with similar visible
// length behave differently if most of the material is near the hand.
const balance: Record<FighterId, number> = {
	rostam: 1,
	zahak: 0.61,
	gordafarid: 0.43,
	'ibn-sina': 0.33,
	kaveh: 0.94,
	anahita: 0.36,
	'div-e-sepid': 1,
	sudabeh: 0.23,
	jamshid: 0.59,
	akvan: 0.84,
	barbad: 0.51,
	'fatemeh-khanum': 0.25,
	ezhdeha: 0.73,
	rudabeh: 0.41,
	simurgh: 0.27,
	manticore: 0.53
};

export function weaponStroke(id: FighterId, length: number) {
	const { load, cast, finish } = strokes[id];
	const [back, sink, twist, roll] = load;
	const [lift, outside, step, pivot] = cast;
	const inertia = balance[id] * Math.min(1.2, (length / 82) ** 2);
	const cm = 100 / stature(id);
	const staff = id === 'gordafarid' || id === 'ibn-sina' || id === 'jamshid';
	const thrust = staff || id === 'sudabeh';
	let start = 0,
		last = Infinity,
		mirror = 1,
		travel = 0,
		atContact = 0,
		stop = 0,
		hitPhase = 0;
	const pose = {
		shift: 0,
		dip: 0,
		turn: 0,
		roll: 0,
		lean: 0,
		lift: 0,
		outside: 0,
		stride: 0,
		heel: 0,
		pivot: 0,
		trail: 0,
		push: 0,
		close: 0,
		mass: 0,
		haftLag: 0,
		wristLag: 0,
		carry: 0,
		finish
	};
	return (
		state: Pose & { x?: number },
		beat: number,
		contactEnd: number,
		stroke: number,
		inside: number,
		freeze: number
	) => {
		const { progress: p, weaponCharge: charge = 0, x = 0, facing } = state;
		const phase = p / beat;
		// Measure travel in the actor's own plane. A wall, close opponent
		// or side switch changes the actual distance covered by the lunge.
		if (phase < last - 1e-4) {
			start = x;
			mirror = facing;
			atContact = inside;
			stop = 0;
		}
		if (phase <= 1.0001 || last < 1) atContact = inside;
		last = phase;
		if (facing === mirror) travel = Math.min(95, Math.max(0, (x - start) * facing * cm));
		// Once committed, continue along the original arc. Re-aiming at
		// the flying opponent would yank the shoulder through the blade.
		const close = atContact;
		pose.close = close;
		const mass = inertia * (0.59 + 0.4 * charge);
		pose.mass = mass;
		const loaded = ease(phase / 0.47);
		const press = Math.sin(Math.PI * charge);
		const rear = loaded * (1 - ease((phase - 0.45) / 0.38));
		const run = state.runningStrike ? 1 : 0;
		const weight = rear * (1 + 0.66 * charge - 0.48 * run);
		const drive = ease((phase - 0.48) / 0.47);
		const release = unit((phase - 0.46) / 0.54);
		const arc = 4 * drive * (1 - drive);
		// A heavier head trails the wrist. The cubic has a nonzero terminal
		// velocity at impact and reaches exactly the same target on that tick.
		// Polearms carry their momentum along the shaft, not above the target.
		const lag = release * release * (1 - release);
		pose.haftLag =
			(thrust ? 0 : id === 'akvan' || id === 'rudabeh' ? -0.33 : 0.32 + 0.52 * mass) * lag;
		pose.wristLag = (thrust ? 0.5 : 0.13) * lag;

		// Hip drive starts before the elbow straightens. The foot takes the
		// weight before contact. Knees and shoulders keep compressing while
		// the weapon passes the target, then arrest the swing at different times.
		const recovery = unit((p - contactEnd) / (1 - contactEnd));
		const plant = drive * (1 - ease((recovery - 0.19 - 0.15 * mass) / 0.52));
		const loadLeg = ease((phase - 0.71) / 0.43) * plant;
		const blocked = state.weaponGuardAt !== undefined;
		// Let the legs and shoulder take the load during the impact hold,
		// without advancing the striking edge or the simulation clock.
		if (freeze > 0 && charge && !blocked && !stop && phase >= 0.999 && p < contactEnd) {
			stop = freeze;
			hitPhase = phase;
		}
		const strain = stop
			? charge * ease(1 - freeze / stop) * (1 - ease((phase - hitPhase) / 0.42))
			: 0;
		const carry = blocked
			? 0
			: ease((p - contactEnd + 0.022) / 0.16) * (1 - ease((recovery - 0.32 - 0.14 * mass) / 0.46));
		const settle = carry * (1 + 0.31 * charge);
		const through =
			(1 - 0.71 * close) * (id === 'manticore' || id === 'ezhdeha' || id === 'akvan' ? 0.49 : 0.87);
		pose.carry = carry;
		pose.shift =
			-back * weight +
			through * (step * 0.53 * settle + (2.7 + 3.1 * mass + 2.4 * run) * plant + 2.4 * strain);
		pose.dip =
			sink * (rear * (0.68 + 0.67 * charge + 0.26 * press) + 0.55 * settle) +
			loadLeg * (2 + 5.5 * mass + 2 * charge + 2 * run) +
			4.6 * strain;
		pose.turn = -twist * weight + pivot * (settle + 0.21 * plant + 0.15 * strain);
		pose.roll = roll * (weight - 0.95 * settle);
		pose.lean =
			-0.007 * lift * rear +
			through * ((0.054 + 0.105 * mass) * plant + 0.014 * sink * settle + 0.049 * strain);
		pose.lift = lift * (arc + (id === 'jamshid' ? 0 : 0.37 * rear * press));
		pose.outside = outside * arc;
		const push = ease((phase - 0.59) / 0.4);
		pose.push = push * (1 - ease((recovery - 0.06) / 0.33));
		pose.trail = Math.min(37, travel) * (1 - 0.64 * push) * (1 - ease(recovery / 0.42));
		pose.stride = (step + 4 * run) * stroke * (1 - 0.53 * close);
		pose.heel = (0.34 * step + 2 * charge + 1 + 3 * run) * arc;
		pose.pivot = pivot * stroke;
		return pose;
	};
}
