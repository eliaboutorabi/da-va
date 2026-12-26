import type { Motion } from '../game/techniques';
import type { FighterId, Pose } from '../game/types';
import type { Vector3 } from 'three';
import { ease } from './direction';

// Offsets from each fighter's own stance. A chamber precedes the blow;
// the second key transfers weight through the supporting foot on contact.
// The two keys are in local centimetres and radians, before the limb IK.
type Weight = [step: number, sink: number, lean: number, turn: number, roll: number];
const weight: Record<Motion, [Weight, Weight]> = {
	drive: [
		[-10, 10, -0.08, 0.35, 0.08],
		[9, 8, 0.14, -0.18, -0.07]
	],
	hook: [
		[-3, 16, 0.14, 0.47, -0.12],
		[6, 6, 0.13, -0.25, 0.17]
	],
	palm: [
		[-12, 13, -0.2, -0.28, 0.06],
		[8, 6, 0.03, 0.11, 0.12]
	],
	rise: [
		[-6, 12, 0.26, -0.18, -0.08],
		[7, 3, -0.09, 0.09, 0.07]
	],
	hammer: [
		[-9, 1, -0.25, 0.39, -0.17],
		[6, 13, 0.24, -0.15, -0.09]
	],
	heel: [
		[-4, 9, 0.14, -0.21, -0.08],
		[3, 2, -0.15, 0.08, 0.07]
	],
	crescent: [
		[-6, 11, 0.13, -0.38, 0.2],
		[4, 2, -0.14, 0.23, -0.16]
	],
	reap: [
		[-8, 9, 0.11, -0.32, 0.19],
		[4, 5, -0.09, 0.25, -0.23]
	],
	thrust: [
		[-11, 13, -0.1, 0.31, 0.17],
		[9, 12, 0.18, -0.18, -0.06]
	],
	cleave: [
		[-8, 2, -0.16, 0.31, -0.09],
		[5, 10, 0.17, 0.07, 0.17]
	],
	cut: [
		[-7, 21, 0.23, 0.35, -0.04],
		[6, 34, 0.31, -0.19, -0.16]
	],
	draw: [
		[-4, 24, 0.22, -0.33, -0.14],
		[7, 7, -0.06, 0.07, 0.14]
	]
};
type Chain = {
	target: Vector3;
	aim(power: number, x: number, y: number, z?: number): void;
};

