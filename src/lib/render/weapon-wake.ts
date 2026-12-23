import { CatmullRomCurve3, type Group, Vector3 } from 'three';
import { weapons } from '../game/moves';
import type { FighterState } from '../game/types';
import { ease, unit } from './direction';
import { type Trails, light, mist, water, fire } from './trails';

// Sample the tip from the posed weapon. The path follows wrist rotation,
// root motion and the fighter's build, including a mirrored opponent.
const samples = 8;
const point = new Vector3();
export class WeaponWake {
	private history = Array.from({ length: samples }, () => new Vector3());
	private path = new CatmullRomCurve3();
	private actor?: FighterState;
	private progress = -1;
	private count = 0;
	clear() {
		this.actor = undefined;
		this.count = 0;
		this.progress = -1;
	}
	draw(fx: Trails, f: FighterState, root: Group, tint: string) {
		const mesh = root.getObjectByName('weapon');
		if (!mesh?.visible || !Array.isArray(mesh.userData.tip)) return;
		const p = f.progress;
		if (f !== this.actor || p < this.progress || p - this.progress > 0.18) this.clear();
		this.actor = f;
		mesh.localToWorld(point.fromArray(mesh.userData.tip));
		// A redraw during a pause or hitstop keeps the path, with no duplicate
		// samples. A new attack cannot inherit the previous recovery.
		if (p !== this.progress) {
			this.count = Math.min(samples, this.count + 1);
			for (let i = this.count - 1; i > 0; i--) this.history[i].copy(this.history[i - 1]);
			this.progress = p;
		}
		this.history[0].copy(point);
		const move = weapons[f.id];
		const duration = move.startup + move.active + move.recovery;
		const tick = p * duration - move.startup;
		const a = ease((tick + 9) / 8) * ease((move.active + 7 - tick) / 8);
		if (a < 0.01) return;
		fx.origin(0, 1);
		fx.glow(tint, a * 0.73, point.x, point.y, point.z, 0.21);
		if (this.count < 2) return;
		const kind = f.id === 'ezhdeha' || f.id === 'kaveh' ? fire : f.id === 'anahita' ? water : mist;
		this.path.points.length = this.count;
		for (let i = 0; i < this.count; i++) this.path.points[i] = this.history[i];
		for (const pass of [kind, light]) {
			fx.curve(tint, a * (pass === light ? 0.72 : 0.49), pass, (this.count - 1) * 3, (u, v) => {
				this.path.getPoint(1 - u, v);
				return (pass === light ? 0.027 : 0.097) * Math.sqrt(u) * unit((1 - u) * 8);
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
