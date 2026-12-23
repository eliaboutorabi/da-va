import type { FighterId, Pose } from '../game/types';
import { basics } from '../game/moves';
import { ease, unit } from './direction';
import { stature } from './stature';
import { palettes } from './costume';

type Actor = Pose & { id?: FighterId };
const grab = basics.throw;
// The defender has ten ticks to escape, then 22 ticks of flight.
const launch = 10 / (10 + 22);
const length = grab.startup + grab.active + grab.recovery;

// Both rigs evaluate the same pair of shoulders in the defender's frame.
// Using the captured fighter's clock keeps late grabs, impact freezes and
// throw breaks in sync, regardless of which rig renders first.
export function clinch(id: FighterId, self: Actor, rival: Actor | undefined, gap: number) {
	if (!rival?.id) return;
	const attack = self.action === 'throw';
	if (!attack && !(self.action === 'thrown' && rival.action === 'throw')) return;
	const target = attack ? rival : self;
	const targetID = attack ? rival.id : id;
	const caught = target.action === 'thrown';
	const progress = caught ? target.progress : 0;
	const phase = unit(progress / launch);
	const heave = ease((phase - 0.5) / 0.5);
	const pull = ease(phase / 0.55) * (1 - heave);
	const reach = ease((self.progress * length - 1) / (grab.startup - 1));
	const release = ease((progress - launch) / 0.14);
	const weight = attack
		? reach *
			(caught ? 1 - release : 1 - ease((self.progress * length - grab.startup - grab.active) / 6))
		: 1 - release;
	const far = ease((gap - 1.03) / 0.33);
	const build =
		palettes[targetID].build * (['div-e-sepid', 'akvan'].includes(targetID) ? 0.93 : 0.9);
	const targetHeight = stature(targetID);
	const scale = stature(id);
	const x = 12 + 5 * far + 7 * pull - heave,
		y = 91 - 12 * pull + 10 * heave;
	const lean = 0.22 + 0.15 * pull - 0.11 * heave;
	const twist = 1.24 + 0.28 * pull + 0.12 * heave;
	const shoulderX = x + 49 * Math.sin(lean),
		shoulderY = y + 49 * Math.cos(lean);
	const turn = 26 * build * Math.cos(twist);
	const span = 26 * build * Math.sin(twist);
	const drop = unit((scale - targetHeight) / 0.2);
	return {
		attack,
		weight,
		caught,
		pull,
		heave,
		release,
		hipX: attack ? 12 + 17 * far - 7 * pull + 5 * heave : x,
		hipY: attack ? 94 - 17 * drop - 14 * pull + 7 * heave : y,
		lean: attack ? 0.29 + 0.14 * far - 0.16 * pull + 0.05 * heave : lean,
		twist: attack ? 1.31 + 0.16 * pull + 0.24 * heave : twist,
		// The wrist sits one palm behind the shoulder cap. The front hand
		// hooks over the shoulder while the back hand takes the upper arm.
		reach: (side: number) =>
			(100 * gap - (shoulderX + side * turn * Math.cos(lean)) * targetHeight - 13) / scale,
		height: (side: number) =>
			((shoulderY - side * turn * Math.sin(lean) + (side < 0 ? 3 : -10)) * targetHeight) / scale,
		depth: (side: number) => (-side * (span + 2) * targetHeight) / scale
	};
}