// Reuse the same scratch values throughout a pose and both IK chains.
export function techniqueRig(id: FighterId) {
	const giant = id === 'akvan' || id === 'div-e-sepid';
	let motion: Motion;
	let load = 0,
		land = 0,
		through = 0,
		amount = 0,
		height = 0,
		guard = 0,
		early = 0;
	const body = { step: 0, sink: 0, lean: 0, turn: 0, roll: 0 };
	function prepare(
		state: Pose,
		motionId: Motion,
		beat: number,
		end: number,
		wind: number,
		strike: number
	) {
		motion = motionId;
		const [start, finish] = weight[motion];
		const p = state.progress;
		const scale = state.chainStep === 3 ? 1.2 : state.chainStep === 2 ? 0.85 : 1;
		load = wind;
		land = strike;
		through = ease((p - beat) / (end - beat + 0.045));
		height = state.move?.height === 'high' ? 1 : state.move?.height === 'low' ? -1 : 0;
		guard = ease(p / (beat * 0.33)) * (1 - ease((p - 0.84) / 0.16));
		early = 1 - ease((p / beat - 0.28) / 0.17);
		amount = scale * land;
		const draw = scale * load;
		body.step = start[0] * draw + finish[0] * amount;
		body.sink = start[1] * draw + finish[1] * amount;
		body.lean = start[2] * draw + finish[2] * amount;
		body.turn = start[3] * draw + finish[3] * amount;
		body.roll = start[4] * draw + finish[4] * amount;
		if (motion === 'cut' && !height) {
			body.sink *= 0.45;
			body.lean *= 0.52;
		}
		if (motion === 'hook' && state.action === 'punch') body.turn *= -1;
		if (motion === 'cleave' || motion === 'hammer') {
			body.lean += (motion === 'cleave' ? 0.02 : 0.15) * amount * through;
			body.sink += 7 * amount * through;
		}
		if (motion === 'rise' || motion === 'draw') {
			body.sink += 12 * amount * (0.65 - through);
			body.lean -= 0.11 * amount * through;
		}
		return body;
	}
	function wrist(
		arm: Chain,
		near: boolean,
		power: number,
		x: number,
		y: number,
		targetRise: number
	) {
		const s = near ? 1 : -1;
		const hand = arm.target;
		switch (motion) {
			case 'drive':
				hand.x += 9 * power;
				hand.y -= 10 * power;
				hand.z += s * 11 * load;
				break;
			case 'hook': {
				// The hook turns across the guard in depth, never through
				// the chest. The elbow follows the outward chamber.
				const arc = 0.91 * load + power * (1 - through);
				hand.z += s * (26 * arc - 13 * power);
				hand.x -= 13 * load + 11 * power * through;
				hand.y += 18 * load + (17 * height - 9 + 5 * through) * power;
				break;
			}
			case 'palm':
				arm.aim(load, x + 37, y + 36, s * 37);
				hand.y += power * (height ? 10 : -15);
				hand.x += power * 5;
				break;
			case 'hammer':
				arm.aim(load, x + 24, y + 106, s * 47);
				hand.y += power * (17 - 49 * through);
				hand.x += 5 * power;
				break;
			case 'rise':
				hand.y += power * (14 * through - 7);
				hand.z += s * 9 * load;
				break;
			case 'cleave':
				arm.aim(load, x + 32, y + 103, s * 64);
				arm.aim(
					land * 0.96,
					Math.max(hand.x + 10, 84),
					y + 48 - 24 * through + targetRise * 0.7,
					s * (19 - 3 * through)
				);
				break;
			case 'thrust':
				arm.aim(load, x + 19, y + 24, s * 46);
				arm.aim(land, hand.x + 13, y + 36 + 14 * height + targetRise * 0.7, s * 14);
				break;
			case 'cut':
				arm.aim(load, x + 26, y + 11, s * 54);
				arm.aim(
					land,
					Math.max(hand.x + 9, 78),
					y + (height < 0 ? 8 : 29) - 9 * through,
					s * (height < 0 ? 31 : 20)
				);
				break;
			case 'draw':
				arm.aim(load, x + 38, y + 2, s * 44);
				arm.aim(land, hand.x + 11, y + 18 + 36 * through + targetRise * 0.63, s * 22);
		}
	}
	function cover(arm: Chain, near: boolean, x: number, y: number, broad: boolean) {
		const extra = broad ? 14 : 0;
		if (motion === 'reap') {
			// Both cuffs clear the raised knee from chamber to recovery.
			if (near) {
				arm.aim(guard, x - 65, y + 23 + 16 * early, 69 + extra);
				arm.target.z += guard * 32;
			} else arm.aim(guard, x + 61, y + 56, -46 - extra - (giant ? 18 : 0));
		}
		if ((motion === 'heel' || motion === 'crescent') && near) {
			arm.target.z += load * (31 + extra);
			if (motion === 'heel') {
				arm.target.y += guard * 10;
				arm.target.z += guard * through * (1 - land) * 22;
			}
		}
		if (motion === 'cut' || motion === 'draw' || motion === 'cleave' || motion === 'thrust') {
			if (!near) arm.target.z -= guard * (19 + extra);
			else {
				arm.target.z += guard * (1 - land) * (18 + extra);
				if (motion === 'cut' && height < 0) arm.target.z += guard * (1 - land) * 23;
				if (broad && motion !== 'thrust') arm.target.z += land * 6;
				if (motion === 'cleave') arm.target.z += land * through * (id === 'rostam' ? 23 : 14);
				if (motion === 'draw' && (giant || id === 'ezhdeha')) arm.target.z += land * 7;
			}
		}
		if (motion === 'rise' && !near && broad) arm.target.z -= load * 12;
		if (motion === 'hook' && !near)
			arm.target.z -=
				load * 18 + guard * (1 - land) * (extra + (giant ? 18 : 0)) + land * (giant ? 8 : 0);
		if (motion === 'palm' && near) arm.target.z += load * 12;
		// Leave space for the White Div's heavy paw as it passes the
		// thigh on the way out of, and back into, the open stance.
		if (near && id === 'div-e-sepid') {
			if (motion === 'reap') {
				arm.target.y += 9 * early;
				arm.target.z += guard * 39;
			}
			if (motion === 'drive') arm.target.z += 8 * through * (1 - land);
		}
	}
	function foot(leg: Chain) {
		const ankle = leg.target;
		if (motion === 'heel') {
			ankle.x += 11 * amount;
			ankle.y += 32 * height * land;
		}
		if (motion === 'crescent') {
			ankle.z += land * (10 - 23 * through * (1 - ease((through - 0.89) / 0.11)));
			ankle.y += land * (13 - 28 * through);
			ankle.x += land * 9;
		}
		if (motion === 'reap') {
			ankle.z += load * 12 + land * (19 - 7 * through);
			ankle.x += land * 14;
			ankle.y += land * 11;
		}
	}
	function bladeHeight() {
		switch (motion) {
			case 'cleave':
				return 151 - 47 * through;
			case 'thrust':
				return 127 + 26 * height + 3 * through;
			case 'cut':
				return height < 0 ? 48 - 15 * through : 110 - 15 * through;
			default:
				return 108 + 54 * through;
		}
	}
	function drawAngle() {
		switch (motion) {
			case 'cleave':
				return 0.88;
			case 'thrust':
				return -0.95;
			case 'cut':
				return -1.3;
			default:
				return -1.75;
		}
	}
	return { prepare, wrist, cover, foot, bladeHeight, drawAngle };
}
