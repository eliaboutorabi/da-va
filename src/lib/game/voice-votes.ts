import { dialogue } from './dialogue.ts';
import { roster } from './roster.ts';
import { ids } from './types.ts';
import {
	defaultVariant,
	eleven,
	lineNames,
	lines,
	maxNote,
	reviewKey,
	takeNumbers,
	variantNames
} from './voice-review.ts';

export type Vote = 'game' | 'eleven' | 'neither';
export type Votes = Partial<Record<ReturnType<typeof reviewKey>, { vote?: Vote; note?: string }>>;
export const votesKey = 'dava:voice-votes:1';

const comparisons = ids
	.flatMap((id) => lines.map((line) => ({ id, line })))
	.filter((take) => takeNumbers(take).includes(eleven));
const labels: Record<Vote, string> = {
	game: 'بازی',
	eleven: variantNames[eleven],
	neither: 'هیچ‌کدام'
};

// A listener can leave a pronunciation note before deciding how to vote.
export function readVotes(raw: unknown): Votes {
	const votes: Votes = {};
	if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return votes;
	for (const take of comparisons) {
		const key = reviewKey(take);
		if (!Object.hasOwn(raw, key)) continue;
		const entry = (raw as Record<string, unknown>)[key];
		if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
		const { vote, note } = entry as { vote?: unknown; note?: unknown };
		const saved: { vote?: Vote; note?: string } = {};
		if (
			Object.hasOwn(entry, 'vote') &&
			(vote === 'game' || vote === 'eleven' || vote === 'neither')
		)
			saved.vote = vote;
		if (Object.hasOwn(entry, 'note') && typeof note === 'string') {
			const text = note.slice(0, maxNote);
			if (text.trim()) saved.note = text;
		}
		if (saved.vote || saved.note) votes[key] = saved;
	}
	return votes;
}

// A comparison always refers to the released game take. Personal playback
// choices and retake flags are stored independently.
export function voteEntries(raw: unknown) {
	const votes = readVotes(raw);
	return comparisons.flatMap((take) => {
		const key = reviewKey(take);
		const entry = votes[key];
		if (!entry) return [];
		return [
			{
				key,
				name: roster[take.id].name,
				kind: lineNames[take.line],
				text: dialogue[take.id][take.line],
				baseVariant: defaultVariant(take),
				candidateVariant: eleven,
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
				`نسخهٔ بازی · ${variantNames[baseVariant]} در برابر ${labels.eleven}`,
				vote && `رأی من · ${labels[vote]}`,
				note && `یادداشت · ${note}`
			]
				.filter(Boolean)
				.join('\n')
		)
		.join('\n\n');
}
