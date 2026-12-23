// Run with Node 24 after replacing recordings.
// node scripts/voice-waves.ts [path/to/ffmpeg]
import { execFileSync } from 'node:child_process';
import { globSync, writeFileSync } from 'node:fs';
import { join, sep } from 'node:path';

const ffmpeg = process.argv[2] ?? 'ffmpeg';
const folder = join(import.meta.dirname, '../static/audio/fa');
const bars = 56;

function waveform(file: string) {
	const pcm = execFileSync(ffmpeg, [
		'-nostdin',
		'-v',
		'error',
		'-xerror',
		'-i',
		join(folder, file),
		'-ac',
		'1',
		'-ar',
		'16000',
		'-f',
		's16le',
		'pipe:1'
	]);
	const samples = pcm.length / 2;
	if (samples < bars) throw new Error(`Insufficient audio in ${file}`);
	const rms = Array.from({ length: bars }, (_, i) => {
		const start = Math.floor((i * samples) / bars);
		const end = Math.floor(((i + 1) * samples) / bars);
		let power = 0;
		for (let j = start; j < end; j++) power += pcm.readInt16LE(j * 2) ** 2;
		return Math.sqrt(power / (end - start));
	});
	// Normalize against the 95th percentile so a plosive cannot flatten
	// an entire phrase. A gentle curve preserves quieter syllables.
	const peak = Math.max(1, rms.toSorted((a, b) => a - b)[Math.ceil(bars * 0.95) - 1]);
	return rms
		.map((volume) => (1 + Math.round(34 * Math.min(1, volume / peak) ** 0.72)).toString(36))
		.join('');
}

const files = globSync('*/*.mp3', { cwd: folder }).sort();
if (!files.length) throw new Error('No voice recordings found');
const waves = Object.fromEntries(
	files.map((file) => [file.slice(0, -4).split(sep).join('/'), waveform(file)])
);
writeFileSync(
	join(import.meta.dirname, '../src/lib/game/voice-waves.json'),
	JSON.stringify(waves, null, '\t') + '\n'
);
console.log(`Generated ${files.length} voice waveforms.`);
