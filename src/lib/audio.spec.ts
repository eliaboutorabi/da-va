import { holdFrame, windTicks } from './game/weapon-charge';
import { afterEach, expect, test, vi } from 'vitest';
import { GameAudio, hasRecording, jawTrack, variants } from './audio';
import { step, createMatch, FIRST_INTRO_FRAMES, FPS } from './game/combat';
import { gestures } from './character-foley';
import { moves } from './game/moves';
import { dialogue } from './game/dialogue';
import { ids, neutral } from './game/types';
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
		).toEqual(ids.indexOf(id) >= 8 && id !== 'rudabeh' ? [] : extra ? [5, 6, 7, 8] : [5, 6]);
	}
});

// Carry the requested URL through decoding so assertions cover the recording
// actually started by the mixer, even when several takes are already cached.
function recordings(unavailable?: string, duration = 1) {
	const requests: string[] = [];
	const played: string[] = [];
	const timing: { start: number; rate: number }[] = [];
	const impulses: Float32Array[][] = [];
	type Clip = { start: number; stop?: number; plucked?: boolean; offset?: number; length?: number };
	const effects: Clip[] = [];
	const efforts: Clip[] = [];
	const calls: (Clip & { url: string })[] = [];
	const foley: Clip[] = [];
	const characters: (Clip & { url: string; rate: number })[] = [];
	const pans: { value: number }[] = [];
	const clock = { now: 0 };
	const device = { state: 'running', blocked: false };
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
			get state() {
				return device.state;
			}
			resume() {
				if (device.blocked) return Promise.reject(new Error('activation required'));
				device.state = 'running';
				return Promise.resolve();
			}
			get currentTime() {
				return clock.now;
			}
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
			createStereoPanner = () => {
				const pan = { value: 0 };
				pans.push(pan);
				return { pan, connect };
			};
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
				start(when = 0, offset = 0, length = 0) {
					if (!this.buffer.url) {
						this.effect = { start: when, plucked: true };
						effects.push(this.effect);
					} else if (this.buffer.url.includes('/fa/')) {
						played.push(this.buffer.url);
						timing.push({ start: when, rate: this.playbackRate.value });
						queueMicrotask(this.onended);
					} else if (this.buffer.url.includes('/announcer/')) {
						const call = { url: this.buffer.url, start: when };
						this.effect = call;
						calls.push(call);
					} else if (this.buffer.url.includes('characters.mp3')) {
						const clip = {
							url: this.buffer.url,
							start: when,
							offset,
							length,
							rate: this.playbackRate.value
						};
						this.effect = clip;
						characters.push(clip);
					} else if (this.buffer.url.includes('foley.mp3')) {
						this.effect = { start: when, offset, length };
						foley.push(this.effect);
					} else if (this.buffer.url.includes('efforts.mp3')) {
						this.effect = { start: when, offset, length };
						efforts.push(this.effect);
					} else if (this.buffer.url.includes('effects.mp3')) {
						this.effect = { start: when, offset, length };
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
	return {
		audio: new GameAudio(),
		requests,
		played,
		timing,
		impulses,
		effects,
		efforts,
		calls,
		characters,
		foley,
		pans,
		clock,
		device,
		disconnect
	};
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

test('Barbad plays all seven notes on the live super frames, including the rest and hit stop', async () => {
	const { audio, effects, characters, clock } = recordings();
	await audio.prepare('barbad', 'fatemeh-khanum');
	audio.setScene('fight');
	const match = createMatch('barbad', 'fatemeh-khanum');
	match.phase = 'fight';
	const [actor, opponent] = match.fighters;
	actor.meter = 100;
	actor.x = -0.9;
	opponent.x = 0.9;
	const ticks: number[] = [];
	for (let frame = 0; frame < 180; frame++) {
		clock.now += 1 / FPS;
		step(match, [{ ...neutral(), super: frame === 0 }, neutral()]);
		const before = characters.length;
		audio.motion(match);
		for (const e of match.events) audio.play(e.type, 0, match.fighters[e.side].id, e.action);
		if (characters.length > before) {
			expect(characters.at(-1)?.start).toBe(clock.now);
			ticks.push(actor.age);
		}
	}
	expect(ticks).toEqual([16, 21, 26, 31, 43, 46, 49]);
	expect(characters.map((note) => note.rate)).toEqual([1, 1.09, 1.19, 1.33, 1.5, 1.33, 2]);
	expect(characters.every((c) => c.offset === gestures.barbad[0])).toBe(true);
	expect(effects.filter((c) => c.plucked)).toHaveLength(0);
	audio.dispose();
});

test('pause silences a pluck, a muted beat stays consumed, and an interruption cancels the rest', async () => {
	const { audio, characters, clock } = recordings();
	await audio.prepare('barbad', 'zahak');
	audio.setScene('fight');
	const match = createMatch('barbad', 'zahak');
	match.phase = 'fight';
	const [actor] = match.fighters;
	actor.meter = 100;
	for (let frame = 0; frame < 95; frame++) {
		clock.now += 1 / FPS;
		step(match, [{ ...neutral(), super: frame === 0 }, neutral()]);
		audio.motion(match);
		if (characters.length === 1) break;
	}
	expect(characters).toHaveLength(1);
	audio.setScene('pause');
	expect(characters[0].stop).toBeCloseTo(clock.now + 0.026);
	clock.now += 2;
	audio.setScene('fight');
	audio.motion(match);
	audio.setMuted(true);
	while (actor.age < 21 && match.frame < 140) {
		step(match, [neutral(), neutral()]);
		audio.motion(match);
	}
	expect(actor.age).toBe(21);
	audio.setMuted(false);
	audio.motion(match);
	expect(characters).toHaveLength(1);
	actor.action = 'hit';
	actor.move = undefined;
	for (let i = 0; i < 75; i++) {
		clock.now += 1 / FPS;
		step(match, [neutral(), neutral()]);
		audio.motion(match);
	}
	expect(characters).toHaveLength(1);
	audio.dispose();
});

test('two Barbad players crossing the same beat pluck their own strings', async () => {
	const { audio, characters, pans } = recordings();
	await audio.prepare('barbad', 'barbad');
	audio.setScene('fight');
	const game = createMatch('barbad', 'barbad');
	game.phase = 'fight';
	for (const actor of game.fighters) {
		const { startup, active, recovery } = moves.barbad.forward;
		actor.action = 'forward';
		actor.progress = startup / (startup + active + recovery);
	}
	audio.motion(game);
	audio.motion(game);
	expect(characters.map((c) => c.rate)).toEqual([0.78, 0.78]);
	expect(pans[0].value).toBeLessThan(0);
	expect(pans[1].value).toBeGreaterThan(0);
	audio.dispose();
});

test('a cold lute uses one synthetic pluck for each live down-special stroke', async () => {
	const { audio, effects, characters } = recordings();
	audio.unlock();
	audio.setScene('fight');
	const game = createMatch('barbad', 'rostam');
	game.phase = 'fight';
	for (let i = 0; i < 32; i++) {
		step(game, [{ ...neutral(), special: i === 0, down: i === 0 }, neutral()]);
		audio.motion(game);
	}
	expect(effects.filter((c) => c.plucked)).toHaveLength(2);
	await Promise.resolve();
	expect(characters).toHaveLength(0);
	audio.dispose();
});

test.each(ids)('%s sounds on release, a missed signature, and the victory gesture', async (id) => {
	const { audio, characters, clock } = recordings();
	await audio.prepare(id, 'rostam');
	audio.setScene('fight');
	const game = createMatch(id, 'rostam');
	game.phase = 'fight';
	game.fighters[0].x = -3;
	game.fighters[1].x = 3;
	const [offset, length] = gestures[id];
	audio.play('weaponSwing', 0, id, 'weapon');
	expect(characters).toMatchObject([{ offset, length }]);
	for (let i = 0; i <= moves[id].special.startup; i++) {
		step(game, [{ ...neutral(), special: i === 0 }, neutral()]);
		clock.now += 1 / FPS;
		audio.motion(game);
		audio.motion(game);
	}
	expect(characters).toHaveLength(2);
	expect(characters[1]).toMatchObject({ offset, length, start: clock.now });
	expect(game.fighters[1].health).toBe(100);
	game.phase = 'ko';
	game.winner = 0;
	game.fighters[0].action = 'victory';
	const played: number[] = [];
	for (let i = 0; i < 100; i++) {
		game.phaseFrame = i;
		const before = characters.length;
		audio.motion(game);
		audio.motion(game);
		if (characters.length !== before) played.push(i);
	}
	expect(played).toEqual(id === 'barbad' ? [27, 45, 56, 73, 88] : [24]);
	expect(characters.slice(2).every((c) => c.offset === offset)).toBe(true);
	audio.dispose();
});

test('studio gestures resolve from the game root and never leak across pose changes', async () => {
	const { characters } = recordings();
	vi.stubGlobal(
		'document',
		Object.assign(new EventTarget(), { baseURI: 'https://example.org/da-va/barbad/' })
	);
	const studio = new GameAudio('studio');
	studio.prepareGesture('barbad');
	const first = studio.previewGesture();
	studio.stopPreview();
	studio.prepareGesture('zahak');
	await first;
	expect(characters).toHaveLength(0);
	await Promise.all([studio.previewGesture(), studio.previewGesture()]);
	expect(characters).toHaveLength(1);
	expect(characters[0].url).toMatch(/^https:\/\/example\.org\/da-va\/audio\/characters\.mp3/);
	expect(characters[0].offset).toBe(gestures.zahak[0]);
	studio.stopPreview();
	expect(characters[0].stop).toBeLessThan(0.03);
	studio.dispose();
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
	const opening = audio.prepare('kaveh', 'zahak');
	audio.setScene('fight');
	audio.motion(createMatch('kaveh', 'zahak'));
	vi.advanceTimersByTime(120);
	await opening;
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

test.each(ids)(
	'%s has a weapon swing, independent impact and distinct injury and fall regions',
	async (id) => {
		const { audio, efforts, effects, clock, pans } = recordings();
		const game = createMatch(id, id);
		game.phase = 'fight';
		await audio.prepare(id, id);
		audio.setScene('fight');
		game.fighters[0].action = 'weapon';
		game.events = [{ type: 'punch', side: 0, action: 'weapon', x: -1, y: 1 }];
		audio.motion(game);
		audio.play('punch', -0.2, id, 'weapon');
		expect(efforts).toHaveLength(1);
		expect(pans[0].value).toBeLessThan(0);
		expect(effects).toHaveLength(2);
		expect(effects[1].start).toBeGreaterThan(0.05);
		expect(effects.some((part) => part.plucked)).toBe(false);
		clock.now = 0.25;
		game.fighters[1].action = 'hit';
		game.events = [{ type: 'heavy', side: 0, action: 'weapon', x: 1, y: 1 }];
		audio.motion(game);
		expect(pans.at(-1)?.value).toBeGreaterThan(0);
		audio.play('heavy', 0.2, id, 'weapon');
		expect(effects).toHaveLength(4);
		// Striking with the wooden body of the lute makes a thud.
		expect(effects[3].plucked).toBeUndefined();
		expect(efforts).toHaveLength(2);
		// Repeated hit-stop ticks cannot restart the wound.
		audio.motion(game);
		expect(efforts).toHaveLength(2);
		clock.now = 0.62;
		game.events = [];
		game.fighters[1].action = 'downed';
		audio.motion(game);
		expect(efforts).toHaveLength(3);
		expect(new Set(efforts.map((part) => part.offset)).size).toBe(3);
		for (const clip of efforts) {
			expect(clip.offset).toBeGreaterThanOrEqual(0.05);
			expect(clip.length).toBeGreaterThan(0.2);
			expect(clip.offset! + clip.length!).toBeLessThan(8.75);
		}
		audio.dispose();
	}
);

test('throw release, touchdown and downed pose share a single groan and body drop', async () => {
	const { audio, efforts, effects, clock } = recordings();
	const game = createMatch('rostam', 'anahita');
	await audio.prepare('rostam', 'anahita');
	audio.setScene('fight');
	game.phase = 'fight';
	const target = game.fighters[1];
	target.action = 'thrown';
	audio.motion(game);
	expect(efforts).toHaveLength(0);
	game.events = [{ type: 'heavy', side: 0, action: 'throw', x: 1, y: 1 }];
	target.knocked = true;
	target.airborne = true;
	audio.motion(game);
	audio.play('heavy', 0.2, 'rostam', 'throw');
	clock.now = 0.45;
	game.events = [];
	target.airborne = false;
	audio.motion(game);
	target.action = 'downed';
	target.knocked = false;
	audio.motion(game);
	expect(efforts.map((c) => c.offset)).toEqual([5.35]);
	expect(effects.filter((c) => c.offset === 4.474)).toHaveLength(1);
	audio.dispose();
});

test('a wound interrupts a missed strike and pause cancels it without a late replay', async () => {
	const { audio, efforts, clock } = recordings();
	const game = createMatch('kaveh', 'barbad');
	await audio.prepare('kaveh', 'barbad');
	audio.setScene('fight');
	game.phase = 'fight';
	game.events = [{ type: 'kick', side: 0, action: 'kick', x: 0, y: 1 }];
	audio.motion(game);
	clock.now = 0.11;
	game.events = [{ type: 'hit', side: 1, action: 'punch', x: 0, y: 1 }];
	audio.motion(game);
	expect(efforts.map((c) => c.offset)).toEqual([0.05, 0.85]);
	expect(efforts[0].stop).toBeLessThan(0.14);
	audio.setScene('pause');
	expect(efforts[1].stop).toBeLessThan(0.15);
	audio.motion(game);
	expect(efforts).toHaveLength(2);
	audio.setScene('fight');
	audio.resetPractice();
	audio.motion(game);
	expect(efforts).toHaveLength(3);
	game.events = [];
	clock.now = 0.43;
	game.fighters[1].airborne = true;
	audio.motion(game);
	game.fighters[1].airborne = false;
	audio.motion(game);
	expect(efforts.at(-1)?.offset).toBe(2.6);
	audio.dispose();
});

test('a super suppresses additional attack breaths and the defeated fighter reacts once on a deciding KO', async () => {
	const { audio, efforts } = recordings();
	const game = createMatch('gordafarid', 'manticore');
	await audio.prepare('gordafarid', 'manticore');
	audio.setScene('fight');
	game.phase = 'fight';
	audio.play('super', -0.45, 'gordafarid');
	game.events = [{ type: 'punch', side: 0, action: 'punch', x: -1, y: 1 }];
	audio.motion(game);
	expect(efforts).toHaveLength(0);
	game.fighters[0].wins = 2;
	game.fighters[1].action = 'ko';
	game.phase = 'ko';
	game.winner = 0;
	game.events = [
		{ type: 'heavy', side: 0, action: 'super', x: 1, y: 1 },
		{ type: 'ko', side: 0, x: 1, y: 1 }
	];
	audio.motion(game);
	audio.motion(game);
	expect(efforts.map((c) => c.offset)).toEqual([7.9]);
	audio.setMuted(true);
	expect(efforts[0].stop).toBeLessThan(0.04);
	audio.dispose();
});

test('a menu prefetch follows the actual picks and the second fighter holds the opening gate', async () => {
	vi.useFakeTimers();
	const { audio, requests, played } = recordings();
	const fetchTake = fetch;
	let release!: () => void;
	const last = new Promise<void>((resolve) => {
		release = resolve;
	});
	vi.stubGlobal('fetch', async (url: string) => {
		const result = fetchTake(url);
		if (url.endsWith('manticore/rival.mp3')) await last;
		return result;
	});
	const picks = { 'rudabeh/rival': 6 } as const;
	audio.preloadEntrances('rudabeh', 'manticore', picks);
	audio.preloadEntrances('rudabeh', 'manticore', picks);
	expect(requests).toEqual(['./audio/fa/rudabeh/rival-6.mp3', './audio/fa/manticore/rival.mp3']);
	audio.setPicks(picks);
	const ready = vi.fn();
	const gate = audio.prepare('rudabeh', 'manticore')?.then(ready);
	await vi.advanceTimersByTimeAsync(1500);
	expect(ready).not.toHaveBeenCalled();
	release();
	await gate;
	expect(ready).toHaveBeenCalledOnce();
	expect(requests).toHaveLength(6);
	audio.setScene('fight');
	const match = createMatch('rudabeh', 'manticore');
	audio.motion(match);
	await vi.advanceTimersByTimeAsync(0);
	match.phaseFrame = Math.ceil(FIRST_INTRO_FRAMES * 0.41);
	audio.motion(match);
	await vi.advanceTimersByTimeAsync(0);
	expect(played).toEqual(requests.slice(0, 2));
	audio.dispose();
});

test('a stalled take needs an explicit decision and cannot double an installed Persian voice', async () => {
	vi.useFakeTimers();
	const { audio, played } = recordings();
	const synth = speech([{ lang: 'fa-IR', localService: true }]);
	const fetchTake = fetch;
	let release!: () => void;
	const slow = new Promise<void>((resolve) => {
		release = resolve;
	});
	vi.stubGlobal('fetch', async (url: string) => {
		if (url.endsWith('rostam/intro.mp3')) await slow;
		return fetchTake(url);
	});
	const ready = vi.fn();
	const gate = audio.prepare('rostam', 'zahak')?.then(ready);
	await vi.advanceTimersByTimeAsync(4600);
	expect(ready).not.toHaveBeenCalled();
	await vi.advanceTimersByTimeAsync(20_000);
	expect(ready).toHaveBeenCalledOnce();
	await gate;
	expect(audio.entranceMissing).toBe(true);
	audio.setScene('fight');
	audio.motion(createMatch('rostam', 'zahak'));
	await vi.advanceTimersByTimeAsync(410);
	expect(synth.speak).toHaveBeenCalledOnce();
	release();
	await vi.advanceTimersByTimeAsync(10);
	expect(played).toEqual([]);
	audio.dispose();
});

test.each(ids)(
	'the announcer calls the opening and names %s without driving the fighter mouth',
	async (id) => {
		const { audio, calls, clock } = recordings();
		const other = id === 'kaveh' ? 'zahak' : 'kaveh';
		await audio.prepare(other, id);
		audio.setScene('fight');
		audio.play('fight');
		await Promise.resolve();
		expect(calls[0].url).toBe('./audio/announcer/fight.mp3');
		expect(audio.articulation).toBeUndefined();
		clock.now = 5;
		audio.play('win', 0, id);
		await Promise.resolve();
		expect(calls[1].url).toBe('./audio/announcer/' + id + '.mp3');
		expect(calls[1].start).toBeGreaterThan(5.2);
		audio.setScene('menu');
		expect(calls[1].stop).toBeLessThan(5.04);
		audio.dispose();
	}
);

test('a pause or mute silences a scheduled announcement without a late replay', async () => {
	const { audio, calls } = recordings();
	await audio.prepare('rudabeh', 'manticore');
	audio.setScene('fight');
	audio.play('fight');
	audio.setScene('pause');
	await Promise.resolve();
	audio.setScene('fight');
	audio.play('win', 0, 'manticore');
	audio.setMuted(true);
	await Promise.resolve();
	expect(calls).toHaveLength(2);
	for (const call of calls) expect(call.stop).toBeLessThan(0.04);
	audio.dispose();
});

test('a throw catches cloth once, then lands in gravel once', async () => {
	const { audio, foley } = recordings();
	await audio.prepare('rostam', 'zahak');
	audio.setScene('fight');
	const game = createMatch('rostam', 'zahak');
	game.phase = 'fight';
	const target = game.fighters[1];
	target.action = 'thrown';
	audio.motion(game);
	audio.motion(game);
	target.airborne = true;
	audio.motion(game);
	target.action = 'downed';
	target.airborne = false;
	audio.motion(game);
	audio.motion(game);
	expect(foley.map((v) => v.offset)).toEqual([0.05, 0.93]);
	audio.dispose();
});

test('a cold start can skip the entrance and still hear the opening call', async () => {
	vi.useFakeTimers();
	const { audio, calls } = recordings();
	const get = fetch;
	const start = Promise.withResolvers<void>();
	vi.stubGlobal('fetch', async (url: string) => {
		if (url.endsWith('/announcer/fight.mp3')) await start.promise;
		return get(url);
	});
	const ready = vi.fn();
	const gate = audio.prepare('rostam', 'zahak')?.then(ready);
	await vi.advanceTimersByTimeAsync(1200);
	expect(ready).not.toHaveBeenCalled();
	start.resolve();
	await gate;
	audio.setScene('fight');
	audio.play('fight');
	await Promise.resolve();
	expect(calls.map((call) => call.url)).toEqual(['./audio/announcer/fight.mp3']);
	audio.dispose();
});

test('a cold draw cannot starve either portrait or the round call', async () => {
	vi.useFakeTimers();
	const { audio, played, calls, clock } = recordings();
	const match = createMatch('rudabeh', 'manticore');
	await audio.prepare('rudabeh', 'manticore');
	expect(audio.entranceMissing).toBe(false);
	audio.setScene('fight');
	const render = () => {
		// A synchronous shader compile blocks microtasks, but Web Audio
		// has already received the start command.
		clock.now += 0.9;
		vi.advanceTimersByTime(900);
	};
	audio.motion(match);
	render();
	expect(played).toEqual(['./audio/fa/rudabeh/rival-5.mp3']);
	match.phaseFrame = Math.ceil(FIRST_INTRO_FRAMES * 0.41);
	audio.motion(match);
	render();
	expect(played).toEqual(['./audio/fa/rudabeh/rival-5.mp3', './audio/fa/manticore/rival.mp3']);
	match.phase = 'fight';
	audio.motion(match);
	audio.play('fight');
	render();
	expect(calls).toHaveLength(1);
	await vi.advanceTimersByTimeAsync(0);
	expect(calls).toHaveLength(1);
	expect(played).toHaveLength(2);
	audio.dispose();
});

test('a long but healthy request waits for the selected take rather than dropping the line', async () => {
	vi.useFakeTimers();
	const { audio, played, requests } = recordings();
	const get = fetch;
	const response = Promise.withResolvers<void>();
	vi.stubGlobal('fetch', async (url: string) => {
		if (url.endsWith('/rostam/rival-7.mp3')) await response.promise;
		return get(url);
	});
	audio.setPicks({ 'rostam/rival': 7 });
	const ready = vi.fn();
	const opening = audio.prepare('rostam', 'div-e-sepid')?.then(ready);
	await vi.advanceTimersByTimeAsync(7600);
	expect(ready).not.toHaveBeenCalled();
	response.resolve();
	await opening;
	expect(audio.entranceMissing).toBe(false);
	audio.setScene('fight');
	audio.motion(createMatch('rostam', 'div-e-sepid'));
	expect(played).toEqual(['./audio/fa/rostam/rival-7.mp3']);
	expect(requests).not.toContain('./audio/fa/rostam/rival.mp3');
	audio.dispose();
});

test('a failed first response retries the same choice and the starting call without stale cache', async () => {
	const { audio, played, calls } = recordings();
	const get = fetch;
	const failures = new Set(['./audio/fa/rudabeh/intro-5.mp3', './audio/announcer/fight.mp3']);
	const retries: string[] = [];
	vi.stubGlobal('fetch', async (url: string, options: RequestInit) => {
		if (failures.delete(url)) return { ok: false };
		if (options.cache === 'reload') retries.push(url);
		return get(url);
	});
	await audio.prepare('rudabeh', 'kaveh');
	expect(retries.sort()).toEqual(['./audio/announcer/fight.mp3', './audio/fa/rudabeh/intro-5.mp3']);
	expect(audio.entranceMissing).toBe(false);
	audio.setScene('fight');
	audio.motion(createMatch('rudabeh', 'kaveh'));
	audio.play('fight');
	expect(played).toEqual(['./audio/fa/rudabeh/intro-5.mp3']);
	expect(calls).toHaveLength(1);
	audio.dispose();
});

test.each(['./audio/fa/zahak/intro-1.mp3', './audio/announcer/fight.mp3'])(
	'a missing %s permits a clean retry without fetching the entire cast again',
	async (missing) => {
		const { audio, requests, played, calls } = recordings();
		const get = fetch;
		let attempts = 0;
		vi.stubGlobal('fetch', async (url: string) => {
			if (url === missing && ++attempts <= 2) return { ok: false };
			return get(url);
		});
		await audio.prepare('rostam', 'zahak');
		expect(audio.entranceMissing).toBe(true);
		audio.setMuted(true);
		expect(audio.entranceMissing).toBe(false);
		audio.setMuted(false);
		expect(audio.entranceMissing).toBe(true);
		await audio.prepare('rostam', 'zahak');
		expect(attempts).toBe(3);
		expect(requests.filter((path) => path.endsWith('rostam/intro.mp3'))).toHaveLength(1);
		expect(audio.entranceMissing).toBe(false);
		audio.setScene('fight');
		const match = createMatch('rostam', 'zahak');
		audio.motion(match);
		match.phaseFrame = Math.ceil(FIRST_INTRO_FRAMES * 0.41);
		audio.motion(match);
		audio.play('fight');
		expect(played).toEqual(['./audio/fa/rostam/intro.mp3', './audio/fa/zahak/intro-1.mp3']);
		expect(calls).toHaveLength(1);
		audio.dispose();
	}
);

test('suspended output does not consume the opening before the unlocking gesture', async () => {
	const { audio, device, played, calls } = recordings();
	device.state = 'suspended';
	device.blocked = true;
	await audio.prepare('rostam', 'zahak');
	expect(audio.entranceMissing).toBe(false);
	expect(audio.needsGesture).toBe(true);
	const match = createMatch('rostam', 'zahak');
	audio.setScene('fight');
	audio.motion(match);
	audio.play('fight');
	expect(played).toEqual([]);
	expect(calls).toEqual([]);
	device.blocked = false;
	audio.unlock();
	expect(audio.needsGesture).toBe(false);
	audio.motion(match);
	audio.motion(match);
	audio.play('fight');
	expect(played).toHaveLength(1);
	expect(calls).toHaveLength(1);
	audio.dispose();
});

test('a paused portrait restarts only its own line and later rounds call the fight once each', async () => {
	const { audio, played, calls } = recordings();
	const match = createMatch('rostam', 'zahak');
	await audio.prepare('rostam', 'zahak');
	audio.setScene('fight');
	audio.motion(match);
	match.phaseFrame = Math.ceil(FIRST_INTRO_FRAMES * 0.41);
	audio.motion(match);
	audio.setScene('pause');
	audio.motion(match);
	audio.setScene('fight');
	audio.motion(match);
	audio.motion(match);
	for (const round of [1, 2, 3]) {
		match.round = round;
		match.phase = 'ready';
		audio.motion(match);
		match.phase = 'fight';
		audio.motion(match);
		audio.play('fight');
		audio.play('fight');
	}
	expect(calls).toHaveLength(3);
	expect(played).toEqual([
		'./audio/fa/rostam/intro.mp3',
		'./audio/fa/zahak/intro-1.mp3',
		'./audio/fa/zahak/intro-1.mp3'
	]);
	await audio.prepare('rostam', 'zahak');
	audio.setScene('fight');
	audio.motion(createMatch('rostam', 'zahak'));
	audio.play('fight');
	expect(calls).toHaveLength(4);
	expect(played.at(-1)).toBe('./audio/fa/rostam/intro.mp3');
	audio.dispose();
});

test.each([true, false])(
	'the weapon swell fades on release or feint, swing requires release (%s)',
	async (strike) => {
		const { audio, effects, efforts, clock } = recordings();
		const game = createMatch('rostam', 'zahak');
		await audio.prepare('rostam', 'zahak');
		audio.setScene('fight');
		game.phase = 'fight';
		const tick = (weapon = true, block = false) => {
			clock.now += 1 / FPS;
			step(game, [{ ...neutral(), weapon, block }, neutral()]);
			audio.motion(game);
			for (const e of game.events) audio.play(e.type, -0.2, game.fighters[e.side].id, e.action);
		};
		for (let i = 0; i < 33; i++) tick();
		expect(effects).toHaveLength(2);
		expect(efforts).toHaveLength(0);
		const pressure = effects[1];
		expect(pressure.stop).toBeUndefined();
		if (strike) {
			for (let i = 33; i < 42; i++) tick();
			expect(effects).toHaveLength(4);
		}
		tick(false, !strike);
		expect(pressure.stop).toBeCloseTo(clock.now + 0.04);
		expect(efforts).toHaveLength(strike ? 1 : 0);
		expect(effects).toHaveLength(strike ? 6 : 2);
		audio.dispose();
	}
);

test.each(ids)(
	'%s aligns weapon contacts and guards with the simulation, including linked swings',
	async (id) => {
		const { audio, clock, effects, foley, characters } = recordings();
		await audio.prepare(id, id);
		audio.setScene('fight');
		for (const mode of ['tap', 'full', 'link', 'guard', 'miss'] as const) {
			const game = createMatch(id, id);
			game.phase = 'fight';
			const [a, b] = game.fighters;
			a.x = -0.54;
			b.x = mode === 'miss' ? 3.7 : 0.54;
			audio.resetPractice();
			characters.length = 0;
			let contacts = 0;
			for (let tick = -12; tick < 80; tick++) {
				const attack = neutral(),
					defend = neutral();
				attack.weapon =
					tick === 0 || (mode === 'full' && tick > 0 && tick < holdFrame(id) + windTicks(id));
				attack.right = mode === 'link' && tick === 0;
				defend.block = mode === 'guard';
				// Several simulation updates may run within a single render.
				clock.now += tick % 3 === 0 ? 3 / FPS : 0;
				step(game, [attack, defend]);
				const strokes = characters.length;
				audio.motion(game);
				for (const e of game.events) {
					const fx = effects.length,
						details = foley.length;
					audio.play(e.type, e.x * 0.2, id, e.action);
					if (e.type === 'weaponSwing') expect(characters).toHaveLength(strokes + 1);
					if (e.type !== 'heavy' && e.type !== 'block' && e.type !== 'parry') continue;
					expect(e.strike).toBe('weapon');
					contacts++;
					const layers = effects.slice(fx);
					expect(layers.length).toBeGreaterThanOrEqual(mode === 'full' ? 3 : 2);
					if (mode === 'guard') {
						expect(e.type).toBe('block');
						expect(foley[details].offset).toBe(0.59);
					}
					for (const part of [...layers, ...foley.slice(details)])
						expect(part.start).toBe(clock.now);
				}
				if (mode === 'link' && characters.length > strokes)
					expect(a.age).toBe(Math.floor(a.move!.startup / 2));
				if (contacts) break;
			}
			expect(characters, mode).toHaveLength(1);
			expect(contacts, mode).toBe(mode === 'miss' ? 0 : 1);
		}
		audio.dispose();
	}
);

test('two heavy trades in a mirror match retain separate strike types and charge levels', async () => {
	const { audio, clock, effects } = recordings();
	await audio.prepare('kaveh', 'kaveh');
	audio.setScene('fight');
	const game = createMatch('kaveh', 'kaveh');
	game.phase = 'fight';
	game.fighters[1].weaponCharge = 1;
	game.fighters[1].weaponPerfect = true;
	game.events = [
		{ type: 'heavy', action: 'hit', strike: 'uppercut', side: 0, x: 0.4, y: 1 },
		{ type: 'heavy', action: 'hit', strike: 'weapon', side: 1, x: -0.4, y: 1 }
	];
	clock.now = 2;
	audio.motion(game);
	audio.play('heavy', 0.2, 'kaveh', 'hit');
	expect(effects.map((e) => e.offset)).toEqual([2.184]);
	audio.play('heavy', -0.2, 'kaveh', 'hit');
	expect(effects.map((e) => e.offset)).toContainEqual(expect.closeTo(43.436));
	expect(effects.every((e) => e.start === clock.now)).toBe(true);
	audio.dispose();
});

test('a cold effects bank uses an immediate contact once, without replaying after decode', async () => {
	const { audio, effects, clock } = recordings();
	audio.unlock();
	audio.setScene('fight');
	clock.now = 0.17;
	audio.play('heavy', 0, 'rostam', 'weapon');
	expect(effects.map((e) => e.start)).toEqual([clock.now]);
	await new Promise((resolve) => setTimeout(resolve, 0));
	expect(effects).toHaveLength(1);
	clock.now = 0.6;
	audio.play('hit', 0, 'rostam', 'punch');
	expect(effects).toHaveLength(2);
	expect(effects[1].offset).toBeGreaterThan(0);
	audio.dispose();
});

test.each(ids)('%s sounds the loaded strike and the physical touchdown separately', async (id) => {
	const { audio, effects, foley, clock } = recordings();
	await audio.prepare(id, 'akvan');
	audio.setScene('fight');
	try {
		for (const mode of ['hold', 'timed', 'guard', 'ko'] as const) {
			audio.resetPractice();
			effects.length = foley.length = 0;
			const game = createMatch(id, 'akvan');
			const [a, b] = game.fighters;
			game.phase = 'fight';
			a.x = -0.66;
			b.x = 0.66;
			if (mode === 'ko') b.health = 1;
			let strike: number | undefined, land: number | undefined;
			for (let i = 0; i < 138; i++) {
				clock.now += 1 / FPS;
				const air = b.airborne;
				step(game, [
					{ ...neutral(), weapon: mode === 'hold' || i < holdFrame(id) + windTicks(id) },
					{ ...neutral(), block: mode === 'guard' }
				]);
				if (air && !b.airborne) land = clock.now;
				audio.motion(game);
				for (const e of game.events) {
					if (e.strike === 'weapon') strike = clock.now;
					audio.play(e.type, e.x * 0.2, game.fighters[e.side].id, e.action);
				}
			}
			expect(strike).toBeDefined();
			const thuds = foley.filter((c) => c.offset === 2.06).map((c) => c.start);
			const drops = effects.filter((c) => c.offset === 4.474).map((c) => c.start);
			const charged = effects
				.filter((c) => Math.abs((c.offset ?? 0) - 43.436) < 0.001)
				.map((c) => c.start);
			if (mode === 'guard') {
				expect(thuds).toEqual([strike]);
				expect(drops).toEqual([]);
				expect(charged).toEqual([]);
			} else {
				expect(land).toBeGreaterThan(strike!);
				expect(thuds).toEqual([strike, land]);
				expect(charged).toEqual([strike]);
				expect(drops).toEqual([land]);
			}
		}
	} finally {
		audio.dispose();
	}
});

test('a corner impact sounds the wall without replaying the charged weapon', async () => {
	const { audio, effects, foley, clock } = recordings();
	await audio.prepare('rostam', 'zahak');
	audio.setScene('fight');
	const game = createMatch('rostam', 'zahak');
	game.phase = 'fight';
	game.fighters[0].x = 1.25;
	game.fighters[1].x = 3.37;
	const hits: number[] = [];
	for (let i = 0; i < 132; i++) {
		clock.now += 1 / FPS;
		step(game, [
			{ ...neutral(), weapon: i < holdFrame('rostam') + windTicks('rostam') },
			neutral()
		]);
		audio.motion(game);
		for (const e of game.events) {
			if (e.type === 'heavy') hits.push(clock.now);
			audio.play(e.type, e.x * 0.2, game.fighters[e.side].id, e.action);
		}
	}
	expect(hits).toHaveLength(2);
	const strikes = effects.filter((c) => c.offset === 13.351).map((c) => c.start);
	expect(strikes).toEqual([hits[0]]);
	expect(foley.some((c) => c.start === hits[1] && c.offset === 2.06)).toBe(true);
	expect(effects.filter((c) => c.offset === 4.474)).toHaveLength(1);
	audio.dispose();
});

test.each(['up', 'down'] as const)(
	'double %s scuffs once and plants twice without a jump or a grunted landing',
	async (direction) => {
		const { audio, effects, foley, efforts, clock } = recordings();
		await audio.prepare('rostam', 'zahak');
		audio.setScene('fight');
		const game = createMatch('rostam', 'zahak');
		game.phase = 'fight';
		for (let i = 0; i < 33; i++) {
			clock.now += 1 / FPS;
			step(game, [{ ...neutral(), [direction]: i === 0 || i === 4 }, neutral()]);
			audio.motion(game);
			audio.motion(game);
			for (const e of game.events)
				audio.play(e.type, e.x * 0.2, game.fighters[e.side].id, e.action);
		}
		expect(effects).toHaveLength(3);
		expect(effects[0].offset).toBeCloseTo(19.494);
		expect((effects[1].start - effects[0].start) * FPS).toBeCloseTo(8);
		expect((effects[2].start - effects[0].start) * FPS).toBeCloseTo(16);
		expect(effects.slice(1).map((c) => c.start)).toEqual(foley.slice(1).map((c) => c.start));
		expect(efforts).toHaveLength(0);
		audio.dispose();
	}
);

test('running plants alternate with the stride and stop on a cancelled run', async () => {
	const { audio, effects, clock } = recordings();
	await audio.prepare('rostam', 'zahak');
	audio.setScene('fight');
	const game = createMatch('rostam', 'zahak');
	game.phase = 'fight';
	const [runner, target] = game.fighters;
	runner.x = -3.4;
	target.x = 3.4;
	const plants: number[] = [];
	let foot = -1;
	for (let i = 0; i < 64; i++) {
		clock.now += 1 / FPS;
		step(game, [{ ...neutral(), right: i === 0 || i === 4, block: i >= 36 }, neutral()]);
		if (runner.running) {
			const now = runner.runPhase! < 0.5 ? 0 : 1;
			if (foot !== now) plants.push(clock.now);
			foot = now;
		}
		audio.motion(game);
		audio.motion(game);
	}
	// The first tap may already play the untrimmed walking cue at 19.038.
	const boots = effects.filter((c) => c.offset! > 19.038 && c.offset! < 19.4);
	expect(plants.length).toBeGreaterThan(2);
	expect(boots.map((c) => c.start)).toEqual(plants);
	expect(boots[0].offset).not.toBe(boots[1].offset);
	expect(boots[0].offset).toBe(boots[2].offset);
	audio.dispose();
});

test.each(['punch', 'kick', 'weapon', 'special'] as const)(
	'a running %s carries body weight only on contact',
	async (button) => {
		const { audio, foley, clock } = recordings();
		await audio.prepare('rostam', 'zahak');
		audio.setScene('fight');
		const game = createMatch('rostam', 'zahak');
		game.phase = 'fight';
		const [runner, target] = game.fighters;
		runner.x = -3.35;
		target.x = 3.35;
		let impact: number | undefined;
		for (let i = 0; i < 80 && !impact; i++) {
			clock.now += 1 / FPS;
			const strike = runner.running && target.x - runner.x < 1.86;
			step(game, [{ ...neutral(), right: i === 0 || i === 4, [button]: strike }, neutral()]);
			audio.motion(game);
			for (const e of game.events) {
				if (e.type === 'hit' || e.type === 'heavy') {
					expect(runner.runningStrike).toBe(true);
					impact = clock.now;
				}
				audio.play(e.type, e.x * 0.2, game.fighters[e.side].id, e.action);
			}
		}
		expect(impact).toBeDefined();
		expect(foley.filter((c) => c.offset === 2.06).map((c) => c.start)).toEqual([impact]);
		audio.dispose();
	}
);
