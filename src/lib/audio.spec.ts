import { afterEach, expect, test, vi } from 'vitest';
import { GameAudio, hasRecording, jawTrack, variants } from './audio';
import { createMatch, FIRST_INTRO_FRAMES, FPS, SUPER_FREEZE } from './game/combat';
import { dialogue } from './game/dialogue';
import { ids } from './game/types';
import { defaultVariant, lines, takeNumbers } from './game/voice-review';

afterEach(() => {
	vi.unstubAllGlobals();
	vi.useRealTimers();
});

test.each(ids)('%s has the original and every published take for all four cues', (id) => {
	for (const line of lines) {
		const takes = variants(id, line);
		expect(hasRecording(id, line), line).toBe(true);
		expect(takes, line).toEqual(takeNumbers({ id, line }));
		expect(takes, line).toContain(defaultVariant({ id, line }));
		const extra =
			(id === 'rostam' && line === 'rival') ||
			(id === 'anahita' && line === 'intro') ||
			(id === 'sudabeh' && line === 'win');
		expect(
			takes.filter((n) => n >= 5),
			line
		).toEqual(ids.indexOf(id) >= 8 ? [] : extra ? [5, 6, 7, 8] : [5, 6]);
	}
});

// Carry the requested URL through decoding so assertions cover the recording
// actually started by the mixer, even when several takes are already cached.
function recordings(unavailable?: string, duration = 1) {
	const requests: string[] = [];
	const played: string[] = [];
	const timing: { start: number; rate: number }[] = [];
	const impulses: Float32Array[][] = [];
	const effects: { start: number; stop?: number; plucked?: boolean }[] = [];
	const disconnect = vi.fn();
	vi.stubGlobal('document', new EventTarget());
	vi.stubGlobal('fetch', (url: string) => {
		if (url.includes('/fa/')) requests.push(url);
		return { ok: url !== unavailable, arrayBuffer: () => url };
	});
	const connect = (target: unknown) => target;
	vi.stubGlobal(
		'AudioContext',
		class {
			state = 'running';
			currentTime = 0;
			sampleRate = 48000;
			createBuffer(count: number, length: number) {
				const channels = Array.from({ length: count }, () => new Float32Array(length));
				impulses.push(channels);
				return { getChannelData: (index: number) => channels[index] };
			}
			createBiquadFilter = () => ({ frequency: {}, Q: {}, connect });
			createConvolver = () => ({ connect });
			createGain = () => ({
				gain: {
					setTargetAtTime() {},
					setValueAtTime() {},
					linearRampToValueAtTime() {},
					cancelScheduledValues() {}
				},
				disconnect,
				connect
			});
			createDynamicsCompressor = () => ({
				threshold: {},
				knee: {},
				ratio: {},
				attack: {},
				release: {},
				connect
			});
			createStereoPanner = () => ({ pan: {}, connect });
			decodeAudioData = (url: string) => ({
				url,
				duration,
				sampleRate: 60,
				getChannelData: () => new Float32Array(Math.ceil(duration * 60))
			});
			createBufferSource = () => ({
				connect,
				playbackRate: { value: 1 },
				buffer: { url: '' },
				onended: () => {},
				effect: undefined as (typeof effects)[number] | undefined,
				start(when = 0) {
					if (!this.buffer.url) {
						this.effect = { start: when, plucked: true };
						effects.push(this.effect);
					} else if (this.buffer.url.includes('/fa/')) {
						played.push(this.buffer.url);
						timing.push({ start: when, rate: this.playbackRate.value });
						queueMicrotask(this.onended);
					} else if (this.buffer.url.includes('effects.mp3')) {
						this.effect = { start: when };
						effects.push(this.effect);
					}
				},
				stop(when = 0) {
					if (this.effect) this.effect.stop = when;
				}
			});
			close() {}
		}
	);
	return { audio: new GameAudio(), requests, played, timing, impulses, effects, disconnect };
}

test('changing auditions detaches the outgoing echo after a short fade', async () => {
	vi.useFakeTimers();
	const { audio, disconnect } = recordings();
	await audio.preview('rostam', 'super');
	await audio.preview('zahak', 'super');
	expect(disconnect).not.toHaveBeenCalled();
	vi.advanceTimersByTime(50);
	expect(disconnect).toHaveBeenCalledOnce();
	audio.dispose();
	vi.advanceTimersByTime(50);
	expect(disconnect).toHaveBeenCalledTimes(2);
});

test('a muted line cannot start late after sound returns', async () => {
	const { audio, played } = recordings();
	const opening = audio.prepare('rostam', 'zahak');
	audio.setScene('fight');
	const match = createMatch('rostam', 'zahak');
	audio.motion(match);
	audio.setMuted(true);
	audio.setMuted(false);
	await opening;
	await Promise.resolve();
	expect(played).toEqual([]);
	match.phaseFrame = Math.ceil(FIRST_INTRO_FRAMES * 0.41);
	audio.motion(match);
	await Promise.resolve();
	expect(played).toHaveLength(1);
	expect(played[0]).toContain('/zahak/intro');
	audio.dispose();
});

