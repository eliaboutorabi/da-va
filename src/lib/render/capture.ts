import { MathUtils, Vector3, type Quaternion } from 'three';
import type { Pose } from '../game/types';
import { basics } from '../game/moves';
import { takes, stride, precision, kickChannels, bodyChannels, type Take } from './takes';
import packed from './rostam-motion.bin?url&inline';

// Motion by ACCAD, The Ohio State University (CC BY 3.0).
// See scripts/motion for the retargeting and static/motion.txt for credits.
const { lerp, smoothstep } = MathUtils;
const data = Uint8Array.from(atob(packed.slice(packed.indexOf(',') + 1)), (c) => c.charCodeAt(0));
const raw = new Int16Array(data.buffer);
const frames = new Float32Array(raw.length);
const offsets = {} as Record<Take, number>;
let offset = 0;
for (const name of Object.keys(takes) as Take[]) {
	const { start, end } = takes[name];
	const channels = stride(name);
	offsets[name] = offset;
	const loop = name === 'advance' || name === 'retreat' || name === 'bounce';
	const last = (end - start) * channels;
	for (let i = 0; i < last + channels; i++) {
		const c = i % channels;
		// Remove cycle drift over the take, not at the loop boundary.
		const drift = loop ? (raw[offset + last + c] - raw[offset + c]) * ((i - c) / last) : 0;
		frames[offset + i] = (raw[offset + i] - drift) / precision(c);
	}
	offset += last + channels;
}
if (offset !== frames.length) throw Error('Motion data does not match take lengths');

