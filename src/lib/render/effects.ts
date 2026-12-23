import { roster } from '../game/roster';
import type { FighterState, GameEvent, Match } from '../game/types';

type Paint = CanvasRenderingContext2D;
const tau = Math.PI * 2;
const ivory = '#fffde0';
const gold = '#ffbe36';
const mint = '#7affdf';
const violet = '#cf65ff';
const limit = (x: number) => Math.max(0, Math.min(1, x));
function smooth(n: number) {
	const t = limit(n);
	return t * t * (3 - 2 * t);
}
function light(c: Paint, x: number, y: number, r: number, tint: string) {
	const g = c.createRadialGradient(x, y, 0, x, y, r);
	g.addColorStop(0, tint + 'f0');
	g.addColorStop(0.36, tint + '78');
	g.addColorStop(1, tint + '00');
	c.fillStyle = g;
	c.fillRect(x - r, y - r, r * 2, r * 2);
}
function rim(
	c: Paint,
	x: number,
	y: number,
	rx: number,
	ry: number,
	tint: string,
	width: number,
	angle = 0
) {
	c.beginPath();
	c.ellipse(x, y, rx, ry, angle, 0, tau);
	c.strokeStyle = tint;
	c.lineWidth = width;
	c.stroke();
}

function glint(c: Paint, x: number, y: number, r: number, tint: string) {
	c.beginPath();
	c.moveTo(x - r, y);
	c.quadraticCurveTo(x, y + 0.025 * r, x, y + r * 1.35);
	c.quadraticCurveTo(x, y + 0.025 * r, x + r, y);
	c.quadraticCurveTo(x, y - 0.025 * r, x, y - r * 1.35);
	c.quadraticCurveTo(x, y - 0.025 * r, x - r, y);
	c.fillStyle = tint;
	c.fill();
}

// A tapered crescent in fighter-local coordinates, with a split tip and a fine
// second filament. Positive bend curves upwards. All effect sizes are in metres.
function stroke(
	c: Paint,
	x: number,
	y: number,
	angle: number,
	len: number,
	bend: number,
	width: number,
	tint: string
) {
	if (len <= 0) return;
	c.save();
	c.translate(x, y);
	c.rotate(angle);
	const g = c.createLinearGradient(0, 0, len, 0);
	g.addColorStop(0, tint + '00');
	g.addColorStop(0.39, tint + 'af');
	g.addColorStop(0.8, tint);
	g.addColorStop(1, ivory);
	c.fillStyle = g;
	c.beginPath();
	c.moveTo(0, 0);
	c.quadraticCurveTo(len * 0.56, bend + width, len, 0);
	c.quadraticCurveTo(len * 0.76, bend * 0.47 - width * 0.65, len * 0.54, bend * 0.5 - width * 0.35);
	c.lineTo(len * 0.67, bend * 0.44 - width * 0.1);
	c.quadraticCurveTo(len * 0.34, bend * 0.48 - width * 0.6, 0, 0);
	c.fill();
	c.strokeStyle = ivory + 'c9';
	c.lineWidth = 0.011;
	c.beginPath();
	c.moveTo(len * 0.36, bend * 0.46);
	c.quadraticCurveTo(len * 0.72, bend * 0.6, len, 0);
	c.stroke();
	c.strokeStyle = g;
	c.lineWidth = 0.018;
	c.beginPath();
	c.moveTo(-0.08, 0.04);
	c.quadraticCurveTo(len * 0.56, bend + width * 1.7, len * 0.94, 0.05 + bend * 0.1);
	c.stroke();
	// Ragged flecks beside the brush leave a readable direction at small sizes.
	const flecks = Math.floor(len * 7);
	c.beginPath();
	for (let i = 1; i <= flecks; i++) {
		const u = i / (flecks + 1);
		const v = i % 2 ? -1 : 1;
		const x = u * len,
			y = 2 * u * (1 - u) * bend + v * width * (0.55 + ((i * 13) % 7) / 4);
		c.moveTo(x, y);
		c.lineTo(x + 0.035, y + 0.012);
		c.lineTo(x + 0.1, y + (2 * bend * (1 - 2 * u) * 0.1) / len);
	}
	c.fill();
	c.restore();
}