test('pausing a super and skipping a rematch cancel even the delayed impacts', async () => {
	const { audio, effects } = recordings();
	await audio.prepare('rostam', 'zahak');
	audio.setScene('fight');
	audio.play('super', 0, 'rostam');
	expect(effects.some((part) => part.start > 0.3)).toBe(true);
	audio.setScene('pause');
	for (const part of effects) expect(part.stop).toBeLessThan(0.06);

	audio.setScene('fight');
	effects.length = 0;
	audio.play('confirm');
	await audio.prepare('rostam', 'zahak');
	expect(effects.some((part) => part.start > 0.4 && part.stop === undefined)).toBe(true);
	audio.setScene('fight');
	for (const part of effects) expect(part.stop).toBeLessThan(0.06);
	audio.dispose();
});

test('Barbad plucks seven notes with a rest after the fourth and stops every string on pause', async () => {
	const { audio, effects } = recordings();
	await audio.prepare('barbad', 'fatemeh-khanum');
	audio.setScene('fight');
	audio.play('super', 0, 'barbad');
	const notes = effects.filter((e) => e.plucked);
	expect(notes.map(({ start }) => Math.round(start * FPS) - SUPER_FREEZE)).toEqual([
		16, 21, 26, 31, 43, 46, 49
	]);
	audio.setScene('pause');
	for (const note of notes) expect(note.stop).toBeLessThan(0.06);
	audio.dispose();
});
test('voice reflections follow the arena, extend on supers, and can be bypassed', async () => {
	const { audio, impulses, played } = recordings();
	audio.setEcho(true, 'damavand');
	await audio.preview('rostam', 'intro');
	await audio.preview('zahak', 'rival');
	expect(impulses).toHaveLength(1);
	const [left, right] = impulses[0];
	const first = (samples: Float32Array) => samples.findIndex((x) => x !== 0);
	expect(first(left)).toBeGreaterThan(0);
	expect(right[first(left)]).not.toBe(left[first(left)]);
	await audio.preview('rostam', 'super');
	const [power] = impulses[1];
	expect(power.length).toBeGreaterThan(left.length);
	const energy = (samples: Float32Array) => samples.reduce((n, x) => n + x * x, 0);
	expect(energy(power)).toBeGreaterThan(energy(left));
	audio.setEcho(true, 'forge');
	await audio.preview('rostam', 'intro');
	expect(first(impulses[2][0])).toBeLessThan(first(left));
	audio.setEcho(false, 'forge');
	await audio.preview('rostam', 'super');
	expect(impulses).toHaveLength(3);
	expect(played).toHaveLength(5);
	audio.dispose();
});

test('a match warms one chosen take per cue and shares the preview cache', async () => {
	const { audio, requests, played } = recordings();
	const original = './audio/fa/rostam/rival.mp3';
	const chosen = './audio/fa/rostam/rival-1.mp3';
	expect(variants('rostam', 'rival')).toContain(1);
	audio.setPicks({ 'rostam/rival': 1 });
	await audio.prepare('rostam', 'div-e-sepid');
	expect(requests).toHaveLength(6);
	expect(requests[0]).toBe(chosen);
	expect(requests).not.toContain(original);
	await audio.preview('rostam', 'rival', 0);
	await audio.preview('rostam', 'rival');
	audio.setScene('fight');
	audio.motion(createMatch('rostam', 'div-e-sepid'));
	await Promise.resolve();
	expect(played).toEqual([original, chosen, chosen]);
	audio.setPicks({ 'rostam/rival': 0 });
	await audio.prepare('rostam', 'div-e-sepid');
	audio.motion(createMatch('rostam', 'div-e-sepid'));
	await Promise.resolve();
	expect(played.at(-1)).toBe(original);
	expect(requests).toHaveLength(7);
	audio.dispose();
});

