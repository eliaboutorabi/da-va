import { ids } from '../game/types';
import { moves } from '../game/moves';
import { expect, test } from 'vitest';
import { createMatch, FIRST_INTRO_FRAMES, SUPER_FREEZE } from '../game/combat';
import { Director } from './direction';

test('the camera follows the dialogue cut, pulls back and settles before play', () => {
	const match = createMatch('rostam', 'zahak');
	const director = new Director();
	const at = (frame: number) => {
		match.frame = frame;
		return director.frame(match, false);
	};
	const cut = Math.ceil(FIRST_INTRO_FRAMES * 0.41);
	expect(at(cut - 1).speaker).toBe(0);
	expect(at(cut).speaker).toBe(1);
	expect(at(cut - 1).size).toBeLessThan(at(0).size);
	expect(at(cut * 2 - 1).size).toBeLessThan(at(cut).size);
	expect(at(cut * 2 - 1).opening).toBeGreaterThan(0.9);
	const wide = at(Math.floor(FIRST_INTRO_FRAMES * 0.94));
	expect(wide.weight).toBe(0);
	expect(wide.crane).toBeGreaterThan(0.5);
	expect(at(FIRST_INTRO_FRAMES).crane).toBeCloseTo(0);
});

test('reduced motion and a skipped introduction both use the combat camera', () => {
	const match = createMatch('anahita', 'kaveh');
	const director = new Director(true);
	for (const frame of [0, 150, 285]) {
		match.frame = frame;
		expect(director.frame(match, true)).toMatchObject({ opening: 0, crane: 0, weight: 0 });
	}
	match.frame = 24;
	match.phase = 'fight';
	expect(director.frame(match, false)).toMatchObject({ opening: 0, crane: 0, weight: 0 });
});

test('the entrance keeps the face inside a narrow viewport for each side of the cut', () => {
	const match = createMatch('gordafarid', 'zahak');
	const director = new Director(true);
	for (const frame of [1, 64, 119, 132, 196, 251]) {
		match.frame = frame;
		const phone = director.frame(match, false, 0.66);
		const wide = director.frame(match, false, 16 / 9);
		const subject = match.fighters[phone.speaker];
		expect(phone.opening).toBe(1);
		expect(Math.abs(phone.aimX - subject.x)).toBeLessThan(0.2);
		expect(0.66 * phone.size).toBeGreaterThanOrEqual(0.8);
		expect((wide.aimX - subject.x) * subject.facing).toBeGreaterThan(0.33);
		expect(wide.yaw * subject.facing).toBeGreaterThan(0.4);
	}
});

test('the lens opens for raised weapons, holds still during a pause and settles after a feint', () => {
	const match = createMatch('rostam', 'zahak');
	match.phase = 'fight';
	const director = new Director();
	const first = director.frame(match, false).duel;
	const f = match.fighters[0];
	f.action = 'weapon';
	f.progress = 0.18;
	f.weaponCharge = 0;
	match.frame++;
	expect(director.frame(match, false).duel.size).toBeCloseTo(first.size);
	for (let i = 1; i <= 34; i++) {
		match.frame++;
		f.weaponCharge = i / 34;
		director.frame(match, false);
	}
	const full = director.frame(match, false).duel;
	expect(full.size).toBeGreaterThan(first.size + 0.6);
	expect(full.y).toBeGreaterThan(first.y + 0.3);
	expect(director.frame(match, false).duel).toEqual(full);
	f.action = 'idle';
	f.weaponCharge = undefined;
	for (let i = 0; i < 60; i++) {
		match.frame++;
		director.frame(match, false);
	}
	expect(director.frame(match, false).duel.size).toBeCloseTo(first.size);
});

test.each(ids)('%s super follows the caster on either side and clears before contact', (id) => {
	const match = createMatch(id, id);
	match.phase = 'fight';
	for (const side of [0, 1] as const) {
		const director = new Director();
		const actor = match.fighters[side];
		const start = match.frame;
		director.event({ type: 'super', side, x: actor.x, y: 0 }, match);
		match.frame = start + 10;
		const early = director.frame(match, false);
		match.frame = start + SUPER_FREEZE - 5;
		const pose = director.frame(match, false);
		expect(pose.zoom).toBe(1);
		expect(pose.yaw * actor.facing).toBeGreaterThan(0);
		expect(Math.abs(early.yaw - pose.yaw)).toBeGreaterThan(0.1);
		expect(director.frame(match, false, 0.6).size * 0.6).toBeGreaterThanOrEqual(1.17);
		expect(director.frame(match, true).weight).toBe(0);
		match.frame = start + SUPER_FREEZE + moves[id].super.startup;
		expect(director.frame(match, false).weight).toBe(0);
	}
});
