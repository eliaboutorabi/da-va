import { expect, test } from 'vitest';
import { ids } from './types';
import {
	ballotLines,
	ballotBase,
	lines,
	maxNote,
	retakes,
	reviewKey,
	variantNames
} from './voice-review';
import {
	trialPicks,
	ballotReport,
	readVotes,
	voteEntries,
	voteReport,
	votesKey
} from './voice-votes';

test('only the original six auditioned lines accept the legacy ElevenLabs vote', () => {
	const all = Object.fromEntries(
		ids.flatMap((id) => lines.map((line) => [reviewKey({ id, line }), { vote: 'eleven' }]))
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

test('all 32 ballots accept the original comparison take, both new performances and neither', () => {
	const takes = ballotLines;
	expect(readVotes({ 'akvan/intro': { vote: 'game' }, 'jamshid/super': { vote: 6 } })).toEqual({});
	expect(takes).toHaveLength(32);
	for (const vote of ['game', 'neither', 5, 6] as const) {
		const input = Object.fromEntries(
			takes.map((take) => [reviewKey(take), { vote, note: '  صدا  ' }])
		);
		const votes = readVotes(input);
		expect(votes).toEqual(input);
		const entries = voteEntries(votes);
		expect(entries).toHaveLength(32);
		for (const [i, take] of takes.entries()) {
			const entry = entries[i];
			expect(entry).toMatchObject({
				key: reviewKey(take),
				baseVariant: ballotBase(take),
				vote,
				note: 'صدا'
			});
			expect(entry).not.toHaveProperty('chosen');
			if (typeof vote === 'number') expect(entry).toMatchObject({ candidateVariant: vote });
		}
		const report = voteReport(votes);
		expect(report.split('\n\n')).toHaveLength(32);
		if (typeof vote === 'number') expect(report).toContain('رأی من · ' + variantNames[vote]);
	}
});

test('the three extended ballots allow performances three and four without widening other ballots', () => {
	for (const vote of [7, 8] as const) {
		const input = Object.fromEntries(
			ids.flatMap((id) => lines.map((line) => [reviewKey({ id, line }), { vote }]))
		);
		expect(readVotes(input)).toEqual({
			'rostam/rival': { vote },
			'anahita/intro': { vote },
			'sudabeh/win': { vote }
		});
		expect(voteEntries(input)).toMatchObject([
			{ key: 'rostam/rival', baseVariant: 2, candidateVariant: vote, vote },
			{ key: 'anahita/intro', baseVariant: 2, candidateVariant: vote, vote },
			{ key: 'sudabeh/win', baseVariant: 3, candidateVariant: vote, vote }
		]);
		expect(voteReport(readVotes(input))).toContain('رأی من · ' + variantNames[vote]);
	}
	for (const vote of ['5', '6', '7', '8', 0, 1, 2, 3, 4, 5.5, 9, null, false]) {
		expect(readVotes({ 'rostam/rival': { vote } })).toEqual({});
	}
});

test('invalid votes do not discard a line note or invent an unavailable fourth file', () => {
	const votes = readVotes({
		'kaveh/intro': { vote: 'eleven', note: 'لحن' },
		'rostam/intro': { vote: 'game' }
	});
	expect(votes).toEqual({ 'kaveh/intro': { note: 'لحن' }, 'rostam/intro': { vote: 'game' } });
	const entries = voteEntries(votes);
	expect(entries).toMatchObject([
		{ key: 'rostam/intro', baseVariant: 0, candidateVariants: [5, 6], vote: 'game' },
		{ key: 'kaveh/intro', baseVariant: 0, candidateVariants: [5, 6], note: 'لحن' }
	]);
	expect(voteReport(votes)).not.toContain(variantNames[4]);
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
	expect(text).toContain('نسخهٔ مبنا · برداشت ۲');
	expect(text).toContain('رأی من · الون‌لبز ۴');
	expect(text).toContain('یادداشت · طبیعی‌تر است');
	expect(voteReport({ 'zahak/rival': { vote: 'neither' } })).toContain('هیچ‌کدام');
	expect(voteReport({ 'anahita/intro': { vote: 'game' } })).toContain('رأی من · بازی');
});

test('copying ballot feedback includes candidate notes and leaves retired takes in the archive', () => {
	const text = ballotReport(
		{ 'anahita/intro': { vote: 7 } },
		{
			'anahita/intro': 'تلفظ قبلی',
			'anahita/intro-2': 'صدای بازی',
			'anahita/intro-4': 'نمونهٔ اول',
			'anahita/intro-7': 'تلفظ بشنو',
			'kaveh/win': 'لحن کاوه'
		}
	);
	expect(text).toContain('رأی من · اجرای ۳');
	expect(text).toContain('تلفظ بشنو');
	expect(text).toContain('صدای بازی');
	expect(text).toContain('لحن کاوه');
	expect(text).toContain('نمونهٔ اول');
	expect(text).not.toContain('تلفظ قبلی');
});

test('trial playback maps ballot IDs and excludes only the voted recordings needing a retake', () => {
	const votes = readVotes({
		'rostam/rival': { vote: 8 },
		'zahak/rival': { vote: 'eleven' },
		'anahita/intro': { vote: 'game' },
		'kaveh/intro': { vote: 'game' },
		'kaveh/rival': { vote: 5 },
		'gordafarid/win': { vote: 'neither' },
		'ibn-sina/intro': { note: 'لحن' },
		'sudabeh/win': { vote: 6 }
	});
	const notes = { 'anahita/intro': 'old', 'kaveh/rival-5': '', 'sudabeh/win-6': 'تکیه روی خوردی' };
	const picks = trialPicks(votes, notes);
	expect(picks).toEqual({
		'rostam/rival': 8,
		'zahak/rival': 4,
		'anahita/intro': 2,
		'kaveh/intro': 0
	});
	expect(votes['sudabeh/win']?.vote).toBe(6);
	votes['sudabeh/win'] = { vote: 7 };
	expect(trialPicks(votes, notes)['sudabeh/win']).toBe(7);
	expect(notes['sudabeh/win-6']).toBe('تکیه روی خوردی');
});
