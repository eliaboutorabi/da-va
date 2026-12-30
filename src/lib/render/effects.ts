import type { Arena } from '../game/arenas';
import { type Group, Vector3 } from 'three';
import { Spells } from './spells';
import { contactX } from './crossing';
import { rand } from './trails';
import { roster } from '../game/roster';
import type { FighterId, GameEvent, Match, Side } from '../game/types';
import { finishImpact } from './finish-impact';
import { strikingPoint } from './weapon-wake';
import { ease, unit, type Shot } from './direction';
type Paint = CanvasRenderingContext2D;
const gold = '#ff952b';
const samples = Array.from({ length: 192 }, (_, i) => [
	rand(i),
	rand(i + 192),
	rand(i + 384),
	rand(i + 576)
]);

function bloom(c: Paint, x: number, y: number, w: number, h: number, tint: string, alpha: number) {
	if (w <= 0 || h <= 0 || alpha <= 0) return;
	c.save();
	c.translate(x, y);
	c.scale(w, h);
	const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
	g.addColorStop(0, tint);
	g.addColorStop(0.21, tint + 'a6');
	g.addColorStop(0.56, tint + '42');
	g.addColorStop(1, tint + '00');
	c.fillStyle = g;
	c.globalAlpha *= unit(alpha);
	c.fillRect(-1, -1, 2, 2);
	c.restore();
}
function atmosphere(c: Paint, m: Match, shot: Shot, reduced: boolean, venue: Arena['id']) {
	const w = c.canvas.width,
		h = c.canvas.height,
		t = m.frame / 60;
	const strength = reduced ? 0.22 : 1,
		rush = strength * shot.power;
	const vig = c.createRadialGradient(
		w * 0.5,
		h * 0.48,
		Math.min(w, h) * 0.24,
		w * 0.5,
		h * 0.48,
		Math.hypot(w, h) * 0.53
	);
	vig.addColorStop(0, '#08051200');
	vig.addColorStop(0.63, '#1007102b');
	vig.addColorStop(1, '#080611b5');
	c.fillStyle = vig;
	c.fillRect(0, 0, w, h);
	if (shot.opening) {
		const shadow = c.createLinearGradient(0, h * 0.58, 0, h * 0.94);
		shadow.addColorStop(0, '#07061300');
		shadow.addColorStop(1, '#070613a1');
		c.globalAlpha = shot.opening;
		c.fillStyle = shadow;
		c.fillRect(0, h * 0.58, w, h * 0.42);
	}
	if (rush) {
		c.globalAlpha = 0.67 * rush;
		const fall = c.createRadialGradient(
			w * 0.5,
			h * 0.5,
			h * 0.32,
			w * 0.5,
			h * 0.5,
			Math.max(w, h) * 0.69
		);
		fall.addColorStop(0, '#00000900');
		fall.addColorStop(1, shot.color);
		c.fillStyle = fall;
		c.fillRect(0, 0, w, h);
	}
	c.globalCompositeOperation = 'lighter';
	c.globalAlpha = strength;
	if (shot.burst) bloom(c, w * 0.5, h * 0.6, w * 0.8, h * 0.7, shot.color, 0.145 * shot.burst);
	const forge = venue === 'forge',
		garden = venue === 'isfahan',
		dust = venue === 'persepolis';
	if (shot.opening) {
		const side = shot.speaker === 0 ? 1 : -1;
		const tint = garden ? '#8be2ff' : dust ? '#ffcf84' : forge ? '#ff672b' : '#ffa658';
		// Grazing light at the edge of the lens. Follow the camera move with
		// a handful of defocused motes, away from the eyes and mouth.
		const edge = w * (0.5 - side * (0.34 + 0.17 * shot.take));
		bloom(c, edge, h * 0.07, w * 0.48, h * 0.83, tint, shot.opening * 0.31);
		for (let i = 0; i < 24; i++) {
			const [a, b, d, g] = samples[i];
			const p = (a + t * (0.11 + d * 0.16)) % 1;
			const x = w * ((b + 0.27 * g * shot.yaw + 1) % 1);
			const y = h * (1 - p);
			const r = h * (0.006 + g * g * 0.024);
			const alpha = Math.sin(Math.PI * p) * shot.opening * ease((Math.abs(x / w - 0.5) - 0.18) * 6);
			bloom(c, x, y, r, r, tint, alpha * 0.47);
		}
	}
	const speed = forge ? 1.8 : garden ? 0.28 : dust ? 0.57 : 1;
	for (let i = 0; i < (rush ? 112 : forge ? 80 : 44); i++) {
		const [a, b, d, g] = samples[i];
		const p = (a + t * speed * (0.064 + 0.11 * g)) % 1;
		const x =
				w * ((b + p * (forge ? 0.14 : dust ? 0.85 : 0.43) + 0.017 * Math.cos(t * 2 + d * 9)) % 1),
			y = h * (garden ? 0.81 - 0.49 * p + 0.05 * Math.sin(t + d * 21) : 0.93 - p * 0.85);
		const r = h * (0.0008 + d * d * 0.0018);
		c.globalAlpha = strength * (0.64 + 0.28 * Math.sin(g * 32 + t * 5)) * Math.sin(p * Math.PI);
		c.fillStyle = rush
			? shot.color
			: garden
				? '#fff29a'
				: dust
					? '#ffe4c277'
					: forge
						? '#ff7637'
						: g > 0.5
							? '#ffa84d'
							: '#f9d291';
		c.fillRect(x, y, r, r * (forge ? 3 + g : 0.7 + g));
		if (garden || i % 5 === 0) bloom(c, x, y, r * 5, r * 5, rush ? shot.color : gold, 0.48);
	}
}

