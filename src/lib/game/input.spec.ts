import { describe, expect, it, vi, afterEach } from 'vitest';
import { Input, keys } from './input';
import { step } from './combat';
import { practicePair } from './training';
function pad(index: number, button: number | number[], x = 0, y = 0) {
	const buttons = Array.isArray(button) ? button : [button];
	return {
		index,
		connected: true,
		axes: [x, y],
		buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: buttons.includes(i) }))
	};
}
describe('Input sampling', () => {
	afterEach(() => vi.unstubAllGlobals());
	it.each(['keyboard', 'D-pad', 'stick', 'touch', 'button'])(
		'preserves both edges of a fast %s double tap through to combat',
		(device) => {
			const buttons = { up: 12, down: 13, left: 14, right: 15 };
			for (const key of ['up', 'down', 'right', 'left'] as const) {
				for (const sampled of [true, false]) {
					const input = new Input();
					const game = practicePair('rostam', 'zahak');
					game.fighters[0].x = -2.5;
					game.fighters[1].x = 2.5;
					const side = key === 'left' && device !== 'touch' && device !== 'button' ? 1 : 0;
					const devices = [pad(0, []), pad(1, [])];
					vi.stubGlobal('navigator', { getGamepads: () => devices });
					const set = (on: boolean) => {
						if (device === 'keyboard') input.key(keys[side][key], on);
						else if (device === 'touch') input.steer(7, on ? [key] : [], !on);
						else if (device === 'button') input.pointer(-1, on ? key : undefined);
						else {
							const x = Number(key === 'right') - Number(key === 'left');
							const y = Number(key === 'down') - Number(key === 'up');
							devices[side] = !on
								? pad(side, [])
								: device === 'D-pad'
									? pad(side, buttons[key])
									: pad(side, [], x, y);
							input.poll(vi.fn(), vi.fn());
						}
					};
					const tick = (on: boolean) => {
						const controls = [input.take(0), input.take(1)] as const;
						expect(controls[side][key]).toBe(on);
						expect(controls[1 - side][key]).toBe(false);
						step(game, [controls[0], controls[1]]);
					};
					set(true);
					if (sampled) tick(true);
					set(false);
					set(true);
					set(false);
					if (!sampled) tick(true);
					tick(false);
					tick(true);
					const actor = game.fighters[side];
					if (key === 'up' || key === 'down') {
						expect(actor.action).toBe('sidestep');
						expect(actor.depthStep).toBe(key === 'up' ? -1 : 1);
					} else {
						expect(actor.action).toBe('dash');
						if (key === 'right' || side === 1) expect(actor.running).toBe(true);
					}
					tick(false);
					tick(false);
				}
			}
		}
	);
	it('does not turn repeat keydowns, stick updates or overlapping holds into extra taps', () => {
		const input = new Input();
		input.key('KeyS', true);
		expect(input.take(0).down).toBe(true);
		for (let i = 0; i < 8; i++) {
			input.key('KeyS', true);
			input.steer(3, ['down']);
			expect(input.take(0).down).toBe(true);
		}
		input.key('KeyS', false);
		for (let i = 0; i < 8; i++) {
			input.steer(3, ['down']);
			expect(input.take(0).down).toBe(true);
		}
		input.steer(3, [], true);
		expect(input.take(0).down).toBe(false);
	});
	it('keeps a second tap with its strike instead of turning a low kick into a high kick', () => {
		const input = new Input();
		input.key('KeyS', true);
		expect(input.take(0).down).toBe(true);
		input.key('KeyS', false);
		input.key('KeyS', true);
		input.key('KeyG', true);
		input.key('KeyS', false);
		input.key('KeyG', false);
		expect(input.take(0)).toMatchObject({ down: true, kick: true });
		expect(input.take(0)).toMatchObject({ down: false, kick: false });
	});
	it('inserts only one gap when the second press is held and forgets pending taps on reset', () => {
		const input = new Input();
		input.key('KeyD', true);
		input.key('KeyD', false);
		input.key('KeyD', true);
		expect(Array.from({ length: 5 }, () => input.take(0).right)).toEqual([
			true,
			false,
			true,
			true,
			true
		]);
		input.key('KeyD', false);
		input.key('KeyD', true);
		expect(input.take(0).right).toBe(false);
		input.reset();
		expect(input.take(0).right).toBe(false);
		input.key('ArrowUp', true);
		input.key('ArrowUp', false);
		input.key('ArrowUp', true);
		input.reset({ keepDirections: true });
		expect(Array.from({ length: 3 }, () => input.take(1).up)).toEqual([true, true, true]);
	});
	it('drops a pending controller tap on disconnect without clearing the other seat', () => {
		const input = new Input();
		const devices = [pad(0, 12), pad(1, 13)];
		vi.stubGlobal('navigator', { getGamepads: () => devices });
		const poll = () => input.poll(vi.fn(), vi.fn());
		poll();
		expect(input.take(0).up).toBe(true);
		expect(input.take(1).down).toBe(true);
		devices[0] = pad(0, []);
		devices[1] = pad(1, []);
		poll();
		devices[0] = pad(0, 12);
		devices[1] = pad(1, 13);
		poll();
		expect(input.take(0).up).toBe(false);
		expect(input.take(1).down).toBe(false);
		devices[0].connected = false;
		poll();
		expect(input.take(0).up).toBe(false);
		expect(input.take(1).down).toBe(true);
	});
	it('keeps players on separate slots and signals a disconnect', () => {
		const input = new Input(),
			lost = vi.fn(),
			cmd = vi.fn();
		const devices = [null, pad(1, 2, 0.07), pad(2, 3, -0.85)];
		vi.stubGlobal('navigator', { getGamepads: () => devices });
		input.poll(cmd, lost);
		input.poll(cmd, lost);
		expect(cmd).toHaveBeenCalledTimes(3);
		expect(input.take(0)).toMatchObject({ punch: true, left: false, right: false, special: false });
		expect(input.take(1)).toMatchObject({ punch: false, left: true, special: true });
		devices[1] = null;
		expect(input.poll(cmd, lost)).toEqual([false, true]);
		expect(lost).toHaveBeenCalledWith(0);
		expect(input.take(1).left).toBe(true);
	});
	it('keeps a gamepad press and its direction between simulation ticks', () => {
		const input = new Input(),
			devices = [pad(0, 3, 0.8)];
		vi.stubGlobal('navigator', { getGamepads: () => devices });
		input.poll(vi.fn(), vi.fn());
		devices[0] = pad(0, -1);
		input.poll(vi.fn(), vi.fn());
		expect(input.take(0)).toMatchObject({ right: true, special: true });
		expect(input.take(0)).toMatchObject({ right: false, special: false });
	});
	it.each(['keyboard', 'touch', 'controller'])(
		'keeps the %s diagonal held at the strike even when released before the next tick',
		(device) => {
			const input = new Input();
			const devices = [pad(0, [], 0.7, 0.7)];
			vi.stubGlobal('navigator', { getGamepads: () => devices });
			const poll = () => input.poll(vi.fn(), vi.fn());
			if (device === 'keyboard') {
				input.key('KeyD', true);
				input.key('KeyS', true);
			} else if (device === 'touch') input.steer(7, ['down', 'right']);
			else poll();
			expect(input.take(0)).toMatchObject({ right: true, down: true, special: false });
			if (device === 'keyboard') {
				input.key('KeyH', true);
				input.key('KeyH', false);
				input.key('KeyD', false);
				input.key('KeyS', false);
			} else if (device === 'touch') {
				input.pointer(9, 'special');
				input.pointer(9);
				input.steer(7, [], true);
			} else {
				devices[0] = pad(0, 3, 0.7, 0.7);
				poll();
				devices[0] = pad(0, []);
				poll();
			}
			expect(input.take(0)).toMatchObject({ right: true, down: true, special: true });
			expect(input.take(0)).toMatchObject({ right: false, down: false, special: false });
			expect(input.take(1)).toMatchObject({ right: false, down: false, special: false });
		}
	);
	it('captures brief keyboard and pointer taps exactly once, and clears held inputs on pause', () => {
		const input = new Input();
		input.key('KeyF', true);
		input.key('KeyF', false);
		input.pointer(73, 'kick');
		input.pointer(73);
		input.key('ArrowRight', true);
		expect(input.take(0)).toMatchObject({ punch: true, kick: true, right: false });
		expect(input.take(0)).toMatchObject({ punch: false, kick: false });
		expect(input.take(1).right).toBe(true);
		input.reset();
		expect(input.take(1).right).toBe(false);
	});
	it('can carry held directions through an intro skip without carrying an attack', () => {
		const input = new Input();
		input.key('KeyW', true);
		input.pointer(4, 'right');
		input.key('KeyF', true);
		input.pointer(5, 'kick');
		input.key('ArrowLeft', true);
		input.reset({ keepDirections: true });
		expect(input.take(0)).toMatchObject({ up: true, right: true, punch: false, kick: false });
		expect(input.take(1).left).toBe(true);
		input.reset();
		expect(input.take(0)).toMatchObject({ up: false, right: false });
		expect(input.take(1).left).toBe(false);
	});
	it('separates weapon and grab on keyboard, touch and controller', () => {
		const input = new Input();
		input.key('KeyV', true);
		input.key('KeyP', true);
		expect(input.take(0)).toMatchObject({ weapon: true, grab: false });
		expect(input.take(1)).toMatchObject({ weapon: false, grab: true });
		input.reset();
		input.key('KeyB', true);
		input.key('KeyU', true);
		expect(input.take(0)).toMatchObject({ weapon: false, grab: true });
		expect(input.take(1)).toMatchObject({ weapon: true, grab: false });
		input.reset();
		input.pointer(5, 'grab');
		input.pointer(5);
		expect(input.take(0).grab).toBe(true);
		expect(input.take(0).grab).toBe(false);
		const devices = [pad(0, 1), pad(1, 6)];
		vi.stubGlobal('navigator', { getGamepads: () => devices });
		const cmd = vi.fn();
		input.poll(cmd, vi.fn());
		expect(input.take(0)).toMatchObject({ weapon: true, grab: false });
		expect(input.take(1)).toMatchObject({ weapon: false, grab: true, block: false });
		expect(cmd).not.toHaveBeenCalledWith('reset', 0);
		devices[0] = pad(0, 10);
		input.poll(cmd, vi.fn());
		expect(cmd).toHaveBeenCalledWith('reset', 0);
		expect(input.take(0).weapon).toBe(false);
	});
	it('waits for a held menu button to be released before using it to strike', () => {
		const input = new Input(),
			devices = [pad(0, 1, 0.7)];
		vi.stubGlobal('navigator', { getGamepads: () => devices });
		input.poll(vi.fn(), vi.fn());
		input.reset({ keepDirections: true });
		input.poll(vi.fn(), vi.fn());
		expect(input.take(0)).toMatchObject({ weapon: false, right: true });
		devices[0] = pad(0, -1);
		input.poll(vi.fn(), vi.fn());
		devices[0] = pad(0, 1);
		input.poll(vi.fn(), vi.fn());
		expect(input.take(0)).toMatchObject({ weapon: true, right: false });
	});
	it.each(['stick', 'D-pad'])(
		'guards at the correct height on P2 with the %s on either side',
		(source) => {
			for (const away of [1, -1] as const) {
				for (const [attack, frames, standing, crouched] of [
					[2, 7, 'block', 'crouch'], // High jab passes over the crouching player.
					[1, 17, 'block', 'hit'], // A weapon cuts through down-back.
					[[0, 13], 11, 'hit', 'block'] // A sweep gets under standing back.
				] as const) {
					for (const low of [false, true]) {
						const m = practicePair('rostam', 'zahak');
						const [p1, p2] = m.fighters;
						p1.x = 2.82 * away;
						p2.x = 4 * away;
						p1.facing = away;
						p2.facing = away === 1 ? -1 : 1;
						const back = away === 1 ? 15 : 14;
						const defender =
							source === 'stick'
								? pad(1, [], 0.5 * away, low ? 0.5 : 0)
								: pad(1, low ? [back, 13] : back);
						const devices = [pad(0, typeof attack === 'number' ? attack : [...attack]), defender];
						vi.stubGlobal('navigator', { getGamepads: () => devices });
						const input = new Input();
						input.poll(vi.fn(), vi.fn());
						for (let i = 0; i < frames; i++) {
							step(m, [input.take(0), input.take(1)]);
							if (i === 0 && attack === 1) {
								devices[0] = pad(0, []);
								input.poll(vi.fn(), vi.fn());
							}
						}
						const expected = low ? crouched : standing;
						expect(p2.action).toBe(expected);
						expect(p2.health === 100).toBe(expected !== 'hit');
						expect(p2.timing).toBe(0);
					}
				}
			}
		}
	);
	it('preserves simultaneous weapon trades and lets grab take priority over a held guard', () => {
		const m = practicePair('sudabeh', 'anahita');
		const input = new Input();
		const devices = [pad(0, 1), pad(1, 1)];
		vi.stubGlobal('navigator', { getGamepads: () => devices });
		input.poll(vi.fn(), vi.fn());
		step(m, [input.take(0), input.take(1)]);
		devices[0] = pad(0, []);
		devices[1] = pad(1, []);
		input.poll(vi.fn(), vi.fn());
		for (let i = 1; i < 13; i++) step(m, [input.take(0), input.take(1)]);
		expect(m.fighters.map((f) => f.health)).toEqual([93, 93]);
		const next = practicePair('sudabeh', 'anahita');
		devices[0] = pad(0, 4);
		devices[1] = pad(1, [4, 6]);
		input.poll(vi.fn(), vi.fn());
		for (let i = 0; i < 9; i++) step(next, [input.take(0), input.take(1)]);
		expect(next.fighters[0].action).toBe('thrown');
	});
});
