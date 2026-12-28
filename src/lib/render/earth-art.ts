import type { Vector3 } from 'three';
import type { FighterState } from '../game/types';
import type { Move } from '../game/moves';
import { unit, ease } from './direction';
import { type Trails, rand, light, mist, fire } from './trails';

const tau = Math.PI * 2;
const gold = '#ffbb48';
const pearl = '#fff3d5';
const bell = (u: number) => Math.sin(Math.PI * unit(u));

// Follow the edge of a fast, low pressure wave rather than drawing an
// expanding ring all the way round the caster's legs.
export function shock(fx: Trails, color: string, age: number, reach: number) {
	const t = unit((age + 4) / 21),
		a = bell(t) ** 0.6;
	const r = reach * (1 - (1 - t) ** 4);
	fx.glow(color, a, r, 0.035, 0, 0.56, 0.13);
	for (let i = 0; i < 3; i++) {
		fx.curve(i ? color : pearl, a * (i ? 0.68 : 0.93), i ? mist : light, 27, (u, v) => {
			const angle = (u - 0.5) * 2.3,
				radius = r * (1 - i * 0.12);
			v.set(radius * Math.cos(angle), 0.057 + i * 0.08, radius * Math.sin(angle));
			return bell(u) * (i ? 0.16 : 0.034);
		});
	}
	fx.spray(color, t, 35, r * 0.72, 0.08, 0, 1.48, 1.16, 0.41, 1.69);
}

// Seven glowing faults open in a fan under the terrace's airborne stones.
// The leading edge reaches full distance on the first actionable frame.
export function lion(
	fx: Trails,
	f: FighterState,
	color: string,
	age: number,
	reach: number,
	hand: Vector3
) {
	if (f.action === 'forward') {
		const a = bell((age + 11) / 23);
		for (let i = -1; i <= 1; i++) {
			const y = hand.y + 0.18 * i;
			fx.arc(gold, a, 0.038, -0.9, y + i * 0.045, 0.23, hand.x + 0.13, y, hand.z, 0.21, 0.41);
			fx.arc(
				color,
				a * 0.64,
				0.11,
				-0.9,
				y + i * 0.045,
				0.23,
				hand.x + 0.13,
				y,
				hand.z,
				0.21,
				0.41,
				mist
			);
		}
		fx.spray(gold, (age + 10) / 22, 24, 0.05, 0.05, 0, 0.64, 0.84, -1.7, 1.3);
		return;
	}
	if (f.action === 'down') return shock(fx, color, age, reach);
	const t = unit((age + 6) / 27);
	const front = ease((age + 6) / 6);
	const flash = bell((age + 4) / 12);
	fx.glow(gold, bell((age + 14) / 18), hand.x, hand.y, hand.z, 0.47);
	fx.glow(gold, flash * 1.44, 0.76, 0.09, 0, 0.97, 0.54);
	for (let i = 0; i < 7; i++) {
		const k = (i - 3) / 3;
		const length = (reach - 0.68) * (1 - 0.46 * k * k);
		const x = 0.68 + length * front,
			z = k * front * 1.68;
		const a = bell(t) ** 0.52;
		fx.curve(gold, a, light, 15, (u, v) => {
			const offset = rand(i * 20 + Math.round(u * 15)) - 0.5;
			v.set(0.68 + (x - 0.68) * u, 0.048 + 0.04 * offset, z * u + 0.28 * offset * bell(u));
			return 0.073 * bell(u) ** 0.4 * (1 - u * 0.62);
		});
		const flare = bell((age + 4 - 1.12 * (i % 3)) / 18);
		const h = flare * (0.67 + rand(i) * 0.84);
		fx.arc(color, flare, 0.17, x - 0.56, 0.01, z * 0.65, x + 0.43, h, z, -0.16, 0, fire);
		fx.arc(gold, flare, 0.026, x - 0.66, 0.04, z * 0.73, x + 0.67, h * 1.24, z, -0.24);
	}
	fx.spray(gold, t, 39, 0.66, 0.03, 0, 1.79, 2.7, 2.11, 3.06);
}

