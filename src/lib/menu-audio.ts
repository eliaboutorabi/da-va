import { barbat } from './barbat';
import type { Cue } from './audio';
import type { Venue } from './echo';
import type { FighterId } from './game/types';

export type MenuSound = FighterId | 'select' | 'confirm' | 'mode' | 'level' | 'venue';

type Layer = { at?: number; offset?: number; pan?: number; cutoff?: number };

/** Schedule the whole gesture on the audio clock, including the reveal
 * while the main thread builds the arena. */
export class MenuAudio {
	private active?: { bus: GainNode; sources: AudioBufferSourceNode[] };
	private last = -1;

	constructor(
		private ctx: AudioContext,
		private bank: AudioBuffer,
		private output: GainNode,
		private cues: Record<Cue, readonly [number, number]>
	) {}

	stop() {
		if (!this.active) return;
		const now = this.ctx.currentTime;
		// Fade playing parts and cancel any that haven't started yet.
		this.active.bus.gain.setTargetAtTime(0, now, 0.009);
		for (const source of this.active.sources) source.stop(now + 0.05);
		this.active = undefined;
	}

	play(name: MenuSound, direction: number, venue: Venue, elapsed = 0) {
		this.stop();
		const { ctx, bank, cues } = this;
		const now = ctx.currentTime;
		const fast = now - this.last < 0.13;
		this.last = now;
		const bus = ctx.createGain();
		bus.gain.value = fast && name !== 'confirm' ? 0.67 : 1;
		bus.connect(this.output);
		const sources: AudioBufferSourceNode[] = [];
		this.active = { bus, sources };
		const side = Math.max(-1, Math.min(1, direction)) * 0.72;
		const pitch = 0.975 + Math.random() * 0.05;

		// Offset is in the original recording. Length is in playback seconds.
		function layer(
			cue: Cue | 'barbat',
			volume: number,
			rate: number,
			length: number,
			{ at = 0, offset = 0, pan = side, cutoff }: Layer = {}
		) {
			const [start, duration] = cue === 'barbat' ? [0, 1] : cues[cue];
			const end = Math.min(length, (duration - offset) / rate);
			const skip = Math.max(0, elapsed - at);
			if (end - skip < 0.015) return;
			const when = now + Math.max(0, at - elapsed);
			const source = ctx.createBufferSource();
			source.buffer = cue === 'barbat' ? barbat(ctx) : bank;
			source.playbackRate.value = rate;
			sources.push(source);
			const amp = ctx.createGain();
			const gain = amp.gain;
			const fade = end * 0.48;
			const peak = volume * Math.min(1, (end - skip) / fade);
			gain.setValueAtTime(0, when);
			gain.linearRampToValueAtTime(peak, when + 0.003);
			gain.setValueAtTime(peak, when + Math.max(0.003, end - fade - skip));
			gain.linearRampToValueAtTime(0, when + end - skip);
			let tail: AudioNode = source.connect(amp);
			if (cutoff) {
				const filter = ctx.createBiquadFilter();
				filter.frequency.value = cutoff;
				filter.Q.value = -3;
				tail = tail.connect(filter);
			}
			if (pan) {
				const stereo = ctx.createStereoPanner();
				stereo.pan.value = pan;
				tail = tail.connect(stereo);
			}
			tail.connect(bus);
			source.start(when, start + offset + skip * rate, (end - skip) * rate);
		}

		function location(at: number, scale: number) {
			switch (venue) {
				case 'damavand':
					layer('gale', 0.17 * scale, 1.24, 1.05, { at, offset: 0.39, cutoff: 4200 });
					layer('frost', 0.2 * scale, 1.21, 0.72, { at: at + 0.23, pan: -0.35 });
					break;
				case 'persepolis':
					layer('gong', 0.18 * scale, 0.83, 1.09, { at });
					layer('chain', 0.21 * scale, 0.92, 0.82, { at: at + 0.07, pan: 0.36 });
					break;
				case 'isfahan':
					layer('tide', 0.26 * scale, 1.15, 1.09, { at, offset: 0.82, cutoff: 4500 });
					layer('shimmer', 0.14 * scale, 1.24, 0.68, { at: at + 0.19, pan: -0.32 });
					break;
				case 'forge':
					layer('forge', 0.42 * scale, 1.23, 1.1, { at: at + 0.2 });
					layer('ember', 0.26 * scale, 0.68, 0.95, { at, pan: 0.28 });
			}
		}
		switch (name) {
			case 'select':
				layer('scuff', 0.25, 1.33 * pitch, 0.16);
				layer('clash', 0.16, 1.31 * pitch, 0.22, { at: 0.018, cutoff: 5100 });
				return;
			case 'mode':
				layer('pull', 0.24, 1.22 * pitch, 0.35, { offset: 0.055 });
				layer('drum', 0.3, 1.23, 0.54, { at: 0.06 });
				layer('steel', 0.17, 0.88, 0.42, { at: 0.08 });
				return;
			case 'level':
				layer('guard', 0.18, 1.48 + side * 0.21, 0.13, { cutoff: 2700 });
				layer('chain', 0.19, 1.22 + side * 0.24, 0.24, { offset: 0.045 });
				return;
			case 'venue':
				layer('swipe', 0.17, 1.26, 0.38, { offset: 0.09, pan: -side, cutoff: 3900 });
				layer('gong', 0.085, 1.18, 0.71, { at: 0.08, pan: 0 });
				location(0.075, 0.69);
				return;
			case 'confirm':
				// Title lands at half a second. Leave the last beat clear for speech.
				layer('steel', 0.28, 0.7, 0.64, { pan: -0.28, cutoff: 4200 });
				layer('gong', 0.145, 0.7, 1.43, { at: 0.12 });
				layer('surge', 0.29, 1.63, 1.12, { pan: 0.29 });
				layer('swipe', 0.27, 0.92, 0.6, { at: 0.19, pan: -0.44 });
				layer('gate', 0.58, 0.84, 1.18, { at: 0.45 });
				layer('drum', 0.38, 0.88, 1.06, { at: 0.47, cutoff: 980 });
				location(0.52, 1);
				return;
		}

		// A shared low strike at the centre, then a material sound at the portrait.
		if (!fast) layer('drum', 0.25, 1.45 * pitch, 0.47, { pan: side * 0.25, cutoff: 930 });
		layer('clash', 0.14, 0.94 * pitch, 0.34, { cutoff: 5500 });
		switch (name) {
			case 'jamshid':
				layer('gong', 0.25, 0.96, 1.25);
				layer('shimmer', 0.21, 1.2, 0.91, { at: 0.15, pan: -side });
				break;
			case 'barbad':
				for (const [i, rate] of [0.75, 1, 1.09, 1.5].entries())
					layer('barbat', 0.53, rate, 0.81, {
						at: 0.084 * i,
						pan: i % 2 ? side : -side,
						cutoff: 4350
					});
				layer('shimmer', 0.21, 1.41, 0.87, { at: 0.19 });
				break;
			case 'akvan':
				layer('rumble', 0.28, 1.09, 0.65);
				layer('rush', 0.24, 0.71, 0.84, { at: 0.08, pan: -side });
				break;
			case 'fatemeh-khanum':
				layer('clash', 0.24, 1.58, 0.48, { at: 0.05 });
				layer('hiss', 0.14, 1.27, 0.69, { at: 0.18, pan: -side });
				break;
			case 'ezhdeha':
				layer('ember', 0.37, 0.8, 0.96);
				layer('growl', 0.25, 0.69, 0.76, { at: 0.09 });
				break;
			case 'rudabeh':
				layer('whip', 0.27, 0.91, 0.72);
				layer('mirror', 0.16, 1.3, 0.94, { at: 0.16, pan: -side });
				break;
			case 'simurgh':
				layer('gale', 0.21, 1.16, 0.95);
				layer('surge', 0.28, 1.42, 0.94, { at: 0.09, pan: -side });
				break;
			case 'manticore':
				layer('growl', 0.33, 0.84, 0.83);
				layer('rattle', 0.19, 1.34, 0.75, { at: 0.19, pan: -side });
				break;
			case 'rostam':
				layer('rumble', 0.21, 0.88, 0.86, { cutoff: 1650 });
				layer('chain', 0.3, 0.77, 0.8, { at: 0.05 });
				break;
			case 'zahak':
				layer('hiss', 0.23, 0.69, 0.96, { cutoff: 6200 });
				layer('rattle', 0.22, 0.81, 0.78, { at: 0.16, pan: -side });
				break;
			case 'gordafarid':
				layer('whip', 0.34, 1.19, 0.56, { offset: 0.09, pan: -side });
				layer('steel', 0.32, 0.84, 0.78, { at: 0.12 });
				layer('steel', 0.14, 1.17, 0.56, { at: 0.26, pan: -side });
				break;
			case 'ibn-sina':
				layer('shimmer', 0.16, 0.84, 0.91, { cutoff: 4100 });
				layer('mirror', 0.21, 1.31, 0.81, { at: 0.09, offset: 0.94, pan: -side });
				break;
			case 'kaveh':
				layer('forge', 0.52, 0.78, 0.94);
				layer('ember', 0.31, 0.77, 0.87, { at: 0.054 });
				break;
			case 'anahita':
				layer('tide', 0.33, 1.29, 0.95, { offset: 0.68 });
				layer('spray', 0.24, 1.15, 0.69, { at: 0.11, pan: -side });
				break;
			case 'div-e-sepid':
				layer('gale', 0.19, 0.76, 0.94, { offset: 0.35, cutoff: 3700 });
				layer('frost', 0.3, 0.65, 0.91, { at: 0.06 });
				break;
			case 'sudabeh':
				layer('ember', 0.2, 1.17, 0.8);
				layer('mirror', 0.19, 0.78, 0.94, { offset: 0.19, pan: -side, cutoff: 5800 });
		}
	}
}
