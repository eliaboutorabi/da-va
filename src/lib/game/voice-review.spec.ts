import { expect, test } from 'vitest';
import { ids } from './types';
import {
	ballotBase,
	defaultVariant,
	eleven,
	lines,
	maxNote,
	noteKey,
	picksKey,
	readNotes,
	readPicks,
	retakes,
	report,
	reviewKey,
	storageKey,
	takeNumbers,
	variantNames,
	type Picks
} from './voice-review';

test('the ballot retains the eleven approved retakes and keeps every other original', () => {
	const release: Picks = {};
	for (const id of ids) {
		for (const line of lines) {
			const variant = ballotBase({ id, line });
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
		'zahak/rival-7': 'bad'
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
	expect(takeNumbers({ id: 'rostam', line: 'rival' })).toEqual([0, 1, 2, 4, 5, 6, 7, 8]);
	expect(takeNumbers({ id: 'zahak', line: 'rival' })).toEqual([0, 1, 2, 3, 4, 5, 6]);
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
	expect(picks).toEqual({ 'rostam/rival': 0, 'rostam/intro': 0 });
	expect(retakes({}, picks)).toMatchObject([
		{ key: 'rostam/intro', variant: 0, chosen: true },
		{ key: 'rostam/rival', variant: 0, chosen: true }
	]);
	expect(retakes({})).toEqual([]);
});

test('all 64 lines preserve the original IDs and accept only their recorded performances', () => {
	expect(picksKey).toBe('dava:voice-picks:1');
	expect(storageKey).toBe('dava:voice-review:1');
	expect(variantNames.slice(5)).toEqual(['اجرای ۱', 'اجرای ۲', 'اجرای ۳', 'اجرای ۴']);
	const old: Record<string, number[]> = {
		'rostam/rival': [1, 2, 4],
		'zahak/intro': [1, 2],
		'zahak/rival': [1, 2, 3, 4],
		'zahak/win': [1, 2],
		'ibn-sina/intro': [1, 2, 4],
		'ibn-sina/rival': [1, 2],
		'anahita/intro': [1, 2, 4],
		'div-e-sepid/super': [1, 2, 3, 4],
		'div-e-sepid/win': [1, 2],
		'sudabeh/super': [1, 2, 3, 4],
		'sudabeh/win': [1, 2, 3]
	};
	const notes: Record<string, string> = {};
	const picks: Picks = {};
	for (const id of ids) {
		for (const line of lines) {
			const take = { id, line };
			const key = reviewKey(take);
			const extra = ['rostam/rival', 'anahita/intro', 'sudabeh/win'].includes(key);
			const numbers = takeNumbers(take);
			if (ids.indexOf(id) >= 8 && id !== 'rudabeh') {
				expect(numbers).toEqual([0]);
				notes[key] = '';
				picks[key] = 0;
				expect(readPicks({ [key]: 5 })).toEqual({});
				continue;
			}
			expect(numbers).toEqual([0, ...(old[key] ?? []), 5, 6, ...(extra ? [7, 8] : [])]);
			for (const variant of numbers) {
				const flag = noteKey(take, variant);
				expect(flag).toBe(variant ? key + '-' + variant : key);
				notes[flag] = '';
				expect(readPicks({ [key]: variant })).toEqual({ [key]: variant });
			}
			picks[key] = extra ? 8 : 6;
		}
	}
	expect(Object.keys(picks)).toHaveLength(64);
	expect(readPicks(picks)).toEqual(picks);
	expect(readNotes(notes)).toEqual(notes);
	const entries = retakes(readNotes(notes), readPicks(picks));
	expect(entries).toHaveLength(174);
	expect(entries.filter((entry) => entry.chosen)).toHaveLength(64);
	expect(entries.every((entry) => entry.note === '')).toBe(true);
});

test('new take flags and playback choices have independent Persian export labels', () => {
	const notes = readNotes({
		'kaveh/win-5': 'تکیه',
		'kaveh/win-7': 'bad',
		'rostam/rival-7': '',
		'anahita/intro-8': 'نفس',
		'anahita/intro-9': 'bad'
	});
	const picks = readPicks({ 'kaveh/win': 6, 'gordafarid/win': 8, 'sudabeh/super': '5' });
	expect(picks).toEqual({ 'kaveh/win': 6 });
	const text = report(notes, picks);
	expect(text).toContain('نیاز به اصلاح · اجرای ۱');
	expect(text).toContain('انتخاب برای بازی · اجرای ۲');
	expect(text).toContain('نیاز به اصلاح · اجرای ۳');
	expect(text).toContain('نیاز به اصلاح · اجرای ۴');
	expect(text).not.toContain('bad');
});

test('matches use the reviewed performances and retain the unrated releases', () => {
	const mix = {
		rostam: [0, 8, 0, 0],
		zahak: [1, 4, 0, 1],
		gordafarid: [5, 6, 6, 0],
		'ibn-sina': [1, 1, 6, 6],
		kaveh: [5, 5, 5, 6],
		anahita: [2, 6, 5, 0],
		'div-e-sepid': [0, 0, 2, 1],
		sudabeh: [5, 6, 4, 8],
		rudabeh: [5, 5, 5, 5]
	};
	for (const id of Object.keys(mix) as (keyof typeof mix)[]) {
		expect(lines.map((line) => defaultVariant({ id, line }))).toEqual(mix[id]);
	}
});
