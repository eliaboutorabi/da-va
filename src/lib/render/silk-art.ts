import type { Vector3 } from 'three';
import type { FighterState } from '../game/types';
import type { Move } from '../game/moves';
import { ease, unit } from './direction';
import { type Trails, light, mist, water, fire } from './trails';

const tau = Math.PI * 2;
const bell = (t: number) => Math.sin(Math.PI * unit(t));

// A low crest curls over itself as it slides forward. For the undertow
// the roll is reversed and the foam returns to the caster.
export function breaker(fx: Trails, color: string, end: number, age: number, pull: boolean) {
	const t = unit((age + 11) / 28),
		a = bell(t);
	const front = pull
		? end - (end - 0.53) * ease(age / 13)
		: 0.16 + (end - 0.16) * ease((age + 11) / 11);
	const dir = pull ? -1 : 1;
	for (let i = -3; i <= 3; i++) {
		const k = i / 3;
		const r = (0.38 - 0.12 * k * k) * a;
		fx.curve(i % 2 ? color : '#a2f1ff', 0.72 * a, water, 21, (u, p) => {
			const s = 3.91 * u - 1.42;
			const x = front - dir * (r * Math.cos(s) + 0.19 * k * k + 0.84 * (1 - u) ** 5);
			const h = 0.061 + r * (1 + Math.sin(s));
			p.set(x, h, 0.57 * k + 0.047 * Math.sin(s * 4 + k + 5 * t));
			return (0.18 - 0.09 * u) * bell(u) ** 0.43;
		});
	}
	fx.glow(color, a, front, 0.14, 0, 0.71, 0.27);
	fx.spray('#a2edff', t, 41, front, 0.11, 0, 1.08, 1.89, dir * 0.56, 2.41);
}

// Fire from opposite sides folds inward on the two damage pulses.
// Bend the crown of each wall away from the victim's face.
export function ordeal(
	fx: Trails,
	color: string,
	end: number,
	age: number,
	move: Move,
	time: number
) {
	for (let i = 0; i < move.pulses!; i++) {
		const strike = age - i * move.interval!;
		const t = unit((strike + 10) / 26),
			a = bell(t);
		if (a < 0.01) continue;
		const side = i ? 1 : -1;
		const x = Math.max(0.42, end + side * (1.14 - 0.89 * ease(t * 2.66)));
		const r = 0.81 + 0.19 * ease(t * 3);
		for (let j = -3; j <= 3; j++) {
			const k = j / 3;
			const height = (2.43 - 1.02 * k * k) * r * a ** 0.57;
			fx.curve(j % 2 ? color : '#f43065', a * (j % 2 ? 0.78 : 0.89), mist, 21, (u, p) => {
				const shift = 0.12 * u * Math.cos(11 * u + j + 8 * time);
				p.set(x + side * (0.39 * u * u + shift), 0.03 + height * u, k * 0.79 * (1 - 0.37 * u));
				return (0.19 - 0.064 * u) * bell(u) ** 0.55;
			});
			fx.arc(
				color,
				a * 0.54,
				0.11,
				x,
				0.02,
				k * 0.79,
				x + side * 0.22,
				height * 0.71,
				k * 0.58,
				0.21,
				0.06,
				fire
			);
		}
		fx.arc('#ffb6c0', a, 0.029, x, 0.01, 0.64, x + side * 0.38, 2.41 * a, 0.16, 0.69, -0.51);
		fx.spray(color, t, 31, x, 0.04, 0, 0.94, 3.91, side * 0.31, 2.64);
	}
}

// The woven strands lift off the braid behind the nape. For the throw,
// separate thorny stems flower at the wrists and ankles.
export function bindRose(
	fx: Trails,
	f: FighterState,
	color: string,
	head: Vector3,
	end: number,
	y: number,
	age: number
) {
	const low = f.action === 'down';
	const vault = f.action === 'forward';
	const t = unit((age + 12) / 27),
		a = bell(t) ** 0.56;
	if (f.action !== 'super') {
		const reach = ease(t * 2.26);
		for (let i = 0; i < 3; i++) {
			fx.curve(i === 1 ? '#ffbd52' : color, a, light, 49, (u, p) => {
				const q = u * reach;
				const s = (i * tau) / 3 + q * 26;
				const r = 0.024 + 0.013 * bell(q);
				const rise = (low ? -0.48 : vault ? 0.54 : 0.69) * bell(q);
				const curl = ease((q - 0.69) / 0.31);
				const x = head.x - 0.18 + (end - head.x + 0.18) * ease(q / 0.81);
				p.set(
					x + curl * 0.27 * Math.sin(curl * tau),
					head.y - 0.09 + (y - head.y + 0.09) * q + rise + r * Math.cos(s),
					-0.28 + r * Math.sin(s) + 0.47 * bell(curl)
				);
				return 0.021 * bell(u) ** 0.29;
			});
		}
		return;
	}
	for (let i = 0; i < 3; i++) {
		const phase = (i * tau) / 3 + f.time * 4;
		const length = ease(t * 2.9);
		const r = 0.64 - 0.24 * ease(t * 2.1);
		const h = (0.61 + i * 0.37) * length;
		fx.curve(i === 1 ? '#ffb759' : color, a, light, 42, (u, p) => {
			const s = phase + u * tau * 1.41 * length;
			p.set(end + r * Math.cos(s), 0.07 + h * u, r * Math.sin(s));
			return (i === 1 ? 0.021 : 0.042) * bell(u) ** 0.37;
		});
		const s = phase + tau * 1.41 * length;
		const x = end + r * Math.cos(s),
			z = r * Math.sin(s);
		const size = a * length;
		for (let j = 0; j < 9; j++) {
			const angle = j * 2.4,
				d = size * (0.023 + j * 0.009);
			fx.shards.add(
				j % 2 ? '#dd143a' : '#ff7d83',
				fx.world(x + Math.cos(angle) * d),
				0.07 + h + Math.sin(angle) * d,
				z,
				size * 0.058,
				size * 0.087,
				size * 0.032,
				angle,
				0.91 * j,
				angle
			);
		}
		fx.glow(color, size, x, h + 0.07, z, 0.19);
	}
}
