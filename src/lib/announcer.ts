import { decodeVoiceFile } from './voice-file';
import type { ArenaEcho } from './echo';
import type { FighterId } from './game/types';

type Call = 'fight' | FighterId;
type Clip = { loading: Promise<AudioBuffer | undefined>; buffer?: AudioBuffer };

// Bump when replacing the menu reads. Keep match and victory audio cached.
const selectionRevision = 2;

// The announcer never takes over a fighter's subtitle or facial rig.
// Keep the match calls separate from the short, reusable menu recordings.
export class Announcer {
	private calls = new Map<Call, Clip>();
	private names = new Map<FighterId, Promise<AudioBuffer | undefined>>();
	private pending?: ReturnType<typeof setTimeout>;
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

	// Let a fast scroll settle before speaking. The menu sound itself plays immediately.
	select(
		id: FighterId,
		output: GainNode,
		echo: ArenaEcho | undefined,
		duck: (seconds: number) => void
	) {
		this.stop();
		const generation = this.generation;
		this.pending = setTimeout(() => {
			this.pending = undefined;
			let clip = this.names.get(id);
			if (!clip) {
				clip = decodeVoiceFile(
					this.ctx,
					`./audio/selection/${id}.mp3?v=${selectionRevision}`,
					this.signal,
					'high'
				);
				this.names.set(id, clip);
			}
			void clip.then((buffer) => {
				if (!buffer) {
					if (this.names.get(id) === clip) this.names.delete(id);
					return;
				}
				if (this.signal.aborted || generation !== this.generation || document.hidden) return;
				duck(buffer.duration);
				this.start(buffer, output, this.ctx.currentTime, 0.9, echo, 0.8);
			});
		}, 135);
	}

	private start(
		buffer: AudioBuffer,
		output: GainNode,
		when: number,
		volume: number,
		echo: ArenaEcho | undefined,
		room: number
	) {
		const source = this.ctx.createBufferSource();
		const level = this.ctx.createGain();
		this.source = source;
		this.level = level;
		source.buffer = buffer;
		level.gain.value = volume;
		source.connect(level).connect(output);
		echo?.accent(level, output, room);
		source.onended = () => {
			if (this.source === source) {
				this.source = undefined;
				this.level = undefined;
			}
		};
		source.start(when);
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
			this.start(
				buffer,
				output,
				when,
				key === 'fight' ? 0.87 : 0.96,
				echo,
				key === 'fight' ? 1.35 : 1.15
			);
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
		clearTimeout(this.pending);
		this.pending = undefined;
		if (!this.source) return;
		const now = this.ctx.currentTime;
		this.level?.gain.setTargetAtTime(0, now, 0.006);
		this.source.stop(now + 0.03);
		this.source = undefined;
		this.level = undefined;
	}
}
