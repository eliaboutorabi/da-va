import { dialogue } from './dialogue.ts';
import { roster } from './roster.ts';
import { ids, type FighterId } from './types.ts';

export const lineNames = { intro: 'ورود', rival: 'رویارویی', super: 'نهایی', win: 'پیروزی' };
export type Line = keyof typeof lineNames;
export type Take = { id: FighterId; line: Line };
export const lines = Object.keys(lineNames) as Line[];
export const reviewKey = ({ id, line }: Take) => `${id}/${line}` as const;
export type Notes = Partial<Record<ReturnType<typeof reviewKey>, string>>;
export const storageKey = 'dava:voice-review:1';
export const maxNote = 320;

// An empty note is a deliberate flag. Never infer approval from missing data.
export function readNotes(value: unknown): Notes {
	const notes: Notes = {};
	if (!value || typeof value !== 'object') return notes;
	for (const id of ids) {
		for (const line of lines) {
			const key = reviewKey({ id, line });
			const note = (value as Notes)[key];
			if (Object.hasOwn(value, key) && typeof note === 'string')
				notes[key] = note.slice(0, maxNote);
		}
	}
	return notes;
}

export function retakes(notes: Notes) {
	return ids.flatMap((id) =>
		lines.flatMap((line) => {
			const key = reviewKey({ id, line });
			const note = notes[key];
			return note === undefined
				? []
				: [
						{
							key,
							name: roster[id].name,
							kind: lineNames[line],
							text: dialogue[id][line],
							note: note.trim()
						}
					];
		})
	);
}

export function report(notes: Notes) {
	return retakes(notes)
		.map(
			({ key, name, kind, text, note }) =>
				`${name} · ${kind} (${key})\n«${text}»` + (note ? '\n' + note : '')
		)
		.join('\n\n');
}
