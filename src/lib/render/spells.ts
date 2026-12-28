import { castThorns, kickWake, falcon, venom, overturn } from './sky-art';
import { avalanche, lion, forge, shock, rift } from './earth-art';
import { orrery, liftStone, tideCrown, roseBreath } from './invocation';
import { counterArt, propPoint } from './counter-art';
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
	private charge(f: FighterState, root: Group, tint: string, phase: number) {
		const t = phase * (this.reducedMotion ? 0.29 : 1);
		const fade = unit(phase * 4) * unit((1.31 - phase) * 4);
		switch (f.id) {
			case 'rostam':
			case 'kaveh':
			case 'div-e-sepid':
			case 'akvan':
				liftStone(this, f, head, tint, fade, t);
				break;
			case 'jamshid':
				this.sun(tint, fade * 0.66, head, t, true);
				break;
			case 'gordafarid':
				falcon(this, tint, 0.11, fade * 0.32, t);
				break;
			case 'rudabeh':
			case 'sudabeh':
				this.petals(f, -0.43, 0.93, 15, fade, 0.49 * t);
				if (f.id === 'sudabeh') roseBreath(this, head, tint, fade, t);
				break;
			case 'simurgh':
			case 'manticore': {
				const feather = f.id === 'simurgh';
				for (let i = 0; i < 14; i++) {
					const a = t * 0.93 + (tau * i) / 14;
					const x = head.x - 0.37 + 0.87 * Math.sin(a),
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
				tideCrown(this, head, lead.y > rear.y ? lead : rear, tint, fade, phase);
				break;
			case 'ibn-sina':
				orrery(this, lead, rear, fade, t);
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
			case 'fatemeh-khanum': {
				const h = propPoint(root, f, rear);
				for (let i = 0; i < 2; i++) {
					this.curve(pearl, fade * 0.55, mist, 21, (u, p) => {
						const phase = 9 * u - 6 * t + i * pi;
						p.set(
							h.x + 0.032 + 0.38 * u + u * 0.054 * Math.cos(phase),
							h.y + 0.36 * u,
							h.z + 0.069 * u * Math.sin(phase)
						);
						return 0.047 * bell(u);
					});
				}
				break;
			}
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
						0.48 * fade,
						0.14,
						-0.31,
						1.37,
						0.34 * side,
						-1.14,
						1.81,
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
		const move = f.move ?? (base.counter && f.perfect ? riposte : base);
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
		if (big && shot.charging > 0 && shot.charging < 1.31) this.charge(f, root, tint, shot.charging);
		if (!life) return;
		if (base.counter) {
			counterArt(
				this,
				f,
				root,
				hand,
				rear,
				tint,
				tick / (f.perfect ? move.startup + move.active : move.active)
			);
			if (f.perfect) this.trail(f, root, false, life);
			return;
		}
		if (age < 0) this.glow(tint, life * 0.9, hand.x, hand.y, hand.z, 0.27);
		switch (id) {
			case 'rostam':
				lion(this, f, tint, age, move.reach, hand);
				break;
			case 'kaveh':
				forge(this, f, tint, age, move, propPoint(root, f, rear));
				break;
			case 'div-e-sepid':
				if (big || down) avalanche(this, f, tint, age, move.reach);
				else if (forward) this.breath(tint, head, end, cast, false);
				else
					for (const h of [lead, rear]) {
						this.glow(tint, life, h.x, h.y, h.z, 0.32);
						for (let i = -1; i <= 1; i++)
							this.arc(
								pearl,
								life,
								0.021,
								h.x - 0.21,
								h.y + 0.18,
								h.z + 0.13 * i,
								h.x + 0.21,
								h.y - 0.18,
								h.z + 0.08 * i,
								0.17
							);
					}
				break;
			case 'gordafarid':
				anchor(root, f, 'lead boot', lead);
				anchor(root, f, 'rear boot', rear);
				kickWake(this, f, tint, age, lead.x > rear.x ? lead : rear);
				break;
			case 'zahak':
				venom(this, root, f, tint, age, move);
				break;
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
				if (big) overturn(this, f, tint, Math.sign((foe.x - f.x) * f.facing) * end, age);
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
				} else shock(this, tint, age, move.reach);
				break;
			case 'ezhdeha':
				if (big) rift(this, move, tint, age);
				else if (forward) this.tail(f, root, tint, age, end);
				else if (down) {
					const a = bell((age + 11) / 22);
					for (let i = 0; i < 4; i++) {
						const z = i * 0.15 - 0.22;
						this.arc(
							tint,
							a,
							0.11,
							hand.x,
							hand.y + 0.05,
							z,
							-0.84,
							hand.y + 0.34 * i,
							z,
							0.19,
							0.18,
							fire
						);
					}
					this.spray(gold, (age + 5) / 18, 27, hand.x, hand.y, 0, 0.81, 1.13, -1.53, 1.82);
				} else {
					const ember = f.perfect ? bell((age + 1) / 16) : 0;
					this.breath(tint, head, Math.min(end + 1.06 * ember, gap), cast, true);
				}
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
					if (id === 'simurgh') this.storm(f, tint, end, age, life, move);
					else this.rain(f, tint, move, age);
				} else if (forward) {
					const bird = id === 'simurgh';
					if (bird) {
						anchor(root, f, 'lead boot', lead);
						anchor(root, f, 'rear boot', rear);
					}
					const { x, y, z } = lead.x > rear.x ? lead : rear;
					const a = bell((age + 11) / 23);
					for (let i = -1; i < 2; i++) {
						const dy = i * 0.14;
						this.arc(
							i ? tint : pearl,
							a,
							0.026,
							x - 0.76,
							y + 0.51 + dy,
							z - 0.36,
							end,
							0.83 + dy,
							0.21,
							bird ? 0.38 : -0.12,
							0.29
						);
						this.arc(
							tint,
							a * 0.72,
							0.082,
							x - 0.76,
							y + 0.51 + dy,
							z - 0.36,
							end,
							0.83 + dy,
							0.21,
							bird ? 0.38 : -0.12,
							0.29,
							mist
						);
					}
					if (bird) this.spray(gold, (age + 5) / 18, 29, x, y, z, 0.69, 0.53, -1.35, 1.72);
				} else if (down && id === 'manticore') {
					this.tail(f, root, tint, age, end);
				} else this.volley(f, tint, move, end, age);
				break;
		}
	}
	// Water jets and rose-coloured smoke. The centre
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
	private tail(f: FighterState, root: Group, tint: string, age: number, end: number) {
		const dragon = f.id === 'ezhdeha';
		const blade = root.getObjectByName(dragon ? 'tail blade' : 'sting');
		// Local bronze blade edge and scorpion tip from mythic-mantles.
		if (blade) {
			blade.localToWorld(dragon ? rear.set(-123, -24, 8) : rear.set(-35, 82, -7));
			rear.x = (rear.x - f.x) * f.facing;
		} else rear.set(0.74, 0.29, 0.05);
		const { x, y, z } = rear;
		const a = bell((age + 10) / 24);
		this.glow(tint, a, x, y, z, 0.35);
		if (dragon) {
			for (let i = 0; i < 4; i++) {
				this.curve(i ? tint : gold, a * (i ? 0.69 : 1), i ? fire : light, 27, (u, p) => {
					const sweep = (u - 1) * (1.84 - i * 0.16);
					const r = (x + 0.36) * 0.83;
					p.set(
						x + (Math.cos(sweep) - 1) * r,
						y + (0.09 * i - y) * (1 - u),
						z - r * Math.sin(sweep)
					);
					return bell(u) * (i ? 0.11 : 0.03);
				});
			}
		}
		this.arc(
			tint,
			a,
			dragon ? 0.15 : 0.09,
			x,
			y,
			z,
			end,
			0.13,
			0,
			dragon ? 0.07 : 0.29,
			0.24,
			dragon ? fire : mist
		);
		this.spray(tint, (age + 3) / 18, 28, end, 0.04, 0, 0.76, 1.56, 0.32, 1.89);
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
	private storm(
		f: FighterState,
		color: string,
		end: number,
		age: number,
		life: number,
		move: Move
	) {
		const t = f.time;
		const a = life * ease((age + 12) / 10);
		const x = end;
		for (let i = 0; i < move.pulses!; i++) {
			const q = unit((age + 4 - i * move.interval!) / 16);
			const pulse = bell(q);
			this.circle(
				i === 1 ? gold : pearl,
				pulse,
				x,
				0.05 + 1.83 * q,
				0.29 + 0.74 * q,
				0.51,
				t * 11,
				0.033,
				0.87,
				0.16
			);
			this.glow(color, pulse, x, 0.15 + 1.67 * q, 0, 0.68, 0.32);
		}
		for (let i = 0; i < 7; i++) {
			this.curve(
				i % 3 ? color : pearl,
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
			this.shards.add(
				i % 3 ? '#4cbbec' : gold,
				this.world(x + Math.cos(b) * r),
				h,
				Math.sin(b) * r,
				0.053 * s,
				0.21 * s,
				0.046 * s,
				1.2,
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
			if (a < 0.01) continue;
			const x = 0.29 + (end - 0.29) * t * 1.6;
			const y = fan ? 0.31 + 0.36 * i : feather ? 1.58 - 0.52 * i : 1.43 + 0.13 * i;
			const z = 0.16 * Math.sin(i * 2);
			const start = feather ? 1.42 : 1.89;
			const skip = feather && !fan && i === 2;
			const elevation = (p: number) =>
				skip ? 0.073 + Math.abs(start - 0.073 - 1.61 * p) : start + (y - start) * p;
			const h = elevation(t * 1.6);
			const angle = Math.atan2(f.facing * (end - 0.29) * 0.01, elevation(t * 1.6 + 0.01) - h);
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
			this.curve(color, a, feather ? mist : light, 19, (u, p) => {
				const q = t * 1.6 * (0.27 + u * 0.73);
				p.set(0.29 + (end - 0.29) * q, elevation(q), z + 0.11 * bell(u));
				return (feather ? 0.088 : 0.038) * bell(u);
			});
			this.glow(color, a * 1.4, x, h, z, 0.23);
		}
	}
	private rain(f: FighterState, color: string, move: Move, age: number) {
		castThorns(this, f, color, age);
		for (let i = 0; i < 24; i++) {
			const pass = i % 2;
			const x = move.reach * (1 - (i - pass) / 24);
			const q = age - (x - move.reach) / move.wave! - pass * move.interval!;
			const t = unit((q + 7) / 18),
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
			this.arc(color, a * unit((6 - q) / 3), 0.053, dx, y, z, dx + 0.37, y + 1.39, z);
			this.glow(color, a * 1.46, dx, y, z, 0.24);
			this.spray(color, (q - 2) / 14, 7, x, 0.05, z, 0.45, 0.89, -0.18, 1.03);
		}
	}
}
