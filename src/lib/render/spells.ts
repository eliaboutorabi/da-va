import { WeaponWake } from './weapon-wake';
import { type Group, Vector3 } from 'three';
import { isSignature, moves, riposte, type Move } from '../game/moves';
import { roster } from '../game/roster';
import type { FighterState } from '../game/types';
import { ease, unit, type Shot } from './direction';
import { Props } from './motifs';
import { stature } from './stature';
import { Trails, fire, haze, light, mist, rand, water } from './trails';
const pi = Math.PI,
	tau = pi * 2;
const gold = '#ffba4f',
	pearl = '#fff3d5';
const lead = new Vector3(),
	rear = new Vector3(),
	head = new Vector3();
function anchor(root: Group, f: FighterState, key: string, out: Vector3) {
	(root.getObjectByName(key) ?? root).getWorldPosition(out);
	out.x = (out.x - f.x) * f.facing;
}
const bell = (t: number) => Math.sin(pi * unit(t));

// Signature art is driven by the same startup, pulses, score and travelling
// fronts as the combat simulation. A frozen move retains its place in the scene.
export class Spells extends Trails {
	readonly props = new Props(this.root);
	private wakes = [new WeaponWake(), new WeaponWake()];
	dispose() {
		this.props.dispose();
		super.dispose();
	}
	private circle(
		color: string,
		alpha: number,
		x: number,
		y: number,
		r: number,
		fall: number,
		phase: number,
		width: number,
		turns = 0.92,
		tilt = 0,
		kind = light
	) {
		this.curve(color, alpha, kind, Math.ceil(30 * turns), (u, v) => {
			const a = phase + u * tau * turns;
			v.set(x + r * Math.cos(a), y + fall * u + tilt * Math.cos(a), r * Math.sin(a));
			return width * bell(u) ** 0.45;
		});
	}
	private zone(f: FighterState, tint: string) {
		if (f.chill) {
			this.glow('#72cdff', 0.55, 0, f.y + 0.14, 0, 0.63, 0.23);
			for (let i = 0; i < 7; i++) {
				const a = i * 2.4,
					t = (rand(i) + f.time) % 1;
				this.shards.add(
					'#98d6ff',
					this.world(Math.sin(a) * 0.44),
					f.y + 0.1 + t * 0.28,
					Math.cos(a) * 0.19,
					0.02,
					0.083 * bell(t),
					0.016,
					a
				);
			}
		}
		if (!f.zone && f.mark === undefined) return;
		const x = ((f.zone?.x ?? f.mark!) - f.x) * f.facing,
			r = f.zone?.radius ?? 0.49;
		const t = f.time,
			life = f.zone ? unit(f.zone.life * 16) : 0.85;
		this.glow(tint, life * 0.64, x, 0.04, 0, r * 1.41, 0.11);
		for (let i = 0; i < 2; i++)
			this.circle(tint, life, x, 0.025, r, 0, t * 4 + pi * i, 0.022, 0.54);
		if (!f.zone) {
			for (let i = 0; i < 4; i++) {
				const a = (i * pi) / 2 + t * 2;
				this.shards.add(
					tint,
					this.world(x + r * Math.cos(a)),
					0.08 + 0.024 * Math.sin(9 * t),
					r * Math.sin(a),
					0.033,
					0.09,
					0.035,
					0,
					0,
					-a
				);
			}
			return;
		}
		const mirage = f.id === 'akvan' || f.id === 'sudabeh';
		const h = mirage ? 1.73 * stature(f.id) : f.id === 'jamshid' ? 2.5 : 0.53;
		for (let i = 0; i < 5; i++) {
			const a = i * 2.4 + t * 3;
			const k = r * Math.cos(a),
				z = r * Math.sin(a);
			this.arc(
				tint,
				0.51 * life,
				0.25,
				x + k,
				0.06,
				z * 0.85,
				x + 0.37 * k,
				h * (0.67 + rand(i) * 0.45),
				0.42 * z,
				0.1,
				z * 0.6,
				mist
			);
		}
		if (mirage) {
			for (const side of [-1, 1]) {
				this.arc(
					tint,
					life,
					0.18,
					x,
					0.96,
					-0.08,
					x - 0.53,
					1.74,
					0.22 * side,
					0.51,
					0.1 * side,
					mist
				);
				this.arc(pearl, life, 0.037, x, 1.42, 0.14 * side, x + 0.43, 1.38, 0.17 * side, 0.22);
			}
		}
	}
	private charge(f: FighterState, tint: string, phase: number) {
		const t = phase * 0.53;
		const fade = unit(phase * 4) * unit((1.31 - phase) * 4);
		for (const [index, point] of [lead, rear].entries()) {
			this.glow(tint, fade * 0.79, point.x, point.y, point.z, 0.24);
			for (let i = 0; i < 14; i++) {
				const u = (t * 1.6 + rand(i + 127 + index * 14)) % 1,
					a = i * 2.4 + u * 2,
					r = (1 - u) * (0.55 + 0.53 * rand(i));
				const dx = r * Math.sin(a),
					dz = r * Math.cos(a),
					dy = (rand(i + 31) - 0.43) * r * 1.9;
				this.arc(
					i % 4 ? tint : pearl,
					bell(u) * fade,
					0.01,
					point.x + dx,
					point.y + dy,
					point.z + dz,
					point.x + dx * 0.75,
					point.y + dy * 0.67,
					point.z + dz * 0.7
				);
			}
		}
		const hand = lead.x > rear.x ? lead : rear;
		switch (f.id) {
			case 'rostam':
			case 'kaveh':
			case 'div-e-sepid':
			case 'akvan': {
				// The terrace starts lifting towards the raised arms before the slam.
				const ice = f.id === 'div-e-sepid';
				for (let i = 0; i < 27; i++) {
					const u = (rand(i) + t * 0.87) % 1;
					const a = i * 2.4 + t * 3,
						r = 0.52 + rand(i + 22) * 0.26;
					const x = 0.12 + Math.cos(a) * r,
						y = 1.97 * u,
						z = Math.sin(a) * r;
					const size = (0.023 + 0.048 * rand(i + 137)) * bell(u) * fade;
					const mesh = ice ? this.shards : this.rocks;
					mesh.add(
						ice ? '#b3eaff' : '#68443a',
						this.world(x),
						y,
						z,
						size,
						(ice ? 2.1 : 0.73) * size,
						size * 0.67,
						a,
						1.8 * u,
						t * 6
					);
					this.arc(
						tint,
						bell(u) * fade * 0.58,
						0.011,
						x - 0.03 * Math.cos(a),
						y - 0.097,
						z,
						x,
						y,
						z
					);
				}
				if (f.id === 'kaveh')
					this.spray(gold, 0.08 + 0.56 * phase, 42, 0, 0.04, 0, 0.92, 3.61, 0, 1.6, fade);
				break;
			}
			case 'jamshid':
				this.sun(tint, fade * 0.66, head, t, true);
				break;
			case 'gordafarid':
				this.wings(tint, 0.11, fade * 0.56, t);
				break;
			case 'rudabeh':
			case 'sudabeh':
				this.petals(f, 0.04, 1.05, 31, fade, t);
				if (f.id === 'sudabeh') {
					for (const p of [lead, rear]) {
						this.arc(
							tint,
							0.68 * fade,
							0.13,
							p.x,
							p.y,
							p.z,
							p.x + 0.12,
							p.y + 0.47,
							p.z,
							0.13,
							0.16 * Math.cos(t * 11),
							mist
						);
					}
				}
				break;
			case 'simurgh':
			case 'manticore': {
				const feather = f.id === 'simurgh';
				for (let i = 0; i < 14; i++) {
					const a = t * 0.93 + (tau * i) / 14;
					const x = head.x + 0.81 * Math.sin(a),
						y = head.y + 0.72 * Math.cos(a),
						z = -0.46 + 0.11 * Math.sin(a * 3 + t * 8);
					const s = fade * (0.82 + 0.16 * Math.sin(a * 7));
					this.shards.add(
						i % 2 ? tint : gold,
						this.world(x),
						y,
						z,
						(feather ? 0.058 : 0.029) * s,
						0.23 * s,
						0.022,
						-a * f.facing,
						t * 0.53,
						2 * t
					);
					this.glow(tint, 0.28 * s, x, y, z, 0.17);
				}
				break;
			}
			case 'anahita':
				for (let i = 0; i < 2; i++)
					this.circle(
						tint,
						fade * 0.69,
						0.06,
						0.12,
						0.69,
						1.21,
						t * 11 + i * pi,
						0.076,
						1.13,
						0,
						water
					);
				break;
			case 'ibn-sina':
				for (let i = 0; i < 3; i++) {
					const a = t * 5 + (tau * i) / 3;
					this.circle(
						i ? tint : gold,
						fade,
						0.5 * (lead.x + rear.x),
						hand.y,
						0.235,
						0,
						a,
						0.016,
						0.99,
						0.29 * Math.cos(a)
					);
				}
				break;
			case 'barbad':
				for (let i = 0; i < 6; i++) {
					const r = 0.044 * (i - 2.5);
					this.arc(
						i % 2 ? gold : tint,
						fade,
						0.008,
						lead.x,
						lead.y + r,
						lead.z,
						rear.x,
						rear.y + r,
						rear.z,
						0.07 * Math.cos(i + phase * 22),
						0.11
					);
				}
				break;
			case 'fatemeh-khanum':
				this.arc(
					pearl,
					fade * 0.64,
					0.098,
					rear.x,
					rear.y + 0.07,
					rear.z,
					rear.x + 0.11,
					rear.y + 0.53,
					rear.z,
					0.21,
					0.15 * Math.cos(t * 13),
					mist
				);
				break;
			case 'ezhdeha':
				this.arc(
					tint,
					fade,
					0.148,
					head.x + 0.15,
					head.y,
					head.z,
					head.x + 0.68,
					head.y + 0.19,
					head.z,
					-0.16,
					0.11,
					fire
				);
				this.spray(
					tint,
					0.08 + 0.53 * phase,
					26,
					head.x + 0.12,
					head.y,
					0,
					1.09,
					0.83,
					0.61,
					1.7,
					fade
				);
				break;
			case 'zahak':
				for (const side of [-1, 1]) {
					this.arc(
						tint,
						0.66 * fade,
						0.15,
						-0.31,
						1.37,
						0.27 * side,
						-0.36,
						2.27,
						0.47 * side,
						0.28,
						0.24 * Math.sin(t * 9),
						mist
					);
				}
				break;
		}
	}
	private trail(f: FighterState, root: Group, kick: boolean, alpha: number, signature = false) {
		const tint = signature ? roster[f.id].color : pearl;
		const bone = kick ? ' boot' : ' fist';
		anchor(root, f, 'lead' + bone, lead);
		anchor(root, f, 'rear' + bone, rear);
		const { x, y, z } = lead.x > rear.x ? lead : rear;
		const rise = f.action === 'uppercut' || f.action === 'super';
		const bow = kick ? 0.24 : -0.04;
		const tip = x + 0.06;
		this.glow(tint, alpha * (signature ? 0.78 : 0.31), tip, y, z, 0.23);
		const height = y - (rise ? 0.83 : 0);
		const n = signature ? 5 : 2;
		for (let i = 0; i < n; i++) {
			const offset = i / (n - 1) - 0.5;
			this.arc(
				tint,
				alpha * (signature ? 0.8 : 0.44),
				i ? 0.018 : 0.079,
				Math.max(-0.51, x - (signature ? 1.23 : 0.66)),
				height + 0.45 * offset,
				z + (kick ? 0.68 : 0.23),
				tip,
				y + 0.08 * offset,
				z,
				bow,
				0.033
			);
		}
		if (signature) {
			this.arc(tint, alpha * 0.73, 0.147, x - 1.17, height, z + 0.29, tip, y, z, bow, 0.13, mist);
			this.spray(tint, f.progress, 28, x, y, z, 0.73, 0.86, -1, 0.8);
		}
	}
	cast(f: FighterState, foe: FighterState, shot: Shot, root: Group, side: number) {
		const { id, action, progress: p, time: t } = f;
		const tint = roster[id].color;
		this.zone(f, tint);
		if (action === 'weapon' || f.technique) return this.wakes[side].draw(this, f, root, tint);
		this.wakes[side].clear();
		if (!isSignature(action)) {
			const kick = action === 'roundhouse' || action === 'kick';
			if (kick || action === 'punch' || action === 'cross' || action === 'uppercut') {
				const life = bell((p - 0.19) * 2.2);
				if (life > 0.01) this.trail(f, root, kick, life);
			}
			return;
		}
		const big = action === 'super',
			forward = action === 'forward',
			down = action === 'down';
		const base = moves[id][action];
		const move = base.counter && f.perfect ? riposte : base;
		const tick = p * (move.startup + move.active + move.recovery);
		const age = tick - move.startup;
		const life = unit(tick / 4) * unit((1 - p) * 3.2);
		const cast = ease((age + 9) / 10) * life;
		const height = stature(foe.id);
		const gap = Math.abs(foe.x - f.x);
		const end = Math.min(Math.max(0.6, gap - 0.09), move.reach);
		anchor(root, f, 'lead fist', lead);
		anchor(root, f, 'rear fist', rear);
		anchor(root, f, 'head', head);
		const hand = lead.x > rear.x ? lead : rear;
		if (big && shot.charging > 0 && shot.charging < 1.31) this.charge(f, tint, shot.charging);
		if (!life) return;
		if (base.counter) {
			if (f.perfect) return this.trail(f, root, false, life, true);
			for (let i = 0; i < 3; i++) {
				const a = i * 2.1 + t * 7;
				this.curve(tint, life * 0.9, light, 21, (u, v) => {
					const angle = a + u * 3.8;
					v.set(
						hand.x + 0.13 * Math.sin(angle * 2),
						hand.y + 0.41 * Math.cos(angle),
						hand.z + 0.38 * Math.sin(angle)
					);
					return 0.053 * bell(u);
				});
			}
			this.glow(tint, life * 0.89, hand.x, hand.y, hand.z, 0.35);
			return;
		}
		if (age < 0) this.glow(tint, life * 0.9, hand.x, hand.y, hand.z, 0.27);
		switch (id) {
			case 'rostam':
			case 'kaveh':
			case 'div-e-sepid':
				if (big || down) {
					const ice = id === 'div-e-sepid';
					this.quake(tint, age, move.reach, big, ice, life);
					if (!ice) {
						const fall = bell((age + 11) / 23);
						for (let i = 0; i < 4; i++) {
							this.arc(
								i ? gold : pearl,
								fall * 0.67,
								i ? 0.018 : 0.085,
								-0.33 + i * 0.13,
								2.1 + i * 0.08,
								-0.43,
								0.94 + i * 0.027,
								0.12,
								0.04,
								0.53,
								0.26
							);
						}
					}
				} else if (id === 'div-e-sepid') {
					if (forward) this.breath(tint, head, end, cast, false);
					else for (const h of [lead, rear]) this.glow(tint, life * 1.2, h.x, h.y, h.z, 0.36);
				} else this.trail(f, root, false, life, true);
				break;
			case 'gordafarid':
				this.trail(f, root, true, life, true);
				if (big) this.wings(tint, f.y, life, t);
				break;
			case 'zahak': {
				if (forward) {
					this.arc(
						tint,
						cast,
						0.18,
						hand.x,
						hand.y,
						hand.z,
						move.reach,
						0.04,
						0,
						0.28,
						-0.25,
						mist
					);
					return;
				}
				const y = down ? 1.94 : 1.4 * height + foe.y;
				for (const i of [-1, 1]) {
					const hit = bell((age + 6 - (i + 1) * (big ? 3.5 : 0)) / 21);
					const z = i * 0.28;
					const startY = down ? 0.1 : head.y + 0.15;
					this.arc(
						tint,
						0.57 * hit,
						0.15,
						-0.24,
						startY,
						z,
						end,
						y + i * 0.09,
						z * 0.3,
						i * 0.41,
						-z,
						mist
					);
					this.arc(tint, hit, 0.029, -0.26, startY, z, end, y + i * 0.09, z * 0.3, i * 0.46, -z);
					this.glow(tint, hit, end, y, z, 0.29);
					this.spray(
						tint,
						(age + 2 - (i + 1) * (big ? 3.5 : 0)) / 19,
						14,
						end,
						y,
						z,
						0.66,
						0.21,
						0.24,
						1
					);
				}
				break;
			}
			case 'ibn-sina':
				if (big) {
					this.astrolabe(tint, end, age, t, life);
				} else if (forward)
					this.arc(tint, life, 0.16, hand.x, hand.y, hand.z, move.reach, 0.06, 0, 0.51, 0.06, mist);
				else {
					for (let i = 0; i < 4; i++)
						this.circle(
							tint,
							cast,
							end,
							0.08,
							0.67 - i * 0.09,
							0.78,
							1.57 * i + t * 9,
							0.038,
							1.36
						);
					this.spray(tint, p, 37, end, 0.02, 0, 0.47, 2.4, 0, 1);
				}
				break;
			case 'anahita':
				this.tide(tint, move, age, end, big, down, life, t);
				break;
			case 'sudabeh':
				if (big) {
					for (let i = 0; i < 2; i++) {
						const hit = age - i * 8;
						const x = end + (i ? 1 : -1) * (1.21 - 1.34 * ease((hit + 9) / 12));
						this.jet(tint, x, hit, 2.54, 0.29, mist, t);
						const phase = t * 9 + i * pi;
						this.circle(tint, bell((hit + 7) / 24), x, 0.05, 0.49, 2.26, phase, 0.056, 1.33);
					}
				} else if (down) this.trail(f, root, false, life, true);
				else this.arc(tint, cast, 0.31, hand.x, hand.y, hand.z, 0.81, 0.04, 0, 0.27, 0.02, mist);
				break;
			case 'jamshid':
				if (big) {
					this.sun(tint, life, head, t);
					this.wave(tint, age, end, true, false);
					this.wave(gold, age - 12, end, false, true);
				} else if (down) {
					for (let i = -2; i <= 2; i++)
						this.arc(
							tint,
							cast,
							0.058,
							end + i * 0.39,
							2.84,
							i * 0.17,
							end + i * 0.12,
							0.2,
							i * 0.13
						);
					this.glow(gold, cast, end, 0.14, 0, 0.86, 0.34);
				} else {
					const x = hand.x + (end - hand.x) * ease((age + 9) / 9);
					this.arc(tint, life, 0.17, hand.x, hand.y, hand.z, x, 1.07, 0);
					this.glow(gold, life * 1.6, x, 1.07, 0, 0.37);
					if (f.mark !== undefined) {
						const r = (f.mark - f.x) * f.facing;
						this.arc(tint, bell((age + 2) / 18), 0.16, r, 3, 0, r, 0.02, 0);
					}
				}
				break;
			case 'akvan':
				if (big) this.storm(f, tint, end, age, life);
				else {
					this.trail(f, root, false, life, true);
					if (down)
						for (const s of [-1, 1])
							this.arc(
								tint,
								cast,
								0.23,
								0.37,
								0.11,
								0.25 * s,
								end,
								2.31,
								-0.2 * s,
								-0.37,
								0.28,
								mist
							);
				}
				break;
			case 'barbad':
				if (move.score) for (const [at] of move.score) this.wave(tint, age - at, end, false, false);
				else {
					this.wave(tint, age, end, forward, down);
					if (down || f.perfect) this.wave(gold, age - (down ? 5 : 11), end, false, down);
				}
				break;
			case 'fatemeh-khanum':
				if (big) {
					const r = life * 1.48;
					const x = Math.min(0.75, end * 0.42);
					this.props.place('samovar', side, this.world(x), 0.02, 0.11, r, f.facing, 0);
					for (let i = 0; i < 2; i++) {
						const hit = bell((age + 9 - i * 15) / 24);
						const y = i ? 1.63 : 0.36;
						for (let j = -1; j <= 1; j++) {
							this.curve(j ? tint : pearl, 0.73 * hit, mist, 25, (u, v) => {
								const phase = t * 19 + u * 12 + j;
								const k = 0.19 * u;
								v.set(
									x + 0.16 + (end - x - 0.16) * u,
									0.74 * r * (1 - u) +
										y * u +
										(i ? 3.17 : 1.12) * u * (1 - u) +
										k * Math.sin(phase),
									k * Math.cos(phase) + j * 0.18 * u
								);
								return 0.165 * bell(u);
							});
						}
						this.glow(tint, hit, end, y, 0, 0.57);
					}
				} else if (forward) {
					const reach = ease((age + 11) / 11),
						x = 0.43 + (end - 0.43) * reach;
					const y = hand.y + (f.perfect ? 0.21 - hand.y : 1.31 * height - hand.y) * reach;
					const size = life * 1.58;
					this.props.place(
						'slipper',
						side,
						this.world(x),
						y + 0.34 * bell(reach),
						0.21,
						size,
						f.facing,
						reach * 2 * tau
					);
					this.arc(
						tint,
						life,
						0.09,
						0.23,
						hand.y,
						-0.04,
						x,
						y + 0.34 * bell(reach),
						0.22,
						0.34 * reach
					);
					this.glow(tint, life, x, y + 0.34 * bell(reach), 0.16, 0.34);
				} else this.quake(tint, age, move.reach, false, false, life, undefined, mist);
				break;
			case 'ezhdeha':
				if (big) this.quake(tint, age, move.reach, true, false, life, move.wave);
				else if (forward || down) {
					this.trail(f, root, false, life, true);
					if (forward)
						this.circle(
							tint,
							cast,
							0,
							0.14,
							move.reach * 0.82,
							0.2,
							pi + t * 4,
							0.13,
							0.67,
							0.16,
							fire
						);
				} else this.breath(tint, head, end, cast, true);
				break;
			case 'rudabeh': {
				const y = down ? 0.18 : (forward ? 1.65 : 1.41) * height;
				if (!big) {
					for (let i = 0; i < 3; i++)
						this.arc(
							i === 1 ? gold : tint,
							cast,
							0.036,
							head.x,
							head.y,
							-0.24,
							end,
							y,
							0.18,
							(forward ? 1 : 0) + 0.4 * i - 0.28,
							0.29 * i
						);
				} else {
					for (let i = 0; i < 3; i++)
						this.circle(
							i ? gold : tint,
							cast,
							end,
							0.09,
							0.39,
							1.76,
							2.1 * i + t * 10,
							i ? 0.032 : 0.103,
							1.98
						);
				}
				this.petals(f, end, big ? 1 : y, big ? 52 : 18, life);
				break;
			}
			case 'simurgh':
			case 'manticore':
				if (big) {
					if (id === 'simurgh') this.storm(f, tint, end, age, life);
					else this.rain(f, tint, move, age);
				} else if (forward) {
					this.trail(f, root, id === 'simurgh', life, true);
					for (let i = -1; i < 2; i++)
						this.arc(
							tint,
							cast,
							0.04,
							-0.79,
							2 + 0.21 * i,
							-0.26,
							end,
							0.93 + 0.17 * i,
							0.16,
							0.28,
							0.23
						);
				} else if (down && id === 'manticore') {
					this.arc(tint, life, 0.12, -0.37, 1.2, -0.06, end, 0.14, 0, -0.51, 0.36, mist);
					this.spray(tint, p, 25, end, 0.07, 0, 0.58, 1.29, 0.19, 1);
				} else this.volley(f, tint, move, end, age);
				break;
		}
	}
	// Shared volcanic vents, water jets, and rose-coloured smoke. The centre
	// rises before outer filaments, which peel off at different heights.
	private jet(
		color: string,
		x: number,
		age: number,
		h: number,
		r: number,
		kind: number,
		t: number
	) {
		const phase = unit((age + 6) / 25);
		const a = bell(phase);
		if (a <= 0.01) return;
		const y = h * unit(phase * 3.3) * unit((1 - phase) * 2.1);
		this.glow(color, 0.76 * a, x, 0.09, 0, r * 2.3, r);
		for (let i = 0; i < 4; i++) {
			const angle = i * 2.4 + t * 6,
				v = i ? 0.75 : 1;
			const dx = r * Math.cos(angle),
				z = r * Math.sin(angle);
			this.curve(color, (i ? 0.57 : 0.85) * a, kind, 18, (u, p) => {
				const bend = u * 0.21 * Math.sin(angle + u * 5);
				p.set(
					x + dx * v + bend,
					0.01 + y * u * (1 - i * 0.09),
					z - 0.21 * u * Math.cos(angle + u * 4)
				);
				return r * (i ? 0.52 : 1.09) * bell(u) ** 0.38 * (kind === water ? 0.87 : 1.56 - u);
			});
		}
		this.spray(color, phase, 23, x, 0.018, 0, 0.89, h * 1.49, 0, 1.9);
	}
	private quake(
		color: string,
		age: number,
		reach: number,
		big: boolean,
		ice: boolean,
		life: number,
		wave?: number,
		kind = fire
	) {
		const n = wave ? 9 : big ? 6 : 4;
		const front = wave ? age * wave : reach * ease((age + 4) / 12);
		this.glow(color, life, front, 0.03, 0, 0.85, 0.16);
		for (let i = 0; i < n; i++) {
			const x = 0.67 + ((reach - 0.67) * i) / (n - 1);
			const hit = age - (wave ? x / wave : i * 1.26);
			const h = (big ? 1.05 : 0.34) * (rand(i + 5) * 0.91 + 0.93);
			if (ice) {
				this.spray(color, (hit + 4) / 22, 14, x, 0.12, 0, 0.62, 2.42, 0, 2);
				this.arc(color, life * 0.36, 0.26, x, 0.05, 0, x + 0.24, h, 0.07, 0.28, 0.14, mist);
			} else this.jet(color, x, hit, h, big ? 0.26 : 0.17, kind, age / 60);
			for (const side of [-1, 1]) {
				const a = bell((hit + 6) / 24);
				this.arc(
					color,
					a,
					0.048,
					x - 0.29,
					0.035,
					0,
					x + 0.32,
					0.05,
					0.73 * side,
					0.018,
					-side * 0.21
				);
			}
		}
	}
	private breath(color: string, point: Vector3, end: number, alpha: number, flame: boolean) {
		const x = point.x + 0.17,
			y = point.y + 0.03;
		const q = x + (end - x) * unit(alpha * 1.37);
		for (let i = 0; i < 6; i++) {
			const angle = i * 2.4;
			this.arc(
				color,
				alpha * 0.74,
				0.16,
				x,
				y,
				point.z,
				q,
				1.08 + 0.5 * Math.cos(angle),
				0.32 * Math.sin(angle),
				0.11 * Math.cos(angle),
				0.04,
				flame ? fire : mist
			);
		}
		this.glow(color, alpha, q, 1.12, 0, 0.55);
	}
	private wings(color: string, y: number, a: number, t: number) {
		for (const s of [-1, 1]) {
			for (let i = 0; i < 8; i++) {
				const u = i / 7,
					tip = 1.54 - 0.79 * u;
				const z = s * (0.72 + u * 0.26),
					h = y + 1.11 + 0.71 * tip - 1.27 * u + 0.13 * Math.sin(t * 7);
				this.arc(
					i % 2 ? gold : color,
					a * 0.82,
					0.079,
					-0.07,
					y + 0.95,
					s * 0.23,
					-tip - 0.37 * u,
					h,
					z,
					0.16 - u * 0.37,
					-s * 0.41
				);
			}
		}
	}
	private astrolabe(color: string, end: number, age: number, t: number, life: number) {
		const x = 0.41 + (end - 0.41) * ease((age + 12) / 15);
		const r = 0.29 + 0.71 * ease((age + 14) / 16);
		for (let i = 0; i < 3; i++) {
			const a = t * 3 + i * 2.1;
			this.curve(i === 1 ? gold : color, life, light, 48, (u, v) => {
				const angle = tau * u + a;
				v.set(
					x + 0.91 * r * Math.cos(angle),
					1 + 0.89 * r * Math.sin(angle) * Math.cos(a),
					0.91 * r * Math.sin(angle) * Math.sin(a)
				);
				return 0.045;
			});
			const b = a + age * 0.17;
			const y = 1 + 0.89 * r * Math.cos(a) * Math.sin(b),
				z = 0.91 * r * Math.sin(a) * Math.sin(b),
				dx = 0.91 * r * Math.cos(b);
			this.shards.add(gold, this.world(x + dx), y, z, 0.08, 0.12, 0.08, b, 0, t * 6);
			this.glow(color, life, x + dx, y, z, 0.27);
		}
		this.glow(color, life, x, 0.98, -0.04, 0.7);
		this.spray(color, (age + 2) / 24, 51, x, 0.94, 0, 1.73, 1.5, 0, 2.6);
	}
	private tide(
		color: string,
		move: Move,
		age: number,
		end: number,
		big: boolean,
		down: boolean,
		life: number,
		t: number
	) {
		if (big || down) {
			for (let i = 0; i < (move.pulses ?? 1); i++) {
				const x = down ? end : 0.61 + ((end - 0.61) * i) / 3;
				const hit = age - i * (move.interval ?? 0);
				this.jet(color, x, hit, 2.16, 0.28, water, t);
				for (let j = 0; j < 9; j++) {
					const p = unit((hit + 5 - 3 * rand(j)) / 19);
					const dx = (rand(j + 69) - 0.5) * 1.8;
					this.arc(
						color,
						bell(p) * 0.74,
						0.017,
						x,
						0.04,
						0,
						x + p * dx,
						0.12 + 2.13 * bell(p),
						p * Math.sin(j * 2.4),
						0.14,
						0.13
					);
				}
			}
		}
		const r = down ? 0.72 : move.reach * 0.51;
		const x = down ? end : r;
		for (let i = 0; i < 3; i++)
			this.circle(
				color,
				life * 0.65,
				x,
				0.086,
				r - 0.16 * i,
				0.16 + i * 0.12,
				i * 2.1 + t * 7,
				0.115,
				0.76,
				0,
				water
			);
		if (!down) {
			const q = end * ease((age + 10) / 11);
			this.arc(color, life, 0.19, -0.36, 0.12, 0, q, 0.31, 0.08, 0.22, -0.13, water);
			this.spray(color, (age + 9) / 25, 44, q, 0.09, 0, 0.94, 1.91, 0.37, 2);
		}
	}
	private wave(color: string, age: number, end: number, low: boolean, high: boolean) {
		const t = unit((age + 13) / 22);
		if (t <= 0 || t >= 1) return;
		const x = 0.32 + (end - 0.32) * t * 1.62;
		const r = 0.21 + t * (low ? 0.42 : 0.96),
			a = bell(t);
		const y = low ? 0.31 : high ? 1.55 : 1;
		for (let i = 0; i < 3; i++) {
			const dx = x - i * 0.094;
			this.curve(i === 1 ? gold : color, a * (1 - i * 0.17), i ? haze : light, 36, (u, v) => {
				const angle = u * tau;
				v.set(dx - 0.35 * Math.cos(angle), y + r * Math.sin(angle), r * Math.cos(angle));
				return (i ? 0.11 : 0.073) * (0.87 + 0.13 * Math.sin(angle * 7 + t * 10));
			});
		}
		this.spray(color, t, 17, x, y, 0, r * 1.6, 0.78, -0.53, 0.8);
	}
	private sun(color: string, life: number, h: Vector3, t: number, close = false) {
		const x = h.x - (close ? 0.18 : 0),
			y = h.y,
			z = close ? -0.32 : -0.56;
		this.glow(color, life * 1.2, x, y, z, 0.97);
		for (let i = 0; i < 32; i++) {
			const a = (i * tau) / 32 + t * 0.81;
			const dx = Math.cos(a),
				dy = Math.sin(a);
			const r = (close ? 0.38 : 0.53) + (i % 2 ? 0.11 : 0.35) * life;
			this.arc(
				i % 2 ? color : gold,
				life,
				0.06,
				x + 0.24 * dx,
				y + 0.24 * dy,
				z,
				x + dx * r,
				y + dy * r,
				z - 0.51
			);
		}
	}
	private petals(f: FighterState, x: number, y: number, n: number, life: number, time = f.time) {
		for (let i = 0; i < n; i++) {
			const a = i * 2.4 + time * 8;
			const t = (rand(i) + time * 1.39) % 1,
				r = 0.23 + 0.55 * t;
			const s = bell(t) * life,
				z = r * Math.sin(a);
			this.shards.add(
				i % 3 ? '#ed1341' : '#ffafba',
				this.world(x + r * Math.cos(a)),
				y + (t - 0.5) * 1.92,
				z,
				0.044 * s,
				0.076 * s,
				0.014 * s,
				a,
				9 * t,
				i
			);
		}
	}
	private storm(f: FighterState, color: string, end: number, age: number, life: number) {
		const t = f.time;
		const a = life * ease((age + 12) / 10);
		const bird = f.id === 'simurgh';
		const x = bird ? end : end * ease((age + 15) / 19);
		for (let i = 0; i < 7; i++) {
			this.curve(
				i % 3 ? color : bird ? pearl : '#ffd085',
				a * (i % 3 ? 0.55 : 0.8),
				i % 3 ? mist : light,
				48,
				(u, v) => {
					const phase = t * 14 + u * 6.8 + (tau * i) / 7;
					const r = 0.32 + 0.64 * u;
					v.set(x + r * Math.cos(phase), 0.02 + 2.66 * u, r * Math.sin(phase));
					return (i % 3 ? 0.139 : 0.033) * bell(u);
				}
			);
		}
		for (let i = 0; i < 46; i++) {
			const q = (rand(i + 3) + f.progress * 0.92) % 1;
			const b = t * 14 + 2.4 * i,
				r = 0.39 + 0.41 * rand(i + 87) + 0.21 * q;
			const h = 0.014 + q * 2.63;
			const s = bell(q) * a;
			const mesh = bird ? this.shards : this.rocks;
			mesh.add(
				bird ? (i % 3 ? '#4cbbec' : gold) : '#62565e',
				this.world(x + Math.cos(b) * r),
				h,
				Math.sin(b) * r,
				0.053 * s,
				(bird ? 0.21 : 0.081) * s,
				0.046 * s,
				bird ? 1.2 : 3 * q,
				b,
				4 * q
			);
		}
		this.spray(color, (age + 6) / 31, 47, x, 0.016, 0, 0.81, 3.54, 0, 2.5);
	}
	private volley(f: FighterState, color: string, move: Move, end: number, age: number) {
		const feather = f.id === 'simurgh',
			fan = !move.score;
		for (let i = 0; i < (fan ? 5 : 3); i++) {
			const t = unit((age - (move.score?.[i][0] ?? 0) + 10) / 16);
			const a = bell(t);
			const x = 0.29 + (end - 0.29) * t * 1.6;
			const y = fan ? 0.31 + 0.36 * i : feather ? 1.58 - 0.52 * i : 1.43 + 0.13 * i;
			const z = 0.16 * Math.sin(i * 2);
			const start = feather ? 1.42 : 1.89;
			const h = start + (y - start) * t * 1.6;
			const angle = Math.atan2(this.world(x) - this.world(0.29), h - start);
			const r = feather ? 0.099 : 0.05;
			this.shards.add(
				feather ? '#e7feff' : '#6c8731',
				this.world(x),
				h,
				z,
				r * a,
				0.31 * a,
				0.033 * a,
				-angle
			);
			this.arc(color, a, 0.094, 0.18, start, z, x, h, z);
			this.glow(color, a * 1.4, x, h, z, 0.23);
		}
	}
	private rain(f: FighterState, color: string, move: Move, age: number) {
		for (let i = 0; i < 22; i++) {
			const x = move.reach * (1 - i / 22);
			const q = age - (x - move.reach) / move.wave!;
			const t = unit((q + 5) / 23),
				a = bell(t);
			const y = 0.13 + Math.max(0, 3 - q) * 0.39;
			const z = 0.42 * Math.sin(i * 2.4),
				dx = x + (y - 0.13) * 0.27;
			this.shards.add(
				'#98b635',
				this.world(dx),
				y,
				z,
				0.073 * a,
				0.46 * a,
				0.082 * a,
				-f.facing * 0.29
			);
			this.arc(color, a, 0.084, dx, y, z, dx + 0.37, y + 1.39, z);
			this.glow(color, a * 1.46, dx, y, z, 0.24);
			this.spray(color, (q - 2) / 14, 7, x, 0.05, z, 0.45, 0.89, -0.18, 1.03);
		}
	}
}
