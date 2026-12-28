import type { Vector3 } from 'three';
import type { FighterState } from '../game/types';
import { unit, ease } from './direction';
import { type Trails, light, mist, water, rand } from './trails';

const tau = Math.PI * 2;
const gold = '#ffbd56';
const pearl = '#fff1c6';
const bell = (t: number) => Math.sin(Math.PI * unit(t));

// The globe fits inside the palms, including while the pose is opening.
// A node on each orbital ring shares its plane and revolution.
export function orrery(fx: Trails, lead: Vector3, rear: Vector3, fade: number, t: number) {
	const x = (lead.x + rear.x) * 0.5 + 0.05;
	const y = (lead.y + rear.y) * 0.5;
	const z = (lead.z + rear.z) * 0.5;
	const r = Math.min(0.31, lead.distanceTo(rear) * 0.42) * ease(fade);
	for (let i = 0; i < 4; i++) {
		const a = i * 0.98 + 0.78 * t;
		const tilt = (i % 2 ? 0.85 : 1.11) + 0.16 * Math.cos(i + 3 * t);
		const az = 0.53;
		const project = (s: number, p: Vector3) => {
			const q = Math.cos(s) * r;
			const h = Math.sin(s) * r;
			const dx = q * Math.cos(a) - h * Math.sin(a) * Math.cos(tilt);
			const dz = h * Math.sin(tilt);
			p.set(
				x + dx * Math.cos(az) + dz * Math.sin(az),
				y + q * Math.sin(a) + h * Math.cos(a) * Math.cos(tilt),
				z + dz * Math.cos(az) - dx * Math.sin(az)
			);
		};
		const node = i * 2.4 + t * (i % 2 ? 3.1 : -2.74);
		fx.curve(i === 2 ? pearl : gold, fade, light, 42, (u, p) => {
			project(tau * u + node, p);
			if (u === 0) {
				const s = 0.021 * fade;
				fx.shards.add(pearl, fx.world(p.x), p.y, p.z, s, s * 1.42, s, node);
			}
			return i === 2 ? 0.008 : 0.005;
		});
	}
	fx.glow(gold, 1.67 * fade, x, y, z, r * 0.72);
	fx.glow(pearl, 2.11 * fade, x, y, z, r * 0.24);
	fx.arc(pearl, fade, 0.011, x - r, y, z + r * 0.29, x + r, y, z - r * 0.29);
	fx.arc(pearl, fade, 0.011, x, y - r, z, x, y + r, z);
	fx.spray(gold, 0.08 + 0.33 * t, 28, x, y, z, 0.76, 0.73, 0, 1.29, fade);
}

// At the top of its arc the wave passes over the raised wrist. Keeping
// the return behind the body leaves the eyes and chin open to the camera.
export function tideCrown(
	fx: Trails,
	head: Vector3,
	wrist: Vector3,
	tint: string,
	fade: number,
	t: number
) {
	const crown = Math.max(head.y + 0.33, wrist.y + 0.07);
	const cx = head.x - 0.06;
	const cy = crown - 0.61;
	const reach = 0.62 + 0.38 * ease(t * 1.53);
	for (let i = 0; i < 7; i++) {
		const beam = i === 0 || i === 4;
		const d = i === 0 ? 0 : (i - 3) * 0.033;
		fx.curve(
			beam ? '#b7faff' : tint,
			(beam ? 0.58 : 0.59) * fade,
			beam ? light : water,
			49,
			(u, p) => {
				const a = -1.19 + 4.13 * u * reach;
				const curl = Math.sin(13 * u + 1.6 * i - 5 * t);
				const r = 0.66 + 0.024 * curl + d;
				p.set(
					cx - r * Math.cos(a),
					cy + (r - 0.043) * Math.sin(a),
					-0.16 + d + 0.16 * Math.sin(a) + 0.024 * curl
				);
				return bell(u) ** 0.67 * (beam ? 0.006 : 0.057) * (1.36 - 0.94 * u);
			}
		);
	}
	for (let i = 0; i < 29; i++) {
		const q = (rand(i) + t * 0.54) % 1;
		const a = -0.98 + 3.94 * q * reach;
		const r = 0.75 + rand(i + 83) * 0.13;
		const x = cx - r * Math.cos(a),
			y = cy + (r - 0.05) * Math.sin(a),
			z = -0.29 + rand(i + 45) * 0.43;
		fx.arc(
			pearl,
			fade * bell(q),
			0.012,
			x,
			y,
			z,
			x + 0.038 * Math.sin(a),
			y + 0.038 * Math.cos(a),
			z
		);
	}
}

// Portrait debris passes behind the silhouette. In contrast to gameplay,
// even a fist-size fragment in front of the head can hide a whole face.
export function liftStone(
	fx: Trails,
	f: FighterState,
	head: Vector3,
	tint: string,
	fade: number,
	t: number
) {
	const ice = f.id === 'div-e-sepid';
	const anvil = f.id === 'kaveh';
	const size = anvil ? 0.009 : f.id === 'rostam' ? 0.014 : 0.046;
	for (let i = 0; i < (ice ? 17 : 30); i++) {
		const u = (rand(i) + t * (anvil ? 0.79 : 0.47)) % 1;
		const a = (i % 2 ? 1 : -1) * (0.59 + rand(i + 129) * 0.74);
		const x = head.x + a * (0.82 + 0.17 * Math.sin(3 * u));
		const y = head.y - 1.42 + u * 2.41;
		const z = -0.53 + 0.44 * Math.sin(i * 2.43 + u);
		const s = size * bell(u) * fade * (0.57 + rand(i + 26));
		if (!anvil) {
			const mesh = ice ? fx.shards : fx.rocks;
			mesh.add(
				ice ? '#baf2ff' : '#725244',
				fx.world(x),
				y,
				z,
				s,
				(ice ? 2.6 : 0.87) * s,
				0.63 * s,
				-a * f.facing,
				2 * u,
				t * 3
			);
		}
		fx.arc(
			i % 3 ? tint : pearl,
			bell(u) * fade * 0.83,
			anvil ? 0.013 : 0.007,
			x - 0.05 * a,
			y - 0.09,
			z,
			x,
			y,
			z
		);
	}
}

export function roseBreath(fx: Trails, head: Vector3, tint: string, fade: number, t: number) {
	const reach = ease(t * 2.13);
	for (let i = 0; i < 5; i++) {
		fx.curve(i === 0 ? '#ffadb0' : tint, 0.72 * fade, i === 0 ? light : mist, 29, (u, p) => {
			const a = i * 2.4 + u * 11 - 4 * t;
			const r = u * 0.08;
			p.set(
				head.x + 0.148 + u * 0.69 * reach,
				head.y - 0.065 + 0.22 * u + r * Math.sin(a),
				head.z + 0.024 - 0.19 * u + r * Math.cos(a)
			);
			return bell(u) ** 0.6 * (i === 0 ? 0.009 : 0.034);
		});
	}
}
