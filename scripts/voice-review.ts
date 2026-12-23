import type { IncomingMessage, ServerResponse } from 'node:http';
import { mkdir, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import type { Plugin } from 'vite';
import { readNotes, readPicks, retakes } from '../src/lib/game/voice-review.ts';
import { voteEntries } from '../src/lib/game/voice-votes.ts';

// Opt-in handoff from this machine's development build. No server endpoint
// or local filesystem paths are shipped to the static Pages build.
export function voiceReview(): Plugin {
	return {
		name: 'dava-voice-review',
		apply: 'serve',
		configureServer(server) {
			server.middlewares.use('/__dava_voice_review', (req, res) => {
				void saveNotes(req, res);
			});
		}
	};
}

async function saveNotes(req: IncomingMessage, res: ServerResponse) {
	const host = req.headers.host || '';
	if (
		req.method !== 'POST' ||
		!['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress ?? '') ||
		!/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host) ||
		req.headers.origin !== 'http://' + host ||
		req.headers['content-type'] !== 'application/json'
	) {
		return res.writeHead(403).end();
	}
	try {
		const chunks: Buffer[] = [];
		let length = 0;
		for await (const part of req as AsyncIterable<Buffer>) {
			length += part.length;
			// Allow a maximum-length escaped note on every take and every ballot.
			if (length > 384 * 1024) return res.writeHead(413).end();
			chunks.push(part);
		}
		const review: unknown = JSON.parse(Buffer.concat(chunks).toString());
		// A tab opened before the comparison UI was released sends just the notes.
		const data = review && typeof review === 'object' ? review : {};
		const notes = readNotes('notes' in data ? data.notes : data);
		const picks = readPicks('picks' in data ? data.picks : undefined);
		const takes = [
			...retakes(notes, picks),
			...voteEntries('votes' in data ? data.votes : undefined)
		];
		if (!takes.length) return res.writeHead(400).end();
		const dir = join(homedir(), '.local', 'share', 'da-va', 'voice-reviews');
		await mkdir(dir, { recursive: true, mode: 0o700 });
		await writeFile(join(dir, Date.now() + '.json'), JSON.stringify(takes, null, 2) + '\n', {
			flag: 'wx',
			mode: 0o600
		});
		res.writeHead(201).end();
	} catch (e) {
		res.writeHead(e instanceof SyntaxError ? 400 : 500).end();
	}
}