test('Kaveh and Gordafarid use the chosen files for entrances, supers and victories', async () => {
	const { audio, requests, played } = recordings();
	const synth = speech([{ lang: 'fa-IR', localService: true }]);
	audio.setPicks({
		'kaveh/intro': 6,
		'gordafarid/intro': 5,
		'kaveh/super': 5,
		'gordafarid/win': 6
	});
	await audio.prepare('kaveh', 'gordafarid');
	expect(requests).toHaveLength(6);
	expect(requests.slice(0, 2)).toEqual([
		'./audio/fa/kaveh/intro-6.mp3',
		'./audio/fa/gordafarid/intro-5.mp3'
	]);
	audio.setScene('fight');
	const match = createMatch('kaveh', 'gordafarid');
	audio.motion(match);
	await Promise.resolve();
	match.phaseFrame = Math.ceil(FIRST_INTRO_FRAMES * 0.41);
	audio.motion(match);
	await Promise.resolve();
	match.phase = 'fight';
	audio.motion(match);
	audio.play('super', 0, 'kaveh');
	await Promise.resolve();
	match.phase = 'ko';
	match.winner = 1;
	match.fighters[1].wins = 2;
	audio.motion(match);
	await Promise.resolve();
	expect(played).toEqual([
		'./audio/fa/kaveh/intro-6.mp3',
		'./audio/fa/gordafarid/intro-5.mp3',
		'./audio/fa/kaveh/super-5.mp3',
		'./audio/fa/gordafarid/win-6.mp3'
	]);
	expect(synth.speak).not.toHaveBeenCalled();
	audio.dispose();
});

test('the two extra performances play only on the lines that have them', async () => {
	const { audio, requests, played } = recordings();
	await audio.preview('rostam', 'rival', 8);
	await audio.preview('anahita', 'intro', 7);
	await audio.preview('sudabeh', 'win', 7);
	await audio.preview('sudabeh', 'win', 8);
	expect(await audio.preview('rostam', 'intro', 8)).toBe(false);
	expect(await audio.preview('anahita', 'rival', 7)).toBe(false);
	expect(requests).toEqual([
		'./audio/fa/rostam/rival-8.mp3',
		'./audio/fa/anahita/intro-7.mp3',
		'./audio/fa/sudabeh/win-7.mp3',
		'./audio/fa/sudabeh/win-8.mp3'
	]);
	expect(played).toEqual(requests);
	audio.dispose();
});

test('touring the gallery evicts old auditions but keeps the prepared match playable', async () => {
	const { audio, requests, played } = recordings();
	audio.setPicks({ 'kaveh/rival': 5 });
	await audio.prepare('kaveh', 'zahak');
	const opening = './audio/fa/kaveh/rival-5.mp3';
	for (const id of ids.slice(0, 8)) {
		for (const line of lines) await audio.preview(id, line, 6);
	}
	const count = requests.length;
	await audio.preview('sudabeh', 'win', 6);
	expect(requests).toHaveLength(count);
	await audio.preview('rostam', 'intro', 6);
	expect(requests).toHaveLength(count + 1);
	audio.setScene('fight');
	audio.motion(createMatch('kaveh', 'zahak'));
	await Promise.resolve();
	expect(played.at(-1)).toBe(opening);
	expect(requests.filter((url) => url === opening)).toHaveLength(1);
	audio.dispose();
});

test('a late challenge fits the camera cut without changing the audition speed', async () => {
	vi.useFakeTimers();
	const duration = 2.12;
	const { audio, timing } = recordings(undefined, duration);
	await audio.preview('kaveh', 'rival', 5);
	audio.setPicks({ 'kaveh/rival': 5 });
	await audio.prepare('kaveh', 'zahak');
	audio.setScene('fight');
	audio.motion(createMatch('kaveh', 'zahak'));
	vi.advanceTimersByTime(120);
	await Promise.resolve();
	expect(timing[0].rate).toBe(1);
	expect(timing[1].rate).toBeLessThanOrEqual(1.09);
	expect(0.12 + duration / timing[1].rate).toBeLessThan((FIRST_INTRO_FRAMES * 0.41) / FPS);
	audio.dispose();
});

test('a long super and the delayed victory line get their last syllable before captions clear', async () => {
	vi.useFakeTimers();
	const { audio, timing } = recordings(undefined, 2.8);
	const caption = vi.fn();
	audio.onLine = caption;
	await audio.prepare('kaveh', 'gordafarid');
	audio.setScene('fight');
	audio.play('super', 0, 'gordafarid');
	await Promise.resolve();
	vi.advanceTimersByTime(2800);
	expect(caption).toHaveBeenLastCalledWith('gordafarid', 'super');
	vi.advanceTimersByTime(200);
	expect(caption).toHaveBeenLastCalledWith('gordafarid', null);

	const match = createMatch('kaveh', 'gordafarid');
	match.phase = 'ko';
	match.winner = 0;
	match.fighters[0].wins = 2;
	audio.motion(match);
	await Promise.resolve();
	expect(timing).toEqual([
		{ start: 0, rate: 1 },
		{ start: 0.23, rate: 1 }
	]);
	vi.advanceTimersByTime(3030);
	expect(caption).toHaveBeenLastCalledWith('kaveh', 'win');
	vi.advanceTimersByTime(200);
	expect(caption).toHaveBeenLastCalledWith('kaveh', null);
	audio.dispose();
});

