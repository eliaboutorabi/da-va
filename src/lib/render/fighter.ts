import { bakeOcclusion } from './occlusion';
import { Group, Matrix4, Mesh, Vector3 } from 'three';
import type { FighterId, Pose } from '../game/types';
import { basics, moves, speeds, riposte as counterStrike } from '../game/moves';
import { fighterMaterial } from './material';
import * as details from './regalia';
import * as art from './models';
import { equipment } from './equipment';
import { palettes } from './costume';
import { Sculpt, sides } from './sculpt';

const clamp = (n: number) => Math.min(1, Math.max(0, n));
const ease = (n: number) => {
	const x = clamp(n);
	return x * x * (3 - 2 * x);
};
const mix = (a: number, b: number, x: number) => a + (b - a) * x;
const envelope = (p: number, a: number, b: number, c: number, d: number) =>
	ease((p - a) / (b - a)) * (1 - ease((p - c) / (d - c)));
const down = new Vector3(0, -1, 0);
const forwardAxis = new Vector3(0, 0, 1);
const worldUp = new Vector3(0, 1, 0);

// The fist is modeled pointing along -Y. Keep the bracer's relief on the
// outside of a bent forearm even when the shaft points vertically upwards.
function limb(a: Mesh, b: Mesh, end: Mesh, length: number, arm = false, lowerLength = length) {
	const previous = new Vector3(),
		joint = new Vector3(),
		direction = new Vector3();
	const start = new Vector3(),
		target = new Vector3(),
		pole = new Vector3();
	const x = new Vector3(),
		y = new Vector3(),
		z = new Vector3(),
		basis = new Matrix4();
	function segment(mesh: Mesh, from: Vector3, to: Vector3) {
		y.subVectors(to, from);
		mesh.position.copy(from);
		mesh.scale.y = y.length() / (mesh === b ? lowerLength : length);
		y.normalize();
		if (!arm) {
			mesh.quaternion.setFromUnitVectors(down, y);
			return;
		}
		y.negate();
		x.crossVectors(y, Math.abs(y.z) > 0.98 ? worldUp : forwardAxis).normalize();
		z.crossVectors(x, y);
		mesh.quaternion.setFromRotationMatrix(basis.makeBasis(x, y, z));
	}
	return {
		start,
		target,
		pole,
		previous,
		aim(weight: number, horizontal: number, vertical: number, depth = target.z) {
			target.set(
				mix(target.x, horizontal, weight),
				mix(target.y, vertical, weight),
				mix(target.z, depth, weight)
			);
		},
		solve(straight = 0) {
			direction.subVectors(target, start);
			// Preserve a little flex at full reach, avoiding a hard pop
			// at the apex of a blow. Keep the planted toes on the floor.
			const plant = !arm && target.y <= 10;
			const reach = Math.min(length * (plant ? 2.65 : 2.21), direction.length());
			direction.normalize();
			target.copy(start).addScaledVector(direction, reach);
			pole.addScaledVector(direction, -pole.dot(direction)).normalize();
			joint
				.copy(start)
				.addScaledVector(direction, reach * 0.5)
				.addScaledVector(
					pole,
					mix(Math.sqrt(Math.max(6, length * length - reach * reach * 0.25)), 3, straight)
				);
			segment(a, start, joint);
			segment(b, joint, target);
			end.position.copy(target);
			end.quaternion.copy(b.quaternion);
		}
	};
}

