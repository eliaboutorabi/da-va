import { directions as motion } from './stick';
import { neutral, type Controls, type Side } from './types';

export const keys: Record<keyof Controls, string>[] = [
	{
		left: 'KeyA',
		right: 'KeyD',
		up: 'KeyW',
		down: 'KeyS',
		punch: 'KeyF',
		kick: 'KeyG',
		weapon: 'KeyV',
		grab: 'KeyB',
		special: 'KeyH',
		block: 'KeyR',
		super: 'KeyT'
	},
	{
		left: 'ArrowLeft',
		right: 'ArrowRight',
		up: 'ArrowUp',
		down: 'ArrowDown',
		punch: 'KeyJ',
		kick: 'KeyK',
		weapon: 'KeyU',
		grab: 'KeyP',
		special: 'KeyL',
		block: 'KeyI',
		super: 'KeyO'
	}
];
export const bindings = new Set(keys.flatMap((k) => Object.values(k)));
type Direction = (typeof motion)[number];
const isDirection = (key: keyof Controls): key is Direction => motion.some((d) => key === d);
const directionKeys = new Map(
	keys.flatMap((layout, side) => motion.map((key) => [layout[key], { side, key }] as const))
);
const strikes = ['punch', 'kick', 'weapon', 'special'] as const;
const strikeKeys = keys.map((layout) => new Set(strikes.map((key) => layout[key])));
const actions = Object.keys(neutral()) as (keyof Controls)[];
export type Command =
	| 'left'
	| 'right'
	| 'up'
	| 'down'
	| 'accept'
	| 'back'
	| 'menu'
	| 'guide'
	| 'mode'
	| 'level'
	| 'other'
	| 'reset'
	| 'random'
	| 'drill';
const commands: Command[] = [
	'left',
	'right',
	'up',
	'down',
	'accept',
	'back',
	'menu',
	'guide',
	'mode',
	'level',
	'other',
	'reset',
	'random',
	'drill'
];
export function decodePad(p: Gamepad) {
	const b = (i: number) => !!p.buttons[i]?.pressed;
	const x = p.axes[0] ?? 0,
		y = p.axes[1] ?? 0;
	// A diagonal splits deflection between axes. Avoid losing the vertical
	// input when the stick is held at an angle with a lighter touch.
	const vertical = Math.abs(x) > 0.45 ? 0.45 : 0.55;
	const directions = {
		left: b(14) || x < -0.45,
		right: b(15) || x > 0.45,
		up: b(12) || y < -vertical,
		down: b(13) || y > vertical
	};
	return {
		controls: {
			...directions,
			punch: b(2),
			kick: b(0),
			weapon: b(1),
			grab: b(6),
			special: b(3),
			block: b(4),
			super: b(5) || b(7)
		},
		menu: {
			...directions,
			accept: b(0),
			back: b(1),
			menu: b(9),
			guide: b(2),
			mode: b(4),
			level: b(3),
			other: b(5),
			reset: b(10),
			drill: b(8),
			random: b(11)
		}
	};
}
export class Input {
	private held = new Set<string>();
	private buffered = new Set<string>();
	private pads: (ReturnType<typeof decodePad> | undefined)[] = [];
	private padTaps = [new Set<keyof Controls>(), new Set<keyof Controls>()];
	private pending: [Command, Side][] = [];
	private waitForRelease = [neutral(), neutral()];
	private slots: (number | null)[] = [null, null];
	private touch = new Map<number, keyof Controls>();
	private taps = new Set<keyof Controls>();
	private sticks = new Map<number, { keys: Direction[]; sampled: boolean; fresh: boolean }>();
	private previous = [neutral(), neutral()];
	private presses = [new Map<Direction, number>(), new Map<Direction, number>()];

	// Count actual presses separately from directions saved with a strike.
	// Two are enough for a dash or sidestep, even after a long frame.
	private press(side: number, key: Direction) {
		// Another device still holding this direction makes it one continuous hold.
		if (
			this.held.has(keys[side][key]) ||
			(this.pads[side]?.controls[key] && !this.waitForRelease[side][key])
		)
			return;
		if (side === 0) {
			for (const action of this.touch.values()) if (action === key) return;
			for (const stick of this.sticks.values())
				if (!stick.fresh && stick.keys.includes(key)) return;
		}
		const pending = this.presses[side];
		pending.set(key, pending.has(key) ? 2 : 1);
	}

	private clearPresses(side: number) {
		this.padTaps[side].clear();
		this.presses[side].clear();
		this.previous[side] = neutral();
	}

