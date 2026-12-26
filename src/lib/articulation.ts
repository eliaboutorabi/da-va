import { FPS } from './game/combat';

// Viseme weights. Round and spread drive opposing lip movements. Dental
// exposes the upper teeth independently of a large vowel opening.
export type Articulation = { open: number; round: number; spread: number; dental: number };
type Samples = Pick<AudioBuffer, 'duration' | 'sampleRate' | 'getChannelData'>;
export type VoiceTrack = Record<keyof Articulation, Float32Array>;

const unit = (x: number) => Math.min(1, Math.max(0, x));

// One pass per band on the decoded mono take. A broad resonator measures
// relative energy over each frame without allocating an FFT per syllable.
function band(samples: Float32Array, rate: number, length: number, hz: number, q: number) {
	const omega = 2 * Math.PI * Math.min(hz / rate, 0.45);
	const alpha = Math.sin(omega) / (2 * q);
	const b = alpha / (1 + alpha);
	const a = (2 * Math.cos(omega)) / (1 + alpha);
	const c = (1 - alpha) / (1 + alpha);
	let y = 0,
		prev = 0;
	const levels = new Float32Array(length);
	const stride = rate / FPS;
	let j = 0;
	for (let i = 0; i < length; i++) {
		const end = Math.min(samples.length, Math.round((i + 1) * stride));
		let energy = 0;
		for (; j < end; j++) {
			const next = b * (samples[j] - (j > 1 ? samples[j - 2] : 0)) + a * y - c * prev;
			energy += next * next;
			prev = y;
			y = next;
		}
		levels[i] = Math.sqrt(energy / stride);
	}
	return levels;
}

// Anticipate a sound by a little over one frame. Smooth gestures, not
// sample timing, so a plosive still gets a genuine moment of lip closure.
function follow(x: Float32Array) {
	return x.map(
		(v, i) =>
			((x[i - 1] ?? 0) + 3 * v + 4 * (x[i + 1] ?? 0) + 3 * (x[i + 2] ?? 0) + (x[i + 3] ?? 0)) / 12
	);
}

export function voiceTrack(buffer: Samples): VoiceTrack {
	const samples = buffer.getChannelData(0);
	const count = Math.ceil(buffer.duration * FPS);
	const stride = buffer.sampleRate / FPS;
	const bass = band(samples, buffer.sampleRate, count, 340, 1.06);
	const vowel = band(samples, buffer.sampleRate, count, 920, 1.32);
	const bright = band(samples, buffer.sampleRate, count, 2300, 1.52);
	const hiss = band(samples, buffer.sampleRate, count, 5800, 1.18);
	const jaw = new Float32Array(count),
		round = new Float32Array(count),
		spread = new Float32Array(count),
		dental = new Float32Array(count);
	const lowPass = 1 - Math.exp((-2 * Math.PI * 1450) / buffer.sampleRate);
	let low = 0;
	for (let i = 0; i < count; i++) {
		const end = Math.min(samples.length, Math.round((i + 1) * stride));
		let energy = 0;
		for (let j = Math.round(i * stride); j < end; j++) {
			low += (samples[j] - low) * lowPass;
			energy += low * low;
		}
		jaw[i] = Math.sqrt(energy / stride);
	}
	// Match the range of each chosen recording. A quiet speaker should
	// articulate fully without making breath noise move the chin.
	const levels = jaw.slice().sort();
	const peak = Math.max(0.035, levels[Math.floor(count * 0.96)] ?? 0);
	for (let i = 0; i < count; i++) {
		const amplitude = unit((jaw[i] / peak - 0.083) * 1.14);
		const voiced = Math.pow(amplitude, 0.78);
		const total = bass[i] + vowel[i] + bright[i] + hiss[i] + 0.002;
		const sibilant = unit((hiss[i] / total - 0.2) * 2.7) * unit((6 * hiss[i]) / peak);
		// Low resonances favour rounded vowels, a bright second formant
		// favours a spread mouth and hiss raises the lip over closed teeth.
		round[i] = unit((0.23 - bright[i] / total) * 6) * unit((bass[i] / total - 0.34) * 3.1) * voiced;
		spread[i] = unit((bright[i] / total - 0.115) * 4.8) * voiced * (1 - sibilant);
		dental[i] = Math.max(sibilant, 0.44 * spread[i]);
		jaw[i] = unit(
			voiced * (1 - 0.62 * sibilant) - 0.19 * round[i] - 0.13 * spread[i] + 0.14 * sibilant
		);
	}
	return {
		open: follow(jaw),
		round: follow(round),
		spread: follow(spread),
		dental: follow(dental)
	};
}

export function sampleVoice(track: VoiceTrack, seconds: number): Articulation {
	const at = seconds * FPS;
	const i = Math.floor(at);
	const blend = at - i;
	const value = (curve: Float32Array) =>
		i < 0 ? 0 : (curve[i] ?? 0) * (1 - blend) + (curve[i + 1] ?? 0) * blend;
	return {
		open: value(track.open),
		round: value(track.round),
		spread: value(track.spread),
		dental: value(track.dental)
	};
}
