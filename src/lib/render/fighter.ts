import { Group, Mesh, MeshPhongMaterial, Vector3 } from 'three';
import type { FighterId, Pose } from '../game/types';
import * as details from './regalia';
import * as art from './costume';
import { Sculpt, sides } from './sculpt';

const down = new Vector3(0, -1, 0);
const clamp = (n: number) => Math.min(1, Math.max(0, n));
const ease = (n: number) => {
	const x = clamp(n);
	return x * x * (3 - 2 * x);
};
const mix = (a: number, b: number, x: number) => a + (b - a) * x;
function segment(mesh: Mesh, from: Vector3, to: Vector3, rest: number, d: Vector3) {
	d.subVectors(to, from);
	mesh.position.copy(from);
	mesh.scale.y = d.length() / rest;
	mesh.quaternion.setFromUnitVectors(down, d.normalize());
}

// Analytic two-segment IK. The elbow/knee lies in the plane of the pole
// vector. A little extension at full reach lends emphasis to the key pose.
function limb(a: Mesh, b: Mesh, end: Mesh, length: number) {
	const joint = new Vector3(),
		direction = new Vector3(),
		offset = new Vector3();
	const start = new Vector3(),
		target = new Vector3(),
		pole = new Vector3();
	return {
		start,
		target,
		pole,
		solve() {
			direction.subVectors(target, start);
			// Planted feet keep their ground contact during the widest stride.
			const plant = target.y <= 10;
			const reach = Math.min(length * (plant ? 2.42 : 2.16), direction.length());
			direction.normalize();
			target.copy(start).addScaledVector(direction, reach);
			pole.addScaledVector(direction, -pole.dot(direction)).normalize();
			joint
				.copy(start)
				.addScaledVector(direction, reach * 0.5)
				.addScaledVector(pole, Math.sqrt(Math.max(0, length * length - reach * reach * 0.25)));
			segment(a, start, joint, length, offset);
			segment(b, joint, target, length, offset);
			end.position.copy(target);
			end.quaternion.copy(b.quaternion);
		}
	};
}

// Physical proportions and resting guards vary while the IK skeleton and
// timing stay common. Hands are [forward offset, height above hips] in cm.
const stances = {
	rostam: { hips: 82, stride: 53, lean: 0.24, twist: 0.58, near: [27, 35], far: [61, 55] },
	zahak: { hips: 92, stride: 39, lean: 0.19, twist: 0.9, near: [21, 31], far: [55, 39] },
	gordafarid: { hips: 87, stride: 45, lean: 0.14, twist: 0.66, near: [22, 47], far: [56, 57] },
	'ibn-sina': { hips: 92, stride: 39, lean: 0.08, twist: 0.65, near: [21, 28], far: [63, 49] }
} as const;