export function rostamMotion() {
	const pose = new Float32Array(kickChannels);
	const palm = new Vector3(),
		axis = new Vector3();
	let strength = 0;
	let back = 0;
	let close = 0;
	let blockTime = 0;

	function mix(name: Take, frame: number, weight: number) {
		if (!weight) return;
		const { start, end } = takes[name];
		const channels = stride(name);
		const f = Math.min(end - start, Math.max(0, frame - start));
		const a = offsets[name] + Math.floor(f) * channels;
		const b = offsets[name] + Math.ceil(f) * channels;
		const fraction = f % 1;
		for (let i = 0; i < channels; i++) {
			const value = lerp(frames[a + i], frames[b + i], fraction);
			pose[i] = i < bodyChannels ? lerp(pose[i], value, weight) : value;
		}
	}

	function sample(
		state: Pose,
		dt: number,
		inside: number,
		gait: number,
		walk: number,
		guard: number,
		low: number,
		entry: number,
		juggle: boolean
	) {
		const { action, time, progress } = state;
		const kicking = action === 'kick' || action === 'roundhouse';
		const striking = kicking || action === 'punch' || action === 'cross' || action === 'uppercut';
		const ground =
			action === 'idle' ||
			action === 'walk' ||
			action === 'crouch' ||
			action === 'block' ||
			action === 'dash';
		// The combat solver owns aerial targets, chains with different
		// timing, weapons, holds, reactions, and magic.
		const basic =
			striking && !juggle && !state.crouching && (!state.move || state.move === basics[action]);
		if (state.airborne || state.technique || !(ground || basic)) {
			strength = 0;
			blockTime = 0;
			return;
		}
		const reset = dt < 0 || dt >= 0.15;
		const step = reset ? 1 : 1 - Math.exp(-dt * 12);
		// Carry a guard across reversals without swapping loops mid-step.
		if (state.moving) back = lerp(back, state.moving < 0 ? 1 : 0, step);
		close = lerp(close, Math.max(inside, walk * 0.68, low), step);
		blockTime = action === 'block' ? (reset ? 0 : blockTime + dt) : 0;
		strength = reset ? 1 : Math.min(1, strength + dt * 9);
		const weight = smoothstep(strength, 0, 1) * (1 - entry);
		if (!weight) return;

		// A second, slower oscillation keeps the guard from repeating on
		// every breath. The legs stay under the arena foot-plant solver.
		const pulse = 0.5 - 0.5 * Math.cos(time * 2.2);
		mix('ready', 53 + 35 * pulse, 1);
		pose[0] += 7.7;
		mix('bounce', 77 + ((time * 23) % 72), 0.56 + 0.18 * close);
		mix('advance', 28 + (gait % 4) * 7.5, walk * (1 - back));
		mix('retreat', 132 + ((4 - gait) % 4) * 7.5, walk * back);
		// A distant open guard lengthens into a probing lead. Fold it back
		// to protect the chin as the opponent gets inside the reach.
		pose[4] += 6 + close * 5;
		pose[5] += -10 + close * 24;
		pose[6] += 4 * close;
		pose[8] -= 4 + close * 13;
		pose[9] += -5 + close * 22;
		pose[10] -= 14 + close * 6;
		if (low) mix('duck', 8 + 16 * low, low * (1 - guard) * 0.72);
		if (action === 'dash') {
			const take = state.moving < 0 ? 'slip' : 'surge';
			const { start, end } = takes[take];
			const momentum = smoothstep(progress, 0, 0.34) * (1 - smoothstep(progress, 0.59, 1));
			mix(take, lerp(start, end, progress), momentum * 0.88);
		}
		if (guard) {
			const hold = Math.min(1, blockTime * 2.6);
			mix('high', 13 + guard * 6 + hold * 12, guard * 0.86);
			mix('low', 23 + guard * 8 + hold * 10, guard * low * 0.67);
			// Allow for the additional width of the pelt at the jaw.
			pose[5] += 9 * guard * (1 - low);
			pose[6] += 8 * guard;
			pose[10] -= 18 * guard;
		}

		result.legWeight = 0;
		if (striking) {
			const { start, contact, release, end } = takes[action];
			const { startup, active, recovery } = basics[action];
			const tick = progress * (startup + active + recovery);
			const windup = tick / startup;
			const recoil = (tick - startup - active) / recovery;
			const source =
				tick < startup
					? lerp(start, contact, windup)
					: recoil < 0
						? lerp(contact, release, (tick - startup) / active)
						: lerp(release, end, recoil);
			// Pin the two capture markers to the combat clock, including
			// frozen contact ticks. Blend back into the live guard on recovery.
			const swing = smoothstep(windup, 0, 0.58) * (1 - smoothstep(recoil, 0.32, 1));
			mix(action, source, swing);
			if (kicking) {
				result.legWeight = weight * swing;
				// Keep the arm on the kicking side outside the rising knee.
				pose[4] -= (action === 'roundhouse' ? 28 : 18) * swing;
				pose[6] = Math.max(pose[6], 65 * swing);
			}
			// A glove drawn back to the ribs in the source disappears inside
			// the wider coat. Check in front of the collar instead.
			const cover = action === 'cross' ? 4 : 8;
			pose[cover] += Math.max(0, 34 - pose[cover]) * swing;
			pose[cover + 1] += Math.max(0, 53 - pose[cover + 1]) * swing;
			pose[cover + 2] += (cover === 4 ? 6 : -3) * swing;
		}
		result.weight = weight;
		return result;
	}

	function wrist(near: boolean, target: Vector3, x: number, y: number, amount: number) {
		const i = near ? 4 : 8;
		target.x = lerp(target.x, x + pose[i], amount);
		target.y = lerp(target.y, y + pose[i + 1], amount);
		target.z = lerp(target.z, pose[i + 2], amount);
		return MathUtils.clamp(pose[i + 3], 0.16, 0.8);
	}

	function leg(start: Vector3, target: Vector3, pole: Vector3, contact: number) {
		if (!result.legWeight) return;
		// Follow the ankle and knee during chamber/retraction. Keep the
		// authored heel/instep target during all active ticks.
		const follow = result.legWeight * (1 - contact);
		axis.fromArray(pose, 12).add(start);
		axis.y = Math.max(9.9, axis.y);
		target.lerp(axis, follow * 0.71);
		pole.normalize().lerp(axis.fromArray(pose, 15), follow * 0.53);
	}

	function pronation(q: Quaternion, side: number, strike: number) {
		// The BVHs end at the wrist. Keep the fingers on the forearm
		// axis, rotate only about that axis, and turn the palm down on reach.
		palm.set(-0.34, -1.36 * strike, side);
		const x = palm.dot(axis.set(1, 0, 0).applyQuaternion(q));
		const z = palm.dot(axis.set(0, 0, 1).applyQuaternion(q));
		return MathUtils.clamp(Math.atan2(x, z), -0.68, 0.68);
	}
	const result = {
		weight: 0,
		legWeight: 0,
		leg,
		get lift() {
			return pose[0];
		},
		get roll() {
			return pose[1];
		},
		get twist() {
			return pose[2];
		},
		get lean() {
			return pose[3];
		},
		wrist,
		pronation
	};
	return sample;
}
