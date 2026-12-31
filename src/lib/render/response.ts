import type { FighterId, Pose } from '../game/types';
import { FPS } from '../game/combat';
import { ease, unit } from './direction';

// Visual time only. The simulation deliberately holds age, position and
// attack progress on contact. The victim takes the force during that hold.
export function response(id: FighterId) {
	const heavy = id === 'div-e-sepid' || id === 'rostam' || id === 'manticore' || id === 'akvan';
	const weight = heavy ? 0.87 : 1;
	const pose = {
		hurt: 0,
		snap: 0,
		settle: 0,
		carry: 0,
		drag: 0,
		plant: 0,
		catchStep: 0,
		stepThrough: 0,
		armStep: 0,
		rise: 0,
		tuck: 0,
		planted: 0,
		rebound: 0,
		curl: 0,
		arms: 0,
		push: 0,
		step: 0
	};
	let at = -Infinity,
		held = 0,
		elapsed = 0;
	let contactX = 0;
	let landed = -Infinity,
		flying = false,
		hardLanding = false,
		previous = -Infinity;
	return (state: Pose & { x?: number; y?: number }, freeze: number) => {
		const { action, time, progress: p, airborne, knocked, reaction } = state;
		const hit = action === 'hit';
		const forced = !!state.weaponFall;
		const down = action === 'downed';
		const lift = action === 'rise';
		const fresh = time < previous;
		previous = time;
		if (!hit || fresh) {
			at = -Infinity;
			held = elapsed = 0;
		}
		if (hit && !p && freeze > 0 && at !== time) {
			contactX = state.x ?? 0;
			at = time;
			held = freeze;
			elapsed = 0;
		}
		// Count unique simulation frames. Additional draws at high refresh
		// rates and paused matches must reproduce the very same pose.
		const now = held ? (p > 0 ? held : Math.max(elapsed, held - freeze)) : 0;
		pose.armStep = (now - elapsed) / FPS;
		elapsed = now;
		// Finish compressing during the pause, so releasing it doesn't
		// apply the remaining blend and the full knockback on one frame.
		const pause = held ? unit(elapsed / held) : 0;
		const drive = forced ? pause * (1.48 - 0.48 * pause) : unit(elapsed / Math.min(6, held || 1));
		pose.carry = held ? 0.145 + 0.655 * drive : 0;
		// The upper body gives first; the back foot catches the moving
		// weight and only then does the front foot come off its mark.
		const since = (time - at) * FPS;
		const travel = contactX - (state.x ?? 0);
		const lag = forced ? 0.31 : 0.18;
		pose.drag =
			held && since < 7
				? (0.73 * Math.max(-lag, Math.min(lag, travel)) -
						state.facing * (forced ? 0.089 : 0.024) * ease(pause)) *
					(1 - ease(since / 7))
				: 0;
		const grounded = hit && !airborne && !knocked && held && reaction !== 'sweep';
		pose.plant = grounded
			? Math.max(-0.21, Math.min(0.21, travel - pose.drag)) * (1 - ease((p - 0.28) / 0.56))
			: 0;
		pose.catchStep = grounded ? Math.sin(Math.PI * unit((p + pause * 0.065) / 0.43)) : 0;
		pose.stepThrough = grounded ? Math.sin(Math.PI * unit((p - 0.28) / 0.56)) : 0;
		const force = weight * (0.76 + 0.24 * ease((held - 3) / 10));
		const impact = held ? force * (0.28 + (forced ? 0.68 : 0.48) * ease(drive)) : 0;
		const through = impact + (1 - impact) * ease((p + 0.025) / 0.27);
		const roll = held ? 0.94 * weight : 1;
		pose.hurt = hit ? roll * through * (1 - ease((p - 0.29) / 0.67)) : 0;
		// A high hit turns the head immediately. On a body hit the
		// chin comes down a beat later and the hands close over the ribs.
		const high = reaction === 'high' || reaction === 'cross' || reaction === 'rising';
		const shock = Math.min(
			1,
			impact * (high ? 1.09 : 0.53) + (high ? 0.22 : 0) * Math.sin(Math.PI * pause)
		);
		pose.snap = hit ? (shock + (1 - shock) * ease(p / 0.28)) * (1 - ease((p - 0.34) / 0.63)) : 0;
		pose.arms = pose.hurt * (0.64 + 0.36 * ease((p + 0.18 * impact * pause) / 0.22));
		pose.settle = hit && !knocked ? ease((p - 0.55) / 0.19) * (1 - ease((p - 0.78) / 0.2)) : 0;
		if (fresh || (!down && !(hit && knocked) && action !== 'ko')) landed = -Infinity;
		else if (!airborne && (flying || (!Number.isFinite(landed) && down))) {
			landed = time;
			hardLanding = forced;
		}
		flying = airborne;
		// The knees draw up during the fall. Let the soles recoil once
		// on landing while the weight stays on the back and shoulders.
		const bounce = unit(((time - landed) * FPS) / 10);
		pose.rebound = Math.sin(Math.PI * bounce) * (1 - bounce) * weight * (hardLanding ? 1.56 : 1);
		const tuck = forced ? 0.8 * ease((p - 0.05) / 0.41) * (1 - ease((p - 0.45) / 0.55)) : 0;
		pose.curl = knocked && airborne ? Math.max(tuck, ease(((state.y ?? 0) - 0.03) / 0.77)) : 0;
		// Match the two slopes at the change from the 15-tick knockdown
		// to the 12-tick rise. The knees tuck, the soles take the weight,
		// then the shoulders follow without a second impulse.
		const gather = unit((p - 0.48) / 0.52);
		const rise = down
			? 0.22 * gather * gather * (1.6 - 0.6 * gather)
			: lift
				? 0.22 + 0.78 * p * (0.61 + p * (1.03 - 0.64 * p))
				: 0;
		pose.rise = down || lift ? 1 - ease(rise) : 0;
		pose.planted = ease(rise / 0.33);
		pose.step = ease((rise - 0.15) / 0.57);
		const occupied = id === 'kaveh' || id === 'jamshid' || id === 'fatemeh-khanum';
		pose.push = occupied ? 0 : ease(rise / 0.24) * (1 - ease((rise - 0.35) / 0.36));
		pose.tuck = Math.sin(Math.PI * rise);
		return pose;
	};
}
