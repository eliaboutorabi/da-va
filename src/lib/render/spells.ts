import { breaker, ordeal, bindRose } from './silk-art';
import { nowruz, rosette, khosravani } from './court-art';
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
import { Trails, fire, light, mist, rand, water } from './trails';
const pi = Math.PI,
	tau = pi * 2;
const gold = '#ffba4f',
	pearl = '#fff3d5';
const lead = new Vector3(),
	rear = new Vector3(),
	head = new Vector3(),
	mouth = new Vector3();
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
				if (f.id === 'rostam' || f.id === 'kaveh') {
					// The seven paths converge on the fist. On the smith's
					// hammer the hot scale falls from its striking edge.
					const anvil = f.id === 'kaveh';
					const origin = propPoint(root, f, rear);
					const heat = fade * ease((phase - 0.19) / 0.69);
					const x = origin.x;
					const y = origin.y + (anvil ? 0 : 0.058);
					const z = origin.z + (anvil ? 0.13 : 0.075);
					this.glow(anvil ? '#ff6118' : gold, heat * 1.48, x, y, z, anvil ? 0.44 : 0.27);
					if (anvil) {
						this.spray(gold, 0.16 + t * 0.49, 21, x, y, z, 0.49, 0.5, -0.41, 1.8, heat);
					} else {
						for (let i = 0; i < 7; i++) {
							const a = (i / 7) * tau + 1.7 * t;
							const r = 0.104 + Math.cos(2.7 * i + 3 * t) * 0.017;
							this.curve(i % 2 ? gold : pearl, heat * 0.79, light, 12, (u, v) => {
								const angle = a + u * 1.6;
								v.set(x + r * Math.sin(angle), y - 0.28 + u * 0.38, z - 0.06 + r * Math.cos(angle));
								return bell(u) * 0.012;
							});
						}
					}
				}
				liftStone(this, f, head, tint, fade, t);
				break;
			case 'jamshid':
				rosette(this, head, fade * 0.84, t, true);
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
					const r = 0.018 * (i - 2.5);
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
						0.021 * Math.cos(i + phase * 22),
						0.019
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
			case 'ezhdeha': {
				const { x, y, z } = mouth;
				const rise = ease(phase * 1.8);
				const heat = fade * (0.47 + 0.33 * rise);
				for (let i = -1; i <= 1; i++) {
					const reach = 0.38 + rise * 0.18 + 0.067 * Math.cos(i + 8 * t);
					this.arc(
						tint,
						heat,
						i ? 0.041 : 0.062,
						x,
						y,
						z,
						x + reach,
						y + reach * (0.67 + i * 0.17),
						z + i * 0.09,
						-0.028,
						0.02 * i,
						fire
					);
				}
				this.spray(gold, 0.05 + 0.41 * phase, 24, x, y, z, 0.38, 1.64, 1.16, 1.31, heat);
				break;
			}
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
		this.zone(f, id === 'ibn-sina' ? '#b48cff' : tint);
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
		if (id === 'ezhdeha') {
			// The throat of mythic-ezhdeha is below the snout, on the
			// head's own Z axis. The super tilts the jaw toward the sky.
			const skull = root.getObjectByName('head');
			if (skull) {
				skull.localToWorld(mouth.set(0, -7.8, 21.5));
				mouth.x = (mouth.x - f.x) * f.facing;
			} else mouth.copy(head);
		}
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
					const side = Math.sign((foe.x - f.x) * f.facing);
					this.astrolabe(tint, side * end, age, t, life);
				} else if (forward) {
					const x = hand.x + (move.reach - hand.x) * ease((age + 12) / 12);
					for (let i = -1; i <= 1; i++) {
						this.arc(
							i ? '#bd8cff' : pearl,
							life * 0.8,
							i ? 0.14 : 0.021,
							hand.x,
							hand.y,
							hand.z,
							x,
							0.12,
							i * 0.21,
							0.27 + i * 0.14,
							i * 0.18,
							i ? mist : light
						);
					}
					this.spray('#c893fa', (age + 5) / 23, 28, x, 0.02, 0, 0.64, 1.57, 0, 1.62);
				} else {
					// The light travels back to the open hand as strength is drained.
					for (let i = 0; i < 3; i++) {
						const a = bell((age + 8 - 2 * i) / 23);
						const phase = (i * tau) / 3 + age * 0.22;
						this.curve(i ? tint : gold, a, light, 40, (u, p) => {
							const q = phase + u * 10.2;
							const r = (1 - u) * 0.43;
							p.set(
								end + r * Math.cos(q) + (hand.x - end) * u,
								0.42 + u * (hand.y - 0.42) + r * 0.38 * Math.sin(q),
								r * Math.sin(q) + hand.z * u
							);
							return 0.041 * bell(u) ** 0.53;
						});
						const u = ease((age + 4 - 2 * i) / 14);
						this.glow(
							tint,
							a,
							end + u * (hand.x - end),
							0.48 + u * (hand.y - 0.48),
							hand.z * u,
							0.25
						);
					}
					this.spray(tint, p, 29, end, 0.02, 0, 0.47, 2.4, 0, 1);
				}
				break;
			case 'anahita':
				if (big || down) this.tide(tint, move, age, end, down, life, t);
				else breaker(this, tint, end, age, forward);
				break;
			case 'sudabeh':
				if (big) ordeal(this, tint, end, age, move, t);
				else if (down) {
					this.petals(f, 0.06, 0.87, 31, life);
					for (let i = 0; i < 3; i++) {
						const k = i - 1;
						this.arc(
							i === 1 ? gold : tint,
							life,
							i === 1 ? 0.018 : 0.14,
							-0.82,
							0.72 + k * 0.29,
							0.09,
							hand.x,
							hand.y + k * 0.08,
							hand.z,
							0.27 * k,
							0.29,
							i === 1 ? light : mist
						);
					}
				} else {
					for (let i = 0; i < 2; i++) {
						this.arc(
							tint,
							cast,
							0.15,
							hand.x,
							hand.y,
							hand.z,
							0.81,
							0.04,
							0,
							i ? 0.31 : -0.17,
							i ? 0.12 : -0.17,
							mist
						);
					}
					this.petals(f, 0.81, 0.76, 15, cast);
				}
				break;
			case 'jamshid':
				if (big) {
					nowruz(this, f, head, move, end, age, life);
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
				khosravani(this, f, tint, move, hand, end, age);
				break;
			case 'fatemeh-khanum':
				if (big) {
					const r = life * 1.48;
					const x = Math.min(0.75, end * 0.42);
					this.props.place('samovar', side, this.world(x), 0.02, 0.11, r, f.facing, 0);
					for (let i = 0; i < 2; i++) {
						const pulse = age - move.score![i][0];
						const hit = bell((pulse + 9) / 24);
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
						this.glow(tint, hit, end, y, 0, 0.46);
						this.spray(pearl, (pulse + 3) / 17, 16, end, y, 0, 0.71, 1.13, 0.19, 2.1);
					}
				} else if (forward) {
					const reach = ease((age + 11) / 11);
					const x = hand.x + (end - hand.x) * reach;
					const y = hand.y + (1.31 * height - hand.y) * reach + 0.34 * bell(reach);
					// A well-timed release still hits high first. The slipper
					// skips off the floor on its way to the second, low hit.
					const echo = move.score?.[1]?.[0];
					const skip = echo ? unit(age / echo) : 0;
					const dx = x - 0.41 * bell(skip);
					const dy =
						skip <= 0.69
							? y + (0.052 - y) * ease(skip / 0.69)
							: 0.052 + 0.21 * ease((skip - 0.69) / 0.31);
					const size = life * 1.58;
					this.props.place(
						'slipper',
						side,
						this.world(dx),
						dy,
						0.21,
						size,
						f.facing,
						(reach * 2 + skip) * tau
					);
					this.arc(tint, life, 0.053, hand.x, hand.y, -0.04, dx, dy, 0.22, 0.34 * reach);
					this.glow(tint, life, dx, dy, 0.16, 0.31);
					if (echo)
						this.spray(
							pearl,
							(age - echo * 0.69) / 9,
							15,
							end - 0.41,
							0.02,
							0.21,
							0.46,
							0.79,
							0.19,
							1.23
						);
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
					this.breath(tint, mouth, Math.min(end + 1.06 * ember, gap), cast, true);
				}
				break;
			case 'rudabeh': {
				const y = down ? 0.18 : (forward ? 1.65 : 1.41) * height;
				const x = big ? Math.sign((foe.x - f.x) * f.facing) * end : end;
				bindRose(this, f, tint, head, x, y, age);
				this.petals(f, x, big ? 0.86 : y, big ? 31 : 15, cast);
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
	// The centre of each water jet
	// rises before outer filaments, which peel off at different heights.
	private jet(
		color: string,
		x: number,
		age: number,
		h: number,
		r: number,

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
			this.curve(color, (i ? 0.57 : 0.85) * a, water, 18, (u, p) => {
				const bend = u * 0.21 * Math.sin(angle + u * 5);
				p.set(
					x + dx * v + bend,
					0.01 + y * u * (1 - i * 0.09),
					z - 0.21 * u * Math.cos(angle + u * 4)
				);
				return r * (i ? 0.52 : 1.09) * bell(u) ** 0.38 * 0.87;
			});
		}
		this.spray(color, phase, 17, x, 0.018, 0, 0.89, h * 1.49, 0, 1.9);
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
		const x = point.x + (flame ? 0 : 0.17),
			y = point.y + (flame ? 0 : 0.03);
		const q = x + Math.max(0.23, end - x) * unit(alpha * 1.37);
		for (let i = 0; i < 6; i++) {
			const angle = i * 2.4;
			this.arc(
				color,
				alpha * (flame ? 0.61 : 0.74),
				flame ? 0.106 : 0.16,
				x,
				y,
				point.z,
				q,
				1.08 + 0.5 * Math.cos(angle),
				0.32 * Math.sin(angle),
				(flame ? 0.051 : 0.11) * Math.cos(angle),
				0.04,
				flame ? fire : mist
			);
		}
		this.glow(color, alpha, q, 1.12, 0, 0.55);
	}
	private astrolabe(color: string, end: number, age: number, t: number, life: number) {
		const palms = (lead.x + rear.x) * 0.5;
		const x = palms + (end - palms) * ease((age + 14) / 14);
		const originY = (lead.y + rear.y) * 0.5;
		const center = originY + (0.97 - originY) * ease((age + 13) / 13);
		const r = 0.29 + 0.71 * ease((age + 14) / 16);
		for (let i = 0; i < 3; i++) {
			const a = t * 3 + i * 2.1;
			this.curve(i === 1 ? gold : color, life, light, 48, (u, v) => {
				const angle = tau * u + a;
				v.set(
					x + 0.91 * r * Math.cos(angle),
					center + 0.89 * r * Math.sin(angle) * Math.cos(a),
					0.91 * r * Math.sin(angle) * Math.sin(a)
				);
				return 0.022 + 0.012 * r;
			});
			const b = a + age * 0.17;
			const y = center + 0.89 * r * Math.cos(a) * Math.sin(b),
				z = 0.91 * r * Math.sin(a) * Math.sin(b),
				dx = 0.91 * r * Math.cos(b);
			this.shards.add(
				gold,
				this.world(x + dx),
				y,
				z,
				0.061 * life,
				0.087 * life,
				0.061 * life,
				b,
				0,
				t * 6
			);
			this.glow(color, life, x + dx, y, z, 0.27);
		}
		const pulse = bell((age + 3) / 18);
		this.glow(gold, life, x, center, 0, 0.43 * r);
		this.glow(pearl, life * 1.6, x, center, 0, 0.18 * r);
		this.circle(
			color,
			pulse,
			x,
			center,
			0.72 + 1.46 * ease((age + 3) / 18),
			0,
			t * 3,
			0.032,
			0.98,
			0.13
		);

		this.spray(color, (age + 2) / 24, 51, x, 0.94, 0, 1.73, 1.5, 0, 2.6);
	}
	private tide(
		color: string,
		move: Move,
		age: number,
		end: number,

		down: boolean,
		life: number,
		t: number
	) {
		for (let i = 0; i < (move.pulses ?? 1); i++) {
			const x = down ? end : end + 0.55 * Math.cos(i * 2.21);
			const hit = age - i * (move.interval ?? 0);
			this.jet(color, x, hit, down ? 2.11 : 1.71 + 0.29 * i, down ? 0.27 : 0.21, t);
			for (let j = 0; j < 6; j++) {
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
					0.12 + (1.38 + 0.22 * i) * bell(p),
					p * Math.sin(j * 2.4),
					0.14,
					0.13
				);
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
