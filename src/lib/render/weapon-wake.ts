import { CatmullRomCurve3, type Group, Vector3 } from 'three';
import { weapons } from '../game/moves';
import type { FighterState } from '../game/types';
import { ease, unit } from './direction';
import { type Trails, light } from './trails';
import { weaponMedium, weaponLight } from './weapon-light';

// Sample the tip from the posed weapon. The path follows wrist rotation,
// root motion and the fighter's build, including a mirrored opponent.
const samples = 8;
const point = new Vector3();
const grip = new Vector3();

// World-space endpoint of the actual striking limb. Cup bearers keep
// the rear hand occupied. The lead hand does both jobs in that case.
function strikeAnchor(f: FighterState, root: Group, out: Vector3) {
	if (f.action === 'weapon') {
		const mesh = root.getObjectByName('weapon');
		if (!mesh?.visible || !Array.isArray(mesh.userData.tip)) return;
		mesh.localToWorld(out.fromArray(mesh.userData.tip));
		return mesh;
	}
	const kick = f.action === 'kick' || f.action === 'roundhouse';
	const lead = f.action === 'cross' || f.id === 'jamshid' || f.id === 'fatemeh-khanum';
	const limb = root.getObjectByName(kick ? 'rear boot' : lead ? 'lead fist' : 'rear fist');
	if (!limb) return;
	limb.getWorldPosition(out);
	// Extend the contact along the rendered attack axis, including turns.
	const e = root.matrixWorld.elements;
	const offset = (kick ? 0.08 : 0.065) / (Math.hypot(e[0], e[2]) || 1);
	out.x += e[0] * offset;
	out.z += e[2] * offset;
	return limb;
}

export function strikingPoint(f: FighterState, root: Group, out: Vector3) {
	return !!strikeAnchor(f, root, out);
}
export class WeaponWake {
	private history = Array.from({ length: samples }, () => new Vector3());
	private grips = Array.from({ length: samples }, () => new Vector3());
	private path = new CatmullRomCurve3();
	private inner = new CatmullRomCurve3();
	private actor?: FighterState;
	private lastX = 0;
	private facing = 1;
	private angle = 0;
	private progress = -1;
	private contactFrame = Infinity;
	private count = 0;
	private step?: number;
	clear() {
		this.actor = undefined;
		this.count = 0;
		this.progress = -1;
		this.contactFrame = Infinity;
	}
	draw(fx: Trails, f: FighterState, root: Group, tint: string) {
		const anchor = strikeAnchor(f, root, point);
		if (!anchor) return this.clear();
		const blade = f.action === 'weapon';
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
		// Classic previews can still mirror the skeleton instantly. In the
		// arena a physical pivot moves the tip even while combat time holds.
		const facing = Math.sign(root.scale.x);
		if (blade && facing !== this.facing) {
			const sum = root.position.x + this.lastX;
			for (let i = 0; i < this.count; i++) {
				this.history[i].x = sum - this.history[i].x;
				this.grips[i].x = sum - this.grips[i].x;
			}
		}
		this.facing = facing;
		this.lastX = root.position.x;
		// A redraw during a pause or hitstop keeps the path, with no duplicate
		// samples. A new attack cannot inherit the previous recovery.
		if (p !== this.progress || this.angle !== root.rotation.y) {
			this.angle = root.rotation.y;
			this.count = Math.min(samples, this.count + 1);
			for (let i = this.count - 1; i > 0; i--) {
				this.history[i].copy(this.history[i - 1]);
				if (blade) this.grips[i].copy(this.grips[i - 1]);
			}
			this.progress = p;
		}
		this.history[0].copy(point);
		const move = f.move ?? weapons[f.id];
		const duration = move.startup + move.active + move.recovery;
		const tick = p * duration - move.startup;
		// The attacker's pose clock stops at contact. The released energy
		// continues to travel in arena time; repeated draws stay identical.
		if (tick >= -1e-5 && this.contactFrame === Infinity)
			this.contactFrame = fx.frame - Math.max(0, tick);
		const held = Math.max(0, fx.frame - this.contactFrame - tick);
		const remaining = 1 - ease(held / (f.weaponPerfect ? 12 : 9));
		fx.origin(0, 1);
		if (blade) {
			this.grips[0].setFromMatrixPosition(anchor.matrixWorld);
			weaponLight(fx, f, anchor.matrixWorld, this.grips[0], point, tint, tick + held);
			if (f.weaponHolding) {
				// The held pose still breathes. Start the sweep at the last
				// position before release, without a trail from the draw.
				this.count = 1;
				return;
			}
		}
		const last = f.chainStep === 3;
		const intensity = last
			? 1.15
			: f.technique && f.action !== 'weapon'
				? f.chainStep === 2
					? 0.78
					: 0.57
				: 1;
		const power = blade ? (f.weaponCharge ?? 0) : 0;
		const a = remaining * intensity * ease((tick + 9) / 8) * ease((move.active + 7 - tick) / 8);
		if (a < 0.01) return;
		fx.glow(tint, a * 0.73, point.x, point.y, point.z, last ? 0.34 : 0.21 + 0.12 * power);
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
		const kind = weaponMedium(f.id);
		this.path.points.length = this.count;
		for (let i = 0; i < this.count; i++) this.path.points[i] = this.history[i];
		if (blade && !fx.reducedMotion) {
			// Loft a translucent veil across the moving weapon. Each successive
			// trace loses energy sooner, so the tail closes to a point.
			this.inner.points.length = this.count;
			for (let i = 0; i < this.count; i++) this.inner.points[i] = this.grips[i];
			const strands = power > 0.4 || last ? 6 : 4;
			for (let i = 1; i <= strands; i++) {
				const along = i / strands;
				const rim = i === strands && f.weaponPerfect;
				const alpha = (1 - 0.65 * along) * (0.42 + 0.2 * power);
				fx.curve(
					tint,
					a * (rim ? 0.61 : alpha),
					rim ? light : kind,
					(this.count - 1) * 3,
					(u, v) => {
						const t = remaining * (1 - u) * (1 - 0.5 * along);
						this.inner.getPoint(t, grip);
						this.path.getPoint(t, v).lerp(grip, along * (0.43 + 0.18 * power));
						return (rim ? 0.016 : 0.087) * Math.sqrt(u) * unit((1 - u) * 9);
					}
				);
			}
		}
		for (const pass of [kind, light]) {
			fx.curve(tint, a * (pass === light ? 0.72 : 0.49), pass, (this.count - 1) * 3, (u, v) => {
				this.path.getPoint((1 - u) * remaining, v);
				return (
					(pass === light ? 0.027 : 0.097) *
					(last ? 1.45 : 1 + 0.58 * power) *
					Math.sqrt(u) *
					unit((1 - u) * 8)
				);
			});
		}
		// Two finer threads peel away from the main filament on a
		// finisher. They converge on the sampled tip, even in hitstop.
		if (last && this.count >= 3) {
			for (const side of [-1, 1])
				fx.curve(tint, a * 0.72, light, 21, (u, v) => {
					this.path.getPoint((1 - u) * remaining, v);
					const s = Math.sin(u * Math.PI);
					const r = side * s * 0.16;
					v.y += r * Math.sin(u * 4);
					v.z += r * Math.cos(u * 4);
					return 0.012 * s;
				});
		}
		if (this.count > 4 && (!blade || !fx.reducedMotion)) {
			const old = this.history[4];
			fx.spray(
				tint,
				unit((tick + held + 5) / 16),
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
