import type { Match, GameEvent, Side } from '../game/types';
import { FIRST_INTRO_FRAMES, SUPER_FREEZE } from '../game/combat';
import { roster } from '../game/roster';

export const unit = (v: number) => Math.min(1, Math.max(0, v));
export const ease = (x: number) => {
	const v = unit(x);
	return v * v * (3 - 2 * v);
};
export const entrance = (match: Match) =>
	match.phase === 'ready' && match.round === 1 ? match.frame / FIRST_INTRO_FRAMES : 1;

// Every cut follows combat time, including during hitstop. No asynchronous
// timers or camera animations can survive a rematch or outlast an attack.
export class Director {
	private superAt = -Infinity;
	private dodgeAt = -Infinity;
	private impactAt = -Infinity;
	private heavy = 0;
	private actor: Side = 0;
	private hitX = 0;
	private hitY = 0;
	private hue = '#ffc083';
	event(e: GameEvent, m: Match) {
		if (e.type === 'parry' && e.action === 'dash') this.dodgeAt = m.frame;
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
	frame(m: Match, reduced: boolean) {
		const fighter = m.fighters[this.actor];
		const frames = m.frame - this.superAt;
		const intro = entrance(m);
		const early = intro < 0.41;
		const subject = early ? m.fighters[0] : m.fighters[1];
		const take = early ? intro / 0.41 : (intro - 0.41) / 0.41;
		const opening = (1 - ease((intro - 0.79) / 0.21)) * (reduced ? 0 : 1);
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
		// Move up into the speaker's face and leave room for the headdress.
		const dolly = ease((take + 0.28) / 1.14);
		const portrait = 0.19 + 0.19 * dolly;
		const clearance = focus.id === 'kaveh' ? 0.09 : 0;
		return {
			intro,
			take,
			opening,
			charging,
			// During a successful backstep only the defender keeps moving through hitstop.
			dodge: ease((m.frame - this.dodgeAt + 1) / 4),
			zoom: reduced ? 0 : zoom,
			impact,
			burst,
			power,
			magic,
			color,
			weight: reduced ? 0 : Math.max(zoom, opening, victory * 0.8),
			aimX: focus.x + dx * (opening ? 0.38 - 0.11 * dolly : 0.29 + finalRound * 0.62),
			aimY:
				focus.y +
				(opening ? 1.29 + portrait + elevated * 0.58 + clearance : 1.31 + elevated * 0.7 + lift),
			yaw:
				dx *
				(opening
					? 0.61 - 0.3 * unit(take)
					: (focus.id === 'rostam' ? 0.97 : 0.58) - 0.4 * unit(charging)),
			size: elevated + lift + (opening ? 1.42 - 0.4 * dolly : 1.84 - 0.33 * unit(charging)),
			lightX: source ? source.x + source.facing * (0.51 + source.progress * 1.2) : this.hitX,
			lightY: source ? source.y + 0.96 : Math.max(this.hitY, 0.4)
		};
	}
}
export type Shot = ReturnType<Director['frame']>;
