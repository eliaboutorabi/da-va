import { MathUtils, Vector3, type Quaternion } from 'three';
import type { Pose, FighterId } from '../game/types';
import { basics } from '../game/moves';
import {
	takes,
	original,
	women,
	stride,
	precision,
	kickChannels,
	bodyChannels,
	type Take
} from './takes';
import packed from './rostam-motion.bin?url&inline';

import womensData from './women-motion.bin?url&inline';
import { movementFits, templates } from './movement';

// Open Motion Project, ACCAD/The Ohio State University (CC BY 3.0)
// and the CMU Graphics Lab Motion Capture Database (subject 144).
// See scripts/motion for the retargeting and static/motion.txt for credits.
const { lerp, smoothstep } = MathUtils;
const femaleStrikes = {
	punch: 'right',
	cross: 'left',
	uppercut: 'body',
	kick: 'front',
	roundhouse: 'highKick'
} as const;
const clips = {} as Record<Take, Float32Array>;
function decode(input: string, library: typeof original | typeof women) {
	const data = Uint8Array.from(atob(input.slice(input.indexOf(',') + 1)), (c) => c.charCodeAt(0));
	const raw = new Int16Array(data.buffer);
	let offset = 0;
	for (const name of Object.keys(library) as Take[]) {
		const { start, end } = takes[name];
		const channels = stride(name);

		const loop =
			name === 'advance' ||
			name === 'retreat' ||
			name === 'bounce' ||
			name === 'transfer' ||
			name === 'step' ||
			name === 'back';
		const last = (end - start) * channels;
		const frames = (clips[name] = new Float32Array(last + channels));
		for (let i = 0; i < last + channels; i++) {
			const c = i % channels;
			// Remove cycle drift over the take, not at the loop boundary.
			const drift = loop ? (raw[offset + last + c] - raw[offset + c]) * ((i - c) / last) : 0;
			frames[i] = (raw[offset + i] - drift) / precision(c);
		}
		offset += last + channels;
	}
	if (offset !== raw.length) throw Error('Motion data does not match take lengths');
}
decode(packed, original);
decode(womensData, women);

