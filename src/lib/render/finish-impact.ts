import { forms } from '../game/strings';
import type { FighterId } from '../game/types';
import { ease } from './direction';
import { fire, mist, rand, water, type Trails } from './trails';

// Only the confirmed third hit produces a follow-through in the arena.
// The effect depicts the consequence (swap, pull, freeze, launch, etc.)
// and runs from the impact position, not a screen-space overlay.
export function finishImpact(fx: Trails, id: FighterId, tint: string, y: number, p: number) {
	const mode = forms[id].impact;
	const travel = ease(p);
	const alpha = (1 - p) ** 1.5;
	const turn = Math.PI * 2;
	if (mode === 'heat' || mode === 'frost') {
		const ice = mode === 'frost';
		// Shards catch the arena lights. Vary the split and landing
		// speed independently so their silhouettes break up in depth.
		for (let i = 0; i < 18; i++) {
			const a = i * 2.4;
			const t = Math.min(1, p * (1 + rand(i + 13) * 0.48));
			const x = Math.cos(a) * t;
			const z = Math.sin(a) * t;
			const h = 0.04 + (1.18 + rand(i)) * Math.sin(Math.PI * t);
			const size = Math.sin(Math.PI * t) * (0.015 + 0.033 * rand(i));
			fx.shards.add(
				ice ? '#9adfff' : '#ffb352',
				fx.world(x),
				h,
				z,
				size,
				size * (ice ? 3.6 : 1.43),
				size,
				a + t * 5,
				0,
				a - t * 7
			);
			if (i % 3 === 0)
				fx.arc(
					tint,
					alpha * 0.73,
					0.09,
					x,
					0.03,
					z,
					0.1 + x * 0.6,
					h,
					z * 0.7,
					0.15,
					0.12,
					ice ? mist : fire
				);
		}
		fx.glow(tint, alpha * 0.95, 0.1, 0.055, 0, 0.35 + p * 1.3, 0.14);
		return;
	}
	if (mode === 'mark') {
		// Faceted eight-point seal. Each pair recedes away from the
		// advancing hand at a slightly different angle.
		for (let i = 0; i < 8; i++) {
			const a = (i * turn) / 8 + 0.15 + p * 0.3;
			const r = 0.34 + travel * 0.49;
			for (const s of [-1, 1]) {
				const b = a + (s * turn) / 16;
				fx.arc(
					tint,
					0.67 * alpha,
					0.023,
					r * Math.cos(a),
					y + r * Math.sin(a),
					0.24,
					r * 0.52 * Math.cos(b),
					y + r * 0.52 * Math.sin(b),
					0.38
				);
			}
		}
		return;
	}
	const pull = mode === 'drain' || mode === 'tether';
	const rising = mode === 'launch';
	const swap = mode === 'switch';
	for (let i = 0; i < 3; i++) {
		const phase = (i * turn) / 3;
		fx.curve(tint, alpha * 0.9, swap ? water : mist, 27, (u, v) => {
			const s = Math.sin(Math.PI * u);
			const t = travel + u * 0.68;
			const a = phase + t * (rising ? 5.5 : swap ? 3.5 : pull ? 6 : 1.3);
			const r = 0.17 + 0.32 * s + 0.23 * travel;
			const run = (pull ? -1 : 1) * (t - 0.22);
			if (rising || swap) {
				v.set(Math.cos(a) * r, rising ? y - 0.54 + t * 1.36 : y + 0.5 * (u - 0.5), Math.sin(a) * r);
				if (swap) v.x += run * 1.19 - 0.77;
			} else {
				v.set(run * (pull ? 1.09 : 1.47), y + r * Math.cos(a), r * Math.sin(a));
			}
			return s * (0.071 + 0.021 * i);
		});
	}
	fx.spray(
		tint,
		0.04 + 0.96 * p,
		24,
		0,
		y,
		0.14,
		0.76,
		rising ? 1.84 : 0.82,
		pull ? -1.28 : rising ? 0.14 : 1.26,
		1.1,
		alpha
	);
}
