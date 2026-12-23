// A pair of slightly detuned, plucked strings. The two delay loops model the
// loss of upper partials on successive round trips. Re-pitch the same course
// in the mixer so a seven-note attack allocates only one sample.
const samples = new WeakMap<BaseAudioContext, AudioBuffer>();

export function barbat(ctx: BaseAudioContext) {
	const cached = samples.get(ctx);
	if (cached) return cached;
	const hz = 24000;
	const sample = ctx.createBuffer(1, hz, hz);
	const pcm = sample.getChannelData(0);
	let seed = 371;
	for (const period of [122, 123]) {
		const string = new Float32Array(period);
		let last = 0,
			mean = 0;
		for (let i = 0; i < period; i++) {
			seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
			const point = i / period;
			const triangle = Math.min(point / 0.23, (1 - point) / 0.77);
			last = last * 0.68 + 0.32 * (seed / 2147483648 - 1);
			string[i] = triangle + 0.41 * last;
			mean += string[i] / period;
		}
		for (let i = 0; i < period; i++) string[i] -= mean;
		let previous = string[period - 1];
		const delay = period === 122 ? 0 : 74;
		for (let i = delay; i < pcm.length; i++) {
			const j = (i - delay) % period;
			const value = string[j];
			string[j] = 0.488 * (value + previous);
			previous = value;
			pcm[i] += 0.63 * value * Math.min(1, (i - delay) / 36, (pcm.length - i) / 1600);
		}
	}
	samples.set(ctx, sample);
	return sample;
}