// Guard positions [reach, height above the hip, distance from the spine] in cm.
// The rear elbow stays behind the wrist, including Zahak's chambered claw.
const stances = {
	rostam: {
		hips: 79,
		stride: 59,
		lean: 0.27,
		twist: 0.51,
		near: [6, 30, 33],
		far: [66, 73, 15],
		tempo: 4.2
	},
	zahak: {
		hips: 88,
		stride: 54,
		lean: 0.3,
		twist: 0.74,
		near: [29, 34, 37],
		far: [82, 47, 16],
		tempo: 3.1
	},
	gordafarid: {
		hips: 86,
		stride: 51,
		lean: 0.2,
		twist: 0.81,
		near: [22, 60, 25],
		far: [66, 53, 17],
		tempo: 6.4
	},
	'ibn-sina': {
		hips: 93,
		stride: 44,
		lean: 0.12,
		twist: 0.69,
		near: [20, 27, 29],
		far: [63, 59, 12],
		tempo: 3.4
	},
	kaveh: {
		hips: 82,
		stride: 54,
		lean: 0.24,
		twist: 0.86,
		near: [3, 26, 37],
		far: [63, 54, 12],
		tempo: 4.1
	},
	anahita: {
		hips: 92,
		stride: 46,
		lean: 0.04,
		twist: 0.95,
		near: [22, 24, 24],
		far: [71, 48, 12],
		tempo: 3.8
	},
	'div-e-sepid': {
		hips: 75,
		stride: 61,
		lean: 0.39,
		twist: 0.65,
		near: [9, 17, 42],
		far: [74, 41, 21],
		tempo: 3.25
	},
	sudabeh: {
		hips: 95,
		stride: 40,
		lean: -0.04,
		twist: 0.7,
		near: [16, 42, 28],
		far: [55, 61, 11],
		tempo: 3.2
	}
} as const;

