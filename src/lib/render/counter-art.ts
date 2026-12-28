import { type Group, Vector3 } from 'three';
import type { FighterState } from '../game/types';
import { ease } from './direction';
import { fire, light, mist, type Trails } from './trails';

const tau = 2 * Math.PI;
const gold = '#ffbf51';
const pearl = '#ffeed1';
const point = new Vector3();

// A cup is gripped below the bowl. Its rim follows the rotation of the
// wrist, just as the striking face of the smith's hammer follows the haft.
export function propPoint(root: Group, f: FighterState, fallback: Vector3) {
	const hammer = f.id === 'kaveh';
	const prop = root.getObjectByName(hammer ? 'weapon' : 'cup');
	if (!prop?.visible) return fallback;
	if (hammer && Array.isArray(prop.userData.tip)) point.fromArray(prop.userData.tip);
	else point.set(0, f.id === 'jamshid' ? 20 : 17, 0);
	prop.localToWorld(point);
	point.x = (point.x - f.x) * f.facing;
	return point;
}

// The visible defense folds when the active window closes. A riposte
// reuses the same shape but sends it forward with the striking hand.
export function counterArt(
	fx: Trails,
	f: FighterState,
	root: Group,
	hand: Vector3,
	rear: Vector3,
	color: string,
	phase: number
) {
	const a = ease(phase * 3.6) * ease((1.2 - phase) * 4.5);
	if (!a) return;
	const t = phase * (fx.reducedMotion ? 0.14 : 1);
	const { x, y, z } = hand;
	switch (f.id) {
		case 'rostam': {
			// A hammered sun boss with two concentric rings and twelve rays.
			const r = 0.54 * ease(phase * 3.4);
			const cx = x + 0.19;
			fx.glow(color, a, cx, y, z, r * 0.52);
			for (let i = 0; i < 2; i++) {
				const radius = i ? r : r * 0.56;
				fx.curve(i ? color : pearl, a, light, 42, (u, v) => {
					const s = tau * u + t * 0.96;
					v.set(
						cx + radius * 0.72 * Math.cos(s),
						y + radius * Math.sin(s),
						z + radius * 0.69 * Math.cos(s)
					);
					return i ? 0.026 : 0.017;
				});
			}
			for (let i = 0; i < 12; i++) {
				const s = (tau * i) / 12 + t * 0.96;
				const dx = Math.cos(s) * r,
					dy = Math.sin(s) * r;
				fx.arc(
					i % 2 ? gold : pearl,
					a * 0.89,
					0.04,
					cx + 0.09 * dx,
					y + 0.18 * dy,
					z + 0.156 * dx,
					cx + 0.67 * dx,
					y + 0.94 * dy,
					z + 0.65 * dx,
					0.02
				);
			}
			break;
		}
		case 'ibn-sina': {
			// The astrolabe is edge-on at first, then tilts to catch the stars.
			for (let i = 0; i < 3; i++) {
				const pitch = 0.48 + i * 1.05 + t;
				const offset = t * 2 + (i * tau) / 3;
				fx.curve(i === 2 ? gold : color, a, light, 35, (u, v) => {
					const s = tau * u + offset;
					const dx = 0.38 * Math.cos(s);
					v.set(x + 0.13 + dx * Math.cos(pitch), y + 0.38 * Math.sin(s), z + dx * Math.sin(pitch));
					return 0.015;
				});
				const dx = 0.38 * Math.cos(offset);
				const r = 0.05 * a;
				fx.shards.add(
					pearl,
					fx.world(x + 0.13 + dx * Math.cos(pitch)),
					y + 0.38 * Math.sin(offset),
					z + dx * Math.sin(pitch),
					r,
					r * 1.4,
					r,
					offset
				);
			}
			fx.glow(color, a, x + 0.13, y, z, 0.29);
			break;
		}
		case 'kaveh': {
			const h = propPoint(root, f, rear);
			fx.glow('#ff7829', a * 1.22, h.x, h.y, h.z, 0.41);
			fx.arc(gold, a, 0.048, rear.x, rear.y, rear.z, h.x, h.y, h.z);
			for (let i = 0; i < 5; i++) {
				const dx = (i - 2) * 0.079;
				fx.arc(
					color,
					a * 0.78,
					0.074,
					h.x + dx,
					h.y - 0.035,
					h.z,
					h.x + dx + 0.03,
					h.y + 0.34 + 0.165 * Math.sin(i + 3 * t),
					h.z + 0.034 * i,
					0.094,
					0.046,
					fire
				);
			}
			fx.spray(gold, phase * 0.83, 26, h.x, h.y, h.z, 0.66, 1.06, 0.46, 1.29, a);
			break;
		}
		case 'sudabeh': {
			// A brocaded crescent rises from the knee. Keep the space over
			// the face clear even as the wrist turns into a return strike.
			for (let i = 0; i < 5; i++) {
				const edge = i === 0 || i === 4;
				fx.curve(
					i === 4 ? gold : color,
					a * (edge ? 0.86 : 0.54),
					edge ? light : mist,
					26,
					(u, v) => {
						const fold = Math.sin(t * 4 + u * 8);
						const offset = i * 0.11 - 0.22;
						v.set(
							x + 0.19 * Math.sin(u * Math.PI) + offset * 0.5,
							y - 0.88 + u * 1.38,
							z + offset + 0.14 * fold
						);
						return (edge ? 0.02 : 0.13) * Math.sin(u * Math.PI);
					}
				);
			}
			fx.glow(color, 0.7 * a, x, y, z, 0.23);
			break;
		}
		case 'jamshid': {
			const h = propPoint(root, f, rear);
			const cx = x + 0.13,
				cy = y + 0.05;
			fx.arc(gold, 0.84 * a, 0.024, h.x, h.y, h.z, cx, cy, z, 0.18);
			fx.glow(gold, 1.4 * a, cx, cy, z, 0.32);
			for (let i = 0; i < 8; i++) {
				const s = (i * tau) / 8;
				const r = (i % 2 ? 0.24 : 0.45) * a;
				fx.arc(
					i % 2 ? color : pearl,
					a,
					0.044,
					cx,
					cy,
					z,
					cx + r * Math.cos(s),
					cy + r * Math.sin(s),
					z + 0.12 * Math.cos(s)
				);
			}
			break;
		}
		case 'fatemeh-khanum': {
			const h = propPoint(root, f, rear);
			for (let i = 0; i < 3; i++) {
				fx.curve(i === 1 ? pearl : color, 0.55 * a, mist, 30, (u, v) => {
					const s = 12 * u - 4.4 * t + (i * tau) / 3;
					const drift = u * 0.15 * Math.cos(s);
					v.set(
						h.x + (x - h.x + 0.19) * u + drift,
						h.y + u * 0.7,
						h.z + (z - h.z) * u + 0.18 * u * Math.sin(s)
					);
					return 0.077 * Math.sin(Math.PI * u);
				});
			}
			fx.glow(color, 0.72 * a, h.x, h.y, h.z, 0.21);
			fx.spray(pearl, 0.8 * phase, 12, h.x, h.y, h.z, 0.32, 0.87, 0.4, 0.51, a);
		}
	}
}
