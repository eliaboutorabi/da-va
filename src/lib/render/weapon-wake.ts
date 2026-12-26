import { CatmullRomCurve3, type Group, Vector3 } from 'three';
import { weapons } from '../game/moves';
import type { FighterState } from '../game/types';
import { ease, unit } from './direction';
import { type Trails, light, mist, water, fire } from './trails';

// Sample the tip from the posed weapon. The path follows wrist rotation,
// root motion and the fighter's build, including a mirrored opponent.
const samples = 8;
const point = new Vector3();

// World-space endpoint of the actual striking limb. Cup bearers keep
// the rear hand occupied. The lead hand does both jobs in that case.
export function strikingPoint(f: FighterState, root: Group, out: Vector3) {
	if (f.action === 'weapon') {
		const mesh = root.getObjectByName('weapon');
		if (!mesh?.visible || !Array.isArray(mesh.userData.tip)) return false;
		mesh.localToWorld(out.fromArray(mesh.userData.tip));
	} else {
		const kick = f.action === 'kick' || f.action === 'roundhouse';
		const lead = f.action === 'cross' || f.id === 'jamshid' || f.id === 'fatemeh-khanum';
		const limb = root.getObjectByName(kick ? 'rear boot' : lead ? 'lead fist' : 'rear fist');
		if (!limb) return false;
		limb.getWorldPosition(out);
		out.x += f.facing * (kick ? 0.08 : 0.065);
	}
	return true;
}
export class WeaponWake {
	private history = Array.from({ length: samples }, () => new Vector3());
	private path = new CatmullRomCurve3();
	private actor?: FighterState;
	private progress = -1;
	private count = 0;
	private step?: number;
	clear() {
		this.actor = undefined;
		this.count = 0;
		this.progress = -1;
	}
	draw(fx: Trails, f: FighterState, root: Group, tint: string) {
		if (!strikingPoint(f, root, point)) return;
		const p = f.progress;
		if (
			f !== this.actor ||
			f.chainStep !== this.step ||
			p < this.progress ||
			p - this.progress > 0.18
		)
			this.clear();
		this.actor = f;
		this.step = f.chainStep;
		// A redraw during a pause or hitstop keeps the path, with no duplicate
		// samples. A new attack cannot inherit the previous recovery.
		if (p !== this.progress) {
			this.count = Math.min(samples, this.count + 1);
			for (let i = this.count - 1; i > 0; i--) this.history[i].copy(this.history[i - 1]);
			this.progress = p;
		}
		this.history[0].copy(point);
		const move = f.move ?? weapons[f.id];
		const duration = move.startup + move.active + move.recovery;
		const tick = p * duration - move.startup;
		const last = f.chainStep === 3;
		const intensity = last
			? 1.15
			: f.technique && f.action !== 'weapon'
				? f.chainStep === 2
					? 0.78
					: 0.57
				: 1;
		const a = intensity * ease((tick + 9) / 8) * ease((move.active + 7 - tick) / 8);
		if (a < 0.01) return;
		fx.origin(0, 1);
		fx.glow(tint, a * 0.73, point.x, point.y, point.z, last ? 0.34 : 0.21);
		if (f.technique && f.move?.height === 'low') {
			fx.spray(
				tint,
				unit((tick + 5) / 14),
				14,
				point.x,
				0.015,
				point.z,
				0.46,
				0.97,
				-f.facing * 0.55,
				1.61,
				a
			);
		}
		if (this.count < 2) return;
		const kind = f.id === 'ezhdeha' || f.id === 'kaveh' ? fire : f.id === 'anahita' ? water : mist;
		this.path.points.length = this.count;
		for (let i = 0; i < this.count; i++) this.path.points[i] = this.history[i];
		for (const pass of [kind, light]) {
			fx.curve(tint, a * (pass === light ? 0.72 : 0.49), pass, (this.count - 1) * 3, (u, v) => {
				this.path.getPoint(1 - u, v);
				return (
					(pass === light ? 0.027 : 0.097) * (last ? 1.45 : 1) * Math.sqrt(u) * unit((1 - u) * 8)
				);
			});
		}
		// Two finer threads peel away from the main filament on a
		// finisher. They converge on the sampled tip, even in hitstop.
		if (last && this.count >= 3) {
			for (const side of [-1, 1])
				fx.curve(tint, a * 0.72, light, 21, (u, v) => {
					this.path.getPoint(1 - u, v);
					const s = Math.sin(u * Math.PI);
					const r = side * s * 0.16;
					v.y += r * Math.sin(u * 4);
					v.z += r * Math.cos(u * 4);
					return 0.012 * s;
				});
		}
		if (this.count > 4) {
			const old = this.history[4];
			fx.spray(
				tint,
				unit((tick + 5) / 16),
				11,
				old.x,
				old.y,
				old.z,
				0.47,
				0.36,
				-f.facing * 0.5,
				1.36,
				a
			);
		}
	}
}
