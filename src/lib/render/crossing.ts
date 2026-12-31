import type { Group } from 'three';
import type { Battle } from '../game/combat';
import type { Match } from '../game/types';
import { ease, unit } from './direction';

// The referee swaps the fighters on the contact tick. Keep the same
// handedness for the whole round and turn the mesh through half a circle.
// Each passes on its own side of the other, so extended limbs and weapons
// can stay aimed at the target through the hold.
export class Crossing {
	private frame = -Infinity;
	private round = 0;
	private mirror = 1;
	private facing = 1;
	private angle = 0;
	private x = 0;
	private start = -Infinity;
	private duration = 1;
	private from = 0;
	private offset = 0;
	private radius = 0;

	reset() {
		this.frame = -Infinity;
	}

	place(root: Group, m: Battle, index: number, portrait = 0) {
		const f = m.fighters[index];
		const gap = m.frame - this.frame;
		const fresh = gap < 0 || gap > 20 || m.round !== this.round || m.phase === 'ready';
		if (fresh) {
			this.start = -Infinity;
			this.angle = 0;
			this.mirror = f.facing;
		} else if (f.facing !== this.facing) {
			// A regular jump crosses the line gradually. Its root is already
			// moving correctly. Only orbit when a hit exchanged the positions.
			const delta = this.x - f.x;
			// Sudabeh's mirage has no hitstop. She emerges on the other
			// side at age 8 and must be at the target before the strike.
			const mirage = f.id === 'sudabeh' && f.action === 'down' && f.age >= 8 && f.age < 16;
			const swap = Math.abs(delta) > 0.45 && (m.freeze > 0 || m.phase === 'ko' || mirage);
			this.start = m.frame;
			this.duration = mirage ? 16 - f.age : swap ? Math.max(9, m.freeze) : 8;
			this.from = this.angle;
			this.offset = swap ? delta : 0;
			this.radius = swap ? Math.min(0.88, Math.abs(delta) * 0.5) : 0;
		}
		this.round = m.round;
		this.frame = m.frame;
		this.facing = f.facing;
		const t = unit((m.frame - this.start) / this.duration);
		const goal = this.mirror === f.facing ? 0 : Math.PI;
		// Light easing keeps the fastest part of the turn comfortably
		// below a quarter-turn per tick, even for a short confirm.
		const travel = t + 0.25 * (ease(t) - t);
		this.angle = this.from + (goal - this.from) * travel;
		this.x = f.x + this.offset * (0.5 + 0.5 * Math.cos(Math.PI * travel));
		const z = t === 1 ? 0 : this.mirror * this.radius * Math.sin(Math.PI * travel);
		root.position.set(this.x, f.y, z + f.z);
		root.scale.x = this.mirror * Math.abs(root.scale.x);
		// After turning, keep the near shoulder open to the portrait lens.
		const rival = m.fighters[1 - index];
		const aim = f.aimDepth ?? rival.z;
		const turn = -f.facing * Math.atan2(aim - f.z, Math.max(1.18, Math.abs(f.x - rival.x)));
		root.rotation.y =
			this.angle - f.facing * portrait * (this.angle / Math.PI) + turn * (1 - portrait);
	}
}

// The contact flash is emitted in simulation coordinates on the same tick
// as the exchange. Preserve its position between the two rendered bodies.
export function contactX(x: number, m: Match, actors: { model: { root: Group } }[]) {
	const [a, b] = m.fighters;
	const first = actors[0].model.root.position.x;
	const second = actors[1].model.root.position.x;
	if ((first === a.x && second === b.x) || a.x === b.x) return x;
	return first + ((x - a.x) / (b.x - a.x)) * (second - first);
}
