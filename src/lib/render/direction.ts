import { lenses } from './super-lens';
import { stature } from './stature';
import type { FighterId, FighterState, Match, GameEvent, Side } from '../game/types';
import { FIRST_INTRO_FRAMES, SUPER_FREEZE, tumble } from '../game/combat';
import { roster } from '../game/roster';

export const unit = (v: number) => Math.min(1, Math.max(0, v));
export const ease = (x: number) => {
	const v = unit(x);
	return v * v * (3 - 2 * v);
};
export const entrance = (match: Match) =>
	match.phase === 'ready' && match.round === 1 ? match.frame / FIRST_INTRO_FRAMES : 1;

// Extra field of view in metres for salutes that reach up beside the
// face. Leave the outer third free for the fighter's name.
const salutes: Partial<Record<FighterId, number>> = {
	zahak: 0.21,
	gordafarid: 0.13,
	'ibn-sina': 0.15,
	anahita: 0.15,
	barbad: 0.265,
	rudabeh: 0.265,
	simurgh: 0.275
};

export const ARENA_FOV = 28;
export const lensDistance = 0.5 / Math.tan((Math.PI * ARENA_FOV) / 360);
const mix = (a: number, b: number, weight: number) => a + (b - a) * weight;

// The root stays at the hips when knocked down, leaving the head about
// a metre outboard. Track the fall and the roll back up on the same arc.
function spill(f: FighterState) {
	if (f.action === 'downed') return 1;
	if (f.action === 'rise') return 1 - ease(f.progress);
	if (f.action === 'thrown') return ease((f.progress - 0.23) / 0.58);
	return unit(tumble(f) * 1.36);
}
function press(f: FighterState) {
	if (f.moving) return f.facing * f.moving * (f.action === 'dash' ? 1 : 0.65);
	if (f.action === 'uppercut' || f.action === 'roundhouse' || f.action === 'weapon')
		return f.facing * ease(f.progress / 0.29) * (1 - ease((f.progress - 0.41) / 0.48));
	return 0;
}

// Keep the head of a raised weapon below the life bars. Follow the
// planted wind-up, leaving quick taps and combo strings at fighting range.
function raisedWeapon(f: FighterState) {
	if (!f.weaponCharge || f.action !== 'weapon') return 0;
	const high =
		f.id === 'rostam' ||
		f.id === 'kaveh' ||
		f.id === 'div-e-sepid' ||
		f.id === 'akvan' ||
		f.id === 'rudabeh';
	const clearance = high
		? 1
		: f.id === 'zahak' || f.id === 'ezhdeha' || f.id === 'barbad' || f.id === 'manticore'
			? 0.47
			: 0.12;
	return clearance * ease(f.weaponCharge * 2.5) * (1 - ease((f.progress - 0.21) / 0.15));
}

// The combat lens stays on the audience side of the line between the
// fighters. It follows their advance, arcs toward a confirmed attacker's
// face and dips under a launch, keeping left and right controls stable.
class DuelCamera {
	private frameAt = -Infinity;
	private aspect = 0;
	private center = 0;
	private field = 3.3;
	private clearance = 0;
	private lift = 0;
	private yaw = 0;
	private pressure = 0;
	private swing = 0;
	private arc = 0;
	private rise = 0;
	private kickAt = -Infinity;
	private kick = 0;
	private kickSide = 1;
	private elevation = 0.68;
	private lastHit = -Infinity;
	private launch = -Infinity;
	private drive = 0;
	private direction = 1;

	event(e: GameEvent, m: Match) {
		const striker = m.fighters[e.side];
		// A strike moves the lens once along the line of force. Sample the
		// return in simulation time so a pause or repeated draw is still.
		if (e.type === 'parry' && e.action === 'dash') return;
		const armed = e.strike === 'weapon';
		const magnitude =
			e.type === 'ko'
				? 0.039
				: e.type === 'heavy'
					? armed
						? striker.weaponPerfect
							? 0.053
							: 0.034
						: 0.025
					: e.type === 'hit'
						? 0.011
						: e.type === 'parry'
							? 0.015
							: 0;
		if (!magnitude) return;
		this.kickAt = m.frame;
		this.kickSide = striker.facing;
		this.kick = magnitude;
		if (e.type === 'ko') return;
		const target = m.fighters[1 - e.side];
		const combo = unit((striker.combo - 1) / 3);
		if (target.reaction === 'rising') this.launch = m.frame;
		this.lastHit = m.frame;
		this.direction = striker.facing;
		this.drive =
			e.type === 'parry'
				? 0.46
				: striker.weaponPerfect
					? 1
					: (e.type === 'heavy' ? 0.72 : 0.51) + 0.28 * combo;
	}