function astrolabe(c: Paint, x: number, y: number, r: number, t: number, tint: string) {
	c.save();
	c.translate(x, y);
	c.rotate(0.19);
	c.scale(0.44, 1);
	light(c, 0, 0, r * 1.3, tint);
	c.rotate(t * 2);
	rim(c, 0, 0, r, r, tint, 0.036);
	rim(c, 0, 0, r * 0.95, r * 0.95, ivory, 0.011);
	rim(c, 0, 0, r * 0.69, r * 0.69, tint, 0.023);
	for (let i = 0; i < 4; i++) {
		rim(c, 0, 0, r, r * 0.32, ivory, 0.012, (i * Math.PI) / 4);
	}
	for (let i = 0; i < 16; i++) {
		c.rotate(Math.PI / 8);
		glint(c, 0, r, i % 2 ? 0.036 : 0.092, ivory);
	}
	c.restore();
}

function trap(c: Paint, x: number, radius: number, life: number, snake: boolean) {
	c.save();
	c.translate(x, 0);
	const tint = snake ? '#acf62b' : violet;
	c.globalAlpha = limit(life * 5);
	c.save();
	c.scale(1, 0.145);
	light(c, 0, 0, radius * 1.35, tint);
	rim(c, 0, 0, radius, radius, tint, 0.06);
	rim(c, 0, 0, radius * 0.92, radius * 0.92, ivory, 0.024);
	c.rotate(life * 8);
	for (let i = 0; i < 3; i++) {
		c.rotate(tau / 3);
		stroke(c, -radius * 0.78, radius * 0.32, -0.58, radius * 1.5, radius, 0.16, tint);
	}
	c.restore();
	for (let i = 0; i < 12; i++) {
		const p = ((1 - life + i * 0.383) * 3) % 1;
		const px = radius * 0.76 * Math.cos(i * 2.4 + life * 4);
		const y = p * (snake ? 0.35 : 0.73);
		c.globalAlpha = limit(life * 5) * Math.sin(p * Math.PI);
		if (snake) glint(c, px, y, 0.04, tint);
		else {
			light(c, px, y, 0.26, violet);
			glint(c, px, y, 0.03, ivory);
		}
	}
	c.restore();
}