type Burst = {
	contact?: Side;
	finisher?: FighterId;
	start: number;
	duration: number;
	x: number;
	y: number;
	tint: string;
	size: number;
	dust: boolean;
	dodge: boolean;
	guard: boolean;
	dir: number;
};
export class Effects extends Spells {
	private ctx: Paint;
	private point = new Vector3();
	private bursts: Burst[] = [];
	private current?: Match['fighters'];
	constructor(
		canvas: HTMLCanvasElement,
		private venue: Arena['id'] = 'damavand'
	) {
		super();
		const ctx = canvas.getContext('2d');
		if (!ctx) throw new Error('The effects layer requires Canvas 2D');
		this.ctx = ctx;
	}
	reset() {
		this.current = undefined;
		this.bursts.length = 0;
	}
	private sync(m: Match) {
		// The HUD takes shallow match snapshots. Only a fresh pair starts a new round.
		if (this.current !== m.fighters) {
			this.current = m.fighters;
			this.bursts.length = 0;
		}
	}
	event(e: GameEvent, m: Match): void {
		this.sync(m);
		const f = m.fighters[e.side];
		const dust = e.type === 'jump' || e.type === 'forward';
		const defense = e.type === 'block' || e.type === 'parry';
		const heavy = e.type === 'heavy' || e.type === 'ko' || e.type === 'parry' || e.punish;
		if (!dust && !defense && !heavy && e.type !== 'hit' && e.type !== 'perfect') return;
		const ko = e.type === 'ko';
		const center = e.type === 'perfect' || ko;
		const strike =
			(f.technique || e.action === 'weapon') && (e.type === 'hit' || e.type === 'heavy');
		this.bursts.push({
			contact: e.type === 'hit' || e.type === 'heavy' ? e.side : undefined,
			finisher: strike && (f.chainStep === 3 || f.weaponPerfect) ? f.id : undefined,
			start: m.frame,
			duration: heavy ? 24 : 15,
			dir: f.facing,
			x: center ? f.x : e.x,
			y: dust ? 0 : center ? 0.72 : e.y,
			tint: dust ? '#ffca81' : defense ? '#92eaff' : e.punish ? '#ffbc52' : roster[f.id].color,
			guard: defense,
			dodge: e.type === 'parry' && e.action === 'dash',
			size: strike && f.weaponPerfect ? 1.23 : heavy ? 1.05 : e.type === 'perfect' ? 0.62 : 0.82,
			dust
		});
	}
	draw(
		m: Match,
		shot: Shot,
		reduced: boolean,
		compact: boolean,
		actors: { model: { root: Group } }[]
	) {
		this.sync(m);
		const c = this.ctx;
		c.clearRect(0, 0, c.canvas.width, c.canvas.height);
		c.save();
		atmosphere(c, m, shot, reduced, this.venue);
		c.restore();

		// Leave space for both attacks and impact sparks in a simultaneous super.
		this.begin(m.frame / 60, reduced, compact || m.fighters.every((f) => f.action === 'super'));
		this.props.hide();
		for (let i = 0; i < m.fighters.length; i++) {
			const f = m.fighters[i];
			this.origin(f.x, f.facing);
			this.cast(f, m.fighters[1 - i], shot, actors[i].model.root, i);
		}
		for (let i = this.bursts.length - 1; i >= 0; i--) {
			const b = this.bursts[i],
				age = (m.frame - b.start) / b.duration;
			if (age >= 1 || age < 0) {
				this.bursts.splice(i, 1);
				continue;
			}
			// Input can advance several ticks between draws. Latch the
			// first rendered contact, then let the sparks leave the limb.
			if (b.contact !== undefined) {
				const side = b.contact;
				const f = m.fighters[side];
				b.x = contactX(b.x, m, actors);
				if (f.technique && strikingPoint(f, actors[side].model.root, this.point)) {
					b.x += Math.max(-0.19, Math.min(0.19, this.point.x - b.x));
					b.y = this.point.y;
				}
				b.contact = undefined;
			}
			this.origin(b.x, b.dir);
			this.burst(b, age);
			if (b.finisher && !reduced) finishImpact(this, b.finisher, b.tint, b.y, age);
		}
		this.end();
	}
	private burst({ dust, dodge, size, y, tint, guard }: Burst, p: number) {
		const t = 0.08 + 0.91 * p,
			fade = (1 - p) ** 2;
		if (dust || dodge) {
			this.glow(tint, 0.35 * fade, 0, 0.04, 0, 0.47 + p, 0.11);
			this.spray(tint, t, 24, 0, 0.015, 0, 0.85, 0.56, -0.6, 0.98, 0.72);
			return;
		}
		const w = size * fade;
		// Keep the contact flash above the surface, then launch the sparks through
		// the surrounding volume. Backward fragments disappear behind the body.
		if (guard) {
			for (const side of [-1, 1]) {
				const r = size * (0.17 + 0.37 * p);
				this.arc(
					tint,
					fade,
					0.068,
					side * 0.042,
					y + r,
					-0.24,
					side * 0.042,
					y - r,
					0.33,
					side * 0.048,
					0.21
				);
				this.arc(
					'#f1ffff',
					fade,
					0.031,
					0,
					y - r * 0.45,
					0.23,
					-0.39,
					y + r * side,
					0.18,
					0.18 * side
				);
			}
		} else {
			for (let i = 0; i < 7; i++) {
				const a = i * 2.4;
				const r = (0.21 + rand(i + 7) * 0.31) * size;
				const z = 0.37 * Math.cos(a * 3);
				this.arc(
					i % 2 ? tint : '#fff9cd',
					fade * 0.77,
					0.033,
					0,
					y,
					0.26,
					r * Math.cos(a),
					y + r * Math.sin(a),
					z
				);
			}
		}
		this.glow(tint, 1.09, 0, y, 0.28, w * 0.44);
		this.glow('#fff8df', 1.9, 0, y, 0.33, w * 0.15);
		this.spray(tint, t, Math.round(size * 46), 0, y, 0.22, 1.27 * size, 0.91, 0.42, 1.34, 1.32);
		this.spray(guard ? '#92d6ff' : '#ffecc7', t, 12, 0, y, 0.28, 0.91, -0.54, 0.46, 0.8);
	}
}
