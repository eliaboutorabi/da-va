import { visemes } from './visemes';
import { fighterAsset } from './render/asset';
import { Announcer } from './announcer';
import { decodeVoiceFile, readVoiceFile } from './voice-file';
import { sampleVoice, voiceTrack, type VoiceTrack } from './articulation';
import { barbat } from './barbat';
import { barbatScore } from './barbat-score';
import { gestures } from './character-foley';
import {
	contact,
	fallbackContact,
	shapeEnvelope,
	weaponAudio,
	windUp,
	type Envelope
} from './contact-audio';
import { weaponRing } from './weapon-ring';
import { isSignature, moves, weapons } from './game/moves';
import { windTicks } from './game/weapon-charge';
import { STEP_TICKS } from './game/footwork';
import { FIRST_INTRO_FRAMES, FPS } from './game/combat';
import { ArenaEcho, type Venue } from './echo';
import { MenuAudio, type MenuSound } from './menu-audio';
import { dialogue, openingLine } from './game/dialogue';
import type { Action, EventKind, FighterId, Match } from './game/types';
import {
	defaultVariant,
	reviewKey,
	takeNumbers,
	type Picks,
	type Variant
} from './game/voice-review';

export type Line = keyof (typeof dialogue)[FighterId];
type Recording = { buffer: AudioBuffer; track: VoiceTrack };
// Keep two matches' worth of cues and four recent auditions. A tour through
// the full gallery should not retain every uncompressed AudioBuffer.
const voiceCacheSize = 16;
const openingSeconds = (FIRST_INTRO_FRAMES * 0.41) / FPS;
type VoiceSource = {
	mouth?: { start: number; rate: number; track: VoiceTrack };
	source?: AudioBufferSourceNode;
	volume?: GainNode;
};
type ActiveLine = VoiceSource & {
	id: FighterId;
	kind: Line;
	timeout: ReturnType<typeof setTimeout>;
	fallback?: ReturnType<typeof setTimeout>;
	stopped?: boolean;
	utterance?: SpeechSynthesisUtterance;
	waiting?: AbortController;
};
// Resolve presence at build time. No requests for missing recordings on Pages.
const recorded = new Set(
	Object.keys(import.meta.glob('/static/audio/fa/*/*.mp3', { query: '?url' }))
);
const pathFor = (id: FighterId, kind: Line, variant: Variant) =>
	'/audio/fa/' + id + '/' + kind + (variant ? '-' + variant : '') + '.mp3';
export const hasRecording = (id: FighterId, kind: Line, variant: Variant = 0) =>
	recorded.has('/static' + pathFor(id, kind, variant));
export function variants(id: FighterId, kind: Line): Variant[] {
	return takeNumbers({ id, line: kind }).filter((v) => hasRecording(id, kind, v));
}

function selectedTake(id: FighterId, line: Line, picks: Picks) {
	const pick = picks[reviewKey({ id, line })];
	return pick !== undefined && variants(id, line).includes(pick)
		? pick
		: defaultVariant({ id, line });
}

export function jawTrack(buffer: Parameters<typeof voiceTrack>[0]) {
	return voiceTrack(buffer).open;
}

type Scene = 'menu' | 'fight' | 'pause';
type Sprite = 'efforts' | 'foley' | 'characters';
type Bank = 'effects' | Sprite | 'battle' | 'menu';
type Sound = EventKind | MenuSound;
type LiveClip = { source: AudioBufferSourceNode; gain: GainNode };

// Start and length in seconds in the gapless effects bank. Leave the silence
// between samples out of the playback range so transients start on the tick.
const cues = {
	impact: [0.05, 0.41],
	blunt: [0.51, 0.459],
	solid: [1.019, 0.508],
	heel: [1.577, 0.557],
	hook: [2.184, 0.606],
	slam: [2.84, 0.655],
	guard: [3.545, 0.394],
	brace: [3.989, 0.435],
	drop: [4.474, 0.84],
	pull: [5.364, 0.426],
	jab: [5.84, 0.25],
	cross: [6.14, 0.33],
	arc: [6.52, 0.489],
	rush: [7.059, 0.46],
	rumble: [7.569, 1.151],
	ember: [8.77, 0.94],
	shimmer: [9.76, 0.852],
	spray: [10.662, 0.798],
	frost: [11.51, 0.945],
	rattle: [12.505, 0.796],
	smite: [13.351, 1.34],
	parry: [14.741, 0.94],
	sleeve: [15.731, 0.452],
	swipe: [16.233, 0.565],
	chain: [16.848, 0.64],
	whip: [17.538, 0.77],
	grit: [18.358, 0.63],
	boot: [19.038, 0.396],
	scuff: [19.484, 0.48],
	clash: [20.014, 1.25],
	steel: [21.314, 0.965],
	forge: [22.329, 1.784],
	hiss: [24.163, 1.13],
	surge: [25.343, 1.91],
	tide: [27.303, 2.444],
	mirror: [29.797, 2.202],
	gale: [32.049, 2.253],
	gong: [34.352, 2.88],
	gate: [37.282, 2.305],
	shock: [39.637, 3.736],
	drum: [43.423, 1.364],
	breath: [44.837, 0.294],
	push: [45.181, 0.33],
	exhale: [45.561, 0.365],
	strain: [45.976, 0.372],
	effort: [46.398, 0.45],
	growl: [46.898, 0.45],
	force: [47.398, 0.35]
} as const;
export type Cue = keyof typeof cues;
// Sparse sends keep rapid footwork and repeated punches crisp.
const reflections: Partial<Record<Cue, number>> = {
	breath: 0.6,
	push: 0.7,
	exhale: 0.65,
	strain: 0.7,
	effort: 0.75,
	growl: 0.85,
	force: 0.8,
	gong: 0.6,
	parry: 0.7,
	clash: 0.55,
	steel: 0.45,
	drop: 0.36
};
// Gapless mono sprite, in seconds. The offsets include a few milliseconds
// before the transient and stop within silence before the next take.
type Region = readonly [start: number, length: number];
// The second, smaller effects sprite holds physical detail. Pair these
// sounds with the event that causes them, independently of the attack cue.
const foley = {
	grip: [0.05, 0.49],
	bracer: [0.59, 0.29],
	gravel: [0.93, 0.56],
	braid: [1.54, 0.47],
	body: [2.06, 0.35],
	pressure: [2.46, 1.32],
	draw: [3.83, 0.68],
	cloth: [4.56, 0.384]
} as const satisfies Record<string, Region>;
type Effort = 'attack' | 'hurt' | 'fall';
const efforts = {
	hero: {
		attack: [
			[0.05, 0.323],
			[0.45, 0.334]
		],
		hurt: [
			[0.85, 0.288],
			[1.2, 0.321]
		],
		fall: [[1.6, 0.911]]
	},
	sage: {
		attack: [[2.6, 0.346]],
		hurt: [[3, 0.334]],
		fall: [
			[3.4, 0.372],
			[3.85, 0.372]
		]
	},
	queen: {
		attack: [[4.3, 0.428]],
		hurt: [[4.8, 0.463]],
		fall: [[5.35, 0.714]]
	},
	beast: {
		attack: [[6.15, 0.696]],
		hurt: [
			[6.93, 0.395],
			[7.4, 0.408]
		],
		fall: [[7.9, 0.783]]
	}
} as const satisfies Record<string, Record<Effort, readonly Region[]>>;

