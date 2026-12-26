import { stature } from './stature';
import type { FighterId, Match, GameEvent, Side } from '../game/types';
import { FIRST_INTRO_FRAMES, SUPER_FREEZE } from '../game/combat';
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

// Every cut follows combat time, including during hitstop. No asynchronous
// timers or camera animations can survive a rematch or outlast an attack.
export class Director {
	constructor(private readonly tallScenery = false) {}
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
					? 1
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
	frame(m: Match, reduced: boolean, aspect = 16 / 9) {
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
		const zoom = unit((frames + 1) / 4) * (1 - ease((charging - 0.79) / 0.47));
		const impact = unit(1 - (m.frame - this.impactAt) / 17) ** 2 * this.heavy;
		const burst = unit(1 - (m.frame - this.impactAt) / 9) ** 2 * this.heavy;
		const power = unit((frames + 1) / 5) * (1 - ease((frames - 41) / 39));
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
		const chargeHigh = !opening && ['rostam', 'kaveh', 'div-e-sepid'].includes(focus.id);
		const lift = chargeHigh ? 0.183 : 0;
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
			m.phase === 'fight' && !reduced && age < 19
				? 0.73 * ease((age + 1) / 6) * (1 - ease((age - 6) / 13))
				: 0;
		const pair = m.fighters;
		const thrower = pair[this.thrower];
		return {
			intro,
			speaker,
			take,
			opening,
			crane,
			elevation: close ? 0.05 : opening ? -0.17 + 0.138 * dolly : -0.225,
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
				? (pair[0].x + pair[1].x) * 0.5
				: focus.x + dx * (opening ? lead : 0.29 + finalRound * 0.62),
			aimY: close ? 1.19 : focus.y + (opening ? portrait : scale * (1.31 + elevated * 0.7 + lift)),
			yaw: close
				? thrower.facing * (-0.57 + 0.61 * unit(age / 18))
				: dx *
					(opening
						? speaker === 0
							? first
							: answer
						: (focus.id === 'rostam' ? 0.97 : 0.58) - 0.4 * unit(charging)),
			size: close
				? 2.22
				: opening
					? Math.max(field, (0.8 + 0.15 * wide) / aspect)
					: elevated + lift + 1.84 - 0.33 * unit(charging),
			lightX: castX + (this.hitX - castX) * contact,
			lightY: castY + (Math.max(this.hitY, 0.4) - castY) * contact
		};
	}
}
export type Shot = ReturnType<Director['frame']>;
