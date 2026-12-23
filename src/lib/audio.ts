import type { EventKind, FighterId } from './game/types';

type Scene = 'menu' | 'fight' | 'pause';
type Bank = 'effects' | 'announcer' | 'battle' | 'menu';
type Cue = readonly [offset: number, duration: number, volume: number];

// One download and decode per bank. Times are seconds into the gapless MP3.
const effects = {
	select: [0.05, 0.37, 0.34],
	confirm: [0.49, 0.91, 0.3],
	punch: [1.47, 0.378, 0.42],
	kick: [1.918, 0.238, 0.44],
	jump: [2.226, 0.556, 0.28],
	hit: [2.852, 0.567, 0.79],
	hit2: [3.489, 0.596, 0.82],
	heavy: [4.155, 0.717, 0.93],
	block: [4.942, 0.528, 0.55],
	parry: [5.54, 1.174, 0.75],
	perfect: [6.784, 0.8, 0.42],
	special: [7.654, 1.013, 0.42],
	forward: [8.737, 0.778, 0.43],
	super: [9.585, 2.16, 0.76],
	boom: [11.815, 1.738, 0.56],
	lion: [13.623, 2.01, 0.48],
	snake: [15.703, 1.374, 0.32],
	falcon: [17.147, 1.71, 0.21],
	glass: [18.927, 1.42, 0.38]
} satisfies Record<string, Cue>;

const announcer = {
	ready: [0.05, 1.588, 0.85],
	fight: [1.708, 1.35, 0.88],
	ko: [3.128, 1.415, 0.9],
	win: [4.612, 1.534, 0.88],
	rostam: [6.216, 1.598, 0.8],
	zahak: [7.884, 1.652, 0.8],
	gordafarid: [9.607, 1.836, 0.8],
	'ibn-sina': [11.513, 1.48, 0.8]
} satisfies Record<FighterId | 'ready' | 'fight' | 'ko' | 'win', Cue>;

const signatures = {
	rostam: effects.lion,
	zahak: effects.snake,
	gordafarid: effects.falcon,
	'ibn-sina': effects.glass
};

type Sound = EventKind | FighterId | 'select' | 'confirm';

function isVoice(name: Sound): name is keyof typeof announcer {
	return Object.hasOwn(announcer, name);
}

/** A single mixer per mounted game. Audio never gates a simulation frame. */
export class GameAudio {
	private context?: AudioContext;
	private master?: GainNode;
	private score?: GainNode;
	private voice?: GainNode;
	private track?: { bank: Bank; source: AudioBufferSourceNode; volume: GainNode };
	private banks = new Map<Bank, AudioBuffer>();
	private scene: Scene = 'menu';
	private muted = false;
	private abort = new AbortController();
	private pending?: { name: Sound; time: number };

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
			this.master.connect(limiter).connect(ctx.destination);
			this.score = ctx.createGain();
			this.score.connect(this.master);
			for (const bank of ['effects', 'announcer', 'menu', 'battle'] as const) {
				void this.load(bank, ctx);
			}
		}
		if (this.context.state !== 'running') void this.context.resume().catch(() => {});
	}

	private async load(bank: Bank, ctx: AudioContext) {
		try {
			const response = await fetch('./audio/' + bank + '.mp3', { signal: this.abort.signal });
			if (!response.ok) throw new Error(response.statusText);
			const buffer = await ctx.decodeAudioData(await response.arrayBuffer());
			if (this.abort.signal.aborted) return;
			this.banks.set(bank, buffer);
			if (bank === 'menu' || bank === 'battle') this.updateScore();
			// Only replay a recent first interaction. Never play late combat sounds.
			const cue = this.pending;
			if (cue && bank === (isVoice(cue.name) ? 'announcer' : 'effects')) {
				this.pending = undefined;
				if (performance.now() - cue.time < 320) this.play(cue.name);
			}
		} catch (error) {
			if (!this.abort.signal.aborted) console.warn('Unable to load audio bank', bank, error);
		}
	}

	setMuted(value: boolean) {
		this.muted = value;
		if (this.master && this.context) {
			this.master.gain.setTargetAtTime(
				value || document.hidden ? 0 : 1,
				this.context.currentTime,
				0.01
			);
		}
	}

	setScene(scene: Scene) {
		if (this.scene === scene) return;
		this.scene = scene;
		this.pending = undefined;
		this.updateScore();
	}

	private updateScore() {
		const ctx = this.context;
		if (!ctx || !this.score) return;
		const now = ctx.currentTime;
		const bank = this.scene === 'menu' ? 'menu' : 'battle';
		const buffer = this.banks.get(bank);
		if (this.track && this.track.bank !== bank) {
			this.track.volume.gain.setTargetAtTime(0, now, 0.06);
			this.track.source.stop(now + 0.36);
			this.track = undefined;
		}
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
		const level = this.scene === 'pause' ? 0.08 : this.scene === 'menu' ? 0.43 : 0.36;
		this.track?.volume.gain.setTargetAtTime(level, now, 0.1);
	}

	private duck(seconds: number) {
		if (!this.context || !this.score) return;
		const time = this.context.currentTime;
		const gain = this.score.gain;
		gain.cancelScheduledValues(time);
		gain.setTargetAtTime(0.48, time, 0.02);
		gain.setTargetAtTime(1, time + seconds, 0.18);
	}

	play(name: Sound, pan = 0, fighter?: FighterId) {
		if (!this.context || this.muted) return;
		const spoken = isVoice(name);
		if (!this.banks.has(spoken ? 'announcer' : 'effects')) {
			if (spoken || name === 'confirm' || name === 'select') {
				this.pending = { name, time: performance.now() };
			}
			return;
		}
		if (spoken) {
			const cue = announcer[name];
			this.voice?.gain.setTargetAtTime(0, this.context.currentTime, 0.015);
			this.voice = this.clip('announcer', cue, 0, 1);
			this.duck(cue[1] - 0.55);
			if (name === 'ko') this.clip('effects', effects.boom, pan, 0.9);
			return;
		}

		const cue = name === 'hit' && Math.random() < 0.5 ? effects.hit2 : effects[name];
		const rate = name === 'confirm' || name === 'perfect' ? 1 : 0.94 + Math.random() * 0.12;
		this.clip('effects', cue, pan, rate);
		if (name === 'super') this.duck(0.6);
		if (
			fighter &&
			(name === 'super' || name === 'forward' || (name === 'special' && fighter === 'zahak'))
		) {
			this.clip('effects', signatures[fighter], pan, rate);
		}
	}

	private clip(bank: Bank, cue: Cue, pan: number, rate: number) {
		const ctx = this.context;
		const buffer = this.banks.get(bank);
		if (!ctx || !buffer || !this.master) return;
		const source = ctx.createBufferSource();
		const gain = ctx.createGain();
		source.buffer = buffer;
		source.playbackRate.value = rate;
		gain.gain.value = cue[2];
		source.connect(gain);
		if (pan) {
			const spatial = ctx.createStereoPanner();
			spatial.pan.value = Math.max(-1, Math.min(1, pan)) * 0.6;
			gain.connect(spatial).connect(this.master);
		} else {
			gain.connect(this.master);
		}
		source.start(0, cue[0], cue[1]);
		return gain;
	}

	dispose() {
		this.abort.abort();
		this.banks.clear();
		this.track = undefined;
		this.voice = undefined;
		this.master = undefined;
		this.score = undefined;
		if (this.context) void this.context.close();
		this.context = undefined;
	}
}