const profile = {
	jamshid: {
		pitch: 0.94,
		vocal: 'hero',
		special: 'mirror',
		forward: 'surge',
		down: 'steel',
		super: 'gong',
		contact: 'shimmer'
	},
	akvan: {
		pitch: 0.81,
		vocal: 'beast',
		special: 'rush',
		forward: 'whip',
		down: 'pull',
		super: 'rumble',
		contact: 'smite'
	},
	barbad: {
		pitch: 1.06,
		vocal: 'sage',
		special: 'shimmer',
		forward: 'arc',
		down: 'mirror',
		super: 'shimmer',
		contact: 'steel'
	},
	'fatemeh-khanum': {
		pitch: 0.96,
		vocal: 'queen',
		special: 'hiss',
		forward: 'swipe',
		down: 'smite',
		super: 'spray',
		contact: 'clash'
	},
	ezhdeha: {
		pitch: 0.72,
		vocal: 'beast',
		special: 'ember',
		forward: 'whip',
		down: 'brace',
		super: 'forge',
		contact: 'ember'
	},
	rudabeh: {
		pitch: 1.09,
		vocal: 'queen',
		special: 'whip',
		forward: 'rush',
		down: 'pull',
		super: 'mirror',
		contact: 'whip'
	},
	simurgh: {
		pitch: 0.93,
		vocal: 'beast',
		special: 'swipe',
		forward: 'rush',
		down: 'gale',
		super: 'gale',
		contact: 'surge'
	},
	manticore: {
		pitch: 0.78,
		vocal: 'beast',
		special: 'rattle',
		forward: 'rush',
		down: 'hiss',
		super: 'arc',
		contact: 'rattle'
	},
	rostam: {
		pitch: 0.9,
		vocal: 'hero',
		special: 'brace',
		forward: 'rumble',
		down: 'smite',
		super: 'rumble',
		contact: 'smite'
	},
	zahak: {
		pitch: 0.97,
		vocal: 'hero',
		special: 'rattle',
		forward: 'hiss',
		down: 'arc',
		super: 'rattle',
		contact: 'hiss'
	},
	gordafarid: {
		pitch: 1.06,
		vocal: 'queen',
		special: 'arc',
		forward: 'rush',
		down: 'whip',
		super: 'surge',
		contact: 'ember'
	},
	'ibn-sina': {
		pitch: 1.02,
		vocal: 'sage',
		special: 'shimmer',
		forward: 'gale',
		down: 'mirror',
		super: 'mirror',
		contact: 'shimmer'
	},
	kaveh: {
		pitch: 0.85,
		vocal: 'hero',
		special: 'steel',
		forward: 'arc',
		down: 'ember',
		super: 'forge',
		contact: 'forge'
	},
	anahita: {
		pitch: 1.04,
		vocal: 'queen',
		special: 'spray',
		forward: 'tide',
		down: 'shimmer',
		super: 'tide',
		contact: 'spray'
	},
	'div-e-sepid': {
		pitch: 0.69,
		vocal: 'beast',
		special: 'pull',
		forward: 'gale',
		down: 'smite',
		super: 'gale',
		contact: 'frost'
	},
	sudabeh: {
		pitch: 0.98,
		vocal: 'queen',
		special: 'ember',
		forward: 'mirror',
		down: 'shimmer',
		super: 'surge',
		contact: 'ember'
	}
} as const satisfies Record<
	FighterId,
	{
		pitch: number;
		vocal: keyof typeof efforts;
		special: Cue;
		forward: Cue;
		down: Cue;
		super: Cue;
		contact: Cue;
	}
>;

function choose(a: Cue, b: Cue, c: Cue): Cue {
	const k = Math.random();
	return k < 1 / 3 ? a : k < 2 / 3 ? b : c;
}
const variation = () => 0.92 + Math.random() * 0.16;

/** A single mixer per mounted game. Audio never gates a simulation frame. */
export class GameAudio {
	private readonly studio: boolean;
	constructor(mode: 'game' | 'studio' = 'game') {
		this.studio = mode === 'studio';
	}
	onLine?: (id: FighterId, line: Line | null) => void;
	private line?: ActiveLine;
	private opponents?: readonly [FighterId, FighterId];
	private voices = new Map<string, Promise<Recording | undefined>>();
	private entrances = new Map<string, Promise<ArrayBuffer | undefined>>();
	private picks: Picks = {};
	private prepared = new Map<string, Promise<Recording | undefined>>();
	private decoded = new Map<string, Recording>();
	private missing = false;
	private sample?: VoiceSource;
	private studioBank?: Promise<void>;
	private studyHit?: { id: FighterId; ready?: Promise<void> };
	private match?: Match;
	private phase?: Match['phase'];
	private entrant?: number;
	private announcedRound?: number;
	private context?: AudioContext;
	private venue: Venue = 'damavand';
	private echo?: ArenaEcho;
	private announcer?: Announcer;
	private echoEnabled = true;
	private bed?: GainNode;
	private combat?: GainNode;
	private clips = new Set<AudioBufferSourceNode>();
	private winds: ({ low?: LiveClip; rise?: LiveClip } | undefined)[] = [];
	private master?: GainNode;
	private score?: GainNode;
	private fighting = false;
	private duckUntil = 0;
	private duckLevel = 1;
	private lastHeavy = [-Infinity, -Infinity];
	private eventCursor = 0;
	// A mirror match has two independent voices. A hit outranks a breath,
	// and a fall outranks either, even on the same simulation tick.
	private lungs = [0, 1].map(() => ({
		attack: 0,
		hurt: 0,
		fall: 0,
		takes: { attack: 0, hurt: 0, fall: 0 },
		active: undefined as LiveClip | undefined
	}));
	private beats = [0, 1].map(() => ({ action: 'idle', frame: -1 }));
	private steps = [0, 1].map(() => ({
		air: false,
		action: 'idle',
		next: 0,
		slammed: false,
		plant: -1
	}));
	private track?: { bank: Bank; source: AudioBufferSourceNode; volume: GainNode };
	private banks = new Map<Bank, AudioBuffer>();
	private scene: Scene = 'menu';
	private muted = false;
	private abort = new AbortController();
	private menu?: MenuAudio;
	private pending?: { name: Sound; pan: number; time: number };

	/** The browser has not yet allowed this page to send audio to the device. */
	get needsGesture() {
		return !this.muted && !!this.context && this.context.state !== 'running';
	}

	/** At least one chosen opening line or the starting call failed to decode. */
	get entranceMissing() {
		return !this.muted && this.missing;
	}

	/** Call directly from a user gesture, including after an OS audio interruption. */
	unlock() {
		if (this.abort.signal.aborted || typeof AudioContext === 'undefined') return;
		if (!this.context) {
			try {
				this.context = new AudioContext({ latencyHint: 'interactive' });
			} catch {
				// An unavailable output device should not prevent a match from starting.
				return;
			}
			const ctx = this.context;
			if (this.echoEnabled) this.echo = new ArenaEcho(ctx, this.venue);
			this.master = ctx.createGain();
			this.master.gain.value = this.muted || document.hidden ? 0 : 1;
			document.addEventListener('visibilitychange', () => this.setMuted(this.muted), {
				signal: this.abort.signal
			});
			const limiter = ctx.createDynamicsCompressor();
			limiter.threshold.value = -5;
			limiter.knee.value = 5;
			limiter.ratio.value = 12;
			limiter.attack.value = 0.002;
			limiter.release.value = 0.1;
			// Leave room after the compressor's make-up gain for coincident
			// power, hit and knockout transients and browser resampling.
			const output = ctx.createGain();
			output.gain.value = 0.62;
			this.master.connect(limiter).connect(output).connect(ctx.destination);
			this.score = ctx.createGain();
			this.bed = ctx.createGain();
			this.score.connect(this.bed);
			this.bed.connect(this.master);
			// The studio requests only the selected voice or gesture bank on demand.
			if (!this.studio) {
				this.announcer = new Announcer(ctx, this.abort.signal);
				for (const bank of [
					'effects',
					'menu',
					'battle',
					'efforts',
					'foley',
					'characters'
				] as const) {
					void this.load(bank, ctx);
				}
			}
		}
		if (this.context.state !== 'running') void this.context.resume().catch(() => {});
	}

	setPicks(picks: Picks) {
		this.picks = picks;
	}

	setEcho(enabled: boolean, venue: Venue = this.venue) {
		if (enabled === this.echoEnabled && venue === this.venue) return;
		this.echoEnabled = enabled;
		this.venue = venue;
		this.echo?.reset();
		this.echo = this.context && enabled ? new ArenaEcho(this.context, venue) : undefined;
	}

	// Fetch the two compressed takes before the first gesture. Leave the
	// output device closed until unlock(), then reuse these exact requests.
	preloadEntrances(a: FighterId, b: FighterId, picks: Picks) {
		if (this.studio || this.muted || this.abort.signal.aborted) return;
		const line = openingLine(a, b);
		const wanted = new Set([a, b].map((id) => pathFor(id, line, selectedTake(id, line, picks))));
		for (const path of this.entrances.keys()) if (!wanted.has(path)) this.entrances.delete(path);
		for (const path of wanted) {
			if (this.voices.has(path) || this.entrances.has(path)) continue;
			const request = readVoiceFile('.' + path, this.abort.signal, 'high');
			this.entrances.set(path, request);
			void request.then((data) => {
				if (!data && this.entrances.get(path) === request) this.entrances.delete(path);
			});
		}
	}

