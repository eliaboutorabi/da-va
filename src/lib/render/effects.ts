import type { Arena } from '../game/arenas';
import type { Group } from 'three';
import { Spells } from './spells';
import { type Contact, contact, contactLight, placeContact, scatter } from './contact';
import { rand } from './trails';
import type { GameEvent, Match } from '../game/types';
import { finishImpact } from './finish-impact';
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

export class Effects extends Spells {
	private ctx: Paint;
	private bursts: Contact[] = [];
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
		const b = contact(e, m);
		if (b) this.bursts.push(b);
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
		let light: Contact | undefined;
		let peak = 0;
		for (let i = this.bursts.length - 1; i >= 0; i--) {
			const b = this.bursts[i],
				ticks = m.frame - b.start;
			if (ticks < 0 || ticks >= b.duration) {
				this.bursts.splice(i, 1);
				continue;
			}
			placeContact(b, m, actors);
			const { x, y } = b.point;
			const age = ticks / b.duration;
			this.origin(x, b.dir);
			if (b.dust) {
				const fade = (1 - age) ** 2;
				this.glow('#ffca81', 0.35 * fade, 0, 0.04, 0, 0.47 + age, 0.11);
				this.spray('#ffca81', 0.08 + 0.91 * age, 24, 0, 0.015, 0, 0.85, 0.56, -0.6, 0.98, 0.72);
			} else if (b.perfect) {
				this.glow(b.tint, 1 - age, 0, y, 0.3, 0.32 + age * 0.22);
			} else {
				const intensity = contactLight(b, ticks);
				if (intensity > peak) {
					light = b;
					peak = intensity;
				}
				scatter(this, b, ticks, compact);
				if (b.finisher && !reduced) finishImpact(this, b.finisher, b.tint, y, age);
			}
		}
		this.end();
		return light;
	}
}