	frame(m: Match, reduced: boolean, aspect: number, impact: number, touch: boolean) {
		const [a, b] = m.fighters;
		const span = Math.abs(a.x - b.x);
		const middle = (a.x + b.x) / 2;
		const jump = Math.max(0, a.y, b.y);
		const wind = Math.max(raisedWeapon(a), raisedWeapon(b));
		const elapsed = m.frame - this.frameAt;
		const reset = elapsed < 0 || elapsed > 24 || Math.abs(this.aspect - aspect) > 0.01;
		this.frameAt = m.frame;
		this.aspect = aspect;
		// Exponential response in simulation ticks. Multiple draws during
		// one frame never advance a camera move; a catch-up draw does.
		const track = reset ? 1 : 1 - Math.exp(-elapsed / 5.1);
		const widen = reset ? 1 : 1 - Math.exp(-elapsed / 2.4);
		const orbit = reset ? 1 : 1 - Math.exp(-elapsed / 9.1);
		const close = 1 - ease((span - 1.35) / 3.6);
		const live =
			!reduced && (m.phase === 'fight' || (m.phase === 'ko' && m.frame - this.kickAt < 30));
		// Ease into an impact before taking the arc. A second hit can
		// deepen the same move without starting it over from rest.
		const drive = this.drive * (1 - ease((m.frame - this.lastHit - 6) / 43));
		const launch = 1 - ease((m.frame - this.launch - 6) / 31);
		this.swing = live ? mix(this.swing, drive, widen) : 0;
		this.arc = live ? mix(this.arc, this.direction * drive, widen) : 0;
		this.rise = live ? mix(this.rise, launch, widen) : 0;
		// Lean into the loaded shoulder, then turn with the confirmed cut.
		const focus = (f: FighterState) =>
			f.action === 'weapon'
				? ease(f.weaponCharge ?? 0) * (1 - ease((f.progress - 0.21) / 0.14))
				: 0;
		const tension = Math.max(focus(a), focus(b));
		const shoulder = focus(a) * a.facing + focus(b) * b.facing;
		const pressure = Math.max(-1, Math.min(1, press(a) + press(b)));
		// The operator follows a committed step. Short changes of guard
		// and single-frame inputs should not swing the horizon.
		this.pressure = mix(this.pressure, live ? pressure : 0, orbit);
		const flank = (m.round % 2 ? 0.19 : -0.19) - middle * 0.053 + this.pressure * 0.24;
		const step = (a.z ?? 0) * a.facing + (b.z ?? 0) * b.facing;
		const depth = Math.max(Math.abs(a.z ?? 0), Math.abs(b.z ?? 0));
		const turn = (flank - 0.33 * shoulder) * (1 - this.swing) + 0.65 * this.arc - 0.44 * step;
		const angle = live ? Math.max(-0.61, Math.min(0.61, (0.4 + 0.6 * close) * turn)) : 0;
		this.yaw = reduced ? 0 : mix(this.yaw, angle, orbit);
		this.elevation = reduced
			? 0.68
			: mix(
					this.elevation,
					0.68 + depth * 1.65 - 0.46 * tension - 0.65 * this.swing - 0.37 * this.rise,
					orbit
				);
		const lift = Math.max(jump * 0.51, wind * 0.35);
		this.lift = mix(this.lift, lift, lift > this.lift ? widen : track);
		// A nearer fighter projects slightly wider. Track toward that side
		// as the camera turns, especially in a narrow phone viewport.
		const narrow = 1 - ease((aspect - 0.81) / 0.62);
		const fallA = spill(a),
			fallB = spill(b);
		const aim =
			middle +
			Math.sin(this.yaw) * Math.min(span * 0.105, 0.32) -
			0.34 * narrow * (a.facing * fallA + b.facing * fallB);
		this.center = mix(this.center, aim, fallA || fallB ? widen : track);
		const height = 3.19 + 0.33 * (1 - close) + Math.max(jump * 0.98, 0.8 * wind);
		// Reserve the lower corners for the virtual stick and buttons.
		// Limit the pullback at long range to keep silhouettes readable.
		const controls =
			touch && aspect > 1 ? Math.min(4.45, (span + 1.26) / Math.max(0.86, aspect - 0.84)) : 0;
		const target = Math.max(
			height - 0.32 * this.swing - (live ? 0.25 * tension * (1 - wind) : 0),
			controls,
			(span + 1.82 + 1.11 * wind + 0.64 * (fallA + fallB)) / aspect
		);
		this.field = mix(this.field, target, target > this.field ? widen : orbit);
		const hitAge = m.frame - this.kickAt;
		const impulse = live ? this.kick * ease((hitAge + 1) / 2) * (1 - ease((hitAge - 1) / 10)) : 0;
		const x = this.center + this.kickSide * impulse;
		const y = 1.12 + this.lift + Math.max(0, this.field - height) * 0.16 + impulse * 0.42;
		const yaw = this.yaw;
		const elevation = this.elevation;
		const push = live ? Math.min(0.025, impact * 0.019) : 0;
		let minimum = 0;

		// Protect both ends of the shot during rapid separation and side
		// switches. Use depth in camera space so a near shoulder cannot be
		// cropped by the perspective divide at the edge of a narrow frame.
		const sine = Math.sin(yaw),
			cosine = Math.cos(yaw);
		for (const f of m.fighters) {
			const dx = f.x - x;
			const z = f.z ?? 0;
			const depth = dx * sine + z * cosine + 0.39;
			const fall = f === a ? fallA : fallB;
			const across =
				Math.abs(dx * cosine - z * sine) + (0.74 + 0.62 * fall) * cosine + 0.37 * Math.abs(sine);
			const up = f.y + 2.09 * stature(f.id) - y;
			minimum = Math.max(
				minimum,
				(2 * across) / (0.95 * aspect) + depth / lensDistance,
				2.35 * up + depth / lensDistance,
				2.26 * y + depth / lensDistance
			);
		}
		// The safety margin can release instantly on a juggle or a wakeup.
		// Ease back in from the actual shot, avoiding a single-frame snap.
		this.clearance = Math.max(minimum, mix(this.clearance, minimum, orbit));
		const size = Math.max(this.field * (1 - push), this.clearance);
		return { x, y, yaw, elevation, size, lift: this.lift, tension: live ? tension : 0 };
	}
}