	/** Warm only the chosen fighters. Intro clips have first priority on a cold launch. */
	prepare(a: FighterId, b: FighterId) {
		if (this.abort.signal.aborted) return;
		this.stopCombat();
		this.resetFootsteps();
		this.clearLine();
		this.entrant = undefined;
		this.announcedRound = undefined;
		this.opponents = [a, b];
		this.match = undefined;
		this.phase = undefined;
		this.fighting = false;
		this.updateScore();
		this.unlock();
		this.prepared.clear();
		this.missing = false;
		const decoded = new Map<string, Recording>();
		this.decoded = decoded;
		// Some engines enumerate the local voices asynchronously on first use.
		if (typeof speechSynthesis !== 'undefined') speechSynthesis.getVoices();
		const ctx = this.context;
		if (!ctx) {
			this.missing = true;
			return;
		}
		const opening = openingLine(a, b);
		const pair: Promise<void>[] = [];
		let unavailable = false;
		const fighters = new Set([a, b]);
		for (const line of [opening, 'super', 'win'] as const) {
			for (const id of fighters) {
				const clip = this.warm(id, line, ctx, undefined, () => {
					if (line === opening) unavailable = true;
				});
				if (!clip) {
					if (line === opening) unavailable = true;
					continue;
				}
				const key = reviewKey({ id, line });
				this.prepared.set(key, clip);
				const ready = clip.then((recording) => {
					if (this.decoded !== decoded || this.abort.signal.aborted) return;
					if (recording) decoded.set(key, recording);
					else if (line === opening) unavailable = true;
				});
				if (line === opening) pair.push(ready);
			}
		}
		// A match can be replaced while its clips are still downloading.
		// Never publish a stale failure or a different pair's recordings.
		const call = this.announcer?.prepare(a, b);
		return Promise.all([Promise.all(pair), call]).then(([, fight]) => {
			if (this.decoded === decoded) this.missing = unavailable || !fight;
		});
	}

	private warm(
		id: FighterId,
		kind: Line,
		ctx: AudioContext,
		requested?: Variant,
		onFallback?: () => void
	) {
		// An explicit audition must never silently present another recording
		// under the requested label.
		if (requested !== undefined) return this.cachedVoice(id, kind, ctx, requested);
		const variant = selectedTake(id, kind, this.picks);
		const clip = this.cachedVoice(id, kind, ctx, variant);
		if (variant === 0) return clip;
		// Fall back to the original in a match, keeping failures out of the cache.
		const original = () => {
			onFallback?.();
			return this.cachedVoice(id, kind, ctx, 0);
		};
		return clip ? clip.then((recording) => recording ?? original()) : original();
	}

	private cachedVoice(id: FighterId, kind: Line, ctx: AudioContext, variant: Variant) {
		if (this.abort.signal.aborted || !hasRecording(id, kind, variant)) return;
		const path = pathFor(id, kind, variant);
		const cached = this.voices.get(path);
		if (cached) {
			this.voices.delete(path);
			this.voices.set(path, cached);
			return cached;
		}
		// Prepared match cues retain their own references, even after eviction.
		if (this.voices.size >= voiceCacheSize) {
			const oldest = this.voices.keys().next().value;
			if (oldest) this.voices.delete(oldest);
		}
		const clip = this.voiceBuffer(path, ctx, visemes[id][kind]);
		this.voices.set(path, clip);
		void clip.then((recording) => {
			if (!recording && this.voices.get(path) === clip) this.voices.delete(path);
		});
		return clip;
	}

	// A study can reach contact synchronously under reduced motion. Start
	// the download on the click, then wait for both the pose and the sprite.
	prepareGesture(id: FighterId) {
		if (!this.studio) return;
		this.stopPreview();
		this.unlock();
		if (!this.context || this.muted || document.hidden) return;
		if (!this.banks.has('characters') && !this.studioBank) {
			this.studioBank = this.load('characters', this.context).finally(() => {
				this.studioBank = undefined;
			});
		}
		this.studyHit = { id, ready: this.studioBank };
	}

	async previewGesture() {
		const hit = this.studyHit;
		if (!hit) return;
		await hit.ready;
		if (this.studyHit !== hit) return;
		this.studyHit = undefined;
		if (this.muted || document.hidden || this.needsGesture || this.abort.signal.aborted) return;
		this.gesture(hit.id, 0, 0.87);
	}

	stopPreview() {
		this.studyHit = undefined;
		if (this.studio && this.combat) this.stopCombat();
		// A naturally ended recording can still have a short echo.
		if (this.scene === 'menu') this.echo?.stopVoice();
		if (!this.sample) return;
		this.fadeVoice(this.sample);
		this.sample = undefined;
		this.underSpeech(false);
	}

	/** The voice gallery auditions the same files as the game without triggering match events. */
	async preview(id: FighterId, kind: Line, variant?: Variant) {
		this.stopPreview();
		this.unlock();
		const ctx = this.context;
		if (!ctx || this.muted || document.hidden || this.scene !== 'menu') return false;
		this.pending = undefined;
		this.menu?.stop();
		const sample: VoiceSource = {};
		this.sample = sample;
		const recording = await this.warm(id, kind, ctx, variant);
		if (this.sample !== sample || !this.master) return false;
		if (!recording) {
			this.sample = undefined;
			return false;
		}
		const source = ctx.createBufferSource(),
			volume = ctx.createGain();
		sample.source = source;
		sample.volume = volume;
		source.buffer = recording.buffer;
		volume.gain.value = 0.96;
		source.connect(volume).connect(this.master);
		this.echo?.dialogue(volume, this.master, kind);
		this.underSpeech(true, kind);
		return new Promise<boolean>((resolve) => {
			source.onended = () => {
				const played = this.sample === sample;
				if (played) {
					this.sample = undefined;
					this.underSpeech(false, kind);
				}
				resolve(played);
			};
			// Let the portrait camera settle before the opening syllable.
			const start = ctx.currentTime + (this.studio ? 0.29 : 0);
			sample.mouth = { start, rate: 1, track: recording.track };
			source.start(start);
		});
	}

	get previewMouth() {
		const mouth = this.sample?.mouth;
		if (this.context && mouth)
			return sampleVoice(mouth.track, this.context.currentTime - mouth.start);
	}

	get articulation() {
		const mouth = this.line?.mouth;
		if (!mouth || !this.context || !this.line || this.line.stopped) return;
		const seconds = (this.context.currentTime - mouth.start) * mouth.rate;
		return { id: this.line.id, ...sampleVoice(mouth.track, seconds) };
	}

	resetPractice() {
		this.stopCombat();
		this.clearLine();
		this.match = undefined;
		this.resetFootsteps();
	}
	private resetFootsteps() {
		this.resetEfforts();
		this.lastHeavy.fill(-Infinity);
		for (const beat of this.beats) beat.frame = -1;
		for (const step of this.steps) {
			step.next = 0;
			step.plant = -1;
			step.air = false;
			step.slammed = false;
			step.action = 'idle';
		}
	}
	private async voiceBuffer(path: string, ctx: AudioContext, script: string) {
		const request = this.entrances.get(path);
		// Decoding transfers the ArrayBuffer, so only one consumer owns it.
		this.entrances.delete(path);
		const buffer = await decodeVoiceFile(
			ctx,
			this.studio ? fighterAsset(path.slice(1)) : '.' + path,
			this.abort.signal,
			/\/(intro|rival)/.test(path) ? 'high' : 'auto',
			request
		);
		if (buffer && !this.abort.signal.aborted) return { buffer, track: voiceTrack(buffer, script) };
	}

	private underSpeech(active: boolean, kind?: Line) {
		// Give the final word of a super room over the impact and let its
		// first reflection land before the effects return to full level.
		const power = kind === 'super';
		if (this.bed && this.context)
			this.bed.gain.setTargetAtTime(
				active ? (power ? 0.32 : 0.46) : 1,
				this.context.currentTime,
				active ? 0.012 : power ? 0.22 : 0.11
			);
	}

	private fadeVoice(voice: VoiceSource) {
		if (!voice.source || !this.context) return;
		const now = this.context.currentTime;
		voice.volume?.gain.setTargetAtTime(0, now, 0.005);
		voice.source.stop(now + 0.026);
		voice.source = undefined;
	}

	private stopVoice() {
		const current = this.line;
		if (!current) return;
		// A muted caption may remain visible while its recording finishes
		// downloading. Unmuting must not launch that stale line.
		current.stopped = true;
		clearTimeout(current.fallback);
		this.echo?.stopVoice();
		current.waiting?.abort();
		this.fadeVoice(current);
		if (current.utterance) {
			current.utterance = undefined;
			speechSynthesis.cancel();
		}
		this.underSpeech(false, current.kind);
	}

	private clearLine() {
		if (!this.line) return;
		const { id, timeout } = this.line;
		this.stopVoice();
		clearTimeout(timeout);
		this.line = undefined;
		this.onLine?.(id, null);
	}

