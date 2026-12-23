import { neutral, type Controls, type Difficulty, type Match, type Side } from './types';

// Even the fastest CPU has a reaction delay. Decisions see the same poses,
// positions and timing prompts as a human, never an opponent's button state.
const levels = {
	easy: { reaction: 17, caution: 0.21, confirm: 0.14, pause: 26 },
	normal: { reaction: 10, caution: 0.54, confirm: 0.42, pause: 14 },
	hard: { reaction: 6, caution: 0.77, confirm: 0.76, pause: 8 }
};

export function createCpu(difficulty: Difficulty, seed = 1951) {
	const level = levels[difficulty];
	const random = () => {
		seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
		return seed / 0x100000000;
	};
	let held = neutral();
	let until = 0;
	let lastAction = '';
	let lastProgress = 0;
	let react = 0;
	let followUp = 0;
	let confirming = false;
	let lastThreat = '';
	let repeats = 0;
	const wait = (frame: number, ticks: number, c: Controls) => {
		until = frame + ticks;
		held = c;
		return c;
	};
	return (match: Match, side: Side): Controls => {
		const now = match.frame;
		if (match.phase !== 'fight') {
			react = followUp = 0;
			lastAction = '';
			lastThreat = '';
			repeats = 0;
			confirming = false;
			return wait(now, level.reaction * 2, neutral());
		}
		const me = match.fighters[side];
		const foe = match.fighters[1 - side];
		const distance = Math.abs(me.x - foe.x);
		const forward = me.facing === 1 ? 'right' : 'left';
		const back = me.facing === 1 ? 'left' : 'right';
		const reactive = me.id === 'rostam' || me.id === 'ibn-sina';

		if (foe.action !== lastAction || foe.progress < lastProgress) {
			lastAction = foe.action;
			if (['punch', 'kick', 'special', 'forward', 'super'].includes(foe.action)) {
				repeats = foe.action === lastThreat ? repeats + 1 : 0;
				lastThreat = foe.action;
			}
			// A patient CPU waits to parry a recognizable long windup.
			const delay = foe.action === 'forward' && foe.id !== 'gordafarid' ? 10 : level.reaction;
			react = now + Math.max(delay, level.reaction) + Math.floor(random() * 4);
		}
		lastProgress = foe.progress;
		if (me.timing > 0 && !confirming) {
			confirming = true;
			followUp = random() < level.confirm ? now + level.reaction : 0;
		} else if (!me.timing) {
			confirming = false;
			followUp = 0;
		}

		if (followUp && now >= followUp) {
			followUp = 0;
			const c = neutral();
			c.special = true;
			c[forward] = distance > 1.8 && me.id !== 'zahak';
			return wait(now, 2, c);
		}

		if (react && now >= react) {
			react = 0;
			const move = foe.action;
			const threat =
				move === 'punch' ||
				move === 'kick' ||
				move === 'super' ||
				move === 'forward' ||
				(move === 'special' && foe.id !== 'ibn-sina' && foe.id !== 'rostam');
			if (
				threat &&
				distance < 3 &&
				foe.progress < 0.55 &&
				random() < level.caution + Math.min(2, repeats) * 0.1
			) {
				const c = neutral();
				if (reactive && move !== 'super' && random() < 0.4) c.special = true;
				else {
					c.block = true;
					c.down =
						(move === 'kick' && foe.crouching) ||
						(move === 'forward' && (foe.id === 'zahak' || foe.id === 'gordafarid'));
				}
				return wait(now, 14, c);
			}
		}
		if (now < until) return held;
		const c = neutral();
		const pause = level.pause + Math.floor(random() * level.pause);
		if (
			me.action === 'hit' ||
			me.action === 'ko' ||
			(['punch', 'kick', 'forward', 'special', 'super'].includes(me.action) &&
				me.progress < (difficulty === 'hard' ? 0.88 : 1))
		) {
			return wait(now, Math.ceil(pause / 2), c);
		}
		if (me.airborne) {
			if (distance < 1.7 && me.y < 1.15) c.kick = true;
			return wait(now, 4, c);
		}
		const trap = foe.zone;
		if (
			trap &&
			Math.abs(trap.x - me.x) < trap.radius + 0.65 &&
			distance > 1.65 &&
			random() < level.caution
		) {
			c[forward] = c.up = true;
			return wait(now, 9, c);
		}
		const reach = me.id === 'gordafarid' ? 2.53 : 3.15;
		if (me.meter === 100 && distance < reach && foe.action !== 'block' && random() < 0.65) {
			c.super = true;
			return wait(now, pause, c);
		}
		if (random() < level.pause / 70) return wait(now, pause, c);
		if (distance > 1.49) {
			if (distance < 2.56 && random() < 0.34) {
				c.special = true;
				c[forward] = me.id === 'ibn-sina' || me.id === 'rostam';
			} else {
				c[forward] = true;
				c.up = distance > 2.55 && random() < 0.19;
			}
			return wait(now, Math.min(pause, 14), c);
		}

		if (repeats >= 2 && difficulty !== 'easy' && random() < level.caution) {
			if (foe.progress > 0.48 && foe.progress < 0.78) {
				if (distance < 1.3) c.punch = true;
				else c.kick = true;
			}
			return wait(now, pause, c);
		}
		const choice = random();
		if (foe.action === 'block' && !foe.crouching && random() < level.caution) {
			c.kick = c.down = true;
		} else if (choice < 0.12 && Math.abs(me.x) < 3.2) c[back] = true;
		else if (choice < 0.24) c.block = true;
		else if (choice < 0.47) {
			if (me.id === 'ibn-sina' && distance < 1.3) c.punch = true;
			else {
				c.special = true;
				c[forward] = reactive || random() < 0.55;
			}
		} else if (choice < 0.74 || distance > 1.28) {
			c.kick = true;
			c.down = random() < 0.3;
		} else c.punch = true;
		return wait(now, pause, c);
	};
}
