import { expect, test } from 'vitest';
import { step, stringPrompt } from './combat';
import { bearings, buttons, bearingOf } from './strings';
import { technique, type Bearing, type Button } from './techniques';
import { practicePair } from './training';
import { ids, neutral, type Controls } from './types';

function direction(b: Bearing, facing: 1 | -1) {
	const relative = b === 'low' ? 0 : b === 'in' || b === 'inLow' ? 1 : -1;
	return {
		down: b === 'low' || b.endsWith('Low'),
		right: relative * facing > 0,
		left: relative * facing < 0
	};
}

test.each(ids)(
	'%s connects the full move list on either side with held and released directions',
	(id) => {
		const errors: string[] = [];
		for (const side of [0, 1] as const)
			for (const b of bearings)
				for (const button of buttons) {
					const route = technique(id, b, button);
					if (!route) {
						expect(button === 'special' && (b === 'in' || b === 'low')).toBe(true);
						continue;
					}
					for (const held of [true, false]) {
						const game = practicePair(id, id),
							me = game.fighters[side],
							foe = game.fighters[1 - side];
						const dir = direction(b, me.facing);
						expect(bearingOf((+dir.right - +dir.left) * me.facing, dir.down)).toBe(b);
						function tick(btn?: Button, guard = false) {
							const a: Controls = { ...neutral(), ...((held || !me.combo) && dir) };
							if (btn) a[btn] = true;
							const d = { ...neutral(), block: guard && !foe.knocked };
							step(game, side === 0 ? [a, d] : [d, a]);
						}
						let failed = false;
						for (const [i, key] of [button, route.next, route.finish].entries()) {
							tick(key, i > 0);
							for (let t = 0; t < 43 && me.combo === i; t++) tick(undefined, i > 0);
							if (
								me.combo !== i + 1 ||
								me.chainStep !== i + 1 ||
								me.route !== route ||
								(i < 2 && stringPrompt(game, side)?.next !== (i === 0 ? route.next : route.finish))
							) {
								errors.push(
									[
										side,
										b,
										button,
										held,
										i,
										key,
										me.action,
										me.combo,
										me.chainStep,
										foe.action,
										foe.y,
										(foe.x - me.x).toFixed(2)
									].join(' ')
								);
								failed = true;
								break;
							}
							if (i < 2) while (game.freeze > 2) tick(undefined, true);
						}
						if (!failed) {
							expect(stringPrompt(game, side)).toBeUndefined();
							expect(me.comboDamage).toBeGreaterThan(13);
							expect(me.comboDamage).toBeLessThanOrEqual(29);
						}
					}
				}
		expect(errors.slice(0, 12)).toEqual([]);
	}
);
test.each(ids)('%s has no free chain on a guarded or missed opener', (id) => {
	for (const b of bearings)
		for (const button of buttons) {
			const route = technique(id, b, button);
			if (!route) continue;
			for (const guard of [true, false]) {
				const game = practicePair(id, id);
				if (!guard) game.fighters[1].x = 3.8;
				for (let t = 0; t < 48; t++) {
					const inputs = { ...neutral(), ...direction(b, 1), [button]: true };
					step(game, [inputs, { ...neutral(), block: guard, down: route.move.height === 'low' }]);
					expect(stringPrompt(game, 0)).toBeUndefined();
				}
				expect(game.fighters[0].combo).toBe(0);
				expect(game.fighters[1].health).toBe(100);
			}
		}
});

test('the last indicated follow-up tick still connects for either player', () => {
	for (const side of [0, 1] as const) {
		const game = practicePair('rostam', 'rostam');
		const me = game.fighters[side];
		function tick(cmd: Partial<Controls> = {}) {
			const c = { ...neutral(), ...cmd };
			const d = { ...neutral(), block: me.combo > 0 };
			step(game, side === 0 ? [c, d] : [d, c]);
		}
		tick({ punch: true, [side === 0 ? 'right' : 'left']: true });
		for (let i = 0; i < 8; i++) tick();
		while (game.freeze) tick();
		for (let i = 0; i < 5; i++) tick();
		expect(stringPrompt(game, side)?.next).toBe('punch');
		tick({ punch: true });
		expect(me.chainStep).toBe(2);
		for (let i = 0; i < 12; i++) tick();
		expect(me.combo).toBe(2);
	}
});