	// Captions track the shot even with no output device, mute enabled, or a
	// missing recording. A late load can never start in the next fighter's shot.
	private say(id: FighterId, kind: Line) {
		this.clearLine();
		this.announcer?.stop();
		const captionMs = kind === 'win' ? 2950 : kind === 'super' ? 1910 : 2500;
		const current: ActiveLine = {
			id,
			kind,
			timeout: setTimeout(() => this.clearLine(), captionMs)
		};
		this.line = current;
		this.onLine?.(id, kind);
		if (this.muted || typeof document === 'undefined' || document.hidden) return;
		const key = reviewKey({ id, line: kind });
		const clip = this.prepared.get(key);
		if (!clip) {
			this.speakLocal(current);
			return;
		}
		const play = (recording?: Recording, wait = 0) => {
			clearTimeout(current.fallback);
			const ctx = this.context;
			if (
				this.line !== current ||
				current.stopped ||
				this.muted ||
				!ctx ||
				!this.master ||
				document.hidden
			)
				return;
			if (current.utterance || current.waiting) return;
			if (!recording) {
				this.speakLocal(current);
				return;
			}
			const { buffer, track } = recording;
			const source = ctx.createBufferSource(),
				volume = ctx.createGain();
			current.source = source;
			current.volume = volume;
			source.buffer = buffer;
			const lead = kind === 'win' ? 0.23 : 0;
			if (kind === 'intro' || kind === 'rival') {
				// Only shorten an entrance that would overrun the camera cut.
				const available = openingSeconds - 0.05 - wait;
				source.playbackRate.value = Math.max(1, Math.min(1.09, buffer.duration / available));
			} else {
				// A longer shout or a late decode needs room for its last syllable.
				// Another event, a skip or a pause still interrupts immediately.
				const throughEnd = Math.ceil((wait + lead + buffer.duration + 0.12) * 1000);
				if (throughEnd > captionMs) {
					clearTimeout(current.timeout);
					current.timeout = setTimeout(() => this.clearLine(), throughEnd);
				}
			}
			volume.gain.value = 0.96;
			source.connect(volume).connect(this.master);
			this.echo?.dialogue(volume, this.master, kind);
			this.underSpeech(true, kind);
			source.onended = () => {
				if (this.line === current && current.source === source) {
					current.source = undefined;
					this.underSpeech(false, kind);
				}
			};
			const start = ctx.currentTime + lead;
			current.mouth = { start, rate: source.playbackRate.value, track };
			source.start(start);
		};
		// This call runs before the first WebGL draw. A Promise callback can
		// be delayed by shader compilation for longer than a whole syllable.
		const ready = this.decoded.get(key);
		if (ready) play(ready);
		else {
			const requested = performance.now();
			current.fallback = setTimeout(() => {
				if (this.line === current && !current.stopped && !this.muted && !document.hidden)
					this.speakLocal(current);
			}, 400);
			void clip.then((recording) => {
				const wait = (performance.now() - requested) / 1000;
				if (wait <= 0.4) play(recording, wait);
			});
		}
	}

	// No remote synthesis, implicit default voice or transliteration. The
	// browser's queue is shared, so cancel only a line we started ourselves.
	private speakLocal(current: ActiveLine) {
		if (typeof speechSynthesis === 'undefined' || typeof SpeechSynthesisUtterance === 'undefined')
			return;
		const synth = speechSynthesis;
		if (synth.speaking || synth.pending) return;
		// If the device offers multiple voices, give the two fighters distinct
		// voices and keep each voice attached to its role through side switches.
		const voices = synth
			.getVoices()
			.filter((v) => v.localService && /^fa(?:[-_]IR)?$/i.test(v.lang));
		const voice = voices.length > 1 && this.opponents?.[1] === current.id ? voices[1] : voices[0];
		if (!voice) {
			if (!current.waiting && synth.addEventListener) {
				const requested = performance.now();
				current.waiting = new AbortController();
				synth.addEventListener(
					'voiceschanged',
					() => {
						if (
							this.line === current &&
							!this.muted &&
							!document.hidden &&
							performance.now() - requested < 480
						)
							this.speakLocal(current);
					},
					{ signal: current.waiting.signal }
				);
			}
			return;
		}
		// Browsers may publish multiple partial lists before the installed
		// Persian voice arrives. Stop listening as soon as we can use it.
		current.waiting?.abort();
		const { id, kind } = current;
		const phrase = new SpeechSynthesisUtterance(dialogue[id][kind]);
		phrase.lang = voice.lang;
		phrase.voice = voice;
		phrase.pitch = Math.max(0.83, profile[id].pitch);
		phrase.rate =
			(kind === 'super' ? 1.12 : kind === 'rival' ? 1.05 : 1) *
			(id === 'div-e-sepid' ? 0.91 : id === 'gordafarid' ? 1.045 : 1);
		current.utterance = phrase;
		phrase.onend = phrase.onerror = () => {
			if (this.line === current && current.utterance === phrase) {
				current.utterance = undefined;
				this.underSpeech(false, kind);
			}
		};
		this.underSpeech(true, kind);
		try {
			synth.speak(phrase);
		} catch {
			current.utterance = undefined;
			this.underSpeech(false);
		}
	}

	private async load(bank: Bank, ctx: AudioContext) {
		try {
			const path = 'audio/' + bank + '.mp3?v=' + (bank === 'effects' ? '3' : '2');
			const response = await fetch(this.studio ? fighterAsset(path) : './' + path, {
				signal: this.abort.signal
			});
			if (!response.ok) throw new Error(response.statusText);
			const buffer = await ctx.decodeAudioData(await response.arrayBuffer());
			if (this.abort.signal.aborted) return;
			this.banks.set(bank, buffer);
			if (bank === 'menu' || bank === 'battle') this.updateScore();
			// Only replay a recent first interaction. Never play late combat sounds.
			const cue = this.pending;
			if (cue && bank === 'effects') {
				this.pending = undefined;
				const elapsed = (performance.now() - cue.time) / 1000;
				if (cue.name === 'confirm' && elapsed < 1.05) {
					// Join a cold start at the current frame of the arena reveal.
					this.menuCue(buffer, cue.name, cue.pan, elapsed);
				} else if (elapsed < 0.45) this.play(cue.name, cue.pan);
			}
		} catch (error) {
			if (!this.abort.signal.aborted) console.warn('Unable to load audio bank', bank, error);
		}
	}

	setMuted(value: boolean) {
		this.muted = value;
		if (value || (typeof document !== 'undefined' && document.hidden)) {
			this.pending = undefined;
			this.menu?.stop();
			this.stopCombat();
			this.stopPreview();
			this.stopVoice();
		}
		if (this.master && this.context) {
			this.master.gain.setTargetAtTime(
				value || document.hidden ? 0 : 1,
				this.context.currentTime,
				0.01
			);
		}
	}

	setScene(scene: Scene) {
		// A rematch may skip the reveal without leaving the fight scene.
		this.menu?.stop();
		this.pending = undefined;
		if (this.scene === scene) return;
		this.stopCombat();
		this.stopPreview();
		this.scene = scene;
		if (scene !== 'fight') {
			this.clearLine();
			// The camera restarts the interrupted portrait on resume.
			this.entrant = undefined;
		}
		if (scene === 'menu') {
			this.fighting = false;
			this.match = undefined;
			this.announcedRound = undefined;
		}
		this.updateScore();
	}

	// Reserve round entry for bronze resonance. Start the score on the
	// opening tick and keep its playback position across pauses.
	private updateScore() {
		const ctx = this.context;
		if (!ctx || !this.score) return;
		const now = ctx.currentTime;
		const bank = this.scene === 'menu' ? 'menu' : this.fighting ? 'battle' : undefined;
		if (this.track && this.track.bank !== bank) {
			this.track.volume.gain.setTargetAtTime(0, now, 0.06);
			this.track.source.stop(now + 0.36);
			this.track = undefined;
		}
		if (!bank) return;
		const buffer = this.banks.get(bank);
		if (buffer && !this.track) {
			const source = ctx.createBufferSource();
			source.buffer = buffer;
			source.loop = true;
			const volume = ctx.createGain();
			volume.gain.value = 0;
			source.connect(volume).connect(this.score);
			source.start();
			this.track = { bank, source, volume };
		}
		const level = this.scene === 'pause' ? 0.08 : this.scene === 'menu' ? 0.69 : 0.76;
		this.track?.volume.gain.setTargetAtTime(level, now, this.scene === 'fight' ? 0.025 : 0.09);
	}

