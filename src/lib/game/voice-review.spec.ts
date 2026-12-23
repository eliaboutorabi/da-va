import { expect, test } from 'vitest';
import { maxNote, readNotes, retakes, report } from './voice-review';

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
