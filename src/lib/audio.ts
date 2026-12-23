import type { EventKind, FighterId, Match } from './game/types';

type Scene = 'menu' | 'fight' | 'pause';
type Bank = 'effects' | 'battle' | 'menu';
type Sound = EventKind | FighterId | 'select' | 'confirm';

// Start and length in seconds in the gapless effects bank. Leave the silence
// between samples out of the playback range so transients start on the tick.
const cues = {
	sleeve: [0.05, 0.452],
	swipe: [0.552, 0.565],
	chain: [1.167, 0.64],
	whip: [1.857, 0.77],
	grit: [2.677, 0.63],
	boot: [3.357, 0.396],
	scuff: [3.803, 0.48],
	clash: [4.333, 1.25],
	steel: [5.633, 0.965],
	forge: [6.648, 1.784],
	impact: [8.482, 0.455],
	blunt: [8.987, 0.501],
	solid: [9.538, 0.501],
	guard: [10.089, 0.305],
	hiss: [10.444, 1.13],
	surge: [11.624, 1.91],
	tide: [13.584, 2.444],
	mirror: [16.078, 2.202],
	gale: [18.33, 2.253],
	gong: [20.633, 2.88],
	gate: [23.563, 2.305],
	shock: [25.918, 3.736],
	drum: [29.704, 1.364],
	breath: [31.118, 0.294],
	push: [31.462, 0.33],
	exhale: [31.842, 0.365],
	strain: [32.257, 0.372],
	effort: [32.679, 0.45],
	growl: [33.179, 0.45],
	force: [33.679, 0.35]
} as const;
type Cue = keyof typeof cues;
const profile = {
	rostam: { pitch: 0.89, power: 'gate', vocal: 'low' },
	zahak: { pitch: 0.94, power: 'hiss', vocal: 'low' },
	gordafarid: { pitch: 1.06, power: 'surge', vocal: 'high' },
	'ibn-sina': { pitch: 1.02, power: 'mirror', vocal: 'low' },
	kaveh: { pitch: 0.84, power: 'forge', vocal: 'low' },
	anahita: { pitch: 1.03, power: 'tide', vocal: 'high' },
	'div-e-sepid': { pitch: 0.65, power: 'gale', vocal: 'low' },
	sudabeh: { pitch: 0.96, power: 'surge', vocal: 'high' }
} as const satisfies Record<FighterId, { pitch: number; power: Cue; vocal: 'low' | 'high' }>;

function choose(a: Cue, b: Cue, c: Cue): Cue {
	const k = Math.random();
	return k < 1 / 3 ? a : k < 2 / 3 ? b : c;
}
const variation = () => 0.92 + Math.random() * 0.16;

