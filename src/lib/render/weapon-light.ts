import { type Matrix4, Vector3 } from 'three';
import type { FighterId, FighterState } from '../game/types';
import { ease } from './direction';
import { fire, haze, light, mist, rand, water, type Trails } from './trails';

type Style = 'sun' | 'ember' | 'wave' | 'coil' | 'frost' | 'fan' | 'edge';
const styles: Record<FighterId, Style> = {
	rostam: 'sun',
	zahak: 'coil',
	gordafarid: 'edge',
	'ibn-sina': 'wave',
	kaveh: 'ember',
	anahita: 'wave',
	'div-e-sepid': 'frost',
	sudabeh: 'edge',
	jamshid: 'sun',
	akvan: 'frost',
	barbad: 'fan',
	'fatemeh-khanum': 'fan',
	ezhdeha: 'ember',
	rudabeh: 'coil',
	simurgh: 'fan',
	manticore: 'coil'
};

const cross = new Vector3(),
	normal = new Vector3(),
	center = new Vector3();
const tau = Math.PI * 2;
export function weaponMedium(id: FighterId) {
	const style = styles[id];
	return style === 'ember' ? fire : style === 'wave' ? water : mist;
}

// The frame is the real haft, including its roll. A fast camera move or a
// player on the opposite side sees the same winding lines around the steel.
export function weaponLight(
	fx: Trails,
	f: FighterState,
	matrix: Matrix4,
	hilt: Vector3,
	tip: Vector3,
	tint: string,
	tick: number
) {
	const q = f.weaponCharge ?? 0;
	if (!q) {
		// On a tap, a single moving reflection reveals the length of the
		// steel as it leaves the hand. Stop before the actual hit flash.
		if (tick >= 0 || tick <= -9 || fx.reducedMotion) return;
		const sweep = ease((tick + 9) / 9);
		center.lerpVectors(hilt, tip, 0.21 + 0.77 * sweep);
		const gain = Math.sin(Math.PI * sweep);
		fx.glow(tint, gain, center.x, center.y, center.z + 0.065, 0.17);
		fx.curve('#fff0d4', gain, light, 9, (u, v) => {
			v.lerpVectors(hilt, tip, sweep * 0.75 + u * 0.24);
			v.z += 0.075;
			return 0.014 * Math.sin(u * Math.PI);
		});
		return;
	}
	const power = q * (f.weaponHolding ? 1 : ease((3 - tick) / 6));
	if (!power) return;
	const style = styles[f.id];
	const wide = style === 'fan' || style === 'frost' || style === 'sun' || f.id === 'kaveh';
	const t = f.time;
	const ready = ease((q - 0.86) / 0.14);
	const p = f.weaponHolding ? 0.25 + 0.75 * ease(q) : 1;
	center.lerpVectors(hilt, tip, p);
	// Broad top light, with a much narrower heart at full charge.
	const { x, y, z } = center;
	fx.glow(tint, power * 1.15, x, y, z, 0.28 + 0.15 * ready);
	fx.curve(tint, power * 0.9, haze, 10, (u, v) => {
		v.lerpVectors(hilt, center, 0.12 + u);
		return (0.13 + 0.09 * u) * Math.sin(Math.PI * u);
	});
	if (fx.reducedMotion) return;
	cross.setFromMatrixColumn(matrix, 0).normalize();
	normal.setFromMatrixColumn(matrix, 2).normalize();
	const n = style === 'fan' ? 5 : 2;
	for (let i = 0; i < n; i++) {
		const side = (i / (n - 1)) * 2 - 1;
		const phase = i * Math.PI - t * 6;
		fx.curve(tint, power * (0.65 + 0.31 * ready), light, 23, (u, v) => {
			const a = phase + u * (style === 'coil' ? 10 : 5);
			const s = Math.sin(Math.PI * u);
			v.lerpVectors(hilt, center, 0.16 + 0.84 * u);
			if (style === 'fan') {
				v.addScaledVector(cross, side * 0.43 * s * u).addScaledVector(normal, 0.12 * s);
			} else if (style === 'edge' || style === 'frost') {
				const edge = style === 'frost' ? 0.16 + 0.07 * Math.cos(u * 9) : 0.055;
				v.addScaledVector(cross, side * edge * s).addScaledVector(normal, 0.045 * s);
			} else {
				const r = (0.05 + u * (wide ? 0.25 : 0.12)) * Math.sqrt(s);
				v.addScaledVector(cross, r * Math.cos(a)).addScaledVector(normal, r * Math.sin(a));
			}
			return (0.007 + 0.008 * ready) * s;
		});
	}
	// Motes gather at the head until release, then the moving wake takes over.
	if (f.weaponHolding) {
		for (let i = 0; i < 15; i++) {
			const phase = (t * 1.75 + rand(i)) % 1,
				angle = i * 2.4 + phase;
			const dx = Math.sin(angle),
				dy = Math.cos(angle);
			const r = 0.09 + 0.48 * (1 - phase);
			const depth = (0.5 - rand(i + 33)) * r;
			const size = 0.09 * phase;
			fx.arc(
				i % 4 ? tint : '#fff3db',
				power * Math.sin(phase * Math.PI),
				0.012,
				x + dx * r,
				y + dy * r,
				z + depth,
				x + dx * (r - size),
				y + dy * (r - size),
				z + depth * 0.92
			);
		}
	}
	// One cue to release, then a short glint stretched along the cut.
	const glint = f.weaponHolding ? Number(q >= 1) : f.weaponPerfect ? ease((1 - tick) / 4) : 0;
	if (!glint) return;
	// Lift the glint clear of thick hammer heads and crystal clusters.
	const depth = z + (wide ? 0.15 : 0.07);
	const rays = style === 'frost' ? 6 : wide ? 8 : 4;
	const length = wide || style === 'edge' ? 0.47 : 0.31;
	for (let i = 0; i < rays; i++) {
		const a = 0.18 + (i * tau) / rays;
		const r = glint * (i % 2 && style !== 'frost' ? 0.5 : 1) * length;
		fx.arc(
			i % 2 ? tint : '#fff6de',
			glint,
			wide ? 0.016 : 0.012,
			x,
			y,
			depth,
			x + r * Math.cos(a),
			y + r * Math.sin(a),
			depth
		);
	}
	fx.glow('#fff6d2', glint * 1.7, x, y, depth, 0.113);
}