// Sparks peel off the real hammer face. On the standard slam the forge
// opens from below and sprays hot metal in long, diverging parabolas.
export function forge(
	fx: Trails,
	f: FighterState,
	color: string,
	age: number,
	move: Move,
	hammer: Vector3
) {
	const big = f.action === 'super';
	const { x, y, z } = hammer;
	const hot = bell((age + 16) / 31);
	fx.glow(color, hot * 1.5, x, y, z, 0.47);
	for (let i = 0; i < 4; i++) {
		const k = i / 3 - 0.5;
		const rising = f.action === 'forward';
		fx.arc(
			i ? color : gold,
			hot,
			i ? 0.078 : 0.031,
			x - (rising ? 1.06 : 0.68),
			rising ? 0.43 : y + 1.28,
			z + 0.4 * k,
			x,
			y,
			z + 0.24 * k,
			rising ? -0.42 : 0.39,
			k * 0.28,
			i ? mist : light
		);
	}
	if (!big) {
		for (let i = 0; i < (move.pulses ?? 1); i++) {
			const a = age - i * (move.interval ?? 0);
			fx.spray(gold, (a + 3) / 20, 32, x, y, z, 1.42, 1.69, 0.47, 3.6);
			fx.glow(gold, bell((a + 3) / 9), x, y, z, 0.54);
		}
		return;
	}
	const t = unit((age + 4) / 27),
		alpha = bell(t) ** 0.55;
	fx.glow(color, 1.4 * alpha, 1.37, 0.12, 0, 1.41, 0.33);
	for (let i = 0; i < 22; i++) {
		const v = rand(i + 17),
			h = 1.08 + rand(i + 99) * 0.96;
		const drift = 4.53 * v - 0.81,
			depth = 1.6 * Math.cos(i * 2.4);
		const tip = unit((t - 0.097 * rand(i)) * 1.4);
		fx.curve(i % 3 ? gold : color, alpha, light, 15, (u, p) => {
			const q = tip * (1 - (1 - u) * (0.92 - 0.69 * t));
			p.set(0.81 + drift * q, 0.06 + 4 * q * (1 - q) * h, depth * q);
			return (0.008 + 0.022 * u) * bell(u) ** 0.55;
		});
		const size = alpha * (0.011 + v * 0.021);
		fx.rocks.add(
			'#ff8e33',
			fx.world(0.81 + drift * tip),
			0.06 + 4 * tip * (1 - tip) * h,
			depth * tip,
			size,
			size * 1.63,
			size,
			i + t * 6,
			7 * t
		);
	}
	for (let i = 0; i < 5; i++) {
		const k = bell((age + 5 - i * 1.1) / 19);
		const x = 0.86 + 0.59 * i;
		fx.arc(
			color,
			k,
			0.16,
			x,
			0.02,
			0,
			x + 0.18,
			k * (1.1 + 0.71 * (i % 2)),
			0.26,
			-0.12,
			0.11,
			fire
		);
	}
	fx.spray(gold, t, 68, 0.84, 0.06, 0, 2.07, 4.92, 1.28, 5.1);
}

export function avalanche(fx: Trails, f: FighterState, color: string, age: number, reach: number) {
	const big = f.action === 'super';
	const t = unit((age + 4) / 26);
	const alpha = bell(t);
	// Match the falling block on the terrace and trail its chipped ice.
	if (big) {
		const fall = unit((f.progress - 0.13) / 0.235) ** 2;
		const x = 0.21 + 1.47 * fall,
			y = 2.27 - 2.09 * fall;
		const trail = bell((age + 16) / 20);
		for (let i = 0; i < 8; i++) {
			const z = 0.42 * Math.cos(i * 2.4);
			fx.arc(
				color,
				trail * 0.81,
				i % 2 ? 0.018 : 0.1,
				x + 0.47 * Math.sin(i),
				y,
				z,
				0.21 + 0.67 * Math.sin(i),
				2.73,
				z,
				0.35,
				0.12,
				i % 2 ? light : mist
			);
		}
	} else shock(fx, color, age, reach);
	for (let i = 0; i < 9; i++) {
		const x = 0.72 + (reach - 0.72) * (i / 8),
			z = 0.74 * Math.cos(i * 2.4);
		const h = (big ? 1.41 : 0.57) * (0.45 + rand(i));
		fx.arc(
			color,
			0.69 * alpha,
			0.17,
			x,
			0.04,
			z,
			x + 0.42,
			h * alpha,
			z * 1.24,
			-0.31 * alpha,
			0.13,
			mist
		);
	}
	fx.spray(color, t, big ? 58 : 21, 1.44, 0.03, 0, 2.18, big ? 3.65 : 1.89, 0.14, 3.1);
}

// Moving front and secondary eruptions use the simulation's velocity and
// interval. Never project an unarmed vent behind the dragon during startup.
export function rift(fx: Trails, move: Move, color: string, age: number) {
	const speed = move.wave!;
	const front = Math.min(move.reach, Math.max(0, age * speed));
	fx.glow(color, bell((age + 7) / 26), Math.max(0.37, front), 0.13, 0, 0.87, 0.24);
	for (let i = 0; i < 10; i++) {
		const x = 0.43 + (move.reach - 0.43) * (i / 9);
		const elapsed = age - x / speed;
		const a = bell((elapsed + 4) / 22);
		if (a < 0.01) continue;
		const z = 0.37 * Math.cos(i * 2.4);
		fx.arc(gold, a, 0.097, x - 0.34, 0.049, 0, x + 0.18, 0.04, z * 1.65, 0.02);
		const pulse = 0.76 + 0.24 * Math.cos((tau * elapsed) / move.interval!);
		const h =
			(1.47 + rand(i + 36) * 1.42) * unit((elapsed + 3) / 4) * unit((17 - elapsed) / 9) * pulse;
		fx.arc(color, a, 0.24, x - 0.19, 0.012, z, x + 0.49, h, z * 1.68, 0.13 * h, z, fire);
		fx.arc(color, a * 0.85, 0.19, x, 0.02, -z, x - 0.22, h * 0.69, -z, 0.09 * h, -0.23, fire);
		fx.spray(gold, (elapsed + 1) / 16, 10, x, 0.03, z, 1.13, 2.79, 0.4, 2.8);
	}
}