/** A single mixer per mounted game. Audio never gates a simulation frame. */
export class GameAudio {
	private context?: AudioContext;
	private master?: GainNode;
	private score?: GainNode;
	private fighting = false;
	private duckUntil = 0;
	private duckLevel = 1;
	private lastHeavy = -1;
	private lastEffort = new Map<FighterId, number>();
	private steps = [0, 1].map(() => ({ air: false, dash: false, down: false, hit: false, next: 0 }));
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
			// Leave room after the compressor's make-up gain for coincident
			// power, hit and knockout transients and browser resampling.
			const output = ctx.createGain();
			output.gain.value = 0.62;
			this.master.connect(limiter).connect(output).connect(ctx.destination);
			this.score = ctx.createGain();
			this.score.connect(this.master);
			for (const bank of ['effects', 'menu', 'battle'] as const) {
				void this.load(bank, ctx);
			}
		}
		if (this.context.state !== 'running') void this.context.resume().catch(() => {});
	}

	private async load(bank: Bank, ctx: AudioContext) {
		try {
			const response = await fetch('./audio/' + bank + '.mp3?v=2', { signal: this.abort.signal });
			if (!response.ok) throw new Error(response.statusText);
			const buffer = await ctx.decodeAudioData(await response.arrayBuffer());
			if (this.abort.signal.aborted) return;
			this.banks.set(bank, buffer);
			if (bank === 'menu' || bank === 'battle') this.updateScore();
			// Only replay a recent first interaction. Never play late combat sounds.
			const cue = this.pending;
			if (cue && bank === 'effects') {
				this.pending = undefined;
				if (performance.now() - cue.time < 450) this.play(cue.name);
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
		if (scene === 'menu') this.fighting = false;
		this.pending = undefined;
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

	/** Quiet contact sounds follow the simulation, including air-to-ground transitions. */
	motion(match: Match) {
		if (!this.context || this.muted || match.phase !== 'fight') return;
		for (let i = 0; i < 2; i++) {
			const actor = match.fighters[i],
				state = this.steps[i];
			const now = actor.time,
				pan = actor.x * 0.21;
			const dash = actor.action === 'dash',
				down = actor.action === 'downed';
			if ((state.air && !actor.airborne) || (down && !state.down)) {
				this.clip('grit', pan, down ? 0.36 : 0.23, down ? 0.66 : 0.9);
				if (down) this.clip('drum', pan, 0.21, 1.22);
				state.next = now + 0.2;
			} else if (dash && !state.dash) {
				this.clip('chain', pan, 0.18, 0.97);
				this.clip('scuff', pan, 0.2, 0.8);
				state.next = now + 0.16;
			} else if (actor.action === 'walk' && now >= state.next) {
				this.clip(
					choose('boot', 'scuff', 'grit'),
					pan,
					0.083,
					variation() * profile[actor.id].pitch
				);
				state.next = now + Math.PI / 11;
			}
			if (actor.action === 'hit' && !state.hit && Math.random() < 0.32) {
				const style = profile[actor.id];
				this.clip(
					style.vocal === 'low' ? 'strain' : 'exhale',
					pan,
					0.15,
					style.pitch * variation(),
					0.061
				);
			}
			state.hit = actor.action === 'hit';
			state.air = actor.airborne;
			state.down = down;
			state.dash = dash;
		}
	}

	private exert(id: FighterId, pan: number, strong: boolean) {
		if (!this.context || (!strong && Math.random() > 0.36)) return;
		const time = this.context.currentTime;
		if (time - (this.lastEffort.get(id) ?? -2) < (strong ? 0.48 : 1.1)) return;
		this.lastEffort.set(id, time);
		const { pitch, vocal } = profile[id];
		const cue =
			vocal === 'high' ? choose('breath', 'push', 'exhale') : choose('growl', 'force', 'effort');
		this.clip(cue, pan, strong ? 0.26 : 0.18, pitch * variation(), 0.025);
	}

	play(name: Sound, pan = 0, fighter?: FighterId) {
		if (name === 'ready' || name === 'fight' || name === 'win') {
			this.fighting = name === 'fight';
			if (name === 'ready') {
				for (const step of this.steps) {
					step.next = 0;
					step.air = step.down = step.dash = step.hit = false;
				}
				this.lastEffort.clear();
				this.lastHeavy = -1;
			}
			this.updateScore();
		}
		if (!this.context || this.muted) return;
		if (!this.banks.has('effects')) {
			if (
				name === 'confirm' ||
				name === 'select' ||
				name === 'ready' ||
				name === 'fight' ||
				Object.hasOwn(profile, name)
			) {
				this.pending = { name, time: performance.now() };
			}
			return;
		}

		const id = fighter ?? 'rostam';
		const style = profile[id];
		const speed = variation();
		switch (name) {
			case 'ready':
				this.clip('gong', 0, 0.36, 1.15);
				break;
			case 'fight':
				this.clip('drum', 0, 0.79, 0.88);
				this.clip('steel', 0, 0.35, 0.69);
				break;
			case 'ko':
				this.clip('gate', 0, 0.85, 0.73);
				this.clip('shock', 0, 0.57, 0.75, 0.04);
				this.duck(1.65, 0.08);
				break;
			case 'win':
				this.clip('gong', 0, 0.35, 0.92);
				this.clip('clash', 0, 0.29, 0.74);
				break;
			case 'select':
				this.clip('boot', 0, 0.24, 1.27 * speed);
				break;
			case 'confirm':
				this.clip('gate', 0, 0.63, 0.88);
				this.clip('chain', 0, 0.28, 0.64);
				this.duck(0.55, 0.17);
				break;
			case 'jump':
				this.clip('grit', pan, 0.21, 0.9 * speed);
				this.clip('swipe', pan, 0.1, 0.79 * speed);
				break;
			case 'punch':
			case 'kick':
				this.clip(
					name === 'punch' ? choose('sleeve', 'swipe', 'sleeve') : choose('whip', 'chain', 'swipe'),
					pan,
					name === 'kick' ? 0.32 : 0.24,
					style.pitch * speed * (name === 'punch' ? 1.28 : 0.93)
				);
				this.exert(id, pan, false);
				break;
			case 'hit':
				this.clip(choose('impact', 'solid', 'blunt'), pan, 0.77, speed);
				this.clip(choose('boot', 'scuff', 'grit'), pan, 0.47, speed * 0.77);
				this.clip('chain', pan, 0.19, speed * 1.31, 0.012);
				this.duck(0.075, 0.67);
				break;
			case 'heavy': {
				// Repeated contacts share the first hit's low-frequency tail.
				const repeat = this.context.currentTime - this.lastHeavy < 0.25;
				this.lastHeavy = this.context.currentTime;
				this.clip(choose('impact', 'solid', 'solid'), pan, repeat ? 0.62 : 0.79, speed * 0.82);
				this.clip(choose('steel', 'chain', 'grit'), pan, repeat ? 0.25 : 0.48, speed * 0.75);
				if (!repeat) this.clip('drum', pan, 0.38, speed * 1.12, 0.018);
				this.duck(0.15, 0.53);
				break;
			}
			case 'block':
				this.clip('guard', pan, 0.54, speed * 0.81);
				this.clip('chain', pan, 0.32, speed);
				break;
			case 'parry':
				this.clip('forge', pan, 0.76, speed * 0.86);
				this.clip('gate', pan, 0.37, 1.27);
				this.duck(0.19, 0.4);
				break;
			case 'perfect':
				this.clip('clash', pan, 0.42, 0.93);
				break;
			case 'special':
			case 'forward':
			case 'super': {
				const superMove = name === 'super';
				if (superMove) {
					// Start the intake near the end of the 24-tick freeze.
					// Its crest lands as the attacker extends their strike.
					this.duck(0.9, 0.21);
					this.clip('shock', 0, 0.67, 0.92, 0.33);
					this.clip('drum', 0, 0.55, 0.73);
				} else {
					this.duck(0.12, 0.81);
					this.clip('whip', pan, 0.21, style.pitch * speed);
				}
				this.exert(id, pan, superMove);
				const tail = superMove ? undefined : 0.62;
				this.clip(style.power, pan, superMove ? 0.64 : 0.32, style.pitch * speed, 0, tail);
				if (id === 'zahak' && superMove) {
					this.clip('gale', pan, 0.18, 1.06);
					this.clip('hiss', -pan, 0.31, 0.76, 0.32);
				}
				if (id === 'div-e-sepid') this.clip('mirror', pan, 0.37, 0.76, 0.11, tail);
				if (id === 'kaveh' || id === 'rostam') this.clip('steel', pan, 0.27, 0.78, 0.035, tail);
				if (id === 'kaveh' && superMove) this.clip('clash', -pan, 0.4, 0.64, 0.42);
				if (id === 'anahita' && superMove) this.clip('tide', -pan, 0.5, 1.13, 0.58);
				if (id === 'sudabeh' && name !== 'special')
					this.clip('mirror', -pan, 0.38, 1.19, 0.14, tail);
				break;
			}
			default:
				// Fighter selection is deliberately quieter than the round cues.
				this.clip('sleeve', 0, 0.19, profile[name].pitch);
				this.clip('boot', 0, 0.31, 0.79);
		}
	}

	private clip(cue: Cue, pan: number, volume: number, rate: number, delay = 0, tail?: number) {
		const ctx = this.context;
		const buffer = this.banks.get('effects');
		if (!ctx || !buffer || !this.master) return;
		const source = ctx.createBufferSource();
		const gain = ctx.createGain();
		source.buffer = buffer;
		source.playbackRate.value = rate;
		gain.gain.value = volume;
		source.connect(gain);
		if (pan) {
			const spatial = ctx.createStereoPanner();
			spatial.pan.value = Math.max(-1, Math.min(1, pan)) * 0.65;
			gain.connect(spatial).connect(this.master);
		} else {
			gain.connect(this.master);
		}
		const [start, length] = cues[cue];
		const when = ctx.currentTime + delay;
		source.start(when, start, length);
		if (tail && tail < length / rate) {
			gain.gain.setValueAtTime(volume, when + tail * 0.52);
			gain.gain.linearRampToValueAtTime(0, when + tail);
			source.stop(when + tail);
		}
	}

	dispose() {
		this.abort.abort();
		this.banks.clear();
		this.track = undefined;
		this.master = undefined;
		this.score = undefined;
		if (this.context) void this.context.close();
		this.context = undefined;
	}
}