// Every cut follows combat time, including during hitstop. No asynchronous
// timers or camera animations can survive a rematch or outlast an attack.
export class Director {
	constructor(private readonly tallScenery = false) {}
	private readonly duel = new DuelCamera();
	private superAt = -Infinity;
	private dodgeAt = -Infinity;
	private impactAt = -Infinity;
	private throwAt = -Infinity;
	private thrower: Side = 0;
	private heavy = 0;
	private actor: Side = 0;
	private hitX = 0;
	private hitY = 0;
	private hue = '#ffc083';
	event(e: GameEvent, m: Match) {
		this.duel.event(e, m);
		if (e.type === 'parry' && e.action === 'dash') this.dodgeAt = m.frame;
		if (e.type === 'heavy' && e.action === 'throw') {
			this.throwAt = m.frame;
			this.thrower = e.side;
		}
		if (e.type === 'super') {
			this.superAt = m.frame;
			this.actor = e.side;
		}
		const intensity =
			e.type === 'ko'
				? 1.5
				: e.type === 'heavy' || e.punish
					? m.fighters[e.side].weaponPerfect
						? 1.24
						: 1
					: e.type === 'parry'
						? e.action === 'dash'
							? 0.2
							: 0.87
						: e.type === 'hit'
							? 0.44
							: e.type === 'block'
								? 0.24
								: 0;
		if (intensity) {
			this.impactAt = m.frame;
			this.heavy = intensity;
			this.hitX = e.x;
			this.hitY = e.y;
			this.hue =
				e.type === 'parry' || e.type === 'block' ? '#9edfff' : roster[m.fighters[e.side].id].color;
		}
	}
	frame(m: Match, reduced: boolean, aspect = 16 / 9, touch = false) {
		const fighter = m.fighters[this.actor];
		const frames = m.frame - this.superAt;
		const intro = entrance(m);
		const speaker: Side = intro < 0.41 ? 0 : 1;
		const subject = m.fighters[speaker];
		const take = unit(intro / 0.41 - speaker);
		// Pull out on the round call, then let the crane settle over the last
		// half-second. Both tracks reach rest before input becomes live.
		const opening = reduced ? 0 : 1 - ease((intro - 0.8) / 0.1375);
		const crane = reduced ? 0 : (1 - opening) * (1 - ease((intro - 0.91) / 0.09));
		const charging = frames / SUPER_FREEZE;
		const zoom = ease((frames + 1) / 10) * (1 - ease((frames - SUPER_FREEZE + 4) / 13));
		const impact = unit(1 - (m.frame - this.impactAt) / 17) ** 2 * this.heavy;
		const burst = unit(1 - (m.frame - this.impactAt) / 9) ** 2 * this.heavy;
		const power = unit((frames + 1) / 5) * (1 - ease((frames - SUPER_FREEZE - 17) / 39));
		const casting = m.fighters.find(
			(f) => f.action === 'forward' || f.action === 'special' || f.action === 'down'
		);
		const magic = casting ? Math.sin(Math.PI * casting.progress) ** 2 : 0;
		const source = power > 0 ? fighter : casting;
		const color = source ? roster[source.id].color : this.hue;
		const victory =
			(m.phase === 'ko' || m.phase === 'over') && m.winner !== null
				? ease((m.fighters[m.winner].progress - 0.55) / 0.45)
				: 0;
		const focus = opening ? subject : victory && m.winner !== null ? m.fighters[m.winner] : fighter;
		const finalRound = victory && focus.wins === 2 ? victory : 0;
		const dx = focus.facing;
		const tall = focus.id === 'zahak' || focus.id === 'kaveh';
		const elevated = tall
			? 0.27
			: focus.id === 'anahita'
				? 0.095
				: focus.id === 'div-e-sepid'
					? 0.17
					: 0;
		const lens = lenses[focus.id];
		const lift = ['rostam', 'kaveh', 'div-e-sepid'].includes(focus.id) ? 0.183 : 0;
		const travel = ease(charging);
		// The salute starts waist-up. Settle into a three-quarter close-up
		// for the spoken accent and arc back the other way for the reply.
		const dolly = ease((take + 0.13) / 1.01);
		const scale = stature(focus.id);
		const first = (this.tallScenery ? 0.46 : 0.32) + 0.34 * take;
		const answer = (this.tallScenery ? 0.85 : 0.77) - 0.28 * take;
		const mane = focus.id === 'manticore' || focus.id === 'ezhdeha' || focus.id === 'simurgh';
		const shoulder = speaker === 0 ? 1.29 : 1.18;
		const reach = salutes[focus.id] ?? 0;
		const field =
			scale * (shoulder + (0.59 + reach - shoulder) * dolly + elevated * 0.56 + (mane ? 0.09 : 0));
		// The portrait HUD prints its title below the speaker. Bring the
		// face back to centre as the horizontal space disappears.
		const wide = ease((aspect - 0.79) / 0.89);
		const lead = 0.144 * (1 - wide) + wide * field * (reach ? 0.47 + 0.156 * dolly : 0.395);
		const raised = focus.id === 'rostam' || focus.id === 'ezhdeha' || focus.id === 'sudabeh';
		const portrait =
			scale *
			(1.59 +
				0.169 * dolly +
				elevated * 0.15 +
				(raised ? 0.052 : 0) * wide -
				(1 - wide) * 0.14 * dolly);
		// A distant strike should light the defender and the floor under
		// the impact. Return to the casting hands as the flash dissipates.
		const contact = source ? ease(burst * 3) : 1;
		const castX = source ? source.x + source.facing * (0.51 + source.progress * 1.2) : 0;
		const castY = source ? source.y + 0.96 * stature(source.id) : 0;
		// Use the nine frozen ticks on a confirmed release to see over the
		// thrower's shoulder. An escaped throw never moves the camera.
		const age = m.frame - this.throwAt;
		const close =
			m.phase === 'fight' && !reduced && age < 23
				? (0.39 + 0.27 * wide) * ease((age + 1) / 8) * (1 - ease((age - 8) / 15))
				: 0;
		const pair = m.fighters;
		const thrower = pair[this.thrower];
		const push = impact * ease((m.frame - this.impactAt + 1) / 3);
		const duel = this.duel.frame(m, reduced, aspect, push, touch);
		return {
			duel,
			intro,
			speaker,
			caster: this.actor,
			take,
			opening,
			crane,
			elevation: close ? 0.05 : opening ? -0.17 + 0.138 * dolly : zoom ? lens.elevation : -0.225,
			charging,
			// During a successful backstep only the defender keeps moving through hitstop.
			dodge: ease((m.frame - this.dodgeAt + 1) / 4),
			zoom: reduced ? 0 : zoom,
			impact,
			burst,
			power,
			magic,
			color,
			weight: reduced ? 0 : Math.max(zoom, opening, victory * 0.8, close),
			aimX: close
				? mix(duel.x, (pair[0].x + pair[1].x) * 0.5, 0.25)
				: focus.x + dx * (opening ? lead : zoom ? lens.lead : 0.29 + finalRound * 0.62),
			aimY: close
				? 1.19
				: focus.y +
					(opening
						? portrait
						: zoom
							? scale * (lens.center - lens.rise * (1 - travel))
							: scale * (1.31 + elevated * 0.7 + lift)),
			yaw: close
				? mix(duel.yaw, thrower.facing * 0.68, ease(age / 17))
				: dx *
					(opening
						? speaker === 0
							? first
							: answer
						: zoom
							? mix(lens.from, lens.to, travel)
							: focus.id === 'rostam'
								? 0.57
								: 0.18),
			size: close
				? 2.22
				: opening
					? Math.max(field, (0.8 + 0.15 * wide) / aspect)
					: zoom
						? Math.max(scale * (lens.field + 0.36 * (1 - travel)), 1.17 / aspect)
						: elevated + lift + 1.51,
			lightX: castX + (this.hitX - castX) * contact,
			lightY: castY + (Math.max(this.hitY, 0.4) - castY) * contact
		};
	}
}
export type Shot = ReturnType<Director['frame']>;