test('switching takes interrupts an in-flight audition before playback', async () => {
	const { audio, played } = recordings();
	const original = audio.preview('rostam', 'rival', 0);
	const replacement = audio.preview('rostam', 'rival', 1);
	expect(await original).toBe(false);
	expect(await replacement).toBe(true);
	expect(played).toEqual(['./audio/fa/rostam/rival-1.mp3']);
	audio.dispose();
});

test('a failed alternative falls back for a match but never for an explicit audition', async () => {
	const { audio, played } = recordings('./audio/fa/rostam/rival-1.mp3');
	audio.setPicks({ 'rostam/rival': 1 });
	await audio.prepare('rostam', 'div-e-sepid');
	expect(await audio.preview('rostam', 'rival', 1)).toBe(false);
	audio.setScene('fight');
	audio.motion(createMatch('rostam', 'div-e-sepid'));
	await Promise.resolve();
	expect(played).toEqual(['./audio/fa/rostam/rival.mp3']);
	audio.dispose();
});

test('the release take is used until the listener explicitly chooses the original', async () => {
	const { audio, played } = recordings();
	const variant = defaultVariant({ id: 'rostam', line: 'rival' });
	const original = './audio/fa/rostam/rival.mp3';
	await audio.preview('rostam', 'rival');
	audio.setPicks({ 'rostam/rival': 0, 'rostam/intro': 3 });
	await audio.preview('rostam', 'rival');
	await audio.preview('rostam', 'intro');
	expect(played).toEqual([
		variant ? `./audio/fa/rostam/rival-${variant}.mp3` : original,
		original,
		'./audio/fa/rostam/intro.mp3'
	]);
	audio.dispose();
});

test('jaw follows a voiced phrase, stays bounded and returns to rest during silence', () => {
	const samples = new Float32Array(48000);
	samples.fill(0.22, 12000, 24000);
	const track = jawTrack({
		duration: 1,
		sampleRate: 48000,
		getChannelData: () => samples
	});
	expect(track).toHaveLength(60);
	expect(track[0]).toBe(0);
	expect(track[14]).toBeGreaterThan(0);
	expect(track[14]).toBeLessThan(track[17]);
	expect(Math.max(...track)).toBeLessThanOrEqual(1);
	expect(track[34]).toBe(0);
});

function session() {
	vi.useFakeTimers();
	const audio = new GameAudio();
	const match = createMatch('rostam', 'zahak');
	const caption = vi.fn();
	audio.onLine = caption;
	void audio.prepare('rostam', 'zahak');
	audio.setScene('fight');
	return { audio, match, caption };
}

function speech(voices: { lang: string; localService: boolean }[]) {
	const synth = Object.assign(new EventTarget(), {
		getVoices: () => voices,
		speak: vi.fn<(line: SpeechSynthesisUtterance) => void>(),
		cancel: vi.fn()
	});
	vi.stubGlobal('document', Object.assign(new EventTarget(), { hidden: false }));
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

test('a failed opening download can use a local Persian voice from a later partial list', async () => {
	vi.useFakeTimers();
	const voices: { lang: string; localService: boolean }[] = [];
	const missing = './audio/fa/kaveh/rival.mp3';
	const { audio, requests, played } = recordings(missing);
	const synth = speech(voices);
	audio.setPicks({ 'kaveh/rival': 0 });
	await audio.prepare('kaveh', 'zahak');
	audio.setScene('fight');
	const match = createMatch('kaveh', 'zahak');
	audio.motion(match);
	await vi.advanceTimersByTimeAsync(0);
	voices.push({ lang: 'fa-IR', localService: false }, { lang: 'ar', localService: true });
	synth.dispatchEvent(new Event('voiceschanged'));
	expect(synth.speak).not.toHaveBeenCalled();
	const voice = { lang: 'fa-IR', localService: true };
	voices.push(voice);
	synth.dispatchEvent(new Event('voiceschanged'));
	synth.dispatchEvent(new Event('voiceschanged'));
	expect(synth.speak).toHaveBeenCalledOnce();
	expect(synth.speak).toHaveBeenCalledWith(
		expect.objectContaining({ voice, text: dialogue.kaveh.rival })
	);
	expect(requests).toContain(missing);
	expect(played).toEqual([]);
	match.phaseFrame = Math.ceil(FIRST_INTRO_FRAMES * 0.41);
	audio.motion(match);
	await vi.advanceTimersByTimeAsync(0);
	expect(synth.cancel).toHaveBeenCalledOnce();
	expect(played[0]).toContain('/zahak/rival');
	audio.dispose();
});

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
	void audio.prepare('zahak', 'rostam');
	expect(caption).toHaveBeenLastCalledWith('rostam', null);
	audio.dispose();
});

test('rivals challenge each other during their respective close-ups', () => {
	const { audio, caption } = session();
	const match = createMatch('kaveh', 'zahak');
	void audio.prepare('kaveh', 'zahak');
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
