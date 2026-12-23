import type { Arena } from '../game/arenas';
import { isSignature, moves, riposte } from '../game/moves';
import { quill, ribbon, rosette, samovar, slipper } from './motifs';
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

const harmonies = ['#63d6ff', '#79ffab', '#ffde54', '#ff8b42', '#ff5496', '#b696ff', '#fff9cf'];

// Marks live in world space: the solar seal stays put, but the hunter's
// sigil follows its quarry. A running double outlasts its caster's pose.
function marker(c: Paint, f: FighterState) {
	const { id, mark, zone, time: t } = f,
		tint = roster[id].color;
	if (mark !== undefined) {
		c.save();
		c.translate(mark, 0.035);
		const sun = id === 'jamshid';
		const radius = sun ? 0.52 : 0.31;
		ripple(c, tint, 0, 0, radius, 0.16, 0);
		bloom(c, 0, 0, radius, 0.21, tint, 0.65);
		if (sun) {
			const y = 0.27 + Math.sin(t * 4) * 0.028;
			rosette(c, 0, y, 0.21, t * 0.5, tint);
			flare(c, 0, y, 0.14, tint);
			if (f.action === 'forward') {
				const move = moves.jamshid.forward;
				const age = f.progress * (move.startup + move.active + move.recovery) - move.startup;
				const rise = ease(age / 11);
				ribbon(c, tint, 0, y, 0, 0.27 + rise * 1.36, 0, 0.04);
				flare(c, 0, 0.27 + rise * 1.36, rise * 0.25, tint);
			}
		} else {
			for (let i = -1; i <= 1; i++)
				quill(c, i * 0.087, 0.08 + Math.abs(i) * 0.041, -Math.PI * 0.5 - i * 0.35, 0.214, true);
		}
		c.restore();
	}
	if (!zone) return;
	if (id !== 'akvan') return trap(c, zone.x, zone.radius, zone.life, id);
	c.save();
	c.translate(zone.x, 0);
	c.scale(f.facing, 1);
	c.globalAlpha = unit(zone.life * 14);
	for (let i = 0; i < 14; i++) {
		const [a, b, d] = samples[i];
		bloom(c, 0.4 * b - 0.4, 0.1 + a * 1.44, 0.24 + d * 0.5, 0.4, tint, 0.21);
	}
	for (const s of [-1, 1]) {
		ribbon(c, tint, 0, 1.36, s * 0.29, 2.01, 0.14 * s, 0.125 * s);
		ribbon(c, white, s * 0.012, 1.58, s * 0.134, 1.625, -0.021, 0.038);
	}
	ribbon(c, gold, -1.19, 0.74, 0.23, 1.06, -0.15, 0.054);
	spray(c, 0, 0.45, tint, 1 - zone.life * 4, 34, -1.04, 0.49, 0.85, 1);
	c.restore();
}

