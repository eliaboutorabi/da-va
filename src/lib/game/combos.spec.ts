import { expect, test } from 'vitest';
import { step, type Battle } from './combat';
import { basics } from './moves';
import { comboRoute, followUp, practicePair } from './training';
import { ids, neutral, type Action, type Controls, type Side } from './types';

function tick(game: Battle, side: Side, input: Partial<Controls> = {}, guard = false) {
	const player = { ...neutral(), ...input };
	const other = { ...neutral(), block: guard };
	step(game, side ? [other, player] : [player, other]);
}

test.each(ids)('%s can launch and juggle from five separate taps on either side', (id) => {
	for (const side of [0, 1] as const) {
		const game = practicePair(id, id);
		const player = game.fighters[side];
		const actions: Action[] = [];
		let count = 0;
		for (let frame = 0; frame < 110 && count < 5; frame++) {
			const tap = frame === 0 || (count > 0 && game.freeze === 2);
			tick(game, side, { punch: tap }, count > 0);
			if (player.combo > count) {
				if (!count) expect(frame).toBe(basics.punch.startup);
				count = player.combo;
				actions.push(player.action);
				if (count < 5) {
					const hint = comboRoute(game, side) ?? followUp(game, side);
					expect(hint).toMatchObject({ next: 'punch', timing: 1 });
				}
			}
		}
		expect(actions).toEqual(['punch', 'cross', 'uppercut', 'cross', 'uppercut']);
		expect(player.comboDamage).toBe(23);
		expect(game.fighters[1 - side].juggles).toBe(2);
		expect(comboRoute(game, side)).toBeNull();
		expect(player.timing).toBe(0);
	}
});

test('the four-hit kick branch consumes taps during hitstop but never repeats held buttons', () => {
	const game = practicePair('anahita', 'zahak');
	const player = game.fighters[0];
	for (const [press, action] of [
		['punch', 'punch'],
		['punch', 'cross'],
		['kick', 'kick'],
		['kick', 'roundhouse']
	] as const) {
		const before = player.combo;
		tick(game, 0, { [press]: true });
		for (let i = 0; i < 32 && player.combo === before; i++) tick(game, 0);
		expect(player.combo).toBe(before + 1);
		expect(player.action).toBe(action);
		if (action === 'kick') expect(comboRoute(game, 0)).toMatchObject({ next: 'kick', timing: 1 });
	}
	const held = practicePair('rostam', 'zahak');
	for (let i = 0; i < 48; i++) tick(held, 1, { punch: true });
	expect(held.fighters[0].health).toBe(96);
});

test('a tap buffered before contact needs a clean hit to launch', () => {
	for (const guard of [true, false]) {
		const game = practicePair('rostam', 'zahak');
		tick(game, 0, { right: true, punch: true }, guard);
		for (let i = 1; i <= basics.cross.startup; i++)
			tick(game, 0, { punch: i === basics.cross.startup - 2 }, guard);
		expect(game.fighters[0].action).toBe('cross');
		while (game.freeze) tick(game, 0, {}, guard);
		tick(game, 0, {}, guard);
		expect(game.fighters[0].action).toBe(guard ? 'cross' : 'uppercut');
	}
});

test('a blocked attack and a low sweep never grant the standing kick branch', () => {
	for (const low of [false, true]) {
		const game = practicePair('rostam', 'kaveh');
		tick(game, 0, { kick: true, down: low }, !low);
		for (let i = 0; i < 10; i++) tick(game, 0, {}, !low);
		expect(comboRoute(game, 0)).toBeNull();
		tick(game, 0, { kick: true }, !low);
		for (let i = 0; i < 10; i++) {
			tick(game, 0, {}, !low);
			expect(game.fighters[0].action).not.toBe('roundhouse');
		}
	}
});

test('the launch hint expires on the first live frame the opponent can guard', () => {
	for (const delay of [5, 6]) {
		const game = practicePair('rostam', 'kaveh');
		tick(game, 0, { right: true, punch: true });
		for (let i = 0; i < basics.cross.startup; i++) tick(game, 0);
		while (game.freeze) {
			expect(comboRoute(game, 0)?.timing).toBe(1);
			tick(game, 0);
		}
		for (let i = 0; i < delay; i++) tick(game, 0, {}, true);
		if (delay < 6) expect(comboRoute(game, 0)?.next).toBe('punch');
		else expect(comboRoute(game, 0)).toBeNull();
		tick(game, 0, { punch: true }, true);
		for (let i = 0; i < basics.uppercut.startup; i++) tick(game, 0, {}, true);
		expect(game.fighters[0].combo).toBe(delay < 6 ? 2 : 1);
	}
});
