import { Vector3 } from 'three';
import { expect, test } from 'vitest';
import { createMatch, step } from '../game/combat';
import { neutral } from '../game/types';
import { Director } from './direction';
import { createFighter } from './fighter';

const pairs = [
	['rostam', 'fatemeh-khanum', 0, 1.32],
	['div-e-sepid', 'fatemeh-khanum', 1, 1.33],
	['anahita', 'zahak', 0, 1.1],
	['kaveh', 'rudabeh', 1, 1.18]
] as const;

test.each(pairs)(
	'%s and %s keep two real grips through the pull and release',
	(a, b, side, gap) => {
		const match = createMatch(a, b);
		match.phase = 'fight';
		match.fighters[0].x = -gap / 2;
		match.fighters[1].x = gap / 2;
		const models = [createFighter(a), createFighter(b)];
		const director = new Director();
		const attacker = models[side],
			defender = models[1 - side];
		const own = new Vector3(),
			other = new Vector3();
		function distance(a: string, b: string) {
			attacker.root.getObjectByName(a)!.getWorldPosition(own);
			defender.root.getObjectByName(b)!.getWorldPosition(other);
			return own.distanceTo(other);
		}
		const victim = match.fighters[1 - side];
		let peak = 0,
			lift = 0;
		const samples = new Set<number>();
		try {
			for (let frame = 0; frame < 51; frame++) {
				const input: [ReturnType<typeof neutral>, ReturnType<typeof neutral>] = [
					neutral(),
					neutral()
				];
				input[side].grab = frame === 4;
				step(match, input);
				for (const event of match.events) director.event(event, match);
				for (const [index, model] of models.entries()) {
					const f = match.fighters[index];
					model.root.position.set(f.x, f.y, 0);
					model.pose(f, 1, match.fighters[1 - index]);
				}
				const shot = director.frame(match, false);
				expect(director.frame(match, true).weight).toBe(0);
				if (victim.action !== 'thrown') continue;
				if (victim.age <= 10) {
					samples.add(victim.age);
					expect(distance('head', 'head')).toBeGreaterThan(0.26);
					expect(distance('rear fist', 'rear arm')).toBeLessThan(0.23);
					expect(distance('lead fist', 'lead arm')).toBeLessThan(0.23);
				}
				if (victim.age < 10) expect(shot.weight).toBe(0);
				peak = Math.max(peak, shot.weight);
				if (victim.age === 16) {
					expect(distance('rear fist', 'rear arm')).toBeGreaterThan(0.42);
					lift = victim.y;
				}
			}
			expect(samples.size).toBe(11);
			expect(peak).toBeGreaterThan(0.5);
			expect(lift).toBeGreaterThan(0.2);
			expect(director.frame(match, false).weight).toBe(0);
		} finally {
			for (const model of models) model.dispose();
		}
	}
);

test('breaking the hold releases both fighters without an impact cut', () => {
	const match = createMatch('anahita', 'rostam');
	match.phase = 'fight';
	match.fighters[0].x = -0.59;
	match.fighters[1].x = 0.59;
	const director = new Director();
	for (let i = 0; i < 26; i++) {
		const target = match.fighters[1];
		step(match, [
			{ ...neutral(), grab: i === 1 },
			{ ...neutral(), grab: target.action === 'thrown' && target.age === 4 }
		]);
		for (const event of match.events) director.event(event, match);
		expect(director.frame(match, false).weight).toBe(0);
	}
	expect(match.fighters[1].health).toEqual(100);
	expect(match.fighters[1].action).not.toBe('thrown');
});
