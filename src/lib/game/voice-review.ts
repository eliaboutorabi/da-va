import { dialogue } from './dialogue.ts';
import { roster } from './roster.ts';
import { ids, type FighterId } from './types.ts';

export const lineNames = { intro: 'ورود', rival: 'رویارویی', super: 'نهایی', win: 'پیروزی' };
export type Line = keyof typeof lineNames;
export type Take = { id: FighterId; line: Line };
export const lines = Object.keys(lineNames) as Line[];
export const reviewKey = ({ id, line }: Take) => `${id}/${line}` as const;
type Key = ReturnType<typeof reviewKey>;
export const eleven = 4 as const;
export type PerformanceVariant = 5 | 6 | 7 | 8;
export type Variant = 0 | 1 | 2 | 3 | typeof eleven | PerformanceVariant;
export type Picks = Partial<Record<Key, Variant>>;
export const picksKey = 'dava:voice-picks:1';
export const storageKey = 'dava:voice-review:1';
export const maxNote = 320;
export const variantNames = [
	'قبلی',
	'برداشت ۱',
	'برداشت ۲',
	'برداشت ۳',
	'الون‌لبز ۴',
	'اجرای ۱',
	'اجرای ۲',
	'اجرای ۳',
	'اجرای ۴'
] as const;

// 0 always means the original file. Keep take numbers stable for saved
// preferences and editorial notes, even if the release choice changes.
type Edition = { count: 1 | 2 | 3; base: Variant; audition?: boolean; extra?: boolean };
const editions: Partial<Record<Key, Edition>> = {
	'rostam/rival': { count: 2, base: 2, audition: true, extra: true },
	'zahak/intro': { count: 2, base: 1 },
	'zahak/rival': { count: 3, base: 3, audition: true },
	'zahak/win': { count: 2, base: 1 },
	'ibn-sina/intro': { count: 2, base: 1, audition: true },
	'ibn-sina/rival': { count: 2, base: 1 },
	'anahita/intro': { count: 2, base: 2, audition: true, extra: true },
	'div-e-sepid/super': { count: 3, base: 2, audition: true },
	'div-e-sepid/win': { count: 2, base: 1 },
	'sudabeh/super': { count: 3, base: 1, audition: true },
	'sudabeh/win': { count: 3, base: 3, extra: true }
};
// A stored 'game' vote refers to the recording used when the ballot opened.
// Keep this independent from subsequent releases and personal playback choices.
export const ballotBase = (take: Take): Variant => editions[reviewKey(take)]?.base ?? 0;
const selected: Picks = {
	'rostam/rival': 8,
	'zahak/rival': 4,
	'gordafarid/intro': 5,
	'gordafarid/rival': 6,
	'gordafarid/super': 6,
	'ibn-sina/super': 6,
	'ibn-sina/win': 6,
	'kaveh/intro': 5,
	'kaveh/rival': 5,
	'kaveh/super': 5,
	'kaveh/win': 6,
	'anahita/rival': 6,
	'anahita/super': 5,
	'sudabeh/intro': 5,
	'sudabeh/rival': 6,
	'sudabeh/super': 4,
	'sudabeh/win': 8,
	'rudabeh/intro': 5,
	'rudabeh/rival': 5,
	'rudabeh/super': 5,
	'rudabeh/win': 5
};
export const defaultVariant = (take: Take): Variant =>
	selected[reviewKey(take)] ?? ballotBase(take);

// Only fighters with delivered alternate performances have voting cards.
const auditionCast = new Set<FighterId>([
	'rostam',
	'zahak',
	'gordafarid',
	'ibn-sina',
	'kaveh',
	'anahita',
	'div-e-sepid',
	'sudabeh',
	'rudabeh'
]);
export function takeNumbers(take: Take) {
	const edition = editions[reviewKey(take)];
	const numbers: Variant[] = ([0, 1, 2, 3] as const).slice(0, 1 + (edition?.count ?? 0));
	// The audition keeps the same number even when there is no third retake.
	if (edition?.audition) numbers.push(eleven);
	if (auditionCast.has(take.id)) numbers.push(5, 6);
	if (edition?.extra) numbers.push(7, 8);
	return numbers;
}

// Original notes keep the old key. A complaint about an earlier take should
// never look like a complaint about its replacement.
export function noteKey(take: Take, variant: Variant) {
	const key = reviewKey(take);
	return variant === 0 ? key : (`${key}-${variant}` as const);
}
export type Notes = Partial<Record<ReturnType<typeof noteKey>, string>>;
export const allLines = ids.flatMap((id) => lines.map((line) => ({ id, line })));

export const ballotLines = allLines.filter((take) => takeNumbers(take).some((v) => v >= eleven));

export function readPicks(value: unknown): Picks {
	const picks: Picks = {};
	if (!value || typeof value !== 'object') return picks;
	for (const take of allLines) {
		const key = reviewKey(take);
		const pick = (value as Picks)[key];
		const valid = takeNumbers(take);
		if (Object.hasOwn(value, key) && pick !== undefined && valid.includes(pick)) picks[key] = pick;
	}
	return picks;
}

// An empty note is a deliberate flag. Never infer approval from missing data.
export function readNotes(value: unknown): Notes {
	const notes: Notes = {};
	if (!value || typeof value !== 'object') return notes;
	for (const take of allLines) {
		for (const variant of takeNumbers(take)) {
			const key = noteKey(take, variant);
			const note = (value as Notes)[key];
			if (Object.hasOwn(value, key) && typeof note === 'string')
				notes[key] = note.slice(0, maxNote);
		}
	}
	return notes;
}

export function retakes(notes: Notes, picks: Picks = {}) {
	return allLines.flatMap((take) => {
		const { id, line } = take;
		const key = reviewKey(take);
		return takeNumbers(take).flatMap((variant) => {
			const note = notes[noteKey(take, variant)];
			const chosen = picks[key] === variant;
			if (note === undefined && !chosen) return [];
			return [
				{
					key,
					name: roster[id].name,
					kind: lineNames[line],
					text: dialogue[id][line],
					...(variant || chosen ? { variant } : {}),
					...(chosen ? { chosen: true } : {}),
					...(note === undefined ? {} : { note: note.trim() })
				}
			];
		});
	});
}

export function report(notes: Notes, picks: Picks = {}) {
	return retakes(notes, picks)
		.map(({ key, name, kind, text, variant, chosen, note }) => {
			const label = ' · ' + variantNames[variant ?? 0];
			const decision = [chosen && 'انتخاب برای بازی', note !== undefined && 'نیاز به اصلاح']
				.filter(Boolean)
				.join(' · ');
			return [`${name} · ${kind} (${key})`, `«${text}»`, note, decision + label]
				.filter(Boolean)
				.join('\n');
		})
		.join('\n\n');
}