	// An ordinary hit cannot undo the longer volume dip under a finisher.
	private duck(seconds: number, level: number) {
		if (!this.context || !this.score) return;
		const time = this.context.currentTime;
		if (time < this.duckUntil && level > this.duckLevel) return;
		this.duckUntil = time + seconds;
		this.duckLevel = level;
		const gain = this.score.gain;
		gain.cancelScheduledValues(time);
		gain.setTargetAtTime(level, time, 0.012);
		gain.setTargetAtTime(1, this.duckUntil, 0.16);
	}

	private gesture(id: FighterId, pan: number, volume: number, rate = 1) {
		if (id === 'barbad' && !this.banks.has('characters')) {
			this.clip('barbat', pan, Math.min(volume * 0.64, 0.59), rate);
			return;
		}
		this.clip(
			gestures[id],
			pan,
			volume,
			rate,
			0,
			undefined,
			id === 'barbad' ? 0.6 : 0.32,
			'characters'
		);
	}

	// Follow the same contact clock as the rig. Hit stop repeats animation
	// frames, and an interrupted move never reaches its remaining notes.
	private gestureFrames(match: Match & { phaseFrame?: number }) {
		for (let i = 0; i < match.fighters.length; i++) {
			const { action, id, move, progress, x } = match.fighters[i];
			const victory = action === 'victory' && match.phase === 'ko';
			let frame = -1;
			if (victory) frame = match.phaseFrame ?? match.frame;
			else if (
				match.phase === 'fight' &&
				action === 'weapon' &&
				move &&
				match.fighters[i].weaponCharge === undefined
			) {
				// A linked weapon has no charge state or explicit release event.
				// Wait until the fighter reaches the swing, so interruption still
				// silences it and hitstop cannot repeat it.
				frame =
					Math.round(progress * (move.startup + move.active + move.recovery)) -
					Math.floor(move.startup / 2);
			} else if (match.phase === 'fight' && isSignature(action)) {
				const { startup, active, recovery } = move ?? moves[id][action];
				frame = Math.round(progress * (startup + active + recovery)) - startup;
			}
			const previous = this.beats[i];
			if (previous.action === action && previous.frame === frame) continue;
			previous.action = action;
			previous.frame = frame;
			// Consume muted frames too. Unmuting in hit stop cannot replay a beat.
			if (frame < 0 || !this.context || this.muted || document.hidden || this.scene !== 'fight')
				continue;
			if (action === 'weapon') {
				if (!frame) this.weaponSwing(id, x * 0.21, 0, move?.startup);
			} else if (id === 'barbad') {
				const note = barbatScore[action]?.find(([tick]) => tick === frame);
				// The oud is a quiet, sustained tone. Make room for its attack
				// underneath the spoken line, which ducks the whole effects bus.
				if (note)
					this.gesture(id, x * 0.21, victory ? 1.48 : action === 'super' ? 1.74 : 1.28, note[1]);
			} else if (frame === (victory ? 24 : 0)) {
				this.gesture(id, x * 0.21, victory ? 0.28 : action === 'super' ? 0.69 : 0.57);
			}
		}
	}

	/** Advance captions on simulation ticks, including while muted. */
	motion(match: Match & { phaseFrame?: number }) {
		if (this.abort.signal.aborted || this.scene === 'pause' || this.needsGesture) return;
		const phase = match.phase;
		const shot =
			phase === 'ready' && match.round === 1
				? (match.phaseFrame ?? match.frame) / FIRST_INTRO_FRAMES
				: 1;
		const entrant = shot < 0.41 ? 0 : shot < 0.82 ? 1 : undefined;
		if (entrant !== this.entrant) {
			this.entrant = entrant;
			if (entrant !== undefined) {
				const id = match.fighters[entrant].id;
				this.say(id, openingLine(id, match.fighters[1 - entrant].id));
				if (!this.muted) {
					const style = profile[id],
						pan = entrant ? 0.32 : -0.32;
					if (entrant === 1) this.clip('gong', 0, 0.19, 0.94, 0, 2.1);
					this.clip(style.contact, pan, 0.21, style.pitch, 0.11, 1.48);
				}
			} else {
				if (phase === 'fight') this.stopCombat();
				if (this.line?.kind === 'intro' || this.line?.kind === 'rival') this.clearLine();
				if (phase === 'ready' && !this.muted) this.clip('drum', 0, 0.39, 0.93);
			}
		}
		const knockout = phase === 'ko' && this.phase !== 'ko';
		if (knockout) {
			const winner = match.winner === null ? undefined : match.fighters[match.winner];
			if (winner && winner.wins >= 2) this.say(winner.id, 'win');
		}
		this.eventCursor = 0;
		this.match = match;
		this.phase = phase;
		this.gestureFrames(match);
		if (!this.context || this.muted || document.hidden) return;
		if (knockout) {
			for (let i = 0; i < 2; i++) {
				if (match.fighters[i].action === 'ko') this.effort(i, 'fall', 0.93, 0.061);
			}
		}
		if (phase !== 'fight' && phase !== 'ko') return;
		for (let i = 0; i < 2; i++) {
			const actor = match.fighters[i],
				state = this.steps[i];
			const now = actor.time,
				pan = actor.x * 0.21;
			// One continuous swell per raised weapon. Follow the simulation
			// so a feint or interruption cannot leave a scheduled swing behind.
			const time = this.context.currentTime;
			const pendingWind = this.winds[i];
			if (actor.weaponHolding) {
				// The pressure sample crests 1.27 seconds in. Fit its last
				// rise to this weapon's remaining wind-up, then let the ring
				// take over. Neither pressure nor bass survives a feint.
				const charge = actor.weaponCharge ?? 0;
				const tone = weaponAudio[actor.id].pitch;
				const rate = 1.54 - tone * 0.51;
				const trim = 1.27 - (rate * (1 - charge) * windTicks(actor.id)) / FPS;
				const { low } = (this.winds[i] ??= {
					low: this.clip('rumble', pan, 0.02, 0.8, 0, undefined, 0),
					rise: this.detail('pressure', pan, 0.64, rate, { when: time, trim })
				});
				if (low) {
					low.gain.gain.setTargetAtTime(0.04 + charge * charge * 0.12, time, 0.024);
					low.source.playbackRate.value = (0.68 + 0.64 * charge) * (0.52 + tone * 0.48);
				}
			} else if (pendingWind) {
				for (const wind of [pendingWind.low, pendingWind.rise]) {
					if (!wind) continue;
					wind.gain.gain.setTargetAtTime(0, time, 0.008);
					wind.source.stop(time + 0.04);
				}
				this.winds[i] = undefined;
			}
			const changed = state.action !== actor.action,
				down = actor.action === 'downed';
			if (changed || !(actor.running || actor.action === 'sidestep')) state.plant = -1;
			// A double-up step cancels the jump gather before take-off.
			// The catch at the end of that step is a foot plant, not a landing.
			const landed = state.air && !actor.airborne && actor.action !== 'sidestep';
			const slam =
				(landed && (actor.knocked || actor.action === 'ko' || actor.action === 'thrown' || down)) ||
				(down && changed && !state.slammed);
			if (
				actor.airborne ||
				(!actor.knocked && !down && actor.action !== 'ko' && actor.action !== 'thrown')
			)
				state.slammed = false;
			if (slam) state.slammed = true;
			if (landed || slam) {
				const heavy = slam && actor.weaponFall;
				const tone = profile[actor.id].pitch;
				this.clip(
					slam ? 'drop' : 'grit',
					pan,
					slam ? (heavy ? 0.91 : 0.69) : 0.31,
					tone * variation() * (heavy ? 0.82 : 1),
					slam ? contact('drop', time, heavy ? 0.64 : 0.43) : 0
				);
				if (slam) {
					// The torso arrives first. The fabric and the stone under
					// the shoulders keep moving for a fraction of a second.
					if (heavy) {
						this.body(time, pan, tone, 1.05);
						this.duck(0.23, 0.31);
					}
					this.clip('grit', pan, 0.23, 0.82, 0.036);
					this.detail('gravel', pan, heavy ? 0.78 : 0.44, tone, 0.002);
					if (phase === 'fight') this.effort(i, 'fall', 0.83, 0.048);
				} else {
					this.clip('boot', pan, 0.17, 0.79, 0.042);
					this.effort(i, 'attack', 0.22, 0.012);
				}
				state.next = now + 0.2;
			} else if (actor.action === 'sidestep') {
				// Push off the outside edge, catch the body at maximum
				// depth, then bring the trailing foot back under the hips.
				const age = actor.progress * STEP_TICKS + 1;
				const plant = age < 9 ? 0 : age < 17 ? 1 : 2;
				if (plant !== state.plant) {
					const level = actor.depthStep === 1 ? 1.05 : 0.85;
					const tone = profile[actor.id].pitch * variation();
					if (!plant) {
						this.clip('scuff', pan, 0.17 * level, tone, { when: time, trim: 0.01, cutoff: 3000 });
						this.detail('cloth', pan, 0.21 * level, tone, { when: time, trim: 0.04 });
					} else this.foot(time, pan, tone, plant === 1, level * (plant === 1 ? 0.85 : 0.55));
					state.plant = plant;
					state.next = now + 0.15;
				}
			} else if (actor.running) {
				// Trigger from distance travelled by the rig, not wall time.
				// A pause, hitstop or a short chase can't leave footsteps playing.
				const plant = (actor.runPhase ?? 0) < 0.5 ? 0 : 1;
				if (plant !== state.plant) {
					const tone = profile[actor.id].pitch * variation();
					if (state.plant < 0) this.detail('cloth', pan, 0.27, tone);
					this.foot(time, pan, tone, plant === 0, 1);
					state.plant = plant;
					state.next = now + 0.15;
				}
			} else if (changed && actor.action === 'dash') {
				this.detail('cloth', pan, 0.185, profile[actor.id].pitch * variation());
				this.clip('pull', pan, 0.23, profile[actor.id].pitch);
				this.clip('scuff', pan, 0.2, 0.8);
				state.next = now + 0.16;
			} else if (changed && (actor.action === 'rise' || actor.action === 'thrown')) {
				this.clip('swipe', pan, 0.2, profile[actor.id].pitch);
				if (actor.action === 'thrown') this.detail('grip', pan, 0.52, profile[actor.id].pitch);
			} else if (changed && actor.action === 'block' && now >= state.next) {
				this.clip('sleeve', pan, 0.12, profile[actor.id].pitch);
				state.next = now + 0.24;
			} else if (actor.action === 'walk' && now >= state.next) {
				this.clip(
					choose('boot', 'scuff', 'grit'),
					pan,
					0.113,
					variation() * profile[actor.id].pitch
				);
				state.next = now + Math.PI / 11;
			}
			if (phase === 'fight' && !slam && (match.events.length || changed)) {
				// Events identify the attacker even after a simultaneous trade or
				// side switch. A second strike can arrive during the same hit pose.
				const impact = match.events.find(
					(e) => e.side !== i && (e.type === 'hit' || e.type === 'heavy')
				);
				if (impact || (actor.action === 'hit' && changed)) {
					const thrown = impact?.action === 'throw' || actor.action === 'thrown';
					this.effort(
						i,
						thrown ? 'fall' : 'hurt',
						thrown ? 0.86 : impact?.type === 'heavy' || actor.health <= 25 ? 0.84 : 0.57,
						0.021
					);
				} else if (!this.line) {
					const swing = match.events.find(
						(e) =>
							e.side === i &&
							(e.type === 'weaponSwing' ||
								(e.type === 'punch' && actor.weaponCharge === undefined) ||
								e.type === 'kick' ||
								e.type === 'special' ||
								e.type === 'forward')
					);
					if (swing) {
						const strong = swing.action !== 'punch' && swing.action !== 'kick';
						this.effort(
							i,
							'attack',
							strong ? 0.51 : 0.36,
							swing.type === 'weaponSwing' ? 0 : swing.action === 'weapon' ? 0.081 : 0.018
						);
					}
				}
			}
			state.air = actor.airborne;
			state.action = actor.action;
		}
	}