	// Replace the entire direction for each finger. Only buffer a quick
	// tap that began and ended between ticks, never an old drag position.
	steer(id: number, next: Direction[], released = false) {
		const last = this.sticks.get(id);
		if (next.length) {
			this.sticks.set(id, { keys: next, sampled: false, fresh: last?.fresh ?? true });
		} else {
			if (released && last && !last.sampled)
				for (const key of last.keys) {
					if (last.fresh) this.press(0, key);
					else this.taps.add(key);
				}
			this.sticks.delete(id);
		}
	}
	key(code: string, pressed: boolean) {
		if (pressed) {
			if (this.held.has(code)) return;
			const dir = directionKeys.get(code);
			if (dir) this.press(dir.side, dir.key);
			else this.buffered.add(code);
			this.held.add(code);
			// A direction held across the previous tick is no longer buffered.
			// Keep it with the strike for one sample in case both are released.
			const side = strikeKeys.findIndex((codes) => codes.has(code));
			if (side !== -1 && !this.held.has(keys[side].up)) {
				for (const dir of motion) {
					const key = keys[side][dir];
					if (this.held.has(key)) this.buffered.add(key);
				}
			}
		} else this.held.delete(code);
	}
	pointer(id: number, action?: keyof Controls) {
		if (action) {
			if (isDirection(action)) this.press(0, action);
			else this.taps.add(action);
			this.touch.set(id, action);
			if (strikes.some((key) => key === action)) {
				// A lift keeps this direction with the attack. A deliberate slide
				// back to centre or a pointer cancellation still clears the stick.
				for (const stick of this.sticks.values())
					if (!stick.keys.includes('up')) stick.sampled = false;
			}
		} else this.touch.delete(id);
	}
	reset({ keepDirections = false } = {}) {
		// A screen change consumes this poll. A second Start press must not
		// immediately undo a pause, including a pause caused by a disconnect.
		this.pending.length = 0;
		if (!keepDirections) this.sticks.clear();
		// Skipping an intro must not eat movement already held on the way in.
		// Pause and loss of focus still need a full release.
		for (const code of this.held)
			if (!keepDirections || !directionKeys.has(code)) this.held.delete(code);
		for (const [id, action] of this.touch)
			if (!keepDirections || !isDirection(action)) this.touch.delete(id);
		this.buffered.clear();
		this.taps.clear();
		for (const side of this.padTaps.keys()) {
			this.clearPresses(side);
			// A held menu button (especially B/Circle) must not become a
			// combat action immediately when a player resumes the round.
			const held = this.pads[side]?.controls;
			if (!held) continue;
			for (const key of actions) {
				this.waitForRelease[side][key] = held[key] && (!keepDirections || !isDirection(key));
			}
		}
	}
	// Slots remain stable when the other player disconnects.
	poll(onCommand: (command: Command, side: Side) => void, onLost: (side: Side) => void) {
		const devices = navigator.getGamepads?.() ?? [];
		const lost: Side[] = [];
		for (const side of [0, 1] as const) {
			const slot = this.slots[side];
			if (slot !== null && !devices[slot]?.connected) {
				this.slots[side] = null;
				this.pads[side] = undefined;
				this.clearPresses(side);
				this.waitForRelease[side] = neutral();
				lost.push(side);
			}
		}
		for (const p of devices) {
			if (!p?.connected) continue;
			let slot = this.slots.indexOf(p.index);
			if (slot < 0) {
				slot = this.slots.indexOf(null);
				if (slot < 0) continue;
				this.slots[slot] = p.index;
			}
			const pad = decodePad(p);
			const prev = this.pads[slot];
			// On high-refresh displays a whole press can fit between simulation ticks.
			for (const k of actions) {
				if (!pad.controls[k]) this.waitForRelease[slot][k] = false;
				else if (!prev?.controls[k]) {
					if (isDirection(k)) this.press(slot, k);
					else this.padTaps[slot].add(k);
				}
			}
			this.pads[slot] = pad;
			if (!pad.controls.up && strikes.some((key) => pad.controls[key] && !prev?.controls[key])) {
				for (const dir of motion) {
					if (pad.controls[dir] && !this.waitForRelease[slot][dir]) this.padTaps[slot].add(dir);
				}
			}
			for (const cmd of commands)
				if (pad.menu[cmd] && !prev?.menu[cmd]) this.pending.push([cmd, slot as Side]);
		}
		// Sample both controllers before any callback can reset input. A button
		// already down on the second controller is then latched on the same tick.
		for (const side of lost) onLost(side);
		for (const [cmd, side] of this.pending) onCommand(cmd, side);
		this.pending.length = 0;
		return this.slots.map((s) => s !== null);
	}
	take(side: Side) {
		const c = neutral(),
			pad = this.pads[side]?.controls;
		for (const key of actions) {
			const code = keys[side][key];
			c[key] =
				(!!pad?.[key] && !this.waitForRelease[side][key]) ||
				this.padTaps[side].has(key) ||
				this.held.has(code) ||
				this.buffered.has(code);
			this.buffered.delete(code);
		}
		this.padTaps[side].clear();
		if (side === 0) {
			for (const stick of this.sticks.values()) {
				for (const key of stick.keys) {
					if (stick.fresh) this.press(0, key);
					c[key] = true;
				}
				stick.sampled = true;
				stick.fresh = false;
			}
			for (const key of this.touch.values()) c[key] = true;
			for (const key of this.taps) c[key] = true;
			this.taps.clear();
		}
		const pending = this.presses[side];
		const previous = this.previous[side];
		// A new directional strike takes priority over movement in combat.
		// Never insert a gap that would turn down + kick into a high kick.
		const striking = pending.size > 0 && strikes.some((button) => c[button] && !previous[button]);
		for (const [key, count] of pending) {
			// Insert a single release between presses, then deliver the
			// next tap even if the player has already let go.
			c[key] = striking || !previous[key];
			if (!c[key]) continue;
			if (count === 1 || striking) pending.delete(key);
			else pending.set(key, 1);
		}
		this.previous[side] = c;
		return c;
	}
}
