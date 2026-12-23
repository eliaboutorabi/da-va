import { expect, test } from 'vitest';
import { ids } from './types';
import { lines, maxNote, retakes, reviewKey } from './voice-review';
import { readVotes, voteEntries, voteReport, votesKey } from './voice-votes';

test('only the six recorded comparisons accept a vote', () => {
	const all = Object.fromEntries(
		ids.flatMap((id) => lines.map((line) => [reviewKey({ id, line }), { vote: 'game' }]))
	);
	expect(votesKey).toBe('dava:voice-votes:1');
	expect(Object.keys(readVotes(all))).toEqual([
		'rostam/rival',
		'zahak/rival',
		'ibn-sina/intro',
		'anahita/intro',
		'div-e-sepid/super',
		'sudabeh/super'
	]);
});

test('filters malformed persisted input, inherited fields and unknown decisions', () => {
	expect(readVotes(null)).toEqual({});
	expect(readVotes([])).toEqual({});
	expect(
		readVotes({
			__proto__: { 'rostam/rival': { vote: 'game' } },
			'zahak/rival': { __proto__: { vote: 'eleven', note: 'fake' } },
			'ibn-sina/intro': 'neither',
			'anahita/intro': { vote: 4, note: false },
			'div-e-sepid/super': { vote: 'skip', note: '  ' },
			'sudabeh/super': null,
			'sudabeh/super-4': { vote: 'game' },
			'unknown/super': { vote: 'eleven' }
		})
	).toEqual({});
	expect(voteReport({})).toBe('');
});

test('notes and votes can be saved independently, with bounded text', () => {
	const votes = readVotes({
		'rostam/rival': { note: '  تکیهٔ واژه  ' },
		'zahak/rival': { vote: 'neither', note: 'الف'.repeat(maxNote) },
		'ibn-sina/intro': { vote: 'eleven', note: 4, chosen: true, variant: 1 },
		'anahita/intro': { vote: 'game', note: '  ' }
	});
	expect(votes).toEqual({
		'rostam/rival': { note: '  تکیهٔ واژه  ' },
		'zahak/rival': { vote: 'neither', note: 'الف'.repeat(maxNote).slice(0, maxNote) },
		'ibn-sina/intro': { vote: 'eleven' },
		'anahita/intro': { vote: 'game' }
	});
	expect(readVotes(JSON.parse(JSON.stringify(votes)))).toEqual(votes);
	expect(voteEntries(votes)[0]).toMatchObject({ note: 'تکیهٔ واژه' });
	expect(voteEntries(votes)[0]).not.toHaveProperty('vote');
});

test('the comparison export records both takes without changing game preferences', () => {
	const votes = readVotes({ 'rostam/rival': { vote: 'eleven', note: '  طبیعی‌تر است  ' } });
	const choice = retakes({}, { 'rostam/rival': 1 });
	const entries = [...choice, ...voteEntries(votes)];
	expect(entries[0]).toMatchObject({ chosen: true, variant: 1 });
	expect(entries[1]).toEqual({
		key: 'rostam/rival',
		name: 'رستم',
		kind: 'رویارویی',
		text: 'نوبتِ خوان هفتم است!',
		baseVariant: 2,
		candidateVariant: 4,
		vote: 'eleven',
		note: 'طبیعی‌تر است'
	});
	const text = voteReport(votes);
	expect(text).toContain('رستم · رویارویی (rostam/rival)\n«نوبتِ خوان هفتم است!»');
	expect(text).toContain('نسخهٔ بازی · برداشت ۲');
	expect(text).toContain('رأی من · الون‌لبز ۴');
	expect(text).toContain('یادداشت · طبیعی‌تر است');
	expect(voteReport({ 'zahak/rival': { vote: 'neither' } })).toContain('هیچ‌کدام');
	expect(voteReport({ 'anahita/intro': { vote: 'game' } })).toContain('رأی من · بازی');
});