function superMove(c: Paint, f: FighterState, tint: string, p: number, t: number) {
	// The windup contracts into a point. The wave opens on the active frame
	// and stays aligned with the pose when a hit freezes the simulation.
	const release = smooth((p - 0.18) / 0.2);
	const core = 1 - smooth(p / 0.35);
	const tail = smooth((p - 0.4) / 0.48);
	const a = limit(p * 7) * limit((1 - p) * 3);
	c.globalAlpha = a;
	if (core > 0) {
		light(c, 0.18, 1, 0.6 * core, tint);
		rim(c, 0.18, 1, 0.77 * core, 0.77 * core, tint, 0.023);
		glint(c, 0.18, 1, 0.55 * core, ivory);
	}
	if (!release) return;
	switch (f.id) {
		case 'rostam': {
			stroke(c, 0.35, 0.07, 0, 3.35 * release, -0.15, 0.19, gold);
			// Seven cut amber stones, one for each trial.
			for (let i = 0; i < 7; i++) {
				const u = limit((p - 0.235 - i * 0.019) * 10) * (1 - smooth((p - 0.5 - i * 0.026) / 0.25));
				if (!u) continue;
				const h = (0.68 - 0.36 * Math.cos(i * 2.85)) * u;
				c.save();
				c.translate(0.46 + i * 0.43, 0);
				c.transform(1, 0, 0.31, 1, 0, 0);
				light(c, 0, 0.13, 0.4, gold);
				const amber = c.createLinearGradient(0, 0, 0, h);
				amber.addColorStop(0, '#8c3606');
				amber.addColorStop(0.63, '#ff9200');
				amber.addColorStop(1, ivory);
				c.fillStyle = amber;
				c.strokeStyle = gold;
				c.lineWidth = 0.023;
				c.beginPath();
				c.moveTo(-0.14, 0);
				c.lineTo(-0.13, h * 0.72);
				c.lineTo(0, h);
				c.lineTo(0.13, h * 0.7);
				c.lineTo(0.16, 0);
				c.closePath();
				c.fill();
				c.stroke();
				c.fillStyle = '#85310499';
				c.beginPath();
				c.moveTo(-0.14, 0);
				c.lineTo(-0.13, h * 0.72);
				c.lineTo(0, h);
				c.lineTo(-0.04, h * 0.62);
				c.closePath();
				c.fill();
				c.fillStyle = '#fff2ad99';
				c.beginPath();
				c.moveTo(0, h);
				c.lineTo(0.13, h * 0.7);
				c.lineTo(0.16, 0);
				c.lineTo(0.055, h * 0.63);
				c.closePath();
				c.fill();
				glint(c, 0, h * 0.57, 0.087, ivory);
				for (let j = 0; j < 4; j++) {
					const v = (i * 0.87 + j * 0.25 + p * 2) % 1;
					glint(c, 0.22 * Math.cos(i + j), h * 0.52 + v * 0.43, (1 - v) * 0.068, gold);
				}
				c.restore();
			}
			break;
		}
		case 'zahak': {
			const x = release * (2.27 + tail * 0.85);
			const y = 2.12 - 0.94 * release + tail * 0.31;
			const r = 0.32 * release * (1 - 0.86 * tail);
			light(c, x, y, 0.84, tint);
			c.fillStyle = '#140f20';
			c.beginPath();
			c.arc(x, y, r, 0, tau);
			c.fill();
			rim(c, x, y, r, r, tint, 0.045);
			rim(c, x, y, r * 1.1, r * 1.1, ivory, 0.012);
			c.save();
			c.translate(x, y);
			c.rotate(2 * t);
			for (let i = 0; i < 18; i++) {
				c.rotate(tau / 18);
				glint(c, r * 1.2, 0, r * (0.13 + 0.095 * Math.sin(t * 7 + i * 2)), i % 3 ? tint : ivory);
			}
			c.restore();
			for (let i = 0; i < 2; i++) {
				stroke(
					c,
					0.1,
					1.86,
					-0.2 - i * 0.13 + tail * 0.11,
					release * 3.2,
					(i === 0 ? 0.98 : -0.87) * (1 - tail),
					0.145,
					tint
				);
			}
			break;
		}
		case 'gordafarid': {
			for (let i = 0; i < 6; i++) {
				stroke(
					c,
					0.35,
					0.27,
					1.45 - i * 0.145 + 0.3 * tail,
					release * (2 - i * 0.105),
					0.58 - i * 0.22,
					0.123,
					i % 2 ? tint : gold
				);
			}
			light(c, 0.9, 1.73, 0.36, gold);
			glint(c, 0.9, 1.73, 0.2, ivory);
			break;
		}
		case 'ibn-sina': {
			const r = release * (3.04 + 0.66 * tail);
			c.save();
			c.translate(0, 1.06);
			c.scale(1, 0.4);
			c.globalAlpha = a * 0.7;
			light(c, 0, 0, r * 0.72, tint);
			c.globalAlpha = a;
			rim(c, 0, 0, r, r, tint, 0.053);
			rim(c, 0, 0, r * 0.98, r * 0.98, ivory, 0.014);
			for (let i = 0; i < 4; i++) {
				rim(c, 0, 0, r, r * 0.47, gold, 0.025, t * 0.5 + (i * tau) / 8);
			}
			c.restore();
			for (let i = 0; i < 12; i++) {
				const theta = t * 0.5 + (i * tau) / 12;
				glint(c, Math.cos(theta) * r, 1.06 + Math.sin(theta) * r * 0.4, i % 2 ? 0.12 : 0.05, ivory);
			}
			break;
		}
	}
}

