import { expect, test } from 'vitest';
import { createMatch } from '../game/combat';
import { ids } from '../game/types';
import { Director } from './direction';
import { expression } from './expression';

test.each(ids)('%s releases all speech controls on the next silent frame', (id) => {
	const rig = expression(id);
	try {
		const match = createMatch(id, id);
		match.frame = 60;
		const shot = new Director().frame(match, false);
		const voice = { open: 0.71, round: 0.39, spread: 0.04, dental: 0.21 };
		rig.animate(match, shot, 0, voice);
		expect(rig.features.x).toBe(voice.open);
		expect(rig.features.speech.toArray().slice(0, 3)).toEqual([
			voice.round,
			voice.spread,
			voice.dental
		]);
		const alert = rig.features.intent.x;
		rig.animate(match, shot, 0, 0);
		expect(rig.features.speech.toArray().slice(0, 3)).toEqual([0, 0, 0]);
		expect(rig.features.intent.x).toBeLessThan(alert);
		expect(rig.features.x).toBe(0);
	} finally {
		rig.material.dispose();
	}
});

test('a blow and a knockout override the ordinary eyelid cycle and idle mouth', () => {
	const rig = expression('gordafarid');
	try {
		const match = createMatch('gordafarid', 'sudabeh');
		match.phase = 'fight';
		const shot = new Director().frame(match, false);
		const fighter = match.fighters[0];
		fighter.action = 'hit';
		fighter.progress = 0.5;
		rig.animate(match, shot, 0);
		expect(rig.features.y).toBeGreaterThan(0.5);
		expect(rig.features.x).toBeGreaterThan(0.4);
		fighter.action = 'ko';
		fighter.progress = 1;
		rig.animate(match, shot, 0);
		expect(rig.features.y).toBe(1);
		expect(rig.features.x).toBe(0);
	} finally {
		rig.material.dispose();
	}
});

test.each(ids)('%s exhales on a body hit and grimaces on a high hit through hitstop', (id) => {
	const rig = expression(id);
	try {
		const match = createMatch(id, id);
		match.phase = 'fight';
		const shot = new Director().frame(match, false);
		const fighter = match.fighters[0];
		fighter.action = 'hit';
		fighter.progress = 0.41;
		fighter.reaction = 'body';
		rig.animate(match, shot, 0);
		expect(rig.features.speech.x).toBeGreaterThan(0.4);
		fighter.reaction = 'high';
		rig.animate(match, shot, 0);
		expect(rig.features.speech.x).toBe(0);
		expect(rig.features.speech.y).toBeGreaterThan(0.34);
		const snapshot = () => [
			...rig.features.toArray(),
			...rig.features.intent.toArray(),
			...rig.features.speech.toArray()
		];
		const frozen = snapshot();
		match.frame += 5;
		rig.animate(match, shot, 0);
		expect(snapshot()).toEqual(frozen);
	} finally {
		rig.material.dispose();
	}
});
