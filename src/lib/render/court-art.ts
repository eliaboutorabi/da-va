import type { Vector3 } from 'three';
import type { Move } from '../game/moves';
import type { FighterState } from '../game/types';
import { ease, unit } from './direction';
import { type Trails, light, mist } from './trails';
const tau = Math.PI * 2;
const bell = (t: number) => Math.sin(Math.PI * unit(t));
const gold = '#ffb640',
	pearl = '#fff4d7';

// The two rings of petals turn in opposite directions. At the close-up
// lens angle the centre must sit back and left of the crown in 3D.
export function rosette(fx: Trails, head: Vector3, life: number, t: number, close = false) {
	const z = head.z - (close ? 0.39 : 0.48);
	const cx = head.x - (close ? 0.25 : 0.03);
	const r = close ? 0.51 : 0.61;
	fx.glow(gold, 0.74 * life, cx, head.y, z, r);
	for (let i = 0; i < 2; i++) {
		fx.curve(i ? gold : pearl, life * 0.87, light, 54, (u, p) => {
			const a = tau * u;
			const k = r * (i ? 0.84 : 0.43);
			const dx = k * Math.cos(a);
			p.set(cx + dx, head.y + k * Math.sin(a), z - (close ? 0.51 : 0.09) * dx);
			return 0.009;
		});
	}
	for (let i = 0; i < 16; i++) {
		const outer = i % 2 === 0;
		const a = (tau * i) / 16 + t * (outer ? 0.22 : -0.24);
		fx.curve(outer ? gold : pearl, life, light, 22, (u, p) => {
			const v = 1 - Math.abs(2 * u - 1);
			const k = r * (0.36 + (outer ? 0.66 : 0.38) * v);
			const s = a + Math.sin(u * tau) * (outer ? 0.26 : 0.32);
			const dx = k * Math.cos(s);
			p.set(cx + dx, head.y + k * Math.sin(s), z - (close ? 0.51 : 0.09) * dx + 0.09 * v);
			return 0.009 + 0.009 * v;
		});
	}
}

// Jamshid rises on a luminous lotus. Send a pair of flared sunbursts
// at the true low and high contact heights from the combat score.
export function nowruz(
	fx: Trails,
	f: FighterState,
	head: Vector3,
	move: Move,
	end: number,
	age: number,
	life: number
) {
	rosette(fx, head, life, f.time);
	const lift = unit(f.y * 3) * life;
	for (let i = 0; i < 12; i++) {
		const theta = (i * tau) / 12 + f.time * 0.88;
		fx.curve(i % 2 ? gold : pearl, lift, light, 14, (u, p) => {
			const s = theta + Math.sin(tau * u) * 0.26;
			const r = 0.12 + 0.57 * bell(u);
			p.set(r * Math.cos(s), f.y - 0.18 + r * r * 0.65, r * Math.sin(s));
			return 0.033 * bell(u);
		});
	}
	for (const [hit, height] of move.score!) {
		const t = unit((age - hit + 11) / 20),
			a = bell(t);
		if (a < 0.01) continue;
		const high = height === 'high';
		const x = 0.42 + ((end - 0.42) * t) / 0.55;
		const y = high ? 1.54 : 0.24;
		const reach = 0.48 + 0.71 * t;
		for (let i = 0; i < 7; i++) {
			const k = i / 3 - 1;
			const h = y + k * (high ? 0.47 : 0.19);
			const z = k * reach;
			fx.arc(
				i % 2 ? gold : pearl,
				a,
				0.048,
				x - 0.82,
				h,
				z,
				x,
				h,
				z * 0.24,
				high ? 0.16 : -0.13,
				0.19 * k
			);
		}
		fx.glow(gold, a * 1.33, x, y, 0, 0.49);
		fx.spray(gold, t, 24, x, y, 0, reach, 1.13, -1.14, 1.69);
	}
}

// Let each plucked string carry a pulse down its length to the opponent.
// A fast note dies before the next two arrive, so the rest in the score
// is audible and visible even with both fighters playing.
const pitches = [0.97, 1.29, 0.77, 1.41, 1.18, 0.83, 1.07];
export function khosravani(
	fx: Trails,
	f: FighterState,
	color: string,
	move: Move,
	hand: Vector3,
	end: number,
	age: number
) {
	const n = move.score?.length ?? move.pulses ?? 1;
	for (let i = 0; i < n; i++) {
		const at = move.score?.[i][0] ?? i * (move.interval ?? 0);
		const t = unit((age - at + 9) / 15);
		const a = bell(t);
		if (a < 0.01) continue;
		const low = f.action === 'forward',
			high = f.action === 'down';
		const pitch = low ? 0.21 : high ? 1.66 : pitches[i];
		const dx = end - hand.x;
		const x = hand.x + (dx * t) / 0.6;
		const y = pitch + (hand.y - pitch) * (1 - ease(t / 0.51));
		const r = (low ? 0.27 : 0.49) * a;
		for (let j = -1; j <= 1; j++) {
			fx.curve(j ? (i % 2 ? gold : color) : pearl, a * (j ? 0.77 : 1), light, 27, (u, p) => {
				const ripple = Math.sin((5 + i) * u * 2.1 - 11 * t + j * 1.3);
				p.set(
					hand.x + (x - hand.x) * u,
					hand.y + (y - hand.y) * u + bell(u) * (j * 0.11 + ripple * r * 0.24),
					hand.z * (1 - u) + bell(u) * 0.19 * j
				);
				return (j ? 0.011 : 0.018) * bell(u) ** 0.42;
			});
		}
		fx.glow(color, a, x, y, 0, 0.29);
		for (let j = 0; j < 2; j++) {
			fx.curve(j ? color : gold, a, j ? mist : light, 29, (u, p) => {
				const theta = u * tau + f.time * 3;
				const k = r * (1 + 0.16 * Math.cos(theta * (3 + i) + t * 6));
				const z = k * Math.cos(theta);
				p.set(x - z * 0.54 - 0.12 * j, y + k * Math.sin(theta), z);
				return j ? 0.081 : 0.03;
			});
		}
		fx.spray(color, t, 12, x, y, 0, r * 2, 0.58, -0.42, 0.9);
	}
}
