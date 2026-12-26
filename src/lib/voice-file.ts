// Bound each attempt, not the match. A failed opening leaves the match
// waiting for the player's retry/skip decision instead of losing a cue.
const attemptMs = 12_000;

export async function readVoiceFile(
	url: string,
	signal: AbortSignal,
	priority: RequestPriority,
	reload = false
) {
	try {
		const response = await fetch(url, {
			signal,
			priority,
			cache: reload ? 'reload' : 'default'
		});
		if (response.ok) return await response.arrayBuffer();
	} catch {
		// The decoder can retry the same take without the HTTP cache.
	}
	return undefined;
}

// A service worker or audio decoder can stall even after a request is
// cancelled. Only a result from the current attempt is allowed to play.
export async function decodeVoiceFile(
	ctx: AudioContext,
	url: string,
	signal: AbortSignal,
	priority: RequestPriority,
	prefetch?: Promise<ArrayBuffer | undefined>
) {
	for (let attempt = 0; attempt < 2 && !signal.aborted; attempt++) {
		const controller = new AbortController();
		const abort = () => controller.abort();
		signal.addEventListener('abort', abort, { once: true });
		const timer = setTimeout(abort, attemptMs);
		const deadline = new Promise<undefined>((resolve) => {
			controller.signal.addEventListener('abort', () => resolve(undefined), { once: true });
		});
		const decode = async () => {
			const bytes =
				!attempt && prefetch
					? await prefetch
					: await readVoiceFile(url, controller.signal, priority, attempt > 0);
			if (bytes && !controller.signal.aborted) return ctx.decodeAudioData(bytes);
		};
		try {
			const buffer = await Promise.race([decode(), deadline]);
			if (buffer) return buffer;
		} catch {
			// Treat an invalid/truncated MP3 like a failed transfer.
		} finally {
			clearTimeout(timer);
			signal.removeEventListener('abort', abort);
		}
	}
	return undefined;
}
