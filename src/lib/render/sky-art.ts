import { type Group, Vector3 } from 'three';
import type { FighterState } from '../game/types';
import type { Move } from '../game/moves';
import { ease, unit } from './direction';
import { type Trails, rand, light, mist, fire } from './trails';

const tau = Math.PI * 2;
const bell = (t: number) => Math.sin(Math.PI * unit(t));
const pearl = '#fff3d5',
	gold = '#ffc150';
const tip = new Vector3();

// The viper rigs already show the arc of a strike. Put the venom on the
// moving fangs, matching the rear-first super and lead-first rising bite.
export function venom(
	fx: Trails,
	root: Group,
	f: FighterState,
	color: string,
	age: number,
	move: Move
) {
	const low = f.action === 'forward',
		up = f.action === 'down',
		big = f.action === 'super';
	if (low) {
		const a = bell((age + 9) / 22);
		for (let i = 0; i < 2; i++) {
			fx.curve(i ? color : pearl, a, i ? mist : light, 42, (u, p) => {
				const theta = (u * 1.22 + 0.16) * tau + i * Math.PI;
				const r = (0.36 + u * 0.17) * ease((age + 13) / 12);
				p.set(move.reach + r * Math.cos(theta), 0.035 + 0.21 * u, r * Math.sin(theta));
				return bell(u) * (i ? 0.098 : 0.018);
			});
		}
	}
	for (let i = 0; i < (f.action === 'special' ? 1 : 2); i++) {
		const lead = big ? i === 1 : i === 0;
		const part = root.getObjectByName(lead ? 'lead viper' : 'rear viper');
		if (part) {
			part.getWorldPosition(tip);
			tip.x = (tip.x - f.x) * f.facing;
		} else tip.set(0.55, 1.5, 0);
		const t = age - i * (move.interval ?? 0);
		const a = bell((t + 9) / 21);
		const x = tip.x + 0.24,
			y = tip.y + (up ? 0.11 : -0.09),
			z = tip.z;
		fx.glow(color, a, x, y, z, big ? 0.28 : 0.18);
		fx.spray(color, (t + 4) / 22, big ? 24 : 11, x, y, z, 0.53, up ? 1.81 : 0.32, 0.65, 1.79);
		for (let j = -1; j <= 1; j++) {
			const bend = lead ? -1 : 1;
			const reach = up ? 0.33 : big ? 1.81 : 0.87;
			fx.arc(
				color,
				a * (j ? 0.5 : 0.83),
				j ? 0.095 : 0.014,
				Math.max(0.11, x - reach),
				up ? 0.15 : y + 0.22 * j,
				z + 0.15 * j,
				x,
				y,
				z,
				up ? -0.31 : low ? 0.14 : 0.31 * bend,
				0.24 * bend,
				j ? mist : light
			);
		}
	}
}

// The falcon fans back as the heel turns skyward, then folds into the
// landing. Each feather has a warm spine under a softer tapered edge.
export function falcon(fx: Trails, color: string, y: number, a: number, t: number) {
	for (const side of [-1, 1]) {
		for (let i = 0; i < 8; i++) {
			const k = i / 7;
			const z = side * (1.1 - 0.32 * k);
			const spread = 0.57 + 0.47 * a;
			const tipX = -(1.66 - 0.83 * k) * spread;
			const tipY = y + 0.71 + 1.71 * (1 - k) + 0.14 * Math.sin(t * 7 - 1.87 * k);
			const bend = 0.48 - 0.68 * k;
			fx.arc(
				i % 2 ? gold : color,
				a * 0.68,
				0.077,
				-0.12,
				y + 1.03,
				side * 0.17,
				tipX,
				tipY,
				z,
				bend,
				-side * 0.24,
				mist
			);
			fx.arc(
				i % 3 ? color : gold,
				a * 0.87,
				0.021,
				-0.14,
				y + 1.04,
				side * 0.17,
				tipX,
				tipY,
				z,
				bend,
				-side * 0.24
			);
		}
	}
}
export function kickWake(fx: Trails, f: FighterState, tint: string, age: number, boot: Vector3) {
	const a = bell((age + 10) / 22);
	const { x, y, z } = boot;
	const low = f.action === 'forward',
		up = f.action === 'super';
	const slant = up ? -1.18 : f.action === 'special' ? 0.38 : 0;
	for (let i = 0; i < 4; i++) {
		const k = i * 0.067;
		fx.arc(
			i ? tint : gold,
			a,
			i ? 0.065 : 0.028,
			x - 1.19,
			low ? 0.09 : y + slant + k,
			low ? z + 0.23 : z - 0.31,
			x,
			y + k * 0.42,
			z,
			low ? 0.038 : up ? -0.24 : 0.17,
			low ? 0.84 : -0.17,
			i ? mist : light
		);
	}
	fx.arc(
		tint,
		a,
		up ? 0.14 : 0.064,
		x,
		y,
		z,
		x - 0.88,
		low ? 0.11 : y + slant,
		low ? z + 0.27 : z - 0.37,
		low ? 0.09 : 0.14,
		0.21,
		fire
	);
	fx.spray(tint, (age + 7) / 20, up ? 36 : 19, x, y, z, 0.57, low ? 0.67 : 1.33, -1.78, 1.96);
	if (up) falcon(fx, tint, f.y, a, f.time);
}

