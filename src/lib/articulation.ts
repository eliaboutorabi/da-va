import { syllables } from './visemes';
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

// Locate vowel nuclei in the recording. The strongest local peaks win, with
// a soft constraint on spacing to allow a held vowel or a dramatic pause.
// The table is tiny (a few syllables by ~100 frames), built once per take.
function align(energy: Float32Array, anchors: ReturnType<typeof syllables>, length: number) {
	const start = energy.findIndex((v) => v > 0.11);
	const end = energy.findLastIndex((v) => v > 0.11);
	const n = anchors.length,
		frames = end - start + 1;
	if (start < 0 || !n || frames < n * 3) return;
	const stride = frames / length;
	const back = new Int16Array(n * frames);
	const scores = new Float32Array(frames);
	for (let k = 0; k < n; k++) {
		// Search in reverse so the previous row can share the same memory.
		const ideal = (anchors[k].at + 0.5) * stride;
		const spacing = k ? Math.max(3, (anchors[k].at - anchors[k - 1].at) * stride) : 0;
		for (let t = frames - 1; t >= k * 3; t--) {
			let best = k ? -Infinity : 0;
			for (let j = t - 3; k > 0 && j >= (k - 1) * 3; j--) {
				const delta = Math.abs((t - j) / spacing - 1);
				const merit = scores[j] - 0.42 * delta - 0.8 * Math.max(0, delta - 1);
				if (merit > best) {
					best = merit;
					back[k * frames + t] = j;
				}
			}
			const stress = energy[t + start];
			scores[t] = best + stress * 1.75 - 0.57 * Math.abs((t - ideal) / (frames / n));
		}
	}
	const result = new Int16Array(n);
	let last = (n - 1) * 3;
	for (let t = last + 1; t < frames; t++) if (scores[t] > scores[last]) last = t;
	for (let k = n - 1; k >= 0; k--) {
		result[k] = start + last;
		last = back[k * frames + last];
	}
	return result;
}

function guide(track: VoiceTrack, script: string) {
	const { open, spread, round, dental } = track;
	const cues = syllables(script);
	const peaks = align(open, cues, script.length);
	if (!peaks) return;
	for (let k = 0; k < cues.length; k++) {
		const peak = peaks[k];
		const [jaw, purse, stretch, teeth] = cues[k].shape;
		// Round in advance of a vowel. Relax the jaw just after its peak.
		const left = k ? (peak - peaks[k - 1]) * 0.68 : 7;
		const right = k + 1 < cues.length ? (peaks[k + 1] - peak) * 0.59 : 8;
		for (
			let i = Math.max(0, Math.floor(peak - left));
			i < Math.min(open.length, peak + right);
			i++
		) {
			const x = (i - peak) / (i < peak ? left : right);
			const influence = Math.max(0, 1 - x * x);
			const weight = influence * unit(open[i] * 2.7);
			const power = Math.sqrt(open[i]);
			round[i] += (purse * power - round[i]) * weight * 0.87;
			spread[i] += (stretch * power - spread[i]) * weight * 0.88;
			dental[i] += (teeth * power - dental[i]) * weight * 0.63;
			open[i] += (jaw * power - open[i]) * weight * 0.7;
		}
	}
	// Bilabial consonants close both lips even when /m/ resonates loudly.
	// Use the local trough between vowels so that a held note can finish.
	for (let k = 0; k <= cues.length; k++) {
		const from = k ? cues[k - 1].at : -1;
		const to = k < cues.length ? cues[k].at : script.length;
		const consonants = script.slice(from + 1, to);
		const labial = /[bpm]/.test(consonants);
		if (!labial && !/[fv]/.test(consonants)) continue;
		const l = k ? peaks[k - 1] : 0;
		const r = k < cues.length ? peaks[k] : open.length - 1;
		const target = l + ((r - l) * (1 + consonants.search(labial ? /[bpm]/ : /[fv]/))) / (to - from);
		let trough = Infinity,
			at = l;
		for (let i = l + 1; i < r; i++) {
			const cost = open[i] + Math.abs(i - target) * 0.087;
			if (cost < trough) {
				at = i;
				trough = cost;
			}
		}
		const radius = Math.max(4, Math.min(5, (r - l) * 0.56));
		for (
			let i = Math.max(0, Math.floor(at - radius));
			i < Math.min(at + radius, open.length);
			i++
		) {
			const strength = 1 - unit((Math.abs(at - i) - 1) / (radius - 1));
			const sound = unit(open[i] * 4 + dental[i]);
			open[i] *= 1 - strength * (labial ? 1 : 0.68);
			round[i] *= 1 - strength * 0.84;
			spread[i] *= 1 - strength * 0.86;
			dental[i] += ((labial ? 0 : 0.63 * sound) - dental[i]) * strength;
		}
	}
	// Keep the lips and jaw moving together around fast consonants. Preserve
	// true silence, including gaps between individual words.
	const maxStep = 14 / FPS;
	for (const curve of Object.values(track)) {
		const raw = curve.slice();
		for (let i = 0; i < curve.length; i++) {
			const mean =
				((raw[i - 2] ?? 0) +
					2 * (raw[i - 1] ?? 0) +
					3 * raw[i] +
					2 * (raw[i + 1] ?? 0) +
					(raw[i + 2] ?? 0)) /
				9;
			curve[i] = curve === open && !raw[i] ? 0 : mean;
		}
		// Preserve the timing of the closure. Anticipate rapid descents
		// and let a fast onset arrive slightly later, at most 4 frames.
		for (let i = 1; i < curve.length; i++) {
			curve[i] = Math.min(curve[i], curve[i - 1] + maxStep);
		}
		for (let i = curve.length - 2; i >= 0; i--) {
			curve[i] = Math.min(curve[i], curve[i + 1] + maxStep);
		}
	}
}

export function voiceTrack(buffer: Samples, script?: string): VoiceTrack {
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
	const track = {
		open: follow(jaw),
		round: follow(round),
		spread: follow(spread),
		dental: follow(dental)
	};
	if (script) guide(track, script);
	return track;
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