export function createFighter(id: FighterId) {
	const stance = stances[id];
	const root = new Group();
	const material = fighterMaterial();
	const body = new Group();
	root.add(body);
	const build = palettes[id].build;
	const parts: Mesh[] = [];
	function part(shape: Sculpt, name = 'detail') {
		const mesh = shape.mesh(material);
		bakeOcclusion(mesh.geometry);
		mesh.name = name;
		body.add(mesh);
		parts.push(mesh);
		return mesh;
	}
	const warrior = id === 'gordafarid',
		king = id === 'zahak',
		hero = id === 'rostam',
		scholar = id === 'ibn-sina',
		smith = id === 'kaveh',
		water = id === 'anahita',
		div = id === 'div-e-sepid',
		veilMage = id === 'sudabeh';
	const queen = water || veilMage;
	const caster = king || scholar || queen;
	const torso = part(art.torso(id), 'torso'),
		head = part(art.head(id), 'head'),
		sash = part(art.sash(id), 'sash');
	torso.scale.set(build, 1, build);
	head.scale.setScalar(div ? 1.02 : hero ? 0.94 : 0.89);
	const limbs = sides.map((s) => {
		const side = s === -1 ? 'rear' : 'lead';
		const hand = part(art.fist(id), side + ' fist'),
			upper = part(art.upperArm(id), side + ' arm'),
			lower = part(art.forearm(id), side + ' forearm');
		const boot = part(art.foot(id), side + ' boot'),
			thigh = part(art.thigh(id), side + ' thigh'),
			shin = part(art.shin(id), side + ' shin');
		for (const m of [upper, lower, thigh, shin, boot]) m.scale.set(build, 1, build);
		const palm = caster || div ? part(art.palm(id), side + ' palm') : null;
		// Fists have fingers down and the open-hand sculptures have
		// fingers up, so they need opposite handedness when mirrored.
		if (palm) palm.scale.set(s * build, build, build);
		hand.scale.set(-s * build, build, build);
		return {
			s,
			palm,
			hand,
			boot,
			shin,
			arm: limb(upper, lower, hand, div ? 39 : 35, true),
			leg: limb(thigh, shin, boot, 46, false, div ? 54 : 46)
		};
	});
	const veil = warrior ? part(details.braid()) : scholar ? part(details.turban()) : null;
	const cloak = king
		? part(details.cape('#b20e27', 115, 62))
		: scholar
			? part(details.cape('#027676', 52, 27))
			: null;
	const windCloth = cloak ? details.fabric(cloak, king ? 115 : 52) : null;
	const snakes = king ? sides.map((s) => details.serpent(part, s)) : [];
	const gear = equipment(id);
	const back = gear.back ? part(gear.back, 'mantle') : null;
	const weapon = gear.hand ? part(gear.hand, 'weapon') : null;
	const hair = gear.hair ? part(gear.hair, 'hair') : null;
	const anchor = new Vector3();
	const previousHip = torso.position.clone();
	const previousTorso = torso.quaternion.clone();
	const previousHead = head.quaternion.clone();
	let previousAction: Pose['action'] = 'idle';
	let transition = -Infinity,
		last = -Infinity,
		gait = 0,
		walkWeight = 0,
		brace = 0,
		crouch = 0,
		jumping = 0,
		walkSign = 1;

	function pose(state: Pose & { y?: number }, intro = 1) {
		const { action, progress: p, time: t, facing, moving, airborne, crouching } = state;
		const dt = t - last;
		const blend = dt > 0 ? 1 - Math.exp(-dt * 36) : dt === 0 ? 0 : 1;
		last = t;
		walkWeight = mix(walkWeight, action === 'walk' ? 1 : 0, blend);
		if (moving) walkSign = moving;
		brace = mix(brace, action === 'block' ? 1 : 0, blend);
		crouch = mix(crouch, crouching || action === 'crouch' ? 1 : 0, blend);
		jumping = mix(jumping, airborne ? 1 : 0, blend);

		// Anticipation, active frames and follow-through are separate curves.
		// Keep the striking limb extended through the entire contact window.
		const special = action === 'special',
			forward = action === 'forward',
			superMove = action === 'super';
		const jab = action === 'punch',
			rear = action === 'cross',
			hook = action === 'uppercut';
		const round = action === 'roundhouse',
			footStrike = action === 'kick';
		const grappling = action === 'throw' || (special && div);
		const preparation =
			jab || rear || hook || footStrike || round || action === 'throw'
				? basics[action]
				: special || forward || superMove
					? moves[id][action]
					: undefined;
		const move = preparation?.counter && state.perfect ? counterStrike : preparation;
		const duration = move ? move.startup + move.active + move.recovery : 1;
		const beat = move ? move.startup / duration : 0;
		const lastImpact = move
			? beat + Math.max(move.active, (move.interval ?? 0) * ((move.pulses ?? 1) - 1)) / duration
			: 0;
		const strike = beat ? envelope(p, beat * 0.46, beat, lastImpact, 0.92) : 0;
		// A super freezes on its first frame. Hold a recognizable coil
		// throughout the close-up before the attack actually releases.
		const wind = superMove
			? 1 - ease((p - beat * 0.49) / (beat * 0.43))
			: beat
				? envelope(p, 0, beat * 0.46, beat * 0.49, beat * 0.92)
				: 0;
		// Blend into a cancel from the actual last contact point rather
		// than snapping both hands and the kicking leg back to guard.
		if (action !== previousAction || dt < 0) {
			transition = dt > 0 && dt < 0.06 && !superMove && p < 0.15 && move ? t : -Infinity;
			previousHip.copy(torso.position);
			previousTorso.copy(torso.quaternion);
			previousHead.copy(head.quaternion);
			for (const { arm, leg } of limbs) {
				arm.previous.copy(arm.target);
				leg.previous.copy(leg.target);
			}
			previousAction = action;
		}
		const carry = 1 - ease((t - transition + 1 / 60) * 15);
		const recoil = beat ? envelope(p, 0.54, 0.72, 0.74, 1) : 0;
		const guardMove = !!preparation?.counter;
		const riposte = guardMove && state.perfect ? strike : 0;
		const guard = guardMove ? 1 - ease((p - 0.49) / 0.4) : brace;
		const sweep =
			(warrior && forward) || (footStrike && crouching) || (water && special) ? strike : 0;
		const flip = warrior && superMove ? strike : 0;
		const skybreak = ease((p - beat) / 0.23);
		const kick = (footStrike && !crouching) || (warrior && special) || round ? strike : 0;
		const legStrike = Math.max(kick, sweep, flip);
		// The roundhouse sweeps through the depth axis; the straight
		// kick drives the heel directly into the opponent.
		const wheel = round ? ease((p - beat + 0.12) / 0.26) : 0;
		const chamber =
			footStrike || round || (warrior && (special || forward || superMove)) || (water && special)
				? wind + 0.68 * recoil
				: 0;
		const punch = jab ? strike : 0;
		const cross = rear ? strike : 0;
		const upper = hook ? strike : 0;
		const cast = (forward && (scholar || water || veilMage)) || (king && special) ? strike : 0;
		const snare = king && forward ? strike : 0;
		const rush = hero && forward ? strike : 0;
		const forge = smith && forward ? strike : 0;
		const arcUp = ease((p - beat + 0.055) / 0.27);
		const breath = div && forward ? strike : 0;
		const smash = (hero || smith || div) && superMove ? strike : 0;
		const lift = caster && superMove ? strike : 0;
		const grab = grappling ? envelope(p, 0.04, 0.27, 0.43, 0.62) : 0;
		const toss = grappling ? envelope(p, 0.44, 0.64, 0.69, 0.98) : 0;
		const dash = action === 'dash' ? envelope(p, 0, 0.25, 0.64, 1) : 0;
		const sprint = dash * walkSign;
		const win = action === 'victory' ? ease(p * 1.82) : 0;
		const entry = 1 - ease((intro - 0.61) / 0.39);
		const salute = envelope(intro, 0.04, 0.4, 0.59, 0.93);
		const thrown = action === 'thrown' ? ease((p - 0.3) / 0.62) : 0;
		const recovering = action === 'rise';
		const rise = recovering ? 1 - ease(p / 0.9) : 0;
		const planted = recovering ? ease(p / 0.34) : 0;
		const tuck = recovering ? Math.sin(Math.PI * p) : 0;
		const tumble = action === 'hit' && state.knocked ? ease((p - 0.21) / 0.76) : 0;
		const fall =
			action === 'ko' ? ease(p * 1.62) : action === 'downed' ? 1 : Math.max(thrown, rise, tumble);
		const hurt = action === 'hit' ? 1 - ease(p) : action === 'thrown' ? 1 - thrown : 0;
		const low = Math.max(crouch, sweep, smash, snare, tuck * 0.86);
		// During each planted half-stride the foot travels backwards at
		// character speed. The opposite foot lifts to catch up.
		const halfStride = 21;
		if (walkWeight > 0 && dt > 0 && dt < 0.25) {
			const speed = speeds[id] * 60 * 100 * (walkSign < 0 ? 0.78 : 1);
			gait = (gait + (dt * walkSign * speed) / halfStride + 4) % 4;
		}
		const step = walkWeight * (1 - Math.abs(((gait + 1) % 4) - 2));
		const breathCycle = Math.sin(t * stance.tempo);
		const bob = 1 - Math.max(strike, fall, win);
		const bounce = (breathCycle * (warrior ? 2.7 : 1.8) + 4 * Math.abs(step)) * bob;
		const leap = jumping * (1 - Math.max(kick, flip, fall));
		const dive = jumping * Math.min(70, (state.y ?? 0.6) * 71);
		const lead = Math.max(punch, cast, upper, forge, riposte);
		const hipX =
			(3.6 * Math.sin(t * stance.tempo * 0.51) - 4 * step) * bob +
			10 * lead +
			14 * cross +
			18 * rush -
			8 * wind -
			7 * hurt +
			7 * grab +
			14 * toss +
			(18 + 14 * Number(warrior && special) + 9 * Number(round)) * kick +
			19 * flip +
			13 * sweep +
			4 * win +
			14 * sprint;
		const hipY =
			stance.hips +
			bounce -
			Math.min(stance.hips - 51, 38) * low -
			11 * rush -
			(hook || (smith && forward) || grappling ? 20 : 6) * wind -
			5 * guard -
			10 * hurt +
			5 * win +
			4 * leap -
			6 * fall -
			12 * dash +
			8 * upper +
			(97 - stance.hips) * kick +
			5 * toss +
			7 * entry;
		const lean = mix(
			stance.lean +
				0.09 * lead +
				0.21 * cross +
				0.64 * rush +
				(div ? 0.48 : 0.72) * smash +
				0.17 * low -
				0.62 * kick -
				(0.56 + skybreak * 0.53) * flip -
				0.72 * hurt -
				0.2 * wind -
				0.25 * win -
				0.27 * lift +
				0.16 * grab +
				0.23 * toss +
				0.38 * sprint +
				0.38 * breath +
				0.42 * snare -
				0.14 * entry +
				0.045 * breathCycle * bob,
			0.02 + 0.52 * tuck,
			fall
		);
		const twist = mix(
			stance.twist +
				(1.68 - stance.twist) * lead +
				(0.04 - stance.twist) * cross +
				0.88 * rush +
				0.14 * step +
				0.097 * Math.sin(t * 2.3) * bob -
				0.4 * wind -
				0.26 * win -
				(round ? 0.77 - 1.36 * wheel : 0.36) * kick -
				0.37 * lift +
				0.19 * upper +
				0.66 * toss -
				0.4 * entry,
			1.49,
			fall
		);
		root.scale.set(facing * 0.01, 0.01, 0.01);
		body.rotation.z = 1.55 * fall;
		body.position.set(
			(hipY - 14) * fall,
			(king ? 26 : scholar ? 23 : warrior ? 21 : div ? 32 : 24) * fall +
				(airborne || recovering ? 10 : 29) * Math.sin(fall * Math.PI),
			0
		);
		torso.position.set(hipX, hipY, 0);
		torso.rotation.set(-0.14 * (upper + cross) + 0.08 * step, twist, -lean, 'ZXY');
		if (carry) {
			torso.position.lerp(previousHip, carry);
			torso.quaternion.slerp(previousTorso, carry);
		}
		head.position
			.set(0, queen ? 76 : div ? 83 : 80, div ? 8 : 3)
			.applyQuaternion(torso.quaternion)
			.add(torso.position);
		head.rotation.set(
			-0.05 +
				guard * 0.24 -
				0.42 * win -
				0.57 * hurt -
				0.34 * lift +
				0.28 * entry -
				0.41 * salute +
				0.13 * wind,
			1.1 -
				(king ? 0.57 : 0.1) * fall +
				0.05 * Math.sin(t * 2) +
				0.22 * lead -
				0.38 * win -
				0.54 * entry +
				0.42 * salute,
			-0.3 * lean + 0.1 * fall,
			'ZXY'
		);
		if (carry) head.quaternion.slerp(previousHead, carry);
		if (back) {
			back.position.copy(torso.position);
			// The standard lays over the shoulder as Kaveh lands.
			if (smith) {
				back.position.x += 12 * fall;
				back.rotateX(-0.012 * fall);
			}
			back.quaternion.copy(torso.quaternion);
			back.scale.copy(torso.scale);
			if (queen) {
				// Compress the silk tails under the shoulders on landing.
				back.scale.z *= 1 - 0.68 * fall;
				back.scale.y *= 1 - 0.11 * low;
			}
		}
		if (hair) {
			hair.position.copy(head.position);
			hair.quaternion.copy(head.quaternion);
			hair.scale.copy(head.scale);
			if (queen) {
				hair.scale.z *= 1 - 0.3 * fall;
				hair.rotateX((0.05 * breathCycle + 0.24 * dash + 0.15 * strike) * (1 - fall));
			}
		}
		sash.position
			.set(0, 4, 15 * build)
			.applyQuaternion(torso.quaternion)
			.add(torso.position);
		sash.rotation.set(
			0.05 + 0.36 * Math.abs(step) + 0.12 * lead + 0.12 * Math.sin(t * 3),
			0.73 - 0.48 * kick,
			-0.12 - 0.45 * kick,
			'YXZ'
		);
		if (veil) {
			veil.position
				.set(0, warrior ? 9 : 13, -13)
				.applyQuaternion(head.quaternion)
				.add(head.position);
			veil.rotation.z =
				0.13 * Math.sin(t * 4) -
				0.14 -
				0.33 * lead -
				0.39 * step -
				0.3 * low -
				0.54 * rush +
				0.33 * hurt +
				(warrior ? 3.63 : 3.83) * fall;
		}
		if (cloak) {
			cloak.position
				.set(0, king ? 51 : 6, -10)
				.applyQuaternion(torso.quaternion)
				.add(torso.position);
			if (king) {
				cloak.position.x += 10 * fall;
				cloak.scale.x = 1 - 0.55 * fall;
			}
			// Fold the train against the spine while pushing away from the floor.
			cloak.scale.y = 1 - 0.38 * tuck;
			cloak.scale.z = 1 - 0.42 * tuck;
			cloak.rotation.set(
				0,
				king ? 0.54 + 0.32 * fall : 1.15,
				mix(
					-0.27 - 0.12 * Math.sin(t * 3) - 0.57 * low - 0.39 * lead - 0.33 * step - 0.7 * rush,
					king ? 0.56 : 0.68,
					fall
				),
				'ZXY'
			);
		}

		windCloth?.(t, (1 - fall) * (0.6 + dash + 0.5 * lead + 0.6 * lift));
		for (const { s, palm, hand, boot, shin, arm, leg } of limbs) {
			const near = s === -1;
			const ankleSwing = walkWeight * Math.max(0, s * walkSign * Math.cos(gait * Math.PI * 0.5));
			const stepHeight = ankleSwing * ankleSwing * 15;
			const heel = near ? legStrike : 0;
			leg.start.set(torso.position.x + s * 10, torso.position.y, -s * 10 * build);
			leg.target.set(
				s * stance.stride + s * step * halfStride + (near ? -12 : 8) * rush + 12 * s * dash,
				9.9 + stepHeight + (near ? 28 : 39) * leap,
				-s * (16 + 12 * low)
			);
			leg.aim(entry, s * 32, 9.9);
			leg.aim(win, near ? -25 : 27, 9.9);
			if (near) {
				leg.aim(chamber, 25, round ? 84 : 62, round ? 68 : 27);
				leg.aim(
					kick,
					107 + 18 * Number(special) + 7 * Number(round),
					round ? 148 : 115 - (special ? 5 : 0.68 * dive),
					round ? 53 - 84 * wheel : 13
				);
				leg.aim(sweep, forward ? 117 : 101, 15, 18);
				// First contact is near the ribs after adding the jump
				// height. The heel rises past the jaw on follow-through.
				leg.aim(flip, 113 - 47 * skybreak, 65 + 102 * skybreak, 10);
			} else {
				leg.aim(legStrike, hipX - 14 - 28 * jumping, 9.9 + 45 * jumping, -12);
				leg.aim(upper, 42, 9.9, -17);
				leg.aim(toss, 66, 9.9, -12);
			}
			leg.aim(fall, near ? -10 : 5, near ? 2 : 34);
			if (recovering) {
				// Bring the boots under the hips in world space before standing.
				// Undo the tilt to solve the knees in the local frame.
				const x = mix(s * stance.stride, hipY - (near ? 16 : 48), fall) - body.position.x;
				const y = 9.9 - body.position.y;
				const c = Math.cos(body.rotation.z),
					u = Math.sin(body.rotation.z);
				leg.aim(planted, c * x + u * y, c * y - u * x);
			}
			if (carry) leg.target.lerp(leg.previous, carry);
			leg.pole.set(near ? 0.21 + fall : 1, 0.3 + heel, -s * (near ? 1.45 - fall : 0.33));
			leg.solve();
			// Compress the White Div's long ankle fur against a planted heel.
			if (div && !near) shin.scale.y *= 1 - 0.13 * sweep;
			boot.rotation.set(
				0.04 - leap * 0.34,
				near
					? -0.48 + 2.02 * heel + 0.98 * chamber + 0.95 * fall
					: 1.42 - (round ? 1.86 : 0.94) * legStrike,
				(near
					? (round ? -0.05 : -1.25) * kick -
						(1.29 - skybreak) * flip -
						0.05 * sweep -
						0.48 * chamber
					: 0) -
					0.14 * ankleSwing -
					planted * body.rotation.z,
				'ZXY'
			);
			if (king) {
				anchor
					.set(s * 19, 52, 1)
					.applyQuaternion(torso.quaternion)
					.add(torso.position);
				// The second head bites on the second damage pulse.
				const bite = near ? lift : lift * ease((p - beat + 0.03) / 0.17);
				snakes[near ? 0 : 1](anchor, t, cast, snare, bite, fall, salute + win, wind);
			}
			arm.start
				.set(s * 26 * build, 49, 0)
				.applyQuaternion(torso.quaternion)
				.add(torso.position);
			const [reach, height, depth] = near ? stance.near : stance.far;
			const outward = -s * depth * build;
			arm.target.set(
				hipX + reach + 3.5 * Math.sin(t * 4 + s) + s * step * 8,
				hipY + height + 2 * s * Math.sin(t * 3) + breathCycle * 1.8,
				outward
			);

			// Each entrance starts settled, then raises the fighter's signature
			// implement or hands before easing into their ready stance.
			arm.aim(entry, near ? -16 : 35, hipY + (near ? 4 : 12), -s * 32 * build);
			if (king) arm.aim(salute, near ? 28 : 71, hipY + (near ? 43 : 72));
			if (hero) arm.aim(salute, near ? 13 : 32, hipY + (near ? 51 : 47), near ? 23 : 9);
			if (scholar) arm.aim(salute, near ? 29 : 38, hipY + (near ? 33 : 64), -s * 16);
			if (warrior) arm.aim(salute, near ? 19 : 40, hipY + (near ? 59 : 73), -s * 13);
			if (smith) arm.aim(salute, near ? -19 : 57, hipY + (near ? 60 : 44));
			if (water) arm.aim(salute, near ? -19 : 48, hipY + (near ? 90 : 54));
			if (div) arm.aim(salute, near ? -38 : 57, hipY + (near ? 13 : 22), -s * 54);
			if (veilMage) arm.aim(salute, near ? 31 : 52, hipY + (near ? 51 : 39));
			arm.aim(dash, near ? 8 : 63, hipY + (near ? 29 : 53));
			arm.aim(guard, hipX + (near ? 31 : 46), hipY + (near ? 74 : 67), -s * 19);
			if (guardMove) {
				arm.aim(guard, near ? (hero ? 39 : 33) : hero ? 57 : 68, hipY + (near ? 39 : 66));
			}
			arm.aim(wind, near ? -14 : 60, hipY + (near ? 24 : 54));
			if (near) {
				arm.aim(punch, div ? 81 : 88, 137 - dive, 9);
				arm.aim(cross, hipX + 15, hipY + 41, 33);
				arm.aim(hook ? wind : 0, 32, hipY + 18, 19);
				const arc = ease((p - beat + 0.02) / 0.15);
				arm.aim(upper, 91 - 24 * arc, 154 + 43 * arc, 9);
				arm.aim(legStrike, king ? -7 : -37, hipY + (king ? 26 : 10), 36);
				arm.aim(riposte, 96, hipY + 59, 13);
			} else {
				arm.aim(punch, hipX + 27, hipY + 32);
				arm.aim(cross, div ? 98 : 104, 137 - dive, -8);
				arm.aim(upper, hipX + 29, hipY + 46);
				arm.aim(legStrike, hipX + 41, hipY + (sweep ? 26 : 63));
				arm.aim(riposte, 65, hipY + 17);
			}
			arm.aim(grab, near ? 76 : 96, hipY + (near ? 57 : 45), -s * 15);
			arm.aim(toss, near ? 91 : 73, hipY + (near ? 72 : 84), -s * 13);
			arm.aim(cast, near ? 101 : 34, hipY + (near ? 51 : 27), -s * 14);
			arm.aim(rush, near ? 54 : 5, hipY + (near ? 33 : 29));
			arm.aim(snare, near ? 85 : 65, near ? 15 : 51);
			arm.aim(forge, near ? 86 - 19 * arcUp : 32, hipY + (near ? 22 + 63 * arcUp : 15), -s * 20);
			arm.aim(breath, near ? 5 : 66, hipY + (near ? 13 : 30));

			if (superMove) {
				if (caster) {
					arm.aim(wind, near ? 39 : 65, hipY + 42, -s * 17);
					if (king) arm.aim(lift, near ? 20 : 70, hipY + (near ? 46 : 76), -s * 41);
					if (scholar) arm.aim(lift, near ? 68 : 81, hipY + (near ? 54 : 73), -s * 19);
					if (veilMage) {
						const close = ease((p - 0.34) / 0.21);
						arm.aim(
							lift,
							mix(near ? -36 : 82, 49, close),
							hipY + 48 + 16 * close,
							-s * mix(34, 7, close)
						);
					}
					if (water) {
						const ripple = Math.sin((p - 0.32) * Math.PI * 10 + s);
						arm.aim(lift, near ? 15 : 61, hipY + 92 + 12 * ripple, -s * 25);
					}
				} else if (!warrior) {
					arm.aim(wind, near ? 2 : 33, hipY + 107, -s * 17);
					arm.aim(
						smash,
						near ? 61 : 74,
						smith ? (near ? 23 : 47) : div ? (near ? 22 : 34) : 19,
						-s * 13
					);
				}
			}
			arm.aim(hurt, s * 35, hipY + (near ? 14 : 38));
			arm.aim(
				win,
				near ? (smith ? 29 : -11) : king ? 25 : 44,
				hipY + (near ? (smith ? 99 : 18) : 101)
			);
			arm.aim(fall, near ? -6 : 0, hipY + (near ? 6 : queen ? 70 : 98), -s * 31);
			arm.aim(tuck, near ? -4 : 45, hipY + (near ? 18 : 51), -s * 29);
			if (carry) arm.target.lerp(arm.previous, carry);
			arm.pole.set(-0.87 + 1.1 * fall + 0.4 * upper, -1.36 + 0.6 * fall, -s * (0.72 + fall));
			if (smith && near) {
				// Cock the elbow above the grip on the backswing and
				// roll the shoulder under it as the hammer comes up.
				arm.pole.y += 2.7 * forge * (1 - arcUp);
			}
			if (queen) arm.pole.x += 0.72 * fall;
			if (div) arm.pole.y += smash * 1.89;
			arm.solve(near ? Math.max(punch, cast, riposte, upper * 0.36) : cross);
			const force = near ? Math.max(punch, upper, riposte) : cross;
			const roll = near ? 0.47 + force * 0.9 : Math.PI - 0.47 - force * 0.9;
			hand.rotateY(roll - Math.PI);
			if (palm) {
				const open =
					!force && !hurt && fall < 0.08 && !win && action !== 'block' && !(div && superMove);
				hand.visible = !open;
				palm.visible = open;
				// Match the palm to the solved forearm. +Y follows the wrist,
				// +Z curls towards the palm.
				palm.position.copy(hand.position);
				palm.quaternion.copy(hand.quaternion);
				palm.rotateY(Math.PI + (near ? 1 : -1) * (king ? 0.41 : -0.55));
				palm.rotateX(Math.PI);
				palm.rotateZ(s * (king ? 0.18 : 0.33));
			}
			if (weapon && near) {
				// Anchor inside the fingers, not at the wrist joint.
				weapon.position.set(0, -7, 3).applyQuaternion(hand.quaternion).add(hand.position);
				weapon.rotation.z =
					0.38 +
					0.08 * breathCycle * bob -
					0.78 * guard +
					(0.72 * wind - (1.61 - arcUp * 1.28) * forge) -
					1.964 * smash -
					0.44 * salute +
					0.16 * punch -
					1.12 * riposte +
					0.08 * upper -
					0.35 * win -
					1.58 * fall;
			}
		}
	}
	pose({
		action: 'idle',
		time: 0,
		progress: 0,
		facing: 1,
		moving: 0,
		airborne: false,
		crouching: false
	});
	last = -Infinity;
	return {
		root,
		pose,
		dispose() {
			for (const part of parts) part.geometry.dispose();
			material.dispose();
		}
	};
}
