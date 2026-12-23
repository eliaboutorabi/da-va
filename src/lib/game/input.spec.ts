import { describe, expect, it, vi, afterEach } from 'vitest';
import { Input } from './input';
function pad(index: number, button: number, x = 0) {
	return {
		index,
		connected: true,
		axes: [x, 0],
		buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: button === i }))
	};
}
describe('Input sampling', () => {
	afterEach(() => vi.unstubAllGlobals());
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
});
