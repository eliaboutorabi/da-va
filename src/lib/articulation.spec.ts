import { expect, test } from 'vitest';
import { sampleVoice, voiceTrack } from './articulation';
import { FPS } from './game/combat';

function recording(hz: number, volume: number, rate = 44100) {
	const samples = Float32Array.from({ length: rate }, (_, i) =>
		i < rate / 4 || i >= (3 * rate) / 4 ? 0 : volume * Math.sin((2 * Math.PI * hz * i) / rate)
	);
	return voiceTrack({ sampleRate: rate, duration: 1, getChannelData: () => samples });
}

test('the spectral balance changes lip shape independently of the jaw', () => {
	const round = sampleVoice(recording(300, 0.24), 0.5);
	const wide = sampleVoice(recording(2200, 0.24), 0.5);
	const hiss = sampleVoice(recording(6000, 0.24), 0.5);
	expect(round.round).toBeGreaterThan(0.8);
	expect(round.spread).toBeLessThan(0.2);
	expect(wide.spread).toBeGreaterThan(0.8);
	expect(wide.round).toBeLessThan(0.2);
	expect(hiss.dental).toBeGreaterThan(0.8);
	expect(hiss.open).toBeLessThan(wide.open);
});

test('quiet and loud performances have comparable range and close on silence', () => {
	const loud = recording(920, 0.63, 48000);
	const quiet = recording(920, 0.091, 22050);
	for (const clip of [loud, quiet, recording(6000, 0)]) {
		for (const curve of Object.values(clip)) {
			expect(curve).toHaveLength(FPS);
			expect(Math.min(...curve)).toBeGreaterThanOrEqual(0);
			expect(Math.max(...curve)).toBeLessThanOrEqual(1);
			expect(curve[0]).toBe(0);
			expect(curve[FPS - 1]).toBe(0);
		}
	}
	expect(sampleVoice(loud, 0.5).open).toBeCloseTo(sampleVoice(quiet, 0.5).open, 1);
});

test('sub-frame sampling respects playback rate, silent pre-roll and the end of the take', () => {
	const track = recording(370, 0.19);
	const k = FPS / 4 - 1;
	const rate = 1.09;
	const elapsed = (k + 0.5) / FPS / rate;
	const sample = sampleVoice(track, elapsed * rate);
	for (const key of Object.keys(sample) as (keyof typeof sample)[]) {
		expect(sample[key]).toBeCloseTo((track[key][k] + track[key][k + 1]) / 2);
	}
	const rest = { open: 0, round: 0, spread: 0, dental: 0 };
	expect(sampleVoice(track, -0.02)).toEqual(rest);
	expect(sampleVoice(track, 1.12)).toEqual(rest);
	expect(sampleVoice(recording(300, 0), 0.52)).toEqual(rest);
});
