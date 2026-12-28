// A short metallic ping for the instant of release. Split, inharmonic
// partials die away at different rates, like a tap against a bronze rim.
// Render once per audio context, with no network fetch or live oscillators.
const cache = new WeakMap<BaseAudioContext, AudioBuffer>();
const modes = [
	// frequency (Hz), gain, decay (seconds)
	[934, 0.23, 0.103],
	[941, 0.16, 0.115],
	[1850, 0.21, 0.067],
	[2554, 0.16, 0.049],
	[3330, 0.18, 0.038],
	[4147, 0.086, 0.026],
	[5800, 0.061, 0.009]
];

export function weaponRing(ctx: BaseAudioContext) {
	const previous = cache.get(ctx);
	if (previous) return previous;
	const hz = 24000;
	const sample = ctx.createBuffer(1, hz / 2, hz);
	const pcm = sample.getChannelData(0);
	for (const [pitch, gain, decay] of modes) {
		const speed = (2 * Math.PI * pitch) / hz;
		const loss = Math.exp(-1 / (decay * hz));
		let amp = gain;
		for (let i = 0; i < pcm.length; i++) {
			pcm[i] += amp * Math.sin(speed * i) * Math.min(1, i / 30, (pcm.length - i) / 600);
			amp *= loss;
		}
	}
	cache.set(ctx, sample);
	return sample;
}
