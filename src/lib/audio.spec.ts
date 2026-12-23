import { afterEach, expect, test, vi } from 'vitest';
import { GameAudio } from './audio';
import { createMatch, FIRST_INTRO_FRAMES } from './game/combat';
import { dialogue } from './game/dialogue';

afterEach(() => {
	vi.unstubAllGlobals();
	vi.useRealTimers();
});

function session() {
	vi.useFakeTimers();
	const audio = new GameAudio();
	const match = createMatch('rostam', 'zahak');
	const caption = vi.fn();
	audio.onLine = caption;
	audio.prepare('rostam', 'zahak');
	audio.setScene('fight');
	return { audio, match, caption };
}

function speech(voices: { lang: string; localService: boolean }[]) {
	const synth = Object.assign(new EventTarget(), {
		getVoices: () => voices,
		speak: vi.fn<(line: SpeechSynthesisUtterance) => void>(),
		cancel: vi.fn()
	});
	vi.stubGlobal('document', { hidden: false });
	vi.stubGlobal('speechSynthesis', synth);
	vi.stubGlobal(
		'SpeechSynthesisUtterance',
		class {
			text: string;
			constructor(text: string) {
				this.text = text;
			}
		}
	);
	return synth;
}

test('both intro captions follow the camera cuts even when muted', () => {
	const synth = speech([{ lang: 'fa-IR', localService: true }]);
	const { audio, match, caption } = session();
	audio.setMuted(true);
	for (let i = 1; i < FIRST_INTRO_FRAMES; i++) {
		match.phaseFrame = i;
		audio.motion(match);
	}
	expect(caption.mock.calls).toEqual([
		['rostam', 'intro'],
		['rostam', null],
		['zahak', 'intro'],
		['zahak', null]
	]);
	expect(synth.speak).not.toHaveBeenCalled();
	match.round = 2;
	match.phaseFrame = 1;
	audio.motion(match);
	expect(caption).toHaveBeenCalledTimes(4);
	audio.dispose();
});

test('a voice discovered after the first tick may join the current shot but cannot outlive it', () => {
	const voices: { lang: string; localService: boolean }[] = [];
	const synth = speech(voices);
	const { audio, match } = session();
	audio.motion(match);
	voices.push({ lang: 'fa', localService: true });
	synth.dispatchEvent(new Event('voiceschanged'));
	expect(synth.speak).toHaveBeenCalledTimes(1);
	voices.length = 0;
	match.phaseFrame = Math.ceil(FIRST_INTRO_FRAMES * 0.41);
	audio.motion(match);
	expect(synth.cancel).toHaveBeenCalledOnce();
	audio.setScene('menu');
	voices.push({ lang: 'fa', localService: true });
	synth.dispatchEvent(new Event('voiceschanged'));
	expect(synth.speak).toHaveBeenCalledTimes(1);
	audio.dispose();
});

test('only an installed Persian voice can play and skipping stops it immediately', () => {
	const voice = { lang: 'fa-IR', localService: true };
	const synth = speech([
		{ lang: 'fa', localService: false },
		{ lang: 'en-US', localService: true },
		voice
	]);
	const { audio, match, caption } = session();
	audio.motion(match);
	expect(synth.speak).toHaveBeenCalledWith(
		expect.objectContaining({ voice, text: dialogue.rostam.intro })
	);
	match.phase = 'fight';
	audio.motion(match);
	expect(synth.cancel).toHaveBeenCalledOnce();
	expect(caption).toHaveBeenLastCalledWith('rostam', null);
	audio.play('super', 0, 'zahak');
	expect(caption).toHaveBeenLastCalledWith('zahak', 'super');
	audio.setMuted(true);
	expect(synth.cancel).toHaveBeenCalledTimes(2);
	vi.advanceTimersByTime(3000);
	expect(caption).toHaveBeenLastCalledWith('zahak', null);
	audio.dispose();
});

test('a remote Persian voice and an unrelated local language leave captions active without speech', () => {
	const synth = speech([
		{ lang: 'fa-IR', localService: false },
		{ lang: 'ar', localService: true }
	]);
	const { audio, caption } = session();
	audio.play('super', 0, 'rostam');
	expect(synth.speak).not.toHaveBeenCalled();
	expect(caption).toHaveBeenLastCalledWith('rostam', 'super');
	audio.setScene('pause');
	expect(caption).toHaveBeenLastCalledWith('rostam', null);
	expect(synth.cancel).not.toHaveBeenCalled();
	audio.dispose();
});

test('the match winner speaks once on the deciding knockout, including on side zero', () => {
	const { audio, match, caption } = session();
	match.phase = 'ko';
	match.winner = 0;
	match.fighters[0].wins = 1;
	audio.motion(match);
	expect(caption).not.toHaveBeenCalled();
	match.phase = 'fight';
	audio.motion(match);
	match.phase = 'ko';
	match.fighters[0].wins++;
	audio.motion(match);
	audio.motion(match);
	audio.play('win', 0, 'rostam');
	expect(caption.mock.calls).toEqual([['rostam', 'win']]);
	audio.prepare('zahak', 'rostam');
	expect(caption).toHaveBeenLastCalledWith('rostam', null);
	audio.dispose();
});

test('rivals challenge each other during their respective close-ups', () => {
	const { audio, caption } = session();
	const match = createMatch('kaveh', 'zahak');
	audio.prepare('kaveh', 'zahak');
	audio.motion(match);
	match.phaseFrame = Math.ceil(FIRST_INTRO_FRAMES * 0.41);
	audio.motion(match);
	expect(caption.mock.calls).toEqual([
		['kaveh', 'rival'],
		['kaveh', null],
		['zahak', 'rival']
	]);
	audio.play('fight');
	expect(caption).toHaveBeenLastCalledWith('zahak', null);
	audio.dispose();
});

test('a second on-device Farsi voice stays with the opponent after crossing sides', () => {
	const first = { lang: 'fa-IR', localService: true },
		second = { lang: 'fa_IR', localService: true };
	const synth = speech([first, second]);
	const { audio, match } = session();
	audio.motion(match);
	expect(synth.speak.mock.calls[0][0].voice).toBe(first);
	match.phaseFrame = Math.ceil(FIRST_INTRO_FRAMES * 0.41);
	audio.motion(match);
	expect(synth.speak.mock.calls[1][0].voice).toBe(second);
	match.fighters[1].x = -3;
	audio.play('super', 0, 'zahak');
	expect(synth.speak.mock.calls[2][0].voice).toBe(second);
	audio.dispose();
});
