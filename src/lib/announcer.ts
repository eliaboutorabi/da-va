import { decodeVoiceFile } from './voice-file';
import type { ArenaEcho } from './echo';
import type { FighterId } from './game/types';

type Call = 'fight' | FighterId;
type Clip = { loading: Promise<AudioBuffer | undefined>; buffer?: AudioBuffer };

// The announcer never takes over a fighter's subtitle or facial rig.
// Keep only the starting call and the two possible match winners.
export class Announcer {
	private calls = new Map<Call, Clip>();
	private source?: AudioBufferSourceNode;
	private level?: GainNode;
	private generation = 0;

	constructor(
		private readonly ctx: AudioContext,
		private readonly signal: AbortSignal
	) {}

	prepare(first: FighterId, second: FighterId) {
		const calls = new Set<Call>(['fight', first, second]);
		for (const key of this.calls.keys()) if (!calls.has(key)) this.calls.delete(key);
		for (const key of calls) {
			if (this.calls.has(key)) continue;
			const clip: Clip = {
				loading: decodeVoiceFile(
					this.ctx,
					'./audio/announcer/' + key + '.mp3',
					this.signal,
					key === 'fight' ? 'high' : 'low'
				)
			};
			this.calls.set(key, clip);
			void clip.loading.then((buffer) => {
				clip.buffer = buffer;
				if (!buffer && this.calls.get(key) === clip) this.calls.delete(key);
			});
		}
		// The intro can be skipped on the very first frame. Only the
		// opening call is on that critical path. Victory loads in parallel.
		return this.calls.get('fight')?.loading;
	}

	play(key: Call, output: GainNode, echo?: ArenaEcho, delay = 0) {
		this.stop();
		const generation = this.generation;
		const when = this.ctx.currentTime + delay;
		const clip = this.calls.get(key);
		if (!clip) return;
		const schedule = (buffer?: AudioBuffer) => {
			// A late cue must not leak into a rematch, pause, or attack.
			if (!buffer || generation !== this.generation || this.signal.aborted) return;
			const source = this.ctx.createBufferSource();
			const level = this.ctx.createGain();
			this.source = source;
			this.level = level;
			source.buffer = buffer;
			level.gain.value = key === 'fight' ? 0.87 : 0.96;
			source.connect(level).connect(output);
			echo?.accent(level, output, key === 'fight' ? 1.35 : 1.15);
			source.onended = () => {
				if (this.source === source) {
					this.source = undefined;
					this.level = undefined;
				}
			};
			source.start(when);
		};
		// Schedule the decoded opening synchronously. The renderer can keep
		// the JS thread occupied well past the scheduled audio time.
		if (clip.buffer) schedule(clip.buffer);
		else
			void clip.loading.then((buffer) => {
				if (this.ctx.currentTime <= when + 0.2) schedule(buffer);
			});
	}

	stop() {
		this.generation++;
		if (!this.source) return;
		const now = this.ctx.currentTime;
		this.level?.gain.setTargetAtTime(0, now, 0.006);
		this.source.stop(now + 0.03);
		this.source = undefined;
		this.level = undefined;
	}
}
