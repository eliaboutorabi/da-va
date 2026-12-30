import type { FighterId } from '../game/types';
import { ease } from './direction';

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
	jamshid: { load: [7, 5, 0.22, 0.01], cast: [-10, 12, 10, 0.12], finish: [70, 44, 23, 0.05] },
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

export function weaponStroke(id: FighterId) {
	const { load, cast, finish } = strokes[id];
	const [back, sink, twist, roll] = load;
	const [lift, outside, step, pivot] = cast;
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
		finish
	};
	return (phase: number, charge: number, stroke: number, follow: number) => {
		// Phase 0.5 lasts for the entire charge. Travel into the brace, then
		// settle slightly as the arm reaches full tension. The hips release
		// first. The hand follows on a curved path to its exact active target.
		const lifted = ease(phase / 0.48);
		const press = Math.sin(Math.PI * charge);
		const rear = lifted * (1 - ease((phase - 0.48) / 0.39));
		const weight = rear * (1 + 0.59 * charge);
		const release = ease((phase - 0.5) / 0.5);
		const arc = 4 * release * (1 - release);
		const settle = follow * (1 + 0.25 * charge);
		pose.shift = -back * weight + 0.43 * step * settle;
		pose.dip = sink * (rear * (0.61 + 0.52 * charge + 0.3 * press) + 0.65 * settle);
		pose.turn = -twist * weight + pivot * settle;
		pose.roll = roll * (weight - 0.8 * settle);
		pose.lean = -0.007 * lift * rear + 0.014 * sink * settle;
		// Raising the middle of the sceptre would unseat Jamshid's guide palm.
		pose.lift = lift * (arc + (id === 'jamshid' ? 0 : 0.37 * rear * press));
		pose.outside = outside * arc;
		pose.stride = step * stroke;
		pose.heel = (0.32 * step + 2 * charge) * arc;
		pose.pivot = pivot * stroke;
		return pose;
	};
}