export function createFighter(id: FighterId) {
	const stance = stances[id];
	const root = new Group();
	const material = new MeshPhongMaterial({ vertexColors: true, specular: 0x222027, shininess: 22 });
	// A soft edge light and two-tone underside keep silhouettes legible even
	// against a sunlit arena. Cost is independent of the number of accessories.
	material.onBeforeCompile = (shader) => {
		shader.fragmentShader = shader.fragmentShader.replace(
			'#include <opaque_fragment>',
			`
      float facing = clamp(dot(normal, normalize(vViewPosition)),0.,1.);
      float edge = pow(1.-facing,3.);
      float key = smoothstep(-.26,.42,normal.y+.26*normal.x);
      outgoingLight *= mix(vec3(.51,.53,.74), vec3(1.23,1.15,1.1),key);
      outgoingLight += edge*mix(vec3(.043,.039,.074),vec3(.75,.40,.18),key);
      #include <opaque_fragment>
   `
		);
	};
	const body = new Group();
	root.add(body);
	const build = art.palettes[id].build;
	const parts: Mesh[] = [];
	function part(shape: Sculpt) {
		const mesh = shape.mesh(material);
		body.add(mesh);
		parts.push(mesh);
		return mesh;
	}
	const torso = part(art.torso(id)),
		head = part(art.head(id)),
		sash = part(art.sash(id));
	torso.scale.set(build, 1, build);
	const limbs = sides.map((s) => {
		const hand = part(art.fist(id)),
			upper = part(art.upperArm(id)),
			lower = part(art.forearm(id));
		const boot = part(art.foot()),
			thigh = part(art.thigh(id)),
			shin = part(art.shin());
		for (const m of [upper, lower, thigh, shin, boot]) m.scale.set(build, 1, build);
		const palm = id === 'ibn-sina' || id === 'zahak' ? part(art.palm(id)) : null;
		if (palm) palm.scale.setScalar(build);
		hand.scale.setScalar(build);
		return {
			s,
			palm,
			hand,
			boot,
			arm: limb(upper, lower, hand, 35),
			leg: limb(thigh, shin, boot, 46)
		};
	});
	const warrior = id === 'gordafarid',
		king = id === 'zahak',
		hero = id === 'rostam',
		scholar = id === 'ibn-sina';
	const veil = warrior ? part(details.braid()) : scholar ? part(details.turban()) : null;
	const cloak = king
		? part(details.cape('#a40828', 116, 43))
		: scholar
			? part(details.cape('#027676', 52, 27))
			: null;
	const snakes = king ? sides.map((s) => details.serpent(part, s)) : [];
	const anchor = new Vector3();
	// Filter only the support pose. Never smooth a strike past its active frame.
	let last = -Infinity,
		walkWeight = 0,
		brace = 0,
		crouch = 0,
		jumping = 0,
		walkSign = 1;

	function pose({ action, progress: p, time: t, facing, moving, airborne, crouching }: Pose) {
		const dt = t - last;
		const blend = dt > 0 ? 1 - Math.exp(-dt * 36) : dt === 0 ? 0 : 1;
		last = t;
		walkWeight = mix(walkWeight, action === 'walk' ? 1 : 0, blend);
		if (moving) walkSign = moving;
		brace = mix(brace, action === 'block' ? 1 : 0, blend);
		crouch = mix(crouch, crouching || action === 'crouch' ? 1 : 0, blend);
		jumping = mix(jumping, airborne ? 1 : 0, blend);
		// Contact starts around frame 6/17 for punches and 10/27 for kicks.
		const strike = ease((p - 0.105) / 0.245) * (1 - ease((p - 0.5) / 0.4));
		const wind =
			action === 'punch' ||
			action === 'kick' ||
			action === 'super' ||
			action === 'special' ||
			action === 'forward'
				? ease(p / 0.124) * (1 - ease((p - 0.124) / 0.147))
				: 0;
		const special = action === 'special',
			forward = action === 'forward',
			superMove = action === 'super';
		const sweep = ((warrior || king) && forward) || (crouching && action === 'kick') ? strike : 0;
		const flip = warrior && superMove ? strike : 0;
		const kick = (action === 'kick' && !crouching) || (warrior && special) ? strike : 0;
		const punch = action === 'punch' ? strike : 0;
		const cast = (scholar && forward) || (king && special) ? strike : 0;
		const rush = hero && forward ? strike : 0;
		const smash = hero && superMove ? strike : 0;
		const lift = (scholar || king) && superMove ? strike : 0;
		const guard = (hero || scholar) && special ? 1 - ease((p - 0.55) / 0.36) : brace;
		const win = action === 'victory' ? ease(p * 2.5) : 0;
		const fall = action === 'ko' ? ease(p * 1.7) : 0;
		const hurt = action === 'hit' ? 1 - ease(p) : 0;
		const low = Math.max(crouch, sweep, smash);
		const cycle = t * 11;
		const step = walkWeight * Math.sin(cycle);
		const bounce = Math.sin(t * (hero ? 4.6 : 5.8)) * 1.65 + 4 * Math.abs(step);
		const leap = jumping * (1 - Math.max(kick, flip));
		const lead = Math.max(punch, cast);
		const hipX =
			5 * lead +
			17 * rush -
			5 * wind -
			7 * hurt +
			(16 + 16 * Number(warrior && special)) * kick +
			19 * flip +
			12 * sweep +
			5 * win;
		const hipY =
			stance.hips +
			bounce -
			39 * low -
			8 * rush -
			5 * wind -
			5 * guard -
			8 * hurt +
			6 * win +
			4 * leap -
			6 * fall;
		const lean = mix(
			stance.lean +
				0.12 * lead +
				0.72 * rush +
				0.75 * smash +
				0.18 * low -
				0.62 * kick -
				0.82 * flip -
				0.6 * hurt -
				0.22 * wind -
				0.31 * win -
				0.26 * lift,
			0.02,
			fall
		);
		const twist = mix(
			stance.twist +
				(1.56 - stance.twist) * punch +
				0.91 * rush +
				0.27 * cast +
				0.17 * step -
				0.45 * wind -
				0.24 * win -
				0.53 * kick -
				0.47 * lift,
			1.49,
			fall
		);
		root.scale.set(facing * 0.01, 0.01, 0.01);
		body.rotation.z = 1.55 * fall;
		body.position.set(
			(hipY - 14) * fall,
			(king ? 26 : 22) * fall + 29 * Math.sin(fall * Math.PI),
			0
		);
		torso.position.set(hipX, hipY, 0);
		torso.rotation.set(0, twist, -lean, 'ZXY');
		head.position.set(0, 80, 3).applyQuaternion(torso.quaternion).add(torso.position);
		head.rotation.set(
			0.05 + guard * 0.27 - 0.48 * win - 0.66 * hurt - 0.38 * lift,
			0.84 + 0.045 * Math.sin(t * 2) + 0.24 * lead - 0.46 * win,
			-0.28 * lean + 0.1 * fall,
			'ZXY'
		);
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
			cloak.rotation.set(
				0,
				1.15,
				-0.19 -
					0.12 * Math.sin(t * 3) -
					0.57 * low -
					0.39 * lead -
					0.33 * step -
					0.7 * rush +
					0.55 * fall,
				'ZXY'
			);
		}
		for (const { s, palm, hand, boot, arm, leg } of limbs) {
			const near = s === -1;
			const reach = near ? lead : 0;
			const high = Math.max(near ? 0 : win, lift);
			const knee = near ? kick + flip + sweep : 0;
			const ankleSwing = walkWeight * Math.max(0, s * walkSign * Math.cos(cycle));
			leg.start.set(hipX + s * 10, hipY, -s * 10 * build);
			let x = s * stance.stride + s * step * 21 + (near ? -14 : 6) * rush;
			let y = 9.9 + ankleSwing * 16 + (near ? 22 : 33) * leap;
			x = mix(x, near ? -16 : 19, win);
			if (near) {
				x += 11 * leap;
				x = mix(x, 107 + 18 * Number(special), kick);
				x = mix(x, hero ? 87 : forward ? 115 : 94, sweep);
				x = mix(x, 82, flip);
				y = mix(y, 114 - 3 * Number(special), kick);
				y = mix(y, 15, sweep);
				y = mix(y, 174, flip);
				if (action === 'kick' || (warrior && (special || forward || superMove))) {
					x += 59 * wind;
					y += 37 * wind;
				}
			} else {
				x = mix(x, 7, Math.max(kick, flip, sweep));
				x -= 14 * leap;
			}
			leg.target.set(
				mix(x, near ? -10 : 5, fall),
				mix(y, near ? 2 : 34, fall),
				-s * (16 + 12 * low)
			);
			leg.pole.set(near ? -0.04 + fall : 1, 0.3 + knee, -s * (near ? 1.6 - fall : 0.33));
			leg.solve();
			boot.rotation.set(
				0.04 - leap * 0.34,
				near ? 0.38 + 1.17 * knee + 0.77 * fall : 1.45,
				(near ? -1.18 * kick - 0.6 * flip - 0.07 * sweep : 0) - 0.15 * ankleSwing,
				'ZXY'
			);
			if (king) {
				anchor
					.set(s * 19, 52, 1)
					.applyQuaternion(torso.quaternion)
					.add(torso.position);
				snakes[near ? 0 : 1](anchor, t, cast, forward ? sweep : 0, lift, fall);
			}
			arm.start
				.set(s * 26 * build, 49, 0)
				.applyQuaternion(torso.quaternion)
				.add(torso.position);
			const guardPosition = near ? stance.near : stance.far;
			let hx = hipX + guardPosition[0] + 3 * Math.sin(t * 4 + s);
			let hy = hipY + guardPosition[1] + bounce + 2 * s * Math.sin(t * 3);
			let hz = -s * (near ? 30 : 15) * build;
			hx = mix(hx, hipX + (near ? 34 : 43), guard);
			hy = mix(hy, hipY + (near ? 77 : 68), guard);
			if (special && (scholar || hero)) {
				if (near) {
					hx = mix(hx, hero ? 13 : 23, guard);
					hy = mix(hy, hipY + 24, guard);
				} else {
					hx = mix(hx, hero ? 55 : 75, guard);
					hy = mix(hy, hipY + (hero ? 80 : 40), guard);
				}
			}
			if (near) {
				hx = mix(hx, punch ? 88 : 115, reach);
				hy = mix(hy, 139 - 38 * low, reach);
				hz = mix(hz, 9, reach);
				hx = mix(hx, -34, wind);
				hx = mix(hx, -45, kick + flip + sweep);
				hy = mix(hy, hipY + 1, kick + flip + sweep);
			} else {
				hx = mix(hx, 20 + hipX, lead);
				hy = mix(hy, hipY + 28, lead);
			}
			hx = mix(hx, -14 + s * 25, rush);
			hy = mix(hy, hipY + 13, rush);
			hx = mix(hx, s * 45, hurt);
			hx = mix(hx, near ? -6 : 0, fall);
			hy = mix(hy, hipY + 16, hurt);
			hy = mix(hy, hipY + (near ? 6 : 100), fall);
			hx = mix(hx, 42 + s * 15, smash);
			hy = mix(hy, 17, smash);
			hx = mix(hx, s * 48, high);
			hy = mix(hy, hipY + 105, high);
			if (near && win) {
				hx = mix(hx, -14, win);
				hy = mix(hy, hipY + 12, win);
			}
			// Hold wrists clear of the face while balancing on a single leg.
			if (!near) hy += kick * 4;
			arm.target.set(hx, hy, hz);
			arm.pole.set(-0.8 + 1.1 * fall, -1.2 + fall, -s * (0.75 + fall));
			arm.solve();
			hand.rotateY(0.8 * s);
			if (palm) {
				const open = (!near || !punch) && !hurt && !fall && !win && action !== 'block';
				hand.visible = !open;
				palm.visible = open;
				palm.position.copy(hand.position);
				palm.rotation.set(
					0.25 * s,
					0.47,
					king ? (near ? -1.02 : -0.83) : near ? -1.1 + 0.78 * guard : -0.26,
					'ZXY'
				);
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