// Each actor owns its playback state. Only immutable take data is shared.
export function capturedMotion(id: FighterId) {
	const fit = movementFits[id];
	if (!fit) return;
	const profile = templates[fit.template];
	const feminine = profile.recordings === 'cmu';
	const tempo = profile.tempo * (fit.tempo ?? 1);
	const guard = new Float32Array(kickChannels);
	const transfer = new Float32Array(kickChannels);
	const stridePose = new Float32Array(kickChannels);
	const pose = new Float32Array(kickChannels);
	const palm = new Vector3(),
		axis = new Vector3();
	let strength = 0;
	let back = 0;
	let close = 0;
	let blockTime = 0;
	// The camera often runs between simulation ticks. Integrate a
	// critically damped spring in closed form, including repeated poses.
	// Hip and shoulder corrections lead the hands by a few frames.
	let elapsed = -1;
	let tracking = false;
	const value = new Float64Array(16);
	const speed = new Float64Array(16);
	function settle(channel: number, target: number, rate: number) {
		if (elapsed < 0) {
			speed[channel] = 0;
			return (value[channel] = target);
		}
		if (!elapsed) return value[channel];
		const d = value[channel] - target;
		const v = speed[channel];
		const decay = Math.exp(-rate * elapsed);
		const step = (v + rate * d) * elapsed;
		speed[channel] = (v - rate * step) * decay;
		return (value[channel] = target + (d + step) * decay);
	}

	function mix(name: Take, frame: number, weight: number, dst = pose) {
		if (!weight) return;
		const { start, end } = takes[name];
		const channels = stride(name);
		const f = Math.min(end - start, Math.max(0, frame - start));
		const frames = clips[name];
		const a = Math.floor(f) * channels;
		const b = Math.ceil(f) * channels;
		const fraction = f % 1;
		for (let i = 0; i < channels; i++) {
			const value = lerp(frames[a + i], frames[b + i], fraction);
			dst[i] = channels !== kickChannels || i < bodyChannels ? lerp(dst[i], value, weight) : value;
		}
	}

	function womenGuard(
		time: number,
		walk: number,
		gait: number,
		brace: number,
		low: number,
		dash: number
	) {
		// The weight shift and the guard have different periods. The hands
		// follow the shoulder as weight settles onto a planted foot.
		const cycle = (time * 0.24) % 1;
		mix('transfer', 68 + 120 * cycle, 1, transfer);
		mix('step', 110 + (37 * gait) / 4, 1, stridePose);
		mix('back', 84 + 40 * (1 - gait / 4), back, stridePose);
		const shift = lerp(transfer[12] - 9, stridePose[12], walk);
		const breath = 0.5 - 0.5 * Math.cos(time * 2.04);
		mix('stance', 84 + 58 * breath, 1);
		const flow = 1 - 0.62 * brace;
		// Let the elbows fall, then unfold the lead hand along a curve as
		// weight passes over the foot. The rear hand follows later.
		const rest = (1 - brace) * (1 - close);
		const wave = Math.sin(time * 1.93 - 0.56);
		const arc = Math.cos(time * 1.93 - 0.56);
		const extent = rest * (fit?.template === 'flowing' ? 1 : 0.72);
		result.shift = -shift * profile.transfer * flow;
		result.depth = 0.85 * shift * profile.transfer * flow;
		const swing = lerp(transfer[2] - 1.59, stridePose[2] - 1.61, walk);
		pose[0] += lerp(transfer[0], stridePose[0] - 2, walk);
		pose[1] += lerp(transfer[1], stridePose[1], walk) * 0.68 + 0.035 * extent * wave;
		pose[2] += profile.shoulder + swing * 0.62 + 0.062 * extent * arc;
		pose[3] += lerp(transfer[3], stridePose[3], walk) * 0.51 - 0.037 * rest;
		pose[4] += 3 + 8 * close + walk * (stridePose[4] - 14) * 0.15 + 3.8 * extent * wave;
		pose[5] += profile.lift - 5 + 15 * close - shift * 0.16 - (8 + 4 * arc) * extent;
		pose[6] += 2 + 9 * close - 3 * extent * wave;
		pose[8] +=
			profile.reach - 6 * close + walk * (stridePose[8] - 10) * 0.11 + (5 + 4.5 * arc) * extent;
		pose[9] += profile.lift - 9 + 17 * close + shift * 0.29 + 5.4 * wave * extent;
		pose[10] -= 4 + 4 * close + extent * (2 + 3 * wave);
		// Individual checks sit inside each shared movement envelope.
		if (id === 'rudabeh') {
			pose[4] -= 10;
			pose[5] -= 9 + 8 * extent;
			pose[6] += 4;
			pose[9] += 6;
		} else if (id === 'anahita') {
			pose[8] += 8 + 4 * breath;
			pose[10] += 7 * extent;
			pose[9] += 3 * breath - 10 * extent;
			pose[4] -= 6 + 7 * extent;
			pose[5] -= 6 * breath;
		} else if (id === 'sudabeh') {
			pose[4] -= 11 + 6 * extent;
			pose[5] -= 5;
			pose[9] += 9 + 7 * extent;
			pose[8] -= 6;
		} else if (id === 'fatemeh-khanum') {
			pose[10] -= 18;
			pose[9] -= 6;
		}
		if (dash) {
			const entry = smoothstep(dash, 0, 0.36) * (1 - smoothstep(dash, 0.5, 1));
			mix('lunge', 40 + 32 * dash, entry * (0.52 - 0.36 * back));
		}
		if (brace) {
			// Deflect high and low with the forward arm. Keep the second
			// hand close and leave a little motion in a sustained block.
			const hold = Math.min(1, blockTime * 2.2);
			mix('parry', 515 + 5 * hold + 3 * breath, 1, guard);
			mix('deflect', 298 + 5 * hold + 4 * breath, low, guard);
			pose[1] = lerp(pose[1], guard[1], brace * 0.55);
			pose[2] = lerp(pose[2], guard[2], brace * 0.64);
			pose[4] = lerp(pose[4], 33, brace * 0.73);
			pose[5] = lerp(pose[5], 61 - 8 * low, brace * 0.8);
			pose[8] = lerp(pose[8], guard[8] - 14 * (1 - low), brace * 0.72);
			pose[9] = lerp(pose[9], guard[9] - 19 * (1 - low), brace * 0.62);
			pose[10] = lerp(pose[10], -24 - 10 * low, brace * 0.62);
			pose[11] = lerp(pose[11], guard[11], brace * 0.42);
			// The same deflection ends differently for each stance. Let the
			// ward open as the wrist rises, then settle on the defence line.
			const high = brace * (1 - low);
			const arc = 4 * high * (1 - high);
			if (id === 'anahita') {
				pose[4] += 6 * brace;
				pose[5] -= 15 * high;
				pose[8] += (10 + 4 * breath) * brace;
				pose[9] += 6 * high;
				pose[10] -= 11 * arc;
			} else if (id === 'sudabeh') {
				pose[4] -= 5 * brace;
				pose[5] -= 10 * brace;
				pose[8] -= 6 * high;
				pose[9] += 10 * high;
				pose[10] -= 4 * brace;
			} else if (id === 'rudabeh') {
				pose[4] += 9 * high;
				pose[5] -= 8 * high;
				pose[6] -= 6 * brace;
				pose[8] += 6 * brace;
				pose[9] -= 8 * high;
				pose[10] += 7 * high;
			} else if (id === 'gordafarid') {
				pose[5] += 6 * high;
				pose[8] -= 4 * high;
				pose[10] += 4 * high;
			}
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
		const follow =
			feminine && ground && action !== 'dash' && !state.airborne && !state.technique && !entry;
		elapsed = follow && tracking && dt >= 0 && dt < 0.15 ? dt : -1;
		tracking = follow;
		if (state.airborne || state.running || state.technique || !(ground || basic)) {
			strength = 0;
			blockTime = 0;
			return;
		}
		const reset = dt < 0 || dt >= 0.15;
		const step = reset ? 1 : 1 - Math.exp(-dt * 12);
		// Carry a guard across reversals without swapping loops mid-step.
		if (state.moving) back = lerp(back, state.moving < 0 ? 1 : 0, step);
		close = lerp(close, Math.max(inside, walk * (feminine ? 0.42 : 0.68), low), step);
		blockTime =
			action === 'block' ? (reset ? 0 : blockTime + dt) : feminine && guard ? blockTime : 0;
		strength = reset ? 1 : Math.min(1, strength + dt * 9);
		const weight = smoothstep(strength, 0, 1) * (1 - entry);
		if (!weight) return;

		result.shift = result.depth = 0;
		if (feminine) {
			womenGuard(time * tempo, walk, gait, guard, low, action === 'dash' ? progress : 0);
		} else {
			// A second, slower oscillation keeps the guard from repeating on
			// every breath. The legs stay under the arena foot-plant solver.
			const pulse = 0.5 - 0.5 * Math.cos(time * tempo * 2.2);
			mix('ready', 53 + 35 * pulse, 1);
			pose[0] += 7.7;
			mix('bounce', 77 + ((time * tempo * 23) % 72), 0.56 + 0.18 * close);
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
		}
		result.legWeight = 0;
		if (striking) {
			const take = feminine ? femaleStrikes[action] : action;
			const { start, contact, release, end } = takes[take];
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
			mix(take, source, swing);
			result.shift *= 1 - swing;
			result.depth *= 1 - swing;
			if (feminine) {
				// The performer changes her lead for a left punch. Keep
				// the lead foot planted and turn only as far as the spine allows.
				pose[2] = lerp(pose[2], MathUtils.clamp(pose[2], 0.68, 1.57), swing);
				if (action === 'uppercut') pose[3] -= 0.24 * swing;
			}
			if (kicking) {
				result.legWeight = weight * swing * profile.extension;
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
			if (feminine && kicking) {
				// Keep a check just beyond the cheek and off the shin.
				pose[8] = lerp(pose[8], 32, swing);
				pose[9] = lerp(pose[9], 55, swing);
				pose[10] = lerp(pose[10], -43, swing);
			}
		}
		result.weight = weight;
		return result;
	}

	function wrist(near: boolean, target: Vector3, x: number, y: number, amount: number) {
		const i = near ? 4 : 8;
		target.x = lerp(target.x, x + pose[i], amount);
		target.y = lerp(target.y, y + pose[i + 1], amount);
		target.z = lerp(target.z, pose[i + 2], amount);
		if (tracking && amount) {
			// Follow the ribcage vertically so the guard stays above the
			// knees during a drop. The other axes trail the shoulders.
			const rate = 27 * tempo + (near ? 2 : 6);
			target.x = settle(i, target.x - x, rate) + x;
			target.y = settle(i + 1, target.y - y, rate * 0.94) + y;
			target.z = settle(i + 2, target.z, rate);
		}
		return MathUtils.clamp(pose[i + 3], 0.16, 0.8);
	}

	function leg(start: Vector3, target: Vector3, pole: Vector3, contact: number) {
		if (!result.legWeight) return;
		// Follow the ankle and knee during chamber/retraction. Keep the
		// authored heel/instep target during all active ticks.
		const follow = result.legWeight * (1 - contact);
		axis.fromArray(pose, 12).add(start);
		axis.y = Math.max(9.9, axis.y);
		// Direct the returning heel outside the supporting knee. Its
		// travel returns to the combat line as the kick reaches contact.
		if (id !== 'rostam') axis.z = Math.max(axis.z, id === 'ibn-sina' ? 40 : 32);
		target.lerp(axis, follow * 0.71);
		pole.normalize().lerp(axis.fromArray(pose, 15), follow * 0.53);
	}

	function pronation(q: Quaternion, side: number, strike: number) {
		// The BVHs end at the wrist. Keep the fingers on the forearm
		// axis, rotate only about that axis, and turn the palm down on reach.
		if (feminine && side === 1) {
			// Turn the heel of the checking palm toward the rival. The
			// warrior keeps her fingers curled over the line of attack.
			palm.set(0.74, id === 'anahita' ? 0.38 : -0.38, 0.61);
		} else palm.set(-0.34, -1.36 * strike, side);
		const x = palm.dot(axis.set(1, 0, 0).applyQuaternion(q));
		const z = palm.dot(axis.set(0, 0, 1).applyQuaternion(q));
		if (!feminine) return MathUtils.clamp(Math.atan2(x, z), -0.68, 0.68);
		// Fade out pronation near the pole, where the palm normal has
		// almost vanished and its projected direction is indeterminate.
		const roll = 0.7 * Math.tanh(Math.atan2(x, Math.max(0.64, z)) / 0.7);
		return tracking ? settle(side === 1 ? 12 : 13, roll, 26) : roll;
	}
	const result = {
		weight: 0,
		shift: 0,
		depth: 0,
		feminine,
		armWeight(near: boolean, counter: number, block: number) {
			const freedom = near ? (fit?.rear ?? 1) : (fit?.lead ?? 1);
			return (
				result.weight *
				freedom *
				(1 - (feminine ? 0.04 : 0.24) * block) *
				(1 - (near ? profile.counter : feminine ? 0.04 : 0.24) * counter)
			);
		},
		body: profile.extension,
		get gliding() {
			return tracking;
		},
		settle,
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