function attack(c: Paint, f: FighterState) {
	const { action, progress: p, id, time: t } = f;
	const tint = roster[id].color;
	const extend = smooth((p - 0.12) / 0.24);
	const fade = limit((0.72 - p) * 4);
	const weight = extend * fade;
	if (action === 'super') {
		superMove(c, f, tint, p, t);
		return;
	}
	if (action === 'special' && (id === 'rostam' || id === 'ibn-sina')) {
		c.globalAlpha = (0.6 + 0.4 * extend) * limit((0.77 - p) * 5);
		if (id === 'ibn-sina') astrolabe(c, 0.83, 1.29, 0.72, t, mint);
		else {
			light(c, 0.58, 1.34, 0.43, gold);
			stroke(c, 0.29, 0.69, 1.48, 1.16, -0.53, 0.12, gold);
			glint(c, 0.59, 1.4, 0.15, ivory);
		}
		return;
	}
	if (!weight) return;
	c.globalAlpha = weight;
	if (action === 'punch') {
		stroke(c, 0.23, f.crouching ? 0.97 : 1.33, 0.1, 0.78 * extend, 0.105, 0.066, tint);
	} else if (
		action === 'kick' ||
		(id === 'gordafarid' && (action === 'forward' || action === 'special'))
	) {
		const low = f.crouching || action === 'forward';
		const flying = action === 'special';
		if (low) stroke(c, -0.42, 0.25, -0.023, 1.64 * extend, -0.37, 0.12, tint);
		else
			stroke(
				c,
				flying ? -0.25 : 0.16,
				flying ? 0.8 : 0.39,
				flying ? 0.22 : 0.66,
				(flying ? 1.58 : 1.26) * extend,
				-0.48,
				0.14,
				tint
			);
		if (flying) stroke(c, -0.53, 0.74, 0.26, 1.8 * extend, -0.57, 0.067, gold);
	} else if (action === 'special' && id === 'zahak') {
		stroke(c, 0.43, 1.68, -0.21, 2.04 * extend, 0.2, 0.06, tint);
		stroke(c, 0.66, 1.26, -0.05, 1.84 * extend, -0.21, 0.044, tint);
		light(c, 2.21 * extend, 1.2, 0.21, tint);
	} else if (action === 'forward' && id === 'rostam') {
		for (let i = 0; i < 4; i++) {
			stroke(
				c,
				-1.13,
				1.44 - i * 0.28,
				0.08 * i - 0.12,
				2.08 * extend,
				0.68 - i * 0.29,
				0.104,
				gold
			);
		}
		light(c, 0.84, 1.07, 0.27, gold);
	} else if (action === 'forward' && id === 'ibn-sina') {
		const q = smooth((p - 0.18) / 0.205);
		const x = 0.68 + 1.58 * q;
		const y = 1.26 * (1 - q) + Math.sin(q * Math.PI) * 0.43;
		light(c, x, y, 0.3, violet);
		glint(c, x, y, 0.095, ivory);
		stroke(c, 0.68, 1.26, -0.67, 2 * q, 0.77, 0.052, violet);
	} else if (action === 'forward' && id === 'zahak') {
		stroke(c, 0.2, 0.4, -0.18, 1.5 * extend, -0.31, 0.085, tint);
	}
}

type Burst = {
	start: number;
	duration: number;
	x: number;
	y: number;
	tint: string;
	size: number;
	dust: boolean;
};

