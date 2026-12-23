import type { Arena } from '../game/arenas';
import { roster } from '../game/roster';
import type { FighterState, FighterId, GameEvent, Match } from '../game/types';
import { ease, unit, type Shot } from './direction';
type Paint = CanvasRenderingContext2D;
const tau = Math.PI * 2,
	white = '#fffce7',
	gold = '#ff952b';
function noise(i: number) {
	const v = Math.sin(732.31 * i + 327) * 9412.99;
	return v - Math.floor(v);
}
const samples = Array.from({ length: 192 }, (_, i) => [
	noise(i),
	noise(i + 192),
	noise(i + 384),
	noise(i + 576)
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
function flare(c: Paint, x: number, y: number, r: number, tint: string) {
	bloom(c, x, y, r * 1.55, r * 0.91, tint, 0.62);
	bloom(c, x, y, r * 2.65, r * 0.084, tint, 0.92);
	bloom(c, x, y, r * 0.51, r * 0.34, white, 0.94);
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
	if (rush) {
		c.translate(w / 2, h * 0.52);
		c.strokeStyle = shot.color;
		for (let i = 0; i < 134; i++) {
			const [a, b, d, r] = samples[i];
			const p = (d + t * 1.67) % 1,
				x = w * Math.cos(tau * b),
				y = h * Math.sin(tau * b),
				start = 0.58 - 0.38 * p;
			c.globalAlpha = rush * 0.35 * Math.sin(p * Math.PI);
			c.lineWidth = (0.00039 + 0.001 * r) * h;
			c.beginPath();
			c.moveTo(x * start, y * start);
			c.lineTo(x * (start + 0.26 * a), y * (start + 0.26 * a));
			c.stroke();
		}
	}
}

// Derive velocities analytically so sparks shorten at the apex and turn back towards the floor.
function spray(
	c: Paint,
	x: number,
	y: number,
	tint: string,
	p: number,
	n: number,
	dx: number,
	dy: number,
	r: number,
	gravity: number
) {
	if (p <= 0 || p >= 1) return;
	c.save();
	const t = p * (1.62 - 0.62 * p),
		fade = unit((1 - p) * 2),
		alpha = c.globalAlpha;
	for (let i = 0; i < n; i++) {
		const [a, b, d, g] = samples[i];
		const vx = dx + Math.cos(a * tau) * b * r,
			vy = dy + Math.sin(a * tau) * b * r;
		const u = x + t * vx,
			v = y + t * vy - gravity * p * p;
		if (v < -0.12) continue;
		const len = (0.012 + 0.09 * g * g) * fade;
		c.globalAlpha = alpha * fade * (0.38 + 0.62 * d);
		c.strokeStyle = d > 0.74 ? white : tint;
		c.beginPath();
		c.moveTo(u, v);
		c.lineTo(u - len * vx, v - len * (vy - 2 * gravity * p));
		c.lineWidth = 0.0026 + 0.009 * d * d;
		c.stroke();
		if (i % 7 === 0) bloom(c, u, v, 0.053, 0.053, tint, 0.57);
	}
	c.restore();
}

function arc(
	c: Paint,
	tint: string,
	x: number,
	y: number,
	ex: number,
	ey: number,
	bend: number,
	width: number,
	t: number,
	twist = 0
) {
	const length = Math.hypot(ex - x, ey - y);
	if (length < 0.015) return;
	c.save();
	c.translate(x, y);
	c.rotate(Math.atan2(ey - y, ex - x));
	const g = c.createLinearGradient(0, 0, length, 0);
	g.addColorStop(0, tint + '00');
	g.addColorStop(0.26, tint);
	g.addColorStop(0.83, white);
	g.addColorStop(1, tint + '6e');
	const alpha = c.globalAlpha;
	for (let i = 0; i < 12; i++) {
		const [a, b, d] = samples[i];
		c.strokeStyle = i < 4 ? tint : g;
		c.lineWidth = width * (i < 4 ? 0.95 - i * 0.21 : 0.022 + b * 0.041);
		c.globalAlpha = alpha * (i < 4 ? 0.094 : a * 0.67 + 0.18);
		c.beginPath();
		for (let j = 0; j <= 30; j++) {
			const u = j / 30,
				envelope = u * (1 - u) * 4;
			const offset =
				twist * Math.sin(t * 7 + u * tau * 1.21) +
				width *
					((d - 0.5) * 1.48 +
						Math.sin(a * 8 + u * 16 - t * 17) * 0.14 +
						Math.cos(b * 9 + u * 39 + t * 15) * 0.057);
			c.lineTo(length * u, envelope * (bend + offset));
		}
		c.stroke();
	}
	c.restore();
}

function ripple(
	c: Paint,
	tint: string,
	x: number,
	y: number,
	r: number,
	tilt: number,
	turn: number
) {
	if (!r) return;
	c.save();
	c.translate(x, y);
	c.rotate(turn);
	c.scale(1, tilt);
	const g = c.createRadialGradient(0, 0, 0, 0, 0, r);
	g.addColorStop(0, tint + '00');
	g.addColorStop(0.69, tint + '08');
	g.addColorStop(0.915, tint + '36');
	g.addColorStop(0.967, tint + 'da');
	g.addColorStop(0.975, white);
	g.addColorStop(0.995, tint + '58');
	g.addColorStop(1, tint + '00');
	c.fillStyle = g;
	c.fillRect(-r, -r, 2 * r, 2 * r);
	c.restore();
}

function trap(c: Paint, x: number, r: number, life: number, id: FighterId) {
	const tint = id === 'ibn-sina' ? '#ac61ff' : roster[id].color;
	c.save();
	c.translate(x, 0);
	c.globalAlpha = unit(life * 6);
	bloom(c, 0, 0.01, r * 1.25, 0.14, tint, 0.75);
	ripple(c, tint, 0, 0.02, r, 0.16, 0);
	for (let i = 0; i < 22; i++) {
		const [a, b, d] = samples[i],
			p = (d + 1 - life) % 1;
		const y = p * (id === 'zahak' ? 0.48 : 1.01);
		const u = Math.sin(life * 5 + a * 6) * r * (0.53 + 0.45 * b);
		bloom(c, u, y, 0.22, 0.26, tint, 0.22 * (1 - p));
		bloom(c, u, y, 0.018, 0.041, white, 1 - p);
	}
	c.restore();
}

function ultimate(c: Paint, f: FighterState, shot: Shot, tint: string, gap: number) {
	const { progress: p, id, time: t } = f;
	const build = unit(shot.charging),
		release = ease((p - 0.18) / 0.22);
	c.globalAlpha = unit((0.95 - p) * 2.68);
	const overhead = id === 'div-e-sepid' || id === 'rostam' || id === 'kaveh';
	const x = overhead ? 0.16 : 0.59,
		y = overhead ? 1.89 : 1.19;
	if (p < 0.34) {
		const q = 1 - p / 0.34;
		c.save();
		c.globalAlpha = build * q;
		for (let i = 0; i < 3; i++) {
			const r = 0.35 + 0.66 * (((1 - build) * 0.92 + i * 0.33 + 0.1) % 1),
				angle = (i - 1) * 2.09 + build;
			arc(c, tint, x + r * Math.cos(angle), y + r * Math.sin(angle), x, y, 0.26, 0.099, build);
		}
		flare(c, x, y, 0.34 * build, tint);
		spray(c, x, y, tint, 0.83 - 0.7 * build, 78, 0, 0, 1.36, 0);
		c.restore();
	}
	if (!release) return;
	const tail = ease((p - 0.4) / 0.53);
	const front = release * (3.35 + 0.55 * tail);
	const age = unit((p - 0.23) * 1.51);
	switch (id) {
		case 'rostam':
		case 'kaveh': {
			const forge = id === 'kaveh';
			if (forge) arc(c, '#ff7134', -0.44, 2.42, 0.91, 0.08, 0.73, 0.24, t);
			ripple(c, tint, 0.49, 0.045, front * 0.92, 0.089, 0);
			for (let i = 0; i < 7; i++) {
				const q = unit((p - 0.206 - 0.016 * i) * 2.03),
					u = 0.55 + 0.428 * i;
				const h = (forge ? 1.39 : 0.88) * (1.28 + Math.cos(8 * i) * 0.53);
				spray(c, u, 0.02, i % 3 ? tint : white, q, 27, 0.38, h, 0.85, 1.55);
				bloom(c, u, 0.12, 0.44, 0.63, tint, 0.5 * Math.sin(q * Math.PI));
			}
			arc(c, tint, 0.22, 0.18, front, 0.1, -0.03, 0.154, t);
			flare(c, front, 0.135, 0.51 * (1 - tail), tint);
			break;
		}
		case 'zahak': {
			for (const s of [-1, 1]) {
				const travel = ease((p - (s > 0 ? 0.16 : 0.29)) / 0.19);
				if (!travel) continue;
				const u = Math.min(3.54, gap - 0.14) * travel,
					v = 1.42 + 0.12 * s + 0.06 * Math.sin(t * 12 + s * 2),
					width = Math.min(1, gap * 0.32);
				arc(
					c,
					tint,
					s > 0 ? -0.32 : 0.24,
					s > 0 ? 2.26 : 2.04,
					u,
					v,
					(s > 0 ? 0.47 : 0.12) * width,
					0.121,
					t,
					0.17 * width * s
				);
				spray(c, u, v, tint, age, 41, 0.74, 0.3, 0.8, 0.75);
				bloom(c, u, v, 0.29, 0.22, tint, 0.55);
			}
			break;
		}
		case 'gordafarid':
			for (let i = 0; i < 4; i++) {
				const u = 0.83 - i * 0.37;
				arc(
					c,
					i % 2 ? tint : gold,
					-0.61,
					-f.y + 0.06,
					u,
					2.21 * release,
					-0.74 + 0.13 * i,
					0.16,
					t
				);
			}
			spray(c, 0.78, 0.21, gold, age, 120, 0.18, 1.6, 1.25, 0.62);
			break;
		case 'ibn-sina':
			for (let i = 0; i < 4; i++)
				ripple(
					c,
					i % 2 ? tint : gold,
					0,
					1,
					front * (1 - 0.067 * i),
					0.28 + i * 0.08,
					(i - 2) * 0.186 + t * 0.11
				);
			spray(c, 0.36, 1, tint, age, 98, 1, 0, 2.71, 0);
			break;
		case 'anahita':
			for (let i = 0; i < 4; i++) {
				const u = 0.4 + i * 0.86,
					q = unit((p - 0.18 - i * 0.044) * 2.3);
				if (q < 0.055 || q > 0.975) continue;
				const h = Math.sin(q * 3.14) * 2.18;
				arc(c, tint, u - 0.64, 0.12, u + 0.36, h, -0.53 * h, 0.236, t);
				spray(c, u, 0.21, '#a5edff', q, 48, 0.34, 2.22, 1.19, 1.91);
				ripple(c, tint, u, 0.045, q * 1.4, 0.107, 0);
			}
			break;
		case 'div-e-sepid':
			arc(c, tint, 0.12, 2.51, 1.92, 2.36 - 2.22 * release, 0.41, 0.29, t);
			bloom(c, 1.72, 0.13, 1.92, 1.37, tint, 0.47 * release);
			spray(c, 1.68, 0.14, tint, age, 177, 0.32, 1.38, 1.98, 1.69);
			break;
		case 'sudabeh':
			for (const s of [-1, 1]) {
				const u = 1.12 + s * (1.65 - 1.1 * ease(p * 1.75));
				arc(c, tint, u, 0.12, u - 0.52 * s, release * 3.04, s * 0.44, 0.2, t, 0.22 * s);
				spray(c, u, 0.23, s < 0 ? tint : gold, age, 104, -0.25 * s, 2.66, 1.52, 1.39);
				flare(c, u, 0.17, 0.54, gold);
			}
	}
}

// Time the silhouette and the leading edge of each effect to the move's active frames.
function downStrike(c: Paint, f: FighterState, tint: string) {
	const { id, progress: p, time: t } = f;
	const drive = ease((p - 0.13) / 0.31);
	const shock = unit((p - 0.39) / 0.52);
	c.globalAlpha = unit(p * 9) * unit((0.92 - p) * 3);
	switch (id) {
		case 'rostam': {
			const r = 0.14 + 2.1 * ease((p - 0.32) / 0.26);
			bloom(c, 0.36, 0.055, r, 0.19, tint, 0.57);
			ripple(c, tint, 0.36, 0.025, r, 0.09, 0);
			if (p > 0.26) arc(c, gold, 0.35, 0.1, 0.34 + r, 0.07, 0.095, 0.07, t, 0.05);
			spray(c, 0.38, 0.065, tint, shock, 86, 1.75, 0.57, 1.23, 1.76);
			break;
		}
		case 'zahak':
			for (let i = 0; i < 2; i++) {
				const l = ease((p - 0.14 * i - 0.06) / 0.23);
				if (!l) continue;
				const x = 0.29 + l * (1.08 - i * 0.27),
					y = 0.64 + l * (1.36 + i * 0.27);
				arc(c, tint, 0.37, 0.51, x, y, i ? 0.38 : -0.41, 0.073, t, 0.1);
				spray(c, x, y, tint, unit((p - 0.12 * i - 0.13) * 1.55), 25, 0.18, 0.32, 0.46, 0.62);
			}
			break;
		case 'gordafarid':
			arc(c, tint, -0.46, 0.27, 1.54 * drive, 0.36 + 1.14 * drive, 0.82, 0.107, t, 0.075);
			arc(c, gold, -0.27, 0.27, 1.53 * drive, 0.32 + 1.03 * drive, 0.64, 0.04, t, 0.05);
			spray(c, 1.33, 1.37, tint, shock, 48, 0.28, 0.18, 0.95, 0.75);
			break;
		case 'ibn-sina':
			for (let i = 0; i < 3; i++)
				ripple(
					c,
					tint,
					1.89 - 1.23 * drive,
					1.14,
					0.2 + 0.17 * i,
					0.41,
					t * 0.058 + (Math.PI * i) / 3
				);
			bloom(c, 0.63, 1.14, 0.42, 0.42, tint, 0.54 * drive);
			for (let i = 0; i < 2; i++)
				arc(c, tint, 1.98, 0.94 + i * 0.38, 0.51, 1.17, i ? 0.17 : -0.28, 0.05, t, 0.15);
			spray(c, 1.78, 1.05, tint, p, 42, -1.33, 0.26, 0.48, 0.26);
			break;
		case 'kaveh':
		case 'div-e-sepid': {
			const frost = id === 'div-e-sepid';
			const fall = ease((p - 0.27) / 0.2);
			const x = 0.73 + 0.8 * fall,
				y = 2.23 - (frost ? 1.94 : 1.56) * fall;
			arc(c, tint, -0.23, 1.96, x, y, 0.64, 0.11, t, 0.04);
			bloom(c, x, y, 0.52, 0.62, tint, 0.67);
			spray(c, 1.38, 0.32, tint, shock, 75, 0.42, 1.4, 1.67, 1.51);
			break;
		}
		case 'anahita': {
			const y = -f.y + 0.05,
				top = 2.24 * ease(p * 3.4);
			for (let i = 0; i < 3; i++)
				arc(
					c,
					tint,
					0.06 + i * 0.19,
					y,
					0.84 + i * 0.26,
					top - 0.13 * i,
					0.48 - 0.35 * i,
					0.097,
					t,
					0.16
				);
			spray(c, 0.42, y, tint, p, 90, 0.47, 3.69, 1.48, 2.51);
			ripple(c, tint, 0.41, y, drive, 0.11, 0);
			break;
		}
		case 'sudabeh':
			for (let i = 0; i < 4; i++) {
				const spin = t * 0.26 + (i * Math.PI) / 2;
				const x = 0.68 * Math.sin(spin);
				arc(c, tint, x, 0.04, -x + 0.26 * drive, 2.02, 0.83 * Math.cos(spin), 0.12, t, 0.12);
			}
			spray(c, 0, 0.48, tint, p, 82, 0.22, 1.43, 1.39, 0.42);
			if (p > 0.27) arc(c, '#ff9270', 0.12, 1.54, 1.56 * drive, 0.91, -0.22, 0.07, t);
			break;
	}
}

function attack(c: Paint, f: FighterState, shot: Shot, gap: number) {
	const { action, id, progress: p, time: t } = f,
		tint = roster[id].color;
	if (action === 'super') return ultimate(c, f, shot, tint, gap);
	if (f.chill > 0) bloom(c, 0, 0.15, 0.59, 0.41, '#87d6ff', 0.44);
	if (action === 'down') return downStrike(c, f, tint);
	const reach = ease((p - 0.115) / 0.26),
		life = reach * unit((0.78 - p) * 4);
	if (!life) return;
	c.globalAlpha = life;
	const forward = action === 'forward';
	if (forward || action === 'special') {
		const u = forward ? 2.46 * reach : 0.77;
		if (!forward && ['rostam', 'ibn-sina', 'kaveh', 'sudabeh'].includes(id)) {
			for (let i = 0; i < 3; i++) arc(c, tint, 0.48, 0.51, 0.4, 1.89, -0.41, 0.128, t + i);
			spray(c, 0.8, 1.13, tint, p, 48, 0, 0.16, 0.86, 0.25);
		} else if (id === 'div-e-sepid') {
			spray(c, 0.29, 1.61, tint, p, 130, forward ? 2.52 : 0.95, -0.32, 1.08, 0.52);
			if (forward)
				for (let i = 0; i < 6; i++)
					bloom(
						c,
						0.29 + (u * i) / 6,
						1.58 - 0.06 * i,
						0.26 + 0.09 * i,
						0.17 + 0.11 * i,
						tint,
						0.19
					);
		} else if (id === 'anahita') {
			arc(c, tint, -0.56, 0.12, u, 0.12, 0.19, 0.17, t, 0.14);
			spray(c, 0, 0.02, tint, p, 60, forward ? 2.86 : 1.37, 0.63, 0.74, 0.83);
		} else if (id === 'zahak' && !forward) {
			const fang = reach * Math.min(gap - 0.09, 2.6);
			arc(c, tint, -0.35, 1.92, fang, 1.34, 0.34, 0.079, t);
			spray(c, fang, 1.25, tint, p, 31, 0.31, 0.23, 0.53, 0.46);
		} else if (id === 'kaveh' || (id === 'gordafarid' && !forward)) {
			arc(c, tint, -0.24, 0.12, 1.06, 1.84, -0.55, 0.18, t);
			spray(c, 0.63, 0.3, tint, p, 48, 0.64, 1.25, 0.81, 0.41);
		} else if (id === 'rostam') {
			for (let i = 0; i < 4; i++)
				arc(c, gold, -1.3, 0.47 + i * 0.24, 0.95, 1.09, 0.5 - i * 0.24, 0.065, t);
		} else if (id === 'gordafarid') {
			arc(c, tint, -0.41, 0.28, 1.46, 0.24, -0.28, 0.115, t);
		} else {
			arc(c, id === 'ibn-sina' ? '#ae64ff' : tint, 0.28, 1.26, u, 0.12, 0.49, 0.098, t);
		}
		return;
	}
	// Keep ordinary moves readable even when a long juggle fills the screen.
	c.globalAlpha = life * (f.perfect ? 0.61 : 0.24);
	if (action === 'kick' || action === 'roundhouse') {
		const h = f.crouching ? 0.28 : 1.3;
		arc(
			c,
			white,
			-0.2,
			action === 'roundhouse' ? 1.93 : 0.35,
			1.3 * reach,
			h,
			action === 'roundhouse' ? 0.46 : -0.31,
			0.071,
			t
		);
	} else if (action === 'uppercut') arc(c, white, 0.42, 0.62, 0.84, 1.81, -0.23, 0.102, t);
	else if (action === 'cross') arc(c, tint, 0.17, 1.21, 1.21, 1.44, 0.18, 0.07, t);
}
type Burst = {
	start: number;
	duration: number;
	x: number;
	y: number;
	tint: string;
	size: number;
	dust: boolean;
	dodge: boolean;
	dir: number;
};
function burst(c: Paint, b: Burst, p: number) {
	const r = b.size,
		fade = 1 - p;
	c.save();
	c.translate(b.x, b.y);
	c.scale(r * b.dir, r);
	if (b.dodge) {
		// Wind peels away from the strike. A miss has no impact flash.
		c.globalAlpha = fade * fade;
		for (let i = 0; i < 3; i++) {
			const h = (i - 1) * 0.16;
			arc(c, b.tint, 0.45 - p, h, -0.58 - 0.78 * p, h + 0.065, h * 0.48 - 0.09, 0.046, p);
		}
		spray(c, 0, 0, b.tint, 0.1 + p * 0.9, 24, -1.06, 0.08, 0.48, 0.29);
	} else if (b.dust) {
		for (let i = 0; i < 10; i++) {
			const [a, d, g] = samples[i];
			bloom(c, (a - 0.5) * 1.39 * p, d * 0.26 * p, 0.24, 0.22 * g + 0.05, '#bf9162', 0.21 * fade);
		}
	} else {
		flare(c, 0, 0, fade ** 3 * 0.73, b.tint);
		spray(c, 0, 0, b.tint, 0.1 + p * 0.9, 69, 0.31, 0.18, 1.31, 0.44);
		spray(c, 0, 0, white, 0.05 + p * 0.95, 21, 0.58, 0.07, 0.69, 0.22);
	}
	c.restore();
}

export class Effects {
	private ctx: Paint;
	private bursts: Burst[] = [];
	private current?: Match['fighters'];
	constructor(
		canvas: HTMLCanvasElement,
		private venue: Arena['id'] = 'damavand'
	) {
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
		const heavy = e.type === 'heavy' || e.type === 'ko' || e.type === 'parry' || e.punish;
		if (!dust && !defense && !heavy && e.type !== 'hit' && e.type !== 'perfect') return;
		const ko = e.type === 'ko';
		const center = e.type === 'perfect' || ko;
		this.bursts.push({
			start: m.frame,
			duration: heavy ? 24 : 15,
			dir: f.facing,
			x: center ? f.x : e.x,
			y: dust ? 0 : center ? 0.72 : e.y,
			tint: dust ? '#ffca81' : defense ? '#92eaff' : e.punish ? '#ffbc52' : roster[f.id].color,
			dodge: e.type === 'parry' && e.action === 'dash',
			size: heavy ? 1.05 : e.type === 'perfect' ? 0.62 : 0.82,
			dust
		});
	}
	draw(
		m: Match,
		originX: number,
		groundY: number,
		scale: number,
		shot: Shot,
		reduced: boolean
	): void {
		this.reset(m);
		const c = this.ctx;
		c.clearRect(0, 0, c.canvas.width, c.canvas.height);
		c.save();
		atmosphere(c, m, shot, reduced, this.venue);
		c.restore();
		c.save();
		c.globalCompositeOperation = 'lighter';
		c.setTransform(scale, 0, 0, -scale, originX, groundY);
		for (const f of m.fighters) {
			if (f.zone) trap(c, f.zone.x, f.zone.radius, f.zone.life, f.id);
			c.save();
			c.translate(f.x, f.y);
			c.scale(f.facing, 1);
			attack(c, f, shot, Math.abs(m.fighters[0].x - m.fighters[1].x));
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
