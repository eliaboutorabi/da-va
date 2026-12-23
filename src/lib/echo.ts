import type { Arena } from './game/arenas';

export type Venue = Arena['id'];

// Seconds to the first wall reflection and to a 60 dB decay. The open
// mountain pass has a later reflection than the close walls of the forge.
const spaces = {
	damavand: { first: 0.068, decay: 0.72, cutoff: 4200 },
	persepolis: { first: 0.043, decay: 0.92, cutoff: 5000 },
	isfahan: { first: 0.051, decay: 0.55, cutoff: 3600 },
	forge: { first: 0.029, decay: 0.64, cutoff: 5400 }
} as const satisfies Record<Venue, { first: number; decay: number; cutoff: number }>;

// A stereo impulse response is a finite bank of delays. No copy at time
// zero: the original consonants and the animation stay on the direct path.
function response(ctx: BaseAudioContext, venue: Venue, power: boolean) {
	const { first, decay } = spaces[venue];
	const rate = ctx.sampleRate;
	const life = decay * (power ? 1.45 : 1);
	const ir = ctx.createBuffer(2, Math.ceil(rate * (life + first)), rate);
	const fade = Math.exp(-Math.log(1000) / (life * rate));
	// Scale the diffuse reflections for the device's sample rate. Seeded
	// coefficients keep the space identical across takes and playbacks.
	let seed = 631;
	for (let channel = 0; channel < 2; channel++) {
		const taps = ir.getChannelData(channel);
		let level = (power ? 0.21 : 0.135) * Math.sqrt(3 * (1 - fade * fade));
		for (let i = Math.round(first * rate); i < taps.length; i++) {
			seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
			taps[i] = (seed / 2147483648 - 1) * level;
			level *= fade;
		}
		const tap = (time: number, gain: number) => {
			taps[Math.round(rate * time)] += gain;
		};
		tap(first + channel * 0.009, 0.105);
		tap(first + 0.041 - channel * 0.012, 0.075);
		if (power) {
			// A longer, alternating return on a finishing shout.
			const delay = 0.118 + first;
			tap(delay, channel ? 0.13 : 0.22);
			tap(delay * 1.92, channel ? 0.14 : 0.075);
			tap(delay * 2.85, 0.063);
		}
	}
	return ir;
}

/** One space for the selected arena. Keep voices separate so a skip,
 * another audition or a pause can silence the entire previous return. */
export class ArenaEcho {
	private room?: AudioBuffer;
	private power?: AudioBuffer;
	private voice?: GainNode;
	private effects?: { input: GainNode; tail: GainNode };

	constructor(
		private ctx: BaseAudioContext,
		private venue: Venue
	) {}

	private send(output: AudioNode, power: boolean) {
		const ctx = this.ctx;
		const input = ctx.createGain();
		const high = ctx.createBiquadFilter();
		high.type = 'highpass';
		high.frequency.value = 185;
		const low = ctx.createBiquadFilter();
		low.type = 'lowpass';
		low.frequency.value = spaces[this.venue].cutoff;
		const reverb = ctx.createConvolver();
		reverb.normalize = false;
		reverb.buffer = power
			? (this.power ??= response(ctx, this.venue, true))
			: (this.room ??= response(ctx, this.venue, false));
		const tail = ctx.createGain();
		input.connect(high).connect(low).connect(reverb).connect(tail).connect(output);
		return { input, tail };
	}

	dialogue(source: AudioNode, output: AudioNode, kind: 'intro' | 'rival' | 'super' | 'win') {
		this.stopVoice();
		const { input, tail } = this.send(output, kind === 'super');
		this.voice = tail;
		input.gain.value = kind === 'win' ? 1.22 : kind === 'rival' ? 0.86 : 1;
		source.connect(input);
	}

	// Only selected combat cues use the shared effects return. It follows
	// the same music/effects ducking as their dry sound.
	accent(source: AudioNode, output: AudioNode, level: number) {
		this.effects ??= this.send(output, false);
		const amount = this.ctx.createGain();
		amount.gain.value = level;
		source.connect(amount).connect(this.effects.input);
	}

	private release(tail?: GainNode) {
		if (!tail) return;
		tail.gain.setTargetAtTime(0, this.ctx.currentTime, 0.004);
		// A muted convolver can still process over a second of reflections.
		// Detach it after the short fade when rapidly comparing voice takes.
		setTimeout(() => tail.disconnect(), 32);
	}

	stopVoice() {
		this.release(this.voice);
		this.voice = undefined;
	}

	reset() {
		this.stopVoice();
		this.release(this.effects?.tail);
		this.effects = undefined;
	}
}