function burst(c: Paint, b: Burst, p: number) {
	const fade = 1 - p;
	const size = b.size;
	c.save();
	c.translate(b.x, b.y);
	c.scale(size, size);
	const travel = 1 - fade * fade;
	if (b.dust) {
		c.globalAlpha = 0.62 * fade;
		rim(c, 0, 0.025, 0.24 + travel * 0.52, 0.05, b.tint, 0.026);
		for (let i = 0; i < 7; i++)
			light(c, (i - 3) * travel * 0.19, travel * (0.11 + 0.105 * Math.sin(i * 4.4)), 0.17, b.tint);
		c.restore();
		return;
	}
	c.globalAlpha = fade;
	if (p < 0.53) {
		const k = 1 - p / 0.53;
		c.globalAlpha = k;
		light(c, 0, 0, 0.52, b.tint);
		rim(c, 0, 0, 0.1 + 0.48 * travel, 0.1 + 0.48 * travel, ivory, 0.024 * k);
		c.save();
		c.rotate(0.36 + b.start);
		glint(c, 0, 0, 0.36 * k, ivory);
		c.restore();
	}
	// A deterministic fan of hand-tapered shards. No per-particle allocations,
	// random stream, timers or state updates during a draw.
	for (let i = 0; i < 22; i++) {
		const angle = i * 2.4 + b.start;
		const r = travel * (0.46 + (0.54 * ((i * 31 + b.start) % 23)) / 23);
		const len = fade * (0.12 + (0.33 * ((i * 47) % 29)) / 29);
		const dx = Math.cos(angle),
			dy = Math.sin(angle);
		const x = dx * r,
			y = dy * r - p * p * 0.32;
		const w = i % 3 ? 0.014 : 0.034;
		c.globalAlpha = fade;
		c.fillStyle = i % 3 ? b.tint : ivory;
		c.beginPath();
		c.moveTo(x - dy * w, y + dx * w);
		c.lineTo(x + dx * len, y + dy * len);
		c.lineTo(x + dy * w, y - dx * w);
		c.lineTo(x - dx * 0.12 * len, y - dy * 0.12 * len);
		c.fill();
	}
	c.restore();
}

export class Effects {
	private ctx: Paint;
	private bursts: Burst[] = [];
	private current?: Match['fighters'];
	constructor(canvas: HTMLCanvasElement) {
		const ctx = canvas.getContext('2d');
		if (!ctx) throw new Error('The effects layer requires Canvas 2D');
		this.ctx = ctx;
	}
	private reset(m: Match) {
		// The HUD takes shallow match snapshots. Only a fresh pair starts a new round.
		if (this.current !== m.fighters) {
			this.current = m.fighters;
			this.bursts.length = 0;
		}
	}
	event(e: GameEvent, m: Match): void {
		this.reset(m);
		const f = m.fighters[e.side];
		const dust = e.type === 'jump' || e.type === 'forward';
		const defense = e.type === 'block' || e.type === 'parry';
		const heavy = e.type === 'heavy' || e.type === 'ko' || e.type === 'parry';
		if (!dust && !defense && !heavy && e.type !== 'hit' && e.type !== 'perfect') return;
		const ko = e.type === 'ko';
		const center = e.type === 'perfect' || ko;
		this.bursts.push({
			start: m.frame,
			duration: heavy ? 23 : 14,
			x: center ? f.x : e.x,
			y: dust ? 0 : center ? 0.72 : e.y,
			tint: dust ? '#ffca81' : defense ? '#92eaff' : roster[f.id].color,
			size: heavy ? 1.05 : e.type === 'perfect' ? 0.62 : 0.82,
			dust
		});
	}
	draw(m: Match, originX: number, groundY: number, scale: number): void {
		this.reset(m);
		const c = this.ctx;
		c.clearRect(0, 0, c.canvas.width, c.canvas.height);
		c.save();
		c.setTransform(scale, 0, 0, -scale, originX, groundY);
		for (const f of m.fighters) {
			if (f.zone) trap(c, f.zone.x, f.zone.radius, f.zone.life, f.id === 'zahak');
			c.save();
			c.translate(f.x, f.y);
			c.scale(f.facing, 1);
			attack(c, f);
			c.restore();
		}
		for (let i = this.bursts.length - 1; i >= 0; i--) {
			const b = this.bursts[i];
			const age = (m.frame - b.start) / b.duration;
			if (age >= 1 || age < 0) this.bursts.splice(i, 1);
			else burst(c, b, age);
		}
		c.restore();
	}
}