// A slab lifts from the ground and turns over before splitting apart.
// The vortex belongs exclusively to Simurgh.
export function overturn(fx: Trails, f: FighterState, color: string, end: number, age: number) {
	const t = unit((age + 8) / 30),
		a = bell(t) ** 0.58;
	const rise = ease((age + 5) / 19);
	const tilt = 0.08 + rise * 2.63;
	const x = end - 0.34 * rise;
	const y = 0.07 + 2.19 * rise;
	for (let i = 0; i < 30; i++) {
		const theta = i * 2.4,
			r = (0.18 + 0.73 * rand(i + 14)) * (1 + 0.83 * rise);
		const dx = Math.cos(theta) * r,
			z = Math.sin(theta) * r;
		const h = 0.39 * rand(i) * rise;
		const s = a * (0.099 + 0.15 * rand(i + 71)) * (1 - 0.76 * rise);
		const px = x + dx * Math.cos(tilt),
			py = y + dx * Math.sin(tilt) + h;
		fx.rocks.add(
			i % 3 ? '#715360' : '#967867',
			fx.world(px),
			py,
			z,
			s,
			s * 0.51,
			s * 0.91,
			f.facing * (tilt + h * 3),
			theta * rise,
			theta
		);
		fx.arc(color, a, 0.017, px, py, z, px + 0.14, py - 0.19 - h, z + 0.08);
	}
	for (let i = 0; i < 3; i++) {
		fx.curve(i ? color : gold, a, i === 1 ? mist : light, 44, (u, p) => {
			const theta = tau * (u + 0.62 * t) + 2.1 * i;
			const r = 0.89 + 0.084 * Math.sin(9 * theta) + i * 0.041;
			const dx = r * Math.cos(theta);
			p.set(x + dx * Math.cos(tilt), y + dx * Math.sin(tilt) + u * 0.079, r * Math.sin(theta));
			return (i === 1 ? 0.17 : 0.028) * bell(u) ** 0.42;
		});
	}
	fx.glow(color, a, x, y, 0, 1.21, 0.26);
	fx.spray(color, (age + 4) / 28, 39, end, 0.07, 0, 1.78, 3.3, -1.28, 3.5);
}

// A harmless fan rises before the active rain starts at the far
// edge of the arena and advances toward the lion.
export function castThorns(fx: Trails, f: FighterState, color: string, age: number) {
	for (let i = 0; i < 11; i++) {
		const q = unit((age + 15 - i * 0.53) / 12),
			a = bell(q);
		if (a < 0.01) continue;
		const x = 0.48 + q * (0.23 + i * 0.21),
			y = 1.14 + q * 2.13,
			z = -0.34 + 0.28 * Math.sin(i);
		fx.arc(color, a * 0.89, 0.032, 0.48, 1.12, z, x, y, z, 0.07);
		fx.shards.add(
			'#bada57',
			fx.world(x),
			y,
			z,
			0.034 * a,
			0.27 * a,
			0.024 * a,
			-f.facing * Math.atan2(x - 0.48, y - 1.14)
		);
	}
}