	private resetEfforts() {
		for (const voice of this.lungs) {
			voice.attack = voice.hurt = voice.fall = 0;
			voice.takes.attack = voice.takes.hurt = voice.takes.fall = 0;
			voice.active = undefined;
		}
	}

	private effort(side: number, kind: Effort, volume: number, delay: number) {
		const actor = this.match?.fighters[side];
		if (!actor || !this.context || (kind === 'attack' && this.line)) return;
		const voice = this.lungs[side],
			now = this.context.currentTime;
		if (now < voice[kind]) return;
		const { vocal, pitch } = profile[actor.id];
		const choices = efforts[vocal][kind];
		const take = choices[voice.takes[kind]++ % choices.length];
		const pan = actor.x * 0.21;
		const rate = (vocal === 'beast' ? pitch + 0.11 : pitch) * (0.957 + Math.random() * 0.086);
		// Stay responsive on a cold start or if the effort bank is missing.
		const fallback =
			vocal === 'queen'
				? 'exhale'
				: vocal === 'beast'
					? 'growl'
					: kind === 'attack'
						? 'effort'
						: 'strain';
		const clip = this.clip(
			this.banks.has('efforts') ? take : fallback,
			pan,
			volume,
			rate,
			delay,
			undefined,
			kind === 'fall' ? 0.94 : 0.52
		);
		if (!clip) return;
		if (voice.active && this.clips.has(voice.active.source)) {
			voice.active.gain.gain.setTargetAtTime(0, now, 0.004);
			voice.active.source.stop(now + 0.019);
		}
		voice.active = clip;
		voice.attack = now + (kind === 'attack' ? 0.51 : 0.44);
		if (kind !== 'attack') voice.hurt = now + (kind === 'fall' ? 0.49 : 0.205);
		if (kind === 'fall') voice.fall = now + 0.7;
	}

	announceSelection(id: FighterId) {
		if (this.scene !== 'menu' || this.muted || this.abort.signal.aborted || document.hidden) return;
		this.unlock();
		if (this.bed)
			this.announcer?.select(id, this.bed, this.echo, (seconds) => this.duck(seconds, 0.37));
	}

	cancelSelection() {
		if (this.scene === 'menu') this.announcer?.stop();
	}

	private menuCue(bank: AudioBuffer, name: MenuSound, pan: number, elapsed = 0) {
		if (!this.context || !this.bed || this.muted) return;
		this.menu ??= new MenuAudio(this.context, bank, this.bed, cues);
		this.menu.play(name, pan, this.venue, elapsed);
		if (name === 'confirm') this.duck(1.46 - elapsed, 0.12);
	}

