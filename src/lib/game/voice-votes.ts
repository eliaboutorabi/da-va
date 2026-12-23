import { dialogue } from './dialogue.ts';
import { roster } from './roster.ts';
import {
	ballotLines,
	ballotBase,
	eleven,
	lineNames,
	maxNote,
	noteKey,
	report,
	type Notes,
	type Picks,
	reviewKey,
	takeNumbers,
	variantNames,
	type PerformanceVariant,
	type Take
} from './voice-review.ts';

export type Vote = 'game' | 'eleven' | 'neither' | PerformanceVariant;
export type Votes = Partial<Record<ReturnType<typeof reviewKey>, { vote?: Vote; note?: string }>>;
export const votesKey = 'dava:voice-votes:1';

const labels = {
	game: 'بازی',
	eleven: variantNames[eleven],
	neither: 'هیچ‌کدام'
};

// 'game' and 'eleven' are persisted choices from the original comparison.
// Only the additional performances use their numeric file IDs as votes.
function isVote(take: Take, vote: unknown): vote is Vote {
	if (vote === 'game' || vote === 'neither') return true;
	if (vote === 'eleven') return takeNumbers(take).includes(eleven);
	return (vote === 5 || vote === 6 || vote === 7 || vote === 8) && takeNumbers(take).includes(vote);
}

// A listener can leave a pronunciation note before deciding how to vote.
export function readVotes(raw: unknown): Votes {
	const votes: Votes = {};
	if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return votes;
	for (const take of ballotLines) {
		const key = reviewKey(take);
		if (!Object.hasOwn(raw, key)) continue;
		const entry = (raw as Record<string, unknown>)[key];
		if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
		const { vote, note } = entry as { vote?: unknown; note?: unknown };
		const saved: { vote?: Vote; note?: string } = {};
		if (Object.hasOwn(entry, 'vote') && isVote(take, vote)) saved.vote = vote;
		if (Object.hasOwn(entry, 'note') && typeof note === 'string') {
			const text = note.slice(0, maxNote);
			if (text.trim()) saved.note = text;
		}
		if (saved.vote || saved.note) votes[key] = saved;
	}
	return votes;
}

// A comparison always refers to the original comparison take. Personal playback
// choices and retake flags are stored independently.
export function voteEntries(raw: unknown) {
	const votes = readVotes(raw);
	return ballotLines.flatMap((take) => {
		const key = reviewKey(take);
		const entry = votes[key];
		if (!entry) return [];
		const candidate = entry.vote === 'eleven' ? eleven : entry.vote;
		return [
			{
				key,
				name: roster[take.id].name,
				kind: lineNames[take.line],
				text: dialogue[take.id][take.line],
				baseVariant: ballotBase(take),
				...(typeof candidate === 'number'
					? { candidateVariant: candidate }
					: { candidateVariants: takeNumbers(take).filter((v) => v >= eleven) }),
				...(entry.vote ? { vote: entry.vote } : {}),
				...(entry.note ? { note: entry.note.trim() } : {})
			}
		];
	});
}

export function voteReport(votes: Votes): string {
	return voteEntries(votes)
		.map(({ key, name, kind, text, baseVariant, vote, note }) =>
			[
				`${name} · ${kind} (${key})`,
				`«${text}»`,
				`نسخهٔ مبنا · ${baseVariant === 0 ? 'ضبط اصلی' : variantNames[baseVariant]}`,
				vote && `رأی من · ${typeof vote === 'number' ? variantNames[vote] : labels[vote]}`,
				note && `یادداشت · ${note}`
			]
				.filter(Boolean)
				.join('\n')
		)
		.join('\n\n');
}

// Clipboard handoff from voting omits old retakes and personal playback
// choices. The complete review is always available via download.
export function ballotReport(votes: Votes, notes: Notes) {
	const comments: Notes = {};
	for (const take of ballotLines) {
		for (const v of takeNumbers(take)) {
			if (v !== ballotBase(take) && v < eleven) continue;
			const key = noteKey(take, v);
			if (notes[key] !== undefined) comments[key] = notes[key];
		}
	}
	return [voteReport(votes), report(comments)].filter(Boolean).join('\n\n');
}

// Convert votes to an optional match preview. A retake flag belongs to one
// recording only. Unrated lines and rejected or flagged votes keep their
// existing playback setting.
export function trialPicks(votes: Votes, notes: Notes): Picks {
	const picks: Picks = {};
	for (const take of ballotLines) {
		const key = reviewKey(take);
		const vote = votes[key]?.vote;
		if (!vote || vote === 'neither' || !isVote(take, vote)) continue;
		const v = vote === 'game' ? ballotBase(take) : vote === 'eleven' ? eleven : vote;
		if (notes[noteKey(take, v)] === undefined) picks[key] = v;
	}
	return picks;
}