// Measure motion in combat ticks. A trail arrives on the active tick and
// stays there during hitstop, even when a move has several separate beats.
function signature(c: Paint, f: FighterState, gap: number, tint: string) {
	const { action, id, progress: p, time: t, perfect } = f;
	if (!isSignature(action)) return false;
	const base = moves[id][action];
	const move = base.counter && perfect ? riposte : base;
	const tick = p * (move.startup + move.active + move.recovery);
	const age = tick - move.startup;
	const power = action === 'super',
		down = action === 'down',
		forward = action === 'forward';
	const floor = 0.055 - f.y;
	const end = Math.max(0.65, Math.min(gap - 0.09, move.reach));
	const cast = ease((age + 10) / 10);
	const fade = unit((1 - p) * 3.1);
	const wave = unit((age + 1) / 21);
	const x = 0.23 + (end - 0.23) * cast;
	const reach = move.reach;
	c.globalAlpha = unit(tick / 4) * fade;
	switch (id) {
		case 'jamshid': {
			if (power) {
				// Nowruz rises from beneath the throne in two distinct bands.
				const lift = 0.18 + 1.43 * ease((age + 1) / 13);
				rosette(c, -0.04, 0.89, 1.32 * cast, t * 0.47, tint, 24, 0.65);
				bloom(c, 0, 0.14, 1.29, 0.21, tint, 0.51);
				for (let i = 0; i < 3; i++)
					ripple(c, gold, 0, -0.04 - i * 0.064, 0.72 - i * 0.067, 0.11, 0);
				for (let i = 0; i < 2; i++) {
					const u = ease((age + 10 - i * 12) / 10);
					if (!u) continue;
					const y = floor + 0.15 + i * 1.42;
					c.globalAlpha = fade * unit((14 + i * 12 - age) / 9);
					ribbon(c, tint, -0.4, y, reach * u, y, 0.117 - i * 0.24, 0.21);
					bloom(c, (reach * u) / 2, y, reach * u * 0.7, 0.24, tint, 0.52);
					spray(c, end, y, tint, (age - i * 12) / 19, 63, 0.38, 0.58, 1.17, 0.95);
				}
				flare(c, 0.4, floor + lift, 0.61 * cast, tint);
			} else if (down) {
				ribbon(c, gold, -0.4, 2.1, x, 2.32 - 1.13 * cast, 0.46, 0.16);
				rosette(c, x, 2.32 - 1.13 * cast, 0.26, t * 1.6, tint);
				spray(c, x, 1.18, tint, wave, 42, 0.3, 0.23, 0.85, 1.5);
			} else {
				const radius = forward ? 0.24 : 0.53;
				const cup = forward ? 1.64 : 1.36;
				rosette(c, 0.57, cup, radius, t * 1.2, tint, 12);
				flare(c, 0.57, cup, radius * 0.79, tint);
				if (forward || perfect) {
					const tip = 0.57 + (reach - 0.57) * ease((age + 6) / 6);
					c.globalAlpha *= unit((9 - age) / 7);
					arc(c, tint, 0.57, cup, tip, 1.39, 0, 0.08, t);
					flare(c, tip, 1.39, 0.29, tint);
				}
			}
			break;
		}
		case 'akvan':
			if (power) {
				const h = cast * (0.25 + ease(age / 13) * 1.63);
				ripple(c, tint, end, floor, 0.96 * cast, 0.139, 0);
				for (let i = 0; i < 7; i++) {
					const a = t * 13 + i * 2.88,
						v = (h * i) / 7;
					ribbon(
						c,
						i % 3 ? tint : '#d998ff',
						end - 0.42 * Math.cos(a),
						v,
						end + 0.6 * Math.cos(a),
						v + 0.36,
						0.38 * Math.sin(a),
						0.14
					);
					bloom(c, end + 0.41 * Math.cos(a), v, 0.51, 0.4, tint, 0.23);
				}
				// Splinters of the lifted earth circle the core of the vortex.
				for (let i = 0; i < 24; i++) {
					const [a, b, d] = samples[i],
						angle = t * 9 + a * tau;
					const u = end + Math.cos(angle) * (0.35 + d * 0.43);
					const v = (b * 0.7 + 0.3) * h + (d - 0.5) * 0.14;
					c.save();
					c.globalCompositeOperation = 'source-over';
					c.translate(u, v);
					c.rotate(angle);
					c.scale(0.06 + d * 0.081, 0.04 + b * 0.11);
					c.beginPath();
					c.moveTo(-1, 0);
					c.lineTo(-0.27, 0.58);
					c.lineTo(0.83, 0.21);
					c.lineTo(0.17, -0.73);
					c.fillStyle = '#392550';
					c.fill();
					c.lineWidth = 0.065;
					c.strokeStyle = '#e0baff';
					c.stroke();
					c.restore();
				}
				arc(c, tint, end - 0.34, 0.13, end + 0.23, h, 0.24, 0.14, t, 0.47);
				ripple(c, tint, end, h, 0.87, 0.19, 0.13 * Math.sin(t * 7));
				spray(c, end, 0.03, tint, wave, 132, -0.37, 2.62, 1.45, 1.2);
			} else if (down) {
				for (const s of [-1, 1])
					ribbon(c, tint, 0.21, 0.25, x + s * 0.115, 0.2 + cast * 1.93, s * 0.34, 0.126);
				spray(c, x, 1.46, tint, wave, 52, 0.22, 0.97, 0.95, 1.58);
			} else if (forward) {
				for (let i = 0; i < 3; i++)
					ribbon(
						c,
						i ? tint : '#ffd362',
						-0.54,
						1.06 + i * 0.29,
						x,
						1.65 - i * 0.051,
						0.4 - i * 0.19,
						0.1
					);
				flare(c, x, 1.58, 0.31 * cast, tint);
			} else {
				for (let i = 0; i < 5; i++)
					ribbon(
						c,
						i === 2 ? gold : tint,
						-1.59,
						0.12 + i * 0.35,
						0.47,
						1 + i * 0.11,
						Math.sin(t * 8 + i) * 0.14,
						0.083
					);
				spray(c, 0.27, 0.09, tint, p, 66, -1.8, 0.6, 1.12, 0.84);
			}
			break;
		case 'barbad': {
			const sequence = power ? move.score!.length : down || (perfect && !forward) ? 2 : 1;
			const y = forward ? 0.27 : 1.19;
			for (let i = 0; i < sequence; i++) {
				const offset = power ? move.score![i][0] : down ? i * 5 : i * 11;
				const a = age - offset;
				if (a < -12 || a > 12) continue;
				const u = ease((a + 12) / 12);
				const color = power ? harmonies[i] : i ? gold : tint;
				const cx = 0.46 + (end - 0.46) * u;
				const cy = down ? 0.48 + u * 1.39 : y;
				c.globalAlpha = unit((a + 12) / 5) * unit((12 - a) / 10) * fade;
				for (let j = -2; j <= 2; j++)
					ribbon(
						c,
						color,
						0.3,
						1.15 + j * 0.051,
						cx,
						cy + j * 0.04,
						Math.sin(t * 15 + j * 0.29) * 0.11,
						0.019
					);
				ripple(
					c,
					color,
					cx,
					cy,
					(power ? 0.43 : 0.16) + 0.49 * u,
					0.29,
					Math.PI / 2 - (down ? 0.81 : 0.05)
				);
				flare(c, cx, cy, power ? 0.34 : 0.23, color);
				if (power) {
					bloom(c, cx, cy, 0.26, 0.95, color, 0.44);
					spray(c, 0.35, 1.23, color, (a + 12) / 24, 32, 1.79, 0.35, 0.79, 0.49);
				}
				spray(c, cx, cy, color, (a + 1) / 14, 28, 0.33, 0.38, 0.88, 0.67);
			}
			break;
		}
		case 'fatemeh-khanum':
			if (power) {
				samovar(c, -0.93, 0, 1.85 * ease(tick / 11));
				for (let i = 0; i < 2; i++) {
					const q = age - 15 * i;
					if (q < -12 || q > 20) continue;
					const u = ease((q + 12) / 12);
					c.globalAlpha = unit((20 - q) / 17) * fade;
					for (let j = 0; j < 19; j++) {
						const [a, b, d] = samples[j],
							v = u * (0.53 + 0.47 * a);
						const sx = -0.93 + (end + 0.93) * v,
							sy = 1.72 + Math.sin(v * 3.14) * 0.74 - v * (0.9 - i * 0.63);
						bloom(c, sx, sy + (b - 0.5) * 1.13 * v, 0.26 + d * 0.46, 0.37 + a * 0.46, tint, 0.19);
					}
					ribbon(
						c,
						tint,
						-0.93,
						1.72,
						-0.93 + (end + 0.93) * u,
						1.72 - u * (0.9 - i * 0.63),
						0.73 * u,
						0.14
					);
					spray(c, end, 0.89 + i * 0.69, tint, q / 19, 65, 0.22, 0.63, 1.76, 1.18);
				}
			} else if (forward) {
				const skip = perfect ? ease((age - 0.5) / 10.5) : 0;
				const y = 1.23 + 0.33 * cast + Math.sin(cast * Math.PI) * 0.51 - 1.31 * skip;
				const u = x + 0.31 * Math.sin(skip * Math.PI);
				ribbon(c, tint, 0.26, 1.24, u, y, 0.52, 0.081);
				flare(c, u, y, 0.29, tint);
				slipper(c, u, y, tick * 0.42);
				if (skip) ripple(c, tint, x, 0.036, skip * 0.49, 0.16, 0);
			} else if (down) {
				ripple(c, tint, 0.53, 0.05, cast * 1.1, 0.13, 0);
				arc(c, gold, 0.42, 0.69, 0.73, 0.12, -0.11, 0.074, t);
				spray(c, 0.73, 0.08, tint, wave, 66, 1.28, 0.59, 0.77, 1.33);
			} else {
				for (let i = 0; i < 3; i++)
					arc(c, tint, 0.52, 1.36, 0.31 + i * 0.31, 2.2, 0.14, 0.056, t, 0.13);
				ripple(c, gold, 0.52, 1.36, 0.31, 0.18, 0.03);
				if (perfect) spray(c, 0.61, 1.32, tint, p, 60, 1, 0.28, 0.81, 0.94);
			}
			break;
		case 'ezhdeha':
			if (power) {
				for (let i = 0; i < 8; i++) {
					const u = 0.45 + 0.49 * i,
						q = age - u / move.wave!;
					if (q < -9 || q > 26) continue;
					const height = (1.49 + Math.sin(i * 33) * 0.49) * ease((q + 3) / 5) * unit((26 - q) / 19);
					c.globalAlpha = unit((q + 9) / 6) * fade;
					ribbon(c, gold, u - 0.53, 0.05, u, 0.04, 0.043 * Math.cos(5 * i), 0.03);
					bloom(c, u, 0.12, 0.51, 0.22, tint, 0.74);
					if (height) {
						const wind = Math.sin(t * 13 + i * 5) * 0.27;
						for (let j = 0; j < 4; j++) {
							const [a, b, d] = samples[i * 4 + j];
							const v = height * (0.56 + 0.47 * b);
							ribbon(
								c,
								j === 1 ? gold : tint,
								u + (a - 0.5) * 0.33,
								0,
								u + wind + (d - 0.5) * 0.5,
								v,
								-wind * 0.61,
								0.05 + 0.12 * d
							);
							bloom(c, u + wind * 0.67, v * 0.41, 0.14 + 0.13 * a, v * 0.57, tint, 0.29);
						}
						bloom(c, u, 0.21, 0.43, height, tint, 0.7);
						spray(c, u, 0.08, gold, (q + 3) / 24, 25, 0.18, height + 0.72, 0.71, 1.36);
					}
				}
			} else if (forward) {
				ribbon(c, tint, -0.83, 0.76, x, 0.19, -0.15, 0.12);
				ribbon(c, gold, -0.63, 1.12, x, 0.18, -0.24, 0.057);
				flare(c, x, 0.18, 0.42 * cast, gold);
				spray(c, x, 0.16, tint, wave, 59, 0.52, 0.87, 0.68, 1.21);
			} else if (down) {
				for (let i = 0; i < 5; i++)
					ribbon(
						c,
						i % 2 ? tint : gold,
						-1.24,
						0.51 + i * 0.3,
						x,
						1.09 + i * 0.054,
						0.23 - i * 0.12,
						0.11
					);
				spray(c, x, 1.1, tint, wave, 69, 0.7, 0.17, 1.02, 0.73);
			} else {
				const edge = perfect ? Math.min(gap, reach + 1.06) : end;
				const tip = x + (edge - x) * ease(age / 7);
				for (let i = 0; i < 10; i++) {
					const [a, b, d] = samples[i],
						y = 1.28 + (b - 0.5) * cast;
					ribbon(
						c,
						i % 3 ? tint : gold,
						0.52,
						1.48,
						tip,
						y,
						Math.sin(t * 15 + a * 6) * 0.15,
						0.1 + d * 0.1
					);
					bloom(
						c,
						0.52 + (tip - 0.52) * a,
						1.48 + (y - 1.48) * a,
						0.18 + 0.45 * a,
						0.17 + a * 0.31,
						tint,
						0.39
					);
				}
				flare(c, 0.52, 1.48, 0.26, tint);
				spray(c, 0.52, 1.48, gold, p, 88, tip - 0.27, -0.01, 0.76, 0.6);
			}
			break;
		case 'rudabeh': {
			const y = down ? 0.21 : forward ? floor : power ? 0.98 : 1.61;
			const target = forward ? 0.07 : x;
			const bow = forward ? -0.7 : down ? -0.32 : 0.43;
			ribbon(c, tint, -0.47, 1.41, target, y, bow, 0.116);
			arc(c, gold, -0.44, 1.47, target, y, bow, 0.035, t, 0.06);
			if (forward) ribbon(c, tint, -0.77, 1.91, x, 0.91, 0.4, 0.12);
			for (let i = 0; i < (power ? 6 : 1); i++) {
				const cy = power ? 0.23 + 0.28 * i : y;
				const angle = t * 4.7 + i * 1.53;
				const r = (power ? 0.6 : 0.44) * cast * (1.26 - 0.47 * ease(age / 9));
				ripple(c, i % 3 === 2 ? gold : tint, target, cy, r, 0.27, Math.sin(angle) * 0.29);
				if (power) {
					ribbon(
						c,
						tint,
						target - r,
						cy - 0.22,
						target + r,
						cy + 0.13,
						0.17 * Math.cos(angle),
						0.056
					);
					bloom(c, target + r * Math.cos(angle), cy, 0.27, 0.27, tint, 0.37);
					rosette(
						c,
						target + r * Math.cos(angle),
						cy + 0.13 * Math.sin(angle),
						0.15,
						angle,
						tint,
						6
					);
				}
			}
			spray(c, target, y, tint, wave, power ? 128 : 47, -0.27, 0.85, power ? 1.6 : 0.79, 1.4);
			break;
		}
		case 'simurgh':
			if (power) {
				for (let i = 0; i < 24; i++) {
					const q = (i / 24 + t * 0.92) % 1;
					const angle = t * 8.25 + i * 2.79,
						r = (0.39 + q * 1.02) * cast;
					const u = end + Math.sin(angle) * r,
						y = 0.07 + q * 2.35;
					c.globalAlpha = fade * Math.sin(q * Math.PI) * cast;
					if (i % 4 === 0) ripple(c, tint, end, y, r, 0.183, -0.15 + 0.06 * Math.sin(angle));
					quill(c, u, y, Math.atan2(0.47, Math.cos(angle)), 0.22 + 0.27 * samples[i][0]);
				}
				c.globalAlpha = fade * cast;
				arc(c, tint, end - 0.29, 0, end + 0.36, cast * 2.54, 0.39, 0.18, t, 0.52);
				spray(c, end, 0.06, tint, wave, 87, 0.11, 2.71, 1.14, 1.21);
			} else if (forward || down) {
				for (let i = 0; i < 3; i++) {
					const u = x - 0.095 * i,
						y = (down ? 0.79 : 1.07 - f.y) + i * 0.2;
					ribbon(c, i === 1 ? gold : tint, -0.61, 1.7 + i * 0.13, u, y, down ? -0.42 : 0.49, 0.095);
					if (down) quill(c, u, y, -0.24, 0.42);
				}
				spray(c, x, floor + 0.59, tint, wave, 64, 0.52, 0.81, 0.78, 1);
			} else {
				for (let i = 0; i < 3; i++) {
					const q = age - move.score![i][0],
						u = ease((q + 11) / 11);
					if (!u || q >= 9) continue;
					c.globalAlpha = unit((9 - q) / 8) * fade;
					const px = 0.35 + (end - 0.35) * u;
					const py = 1.57 + (0.13 - i * 0.74) * u;
					ribbon(c, i === 1 ? gold : tint, -0.14, 1.61, px, py, 0.29 - 0.23 * i, 0.063);
					quill(c, px, py, i === 2 ? 0.19 : -0.28, 0.59);
					if (i === 2) ripple(c, tint, px, 0.03, 0.41 * u, 0.12, 0);
				}
			}
			break;
		case 'manticore':
			if (power) {
				for (let i = 0; i < 20; i++) {
					const [delay, spread, length] = samples[i];
					const u = reach * (1 - i / 21) + (spread - 0.5) * 0.13,
						a = age - (u - reach) / move.wave! - delay * 4;
					if (a < -12 || a > 13) continue;
					const fall = ease((a + 12) / 15),
						y = 3.46 - 3.41 * fall;
					c.globalAlpha = unit((13 - a) / 9) * fade;
					ribbon(c, tint, u + 0.19 + 0.37 * spread, y + 0.85 + 1.62 * length, u, y, -0.04, 0.028);
					quill(c, u, y, -1.73, 0.41, true);
					if (a > 0) {
						bloom(c, u, 0.13, 0.52, 0.6, tint, 0.53);
						spray(c, u, 0.09, tint, a / 13, 14, -0.18, 0.65, 0.66, 0.98);
					}
				}
			} else if (forward) {
				for (let i = 0; i < 3; i++)
					ribbon(c, tint, -0.51 + 0.24 * i, 1.59, x - 0.1 * i, 0.8 - f.y + 0.14 * i, 0.4, 0.089);
				spray(c, x, 1.04 - f.y, tint, wave, 48, 0.23, 0.67, 0.86, 0.87);
			} else if (down) {
				ribbon(c, tint, -0.72, 1.4, x, 0.16, -0.67, 0.107);
				quill(c, x, 0.16, 0.11, 0.59, true);
				spray(c, x, 0.17, tint, wave, 36, 0.49, 0.41, 0.77, 0.91);
			} else {
				for (let i = 0; i < 3; i++) {
					const q = age - move.score![i][0],
						u = ease((q + 10) / 10);
					if (!u || q >= 8) continue;
					const px = 0.44 + (end - 0.44) * u,
						py = 1.71 - (0.04 + i * 0.21) * u;
					c.globalAlpha = unit((8 - q) / 6) * fade;
					ribbon(c, tint, 0.46, 1.91, px, py, 0.17 - i * 0.12, 0.05);
					quill(c, px, py, -0.1 - i * 0.15, 0.58, true);
				}
			}
			break;
		default:
			return false;
	}
	return true;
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
	if (signature(c, f, gap, tint)) return;
	c.globalAlpha = unit((0.95 - p) * 2.68);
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
	if (signature(c, f, gap, tint)) return;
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
			if (f.zone || f.mark !== undefined) marker(c, f);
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