	play(name: Sound, pan = 0, fighter?: FighterId, move?: Action) {
		if (this.abort.signal.aborted) return;
		if (name === 'fight' && this.scene === 'fight') {
			if (this.needsGesture) return;
			const round = this.match?.round ?? 1;
			if (this.announcedRound === round) return;
			this.announcedRound = round;
		}
		if (name === 'super' && fighter) this.say(fighter, 'super');
		if (name === 'fight' && (this.line?.kind === 'intro' || this.line?.kind === 'rival'))
			this.clearLine();
		if (name === 'ready' || name === 'fight' || name === 'win') {
			this.fighting = name === 'fight';
			if (name === 'ready') {
				this.resetFootsteps();
			}
			this.updateScore();
		}
		if (!this.context || this.muted || document.hidden) return;
		if (this.scene === 'fight' && this.bed) {
			if (name === 'fight') {
				this.announcer?.play('fight', this.bed, this.echo);
				this.duck(1.15, 0.33);
			}
			if (name === 'win' && fighter) {
				// The winning fighter speaks during the knockout close-up.
				// Wait for the last syllable before naming the winner.
				const line = this.line;
				const end =
					line?.kind === 'win' && line.mouth && line.source?.buffer
						? line.mouth.start + line.source.buffer.duration / line.mouth.rate
						: 0;
				const delay = Math.max(0.23, end - this.context.currentTime + 0.16);
				this.announcer?.play(fighter, this.bed, this.echo, delay);
				this.duck(delay + 2.55, 0.29);
			}
		}

		const bank = this.banks.get('effects');
		if (!bank) {
			if (
				name === 'hit' ||
				name === 'heavy' ||
				name === 'block' ||
				(name === 'parry' && move !== 'dash' && move !== 'jump')
			) {
				this.clip(
					'fallback',
					pan,
					name === 'heavy' ? 0.9 : 0.63,
					name === 'heavy' ? 0.81 : name === 'hit' ? 1.12 : 1.61
				);
				return;
			}
			if (
				name === 'confirm' ||
				name === 'select' ||
				name === 'mode' ||
				name === 'level' ||
				name === 'venue' ||
				name === 'ready' ||
				Object.hasOwn(profile, name)
			) {
				this.pending = { name, pan, time: performance.now() };
			}
			return;
		}

		const id = fighter ?? 'rostam';
		const style = profile[id];
		const speed = variation();
		const game = this.match;
		// Consume events in simulation order. Fighter IDs are ambiguous in
		// mirror matches, especially when two simultaneous blows trade.
		const index =
			game?.events.findIndex(
				(e, i) => i >= this.eventCursor && e.type === name && game.fighters[e.side].id === id
			) ?? -1;
		const event = game?.events[index];
		if (event) this.eventCursor = index + 1;
		const side = event?.side ?? (game?.fighters[1].id === id ? 1 : 0);
		const actor = game?.fighters[side];
		const action =
			(name === 'hit' || name === 'heavy' ? event?.strike : undefined) ??
			move ??
			event?.action ??
			actor?.action;
		const weight = speed * (0.49 + 0.51 * style.pitch);
		const at = this.context.currentTime;
		if (event?.punish) this.strike('slam', pan, 0.44, 0.76 * weight, at, 0.21);
		switch (name) {
			case 'ready':
				this.clip('gong', 0, 0.28, 1.15);
				break;
			case 'fight':
				this.clip('drum', 0, 0.57, 0.89);
				this.clip('parry', 0, 0.24, 0.76);
				break;
			case 'ko':
				this.clip('gate', 0, 0.73, 0.77);
				this.clip('shock', 0, 0.41, 0.76, 0.04, 1.85);
				this.duck(1.65, 0.08);
				break;
			case 'win':
				this.clip('gong', 0, 0.35, 0.92);
				this.clip('clash', 0, 0.29, 0.74);
				break;
			case 'jump':
				this.clip('grit', pan, 0.29, weight);
				this.clip('rush', pan, 0.17, 1.12 * weight);
				break;
			case 'weaponReady': {
				const tone = weaponAudio[id].pitch;
				this.clip('ring', pan, 0.41, 0.39 + tone * 0.49, 0, undefined, 0.28);
				this.clip('clash', pan, 0.11, 1.08 * tone, 0, 0.15);
				break;
			}
			case 'weaponSwing':
				this.weaponSwing(id, pan, actor?.weaponCharge ?? 0, actor?.move?.startup);
				break;
			case 'punch':
			case 'kick': {
				// Match the wind-up to each move's startup. A whiff has air and
				// cloth, while all contact transients wait for an actual hit.
				if (action === 'weapon') {
					const lead = (actor?.move?.startup ?? weapons[id].startup) / FPS;
					const tone = weaponAudio[id].pitch;
					if (['zahak', 'gordafarid', 'sudabeh', 'anahita'].includes(id))
						this.detail('draw', pan, 0.34, weight * 1.23);
					else if (id === 'rudabeh') this.detail('braid', pan, 0.49, weight);
					else this.detail('grip', pan, 0.36, 0.93 + 0.35 * tone);
					this.clip('pull', pan, 0.29, weight * (0.55 + tone * 0.59), 0, lead);
					if (!actor?.move && actor?.weaponCharge === undefined)
						this.clip(weaponAudio[id].swing, pan, 0.48, weight, lead * 0.38, 0.49);
					break;
				}
				const sweep = actor?.crouching && name === 'kick';
				const arc = action === 'uppercut' || action === 'roundhouse';
				const cue =
					action === 'throw'
						? 'pull'
						: arc
							? 'arc'
							: name === 'kick'
								? 'rush'
								: action === 'cross'
									? 'cross'
									: 'jab';
				this.clip(cue, pan, arc ? 0.27 : 0.19, weight * (sweep ? 1.17 : 1), {
					when: at,
					trim: 0,
					cutoff: 2900
				});
				if (sweep) this.clip('scuff', pan, 0.19, 0.86 * speed, 0.076);
				if (actor?.airborne) this.clip('whip', pan, 0.17, 1.28 * speed);
				break;
			}
			case 'hit': {
				const cue =
					action === 'kick'
						? 'heel'
						: action === 'cross'
							? 'blunt'
							: choose('impact', 'solid', 'impact');
				const chain = Math.min(4, actor?.combo ?? 0);
				this.strike(
					cue,
					pan,
					id === 'barbad' && action === 'super' ? 0.37 : 0.68 + 0.035 * chain,
					weight * (1.07 - 0.041 * chain),
					at,
					0.23
				);
				if (action === 'punch' || action === 'kick' || action === 'cross')
					this.body(
						at,
						pan,
						weight,
						(actor?.runningStrike ? 0.79 : action === 'punch' ? 0.32 : 0.51) + 0.035 * chain
					);
				this.duck(0.089, 0.52);
				break;
			}
			case 'heavy': {
				const target = game?.fighters[1 - side];
				if (event && !event.strike && target?.weaponFall) {
					// A wall collision can occur mid-swing. The attacker is
					// still armed, but only the body hits the stone this time.
					this.strike('blunt', pan, 0.58, 0.78 * weight, at, 0.46);
					this.body(at, pan, profile[target.id].pitch, 0.79);
					this.detail('gravel', pan, 0.47, 1.14, { when: at, trim: 0.02 });
					break;
				}
				const frame = game?.frame ?? at * FPS;
				const repeat = frame - this.lastHeavy[side] < FPS * 0.25;
				this.lastHeavy[side] = frame;
				const weapon = action === 'weapon' ? weaponAudio[id] : undefined;
				// KO and simultaneous hits can replace the attacker's pose
				// before event dispatch. The falling body still carries the force.
				const strength = weapon ? (actor?.weaponCharge ?? (target?.weaponFall ? 1 : 0)) : 0;
				const cue =
					weapon?.body ??
					(action === 'uppercut'
						? 'hook'
						: action === 'roundhouse'
							? 'heel'
							: action === 'throw'
								? 'blunt'
								: repeat
									? 'solid'
									: choose('slam', 'hook', 'slam'));
				const pluck = id === 'barbad' && action === 'super';
				const weightScale = weapon ? (0.99 - 0.17 * strength) * (0.7 + weapon.pitch * 0.3) : 0.92;
				this.strike(
					cue,
					pan,
					pluck ? (repeat ? 0.25 : 0.48) : repeat ? 0.62 : 0.83 + 0.11 * strength,
					weight * (repeat ? 1.14 : weightScale),
					at,
					repeat ? 0.18 : 0.31 + 0.12 * strength
				);
				if (
					weapon ||
					actor?.runningStrike ||
					action === 'uppercut' ||
					action === 'roundhouse' ||
					action === 'throw'
				)
					this.body(
						at,
						pan,
						weight,
						(repeat ? 0.4 : actor?.runningStrike ? 0.96 : 0.72) + 0.51 * strength
					);
				if (weapon) {
					this.strike(
						weapon.material,
						pan,
						(repeat ? 0.21 : 0.37) + strength * 0.075,
						weapon.pitch * speed,
						at,
						0.29 + strength * 0.11
					);
				}
				if (action && isSignature(action))
					this.strike(
						style.contact,
						pan,
						pluck ? 0.09 : repeat ? 0.18 : action === 'super' ? 0.58 : 0.41,
						weight,
						at,
						repeat ? 0.22 : 0.62
					);
				if (!repeat && action === 'super')
					this.strike('gate', 0, pluck ? 0.24 : 0.65, 0.95, at, 0.94);
				if (!repeat && weapon && strength === 1) {
					this.strike('drum', pan, 0.43, 0.77, at, 0.6);
					if (actor?.weaponPerfect && weapon.material !== style.contact)
						this.strike(style.contact, pan, 0.22, weight * 0.95, at, 0.4);
					this.duck(0.4, 0.19);
				} else this.duck(repeat ? 0.1 : 0.22, 0.38);
				break;
			}
			case 'block': {
				const attacker = game?.fighters[1 - side];
				const armed = attacker && (event?.strike ?? attacker.action) === 'weapon';
				const force = armed ? (attacker.weaponCharge ?? 0) : 0;
				this.strike(Math.random() < 0.5 ? 'brace' : 'guard', pan, 0.62, weight, at, 0.19);
				if (armed) {
					this.detail('bracer', pan, 0.5, weight, { when: at, trim: 0, decay: 0.25 });
					const { material, pitch } = weaponAudio[attacker.id];
					this.strike(material, pan, 0.29, pitch * (1.08 - 0.14 * force), at, 0.24);
				} else if (id === 'kaveh' || id === 'gordafarid')
					this.strike('steel', pan, 0.15, weight, at, 0.24);
				this.body(at, pan, weight, armed ? 0.39 + 0.48 * force : 0.22);
				break;
			}
			case 'parry':
				if (action === 'dash' || action === 'jump') {
					this.clip('swipe', pan, 0.63, 0.8);
					this.clip('shimmer', -pan, 0.36, 1.18, 0.028, 0.49);
					this.duck(0.24, 0.22);
					break;
				}
				this.strike('parry', pan, 0.89, weight, at, 0.43);
				this.detail('bracer', pan, 0.48, 0.88 * weight, { when: at, trim: 0, decay: 0.21 });
				this.strike(style.contact, pan, 0.31, weight, at, 0.38);
				this.duck(0.27, 0.31);
				break;
			case 'perfect':
				this.clip('clash', pan, 0.32, 1.13, 0.034);
				break;
			case 'special':
			case 'forward':
			case 'super': {
				const power = name === 'super';
				const signature = name === 'special' && action === 'down' ? 'down' : name;
				if (power) {
					this.duck(1.14, 0.18);
					this.detail('pressure', pan, 0.235, 1.05);
					this.clip('drum', 0, 0.68, 0.74);
					// The intake crests just before the strike, after the camera freeze.
					this.clip('shock', 0, 0.57, 0.99, 0.36, 2.18);
					this.clip(style.super, pan, 0.67, weight, 0.08);
					if (id === 'zahak') this.clip('rattle', -pan, 0.52, 0.72, 0.36);
					if (id === 'jamshid') this.clip('surge', -pan, 0.34, 1.15, 0.28);
					if (id === 'akvan' || id === 'ezhdeha') this.clip('rumble', -pan, 0.36, 0.81, 0.31);
					if (id === 'fatemeh-khanum') this.clip('hiss', -pan, 0.32, 1.2, 0.28);
					if (id === 'rudabeh') {
						this.clip('whip', -pan, 0.36, 0.77, 0.26);
						this.detail('braid', pan, 0.43, 0.76, 0.54);
					}
					if (id === 'simurgh') this.clip('surge', -pan, 0.3, 0.74, 0.28);
					if (id === 'manticore') this.clip('rattle', -pan, 0.34, 0.79, 0.25);
					if (id === 'anahita') this.clip('tide', -pan, 0.32, 1.14, 0.42);
					if (id === 'div-e-sepid') this.clip('frost', -pan, 0.45, 0.86, 0.29);
					if (id === 'sudabeh') this.clip('mirror', -pan, 0.41, 1.12, 0.18);
					if (id === 'kaveh' || id === 'rostam') this.clip('ember', pan, 0.32, 0.72, 0.23);
				} else {
					this.duck(0.15, 0.67);
					this.clip(style[signature], pan, 0.36, weight, 0, 0.82, 1.1);
					if (signature === 'forward') this.clip('rush', pan, 0.17, weight);
					if (signature === 'down') this.clip('grit', pan, 0.25, weight);
					if (id === 'kaveh' && actor?.heat) this.clip('ember', pan, 0.26, 1.17);
				}
				break;
			}
			default:
				this.menuCue(bank, name, pan);
		}
	}

