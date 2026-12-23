import { expect, test } from 'vitest';
import { ids } from './types';
import {
	defaultVariant,
	eleven,
	lines,
	maxNote,
	readNotes,
	readPicks,
	retakes,
	report,
	reviewKey,
	takeNumbers,
	variantNames,
	type Picks
} from './voice-review';

test('the game defaults to the eleven approved retakes and keeps every other original', () => {
	const release: Picks = {};
	for (const id of ids) {
		for (const line of lines) {
			const variant = defaultVariant({ id, line });
			if (variant !== 0) release[reviewKey({ id, line })] = variant;
		}
	}
	expect(release).toEqual({
		'rostam/rival': 2,
		'zahak/intro': 1,
		'zahak/rival': 3,
		'zahak/win': 1,
		'ibn-sina/intro': 1,
		'ibn-sina/rival': 1,
		'anahita/intro': 2,
		'div-e-sepid/super': 2,
		'div-e-sepid/win': 1,
		'sudabeh/super': 1,
		'sudabeh/win': 3
	});
});

test('blank flags count and the original Persian text is attached by fighter and cue', () => {
	const notes = readNotes({
		'rostam/rival': '',
		'div-e-sepid/super': '  یخ  ',
		'unknown/super': 'x',
		'zahak/intro': false
	});
	expect(retakes(notes)).toEqual([
		{ key: 'rostam/rival', name: 'رستم', kind: 'رویارویی', text: 'نوبتِ خوان هفتم است!', note: '' },
		{ key: 'div-e-sepid/super', name: 'دیو سپید', kind: 'نهایی', text: 'یخ بزن!', note: 'یخ' }
	]);
	expect(report(notes)).toContain('رستم · رویارویی (rostam/rival)\n«نوبتِ خوان هفتم است!»');
});
test('invalid saved data cannot add keys or unbounded notes', () => {
	expect(readNotes(null)).toEqual({});
	expect(readNotes({ '../x': 'oops', 'zahak/intro': 'a'.repeat(500) })).toEqual({
		'zahak/intro': 'a'.repeat(maxNote)
	});
});

test('original and numbered takes can be flagged independently of a choice', () => {
	const notes = readNotes({
		'zahak/rival': 'آهنگر',
		'zahak/rival-2': 'زانو',
		'zahak/rival-5': 'bad'
	});
	const picks = readPicks({ 'zahak/rival': 3 });
	const entries = retakes(notes, picks);
	expect(entries).toHaveLength(3);
	expect(entries[0]).toMatchObject({ key: 'zahak/rival', note: 'آهنگر' });
	expect(entries[1]).toMatchObject({ key: 'zahak/rival', variant: 2, note: 'زانو' });
	expect(entries[2]).toMatchObject({ key: 'zahak/rival', variant: 3, chosen: true });
	expect(entries[2]).not.toHaveProperty('note');
	expect(report(notes, picks)).toContain('انتخاب برای بازی · برداشت ۳');
	expect(report(notes, picks)).toContain('نیاز به اصلاح · قبلی');
});

test('only the six auditioned lines accept variant four without inventing missing takes', () => {
	const votes: Picks = {};
	for (const id of ids) {
		for (const line of lines) votes[reviewKey({ id, line })] = eleven;
	}
	expect(readPicks(votes)).toEqual({
		'rostam/rival': 4,
		'zahak/rival': 4,
		'anahita/intro': 4,
		'sudabeh/super': 4,
		'ibn-sina/intro': 4,
		'div-e-sepid/super': 4
	});
	expect(takeNumbers({ id: 'rostam', line: 'rival' })).toEqual([0, 1, 2, 4]);
	expect(takeNumbers({ id: 'zahak', line: 'rival' })).toEqual([0, 1, 2, 3, 4]);
	expect(readPicks({ 'rostam/rival': 3, 'sudabeh/super': '4' })).toEqual({});
});

test('ElevenLabs notes and choices retain their own label in Persian feedback', () => {
	const notes = readNotes({
		'rostam/rival-4': 'بازخوانی',
		'rostam/rival-3': 'bad',
		'zahak/intro-4': 'bad'
	});
	const picks = readPicks({ 'zahak/rival': eleven });
	expect(notes).toEqual({ 'rostam/rival-4': 'بازخوانی' });
	expect(retakes(notes, picks)).toMatchObject([
		{ key: 'rostam/rival', variant: 4, note: 'بازخوانی' },
		{ key: 'zahak/rival', variant: 4, chosen: true }
	]);
	expect(variantNames[eleven]).toBe('الون‌لبز ۴');
	expect(report(notes, picks)).toContain('نیاز به اصلاح · الون‌لبز ۴');
	expect(report(notes, picks)).toContain('انتخاب برای بازی · الون‌لبز ۴');
});

test('saving the original is distinct from no preference and unrelated values are ignored', () => {
	const picks = readPicks({
		'rostam/rival': 0,
		'rostam/intro': 0,
		'anahita/intro': 3,
		'div-e-sepid/super': '2',
		'sudabeh/win': true,
		'kaveh/win': 1,
		'../intro': 2
	});
	expect(picks).toEqual({ 'rostam/rival': 0 });
	expect(retakes({}, picks)).toMatchObject([{ key: 'rostam/rival', variant: 0, chosen: true }]);
	expect(retakes({})).toEqual([]);
});