	// A delayed strike can still be queued when the player skips an intro,
	// resets practice or pauses. Fade the group before cancelling its sources.
	private stopCombat() {
		this.winds.length = 0;
		this.announcer?.stop();
		this.resetEfforts();
		this.echo?.reset();
		if (!this.context || !this.combat) return;
		const now = this.context.currentTime;
		this.combat.gain.setTargetAtTime(0, now, 0.005);
		for (const source of this.clips) source.stop(now + 0.026);
		this.clips.clear();
		this.combat = undefined;
	}

	private weaponSwing(id: FighterId, pan: number, charge: number, startup = weapons[id].startup) {
		if (!this.context) return;
		const { swing, pitch } = weaponAudio[id];
		const lead = Math.ceil(startup / 2) / FPS;
		const speed = variation() * (0.52 + pitch * 0.48);
		this.gesture(id, pan, id === 'barbad' ? 0.73 : 0.37, speed);
		const rate = speed * (1 - charge * 0.09);
		const at = this.context.currentTime;
		this.clip(swing, pan, 0.36 + charge * 0.16, rate, windUp(swing, at, lead, rate), lead + 0.045);
		if (charge) this.clip('rush', pan, 0.29 * charge, speed * 0.92, 0, lead + 0.05);
	}
	private foot(when: number, pan: number, tone: number, lead: boolean, level: number) {
		// Alternate two separate transients from the same boot recording.
		this.clip(
			'boot',
			pan,
			0.23 * level,
			tone,
			{ when, trim: lead ? 0.018 : 0.087, cutoff: 3300 },
			0.063
		);
		this.detail('gravel', pan, (lead ? 0.32 : 0.25) * level, tone, {
			when,
			trim: 0.021,
			decay: 0.17
		});
	}
	private body(at: number, pan: number, tone: number, force: number) {
		// A short recorded flesh impact supplies the initial compression.
		// The lower, longer sound of clothing turning over is already quiet
		// on the first frame, so its crest can follow without another click.
		const rate = (0.6 + 0.4 * tone) * (1.18 - 0.37 * force);
		this.detail('body', pan, 0.35 + 0.61 * force, rate, {
			when: at,
			trim: 0,
			decay: 0.16 + 0.27 * force
		});
		if (force > 0.4) this.detail('cloth', pan, 0.45 * force, rate, { when: at, trim: 0.032 });
	}
	private strike(cue: Cue, pan: number, volume: number, rate: number, at: number, decay: number) {
		this.clip(cue, pan, volume, rate, contact(cue, at, decay));
	}
	private detail(
		cue: keyof typeof foley,
		pan: number,
		volume: number,
		rate: number,
		delay: number | Envelope = 0
	) {
		return this.clip(foley[cue], pan, volume, rate, delay, undefined, 0, 'foley');
	}
	private clip(
		cue: Cue | 'barbat' | 'ring' | 'fallback' | Region,
		pan: number,
		volume: number,
		rate: number,
		delay: number | Envelope = 0,
		tail?: number,
		send = typeof cue !== 'string' || cue === 'ring' || cue === 'fallback'
			? 0
			: cue === 'barbat'
				? 0.6
				: reflections[cue],
		sprite: Sprite = 'efforts'
	) {
		const ctx = this.context;
		const buffer =
			ctx && cue === 'fallback'
				? fallbackContact(ctx)
				: ctx && cue === 'ring'
					? weaponRing(ctx)
					: ctx && cue === 'barbat'
						? barbat(ctx)
						: this.banks.get(typeof cue === 'string' ? 'effects' : sprite);
		if (!ctx || !buffer || !this.bed) return;
		if (!this.combat) {
			this.combat = ctx.createGain();
			this.combat.connect(this.bed);
		}
		const source = ctx.createBufferSource();
		this.clips.add(source);
		source.onended = () => this.clips.delete(source);
		const gain = ctx.createGain();
		source.buffer = buffer;
		source.playbackRate.value = rate;
		gain.gain.value = volume;
		if (typeof delay !== 'number' && delay.cutoff) {
			const damp = ctx.createBiquadFilter();
			damp.type = 'lowpass';
			damp.frequency.value = delay.cutoff;
			damp.Q.value = -3;
			source.connect(damp).connect(gain);
		} else source.connect(gain);
		if (send && this.scene === 'fight') this.echo?.accent(gain, this.bed, send);
		if (pan) {
			const spatial = ctx.createStereoPanner();
			spatial.pan.value = Math.max(-1, Math.min(1, pan)) * 0.65;
			gain.connect(spatial).connect(this.combat);
		} else {
			gain.connect(this.combat);
		}
		const [start, length] =
			typeof cue !== 'string'
				? cue
				: cue === 'fallback'
					? [0, 0.18]
					: cue === 'ring'
						? [0, 0.5]
						: cue === 'barbat'
							? [0, 1]
							: cues[cue];
		const when = typeof delay === 'number' ? ctx.currentTime + delay : delay.when;
		const skip = typeof delay === 'number' ? 0 : delay.trim;
		if (typeof delay !== 'number') shapeEnvelope(gain.gain, volume, delay);
		source.start(when, start + skip, length - skip);
		// Release inaudible voices early during a long chain of spells.
		if (typeof delay !== 'number' && delay.decay && delay.decay * 1.5 < (length - skip) / rate) {
			source.stop(when + 1.5 * delay.decay);
		}
		if (tail && tail < length / rate) {
			gain.gain.setValueAtTime(volume, when + tail * 0.52);
			gain.gain.linearRampToValueAtTime(0, when + tail);
			source.stop(when + tail);
		}
		return { source, gain };
	}

	dispose() {
		this.menu?.stop();
		this.menu = undefined;
		this.stopCombat();
		this.echo = undefined;
		this.announcer = undefined;
		this.stopPreview();
		this.clearLine();
		this.abort.abort();
		this.entrances.clear();
		this.prepared.clear();
		this.decoded.clear();
		this.voices.clear();
		this.bed = undefined;
		this.match = undefined;
		this.banks.clear();
		this.track = undefined;
		this.master = undefined;
		this.score = undefined;
		if (this.context) void this.context.close();
		this.context = undefined;
	}
}
