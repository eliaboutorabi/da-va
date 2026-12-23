import { mkdir, open, readFile, realpath, unlink } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join, sep } from 'node:path';
import { parseEnv } from 'node:util';

const lines = [
	['rostam', 'Adam', '[determined] نوبَتِ خوانِ هَفتُم اَست!'],
	['zahak', 'Callum', '[angry] آهَنگَر، زانو بِزَن!'],
	['anahita', 'Sarah', '[softly] صِدایِ آب را بِشنَو.'],
	['sudabeh', 'Lily', '[shouts] دَر آتَش بِسوز!'],
	['ibn-sina', 'Brian', 'نَبضَت تُند می‌زَنَد.'],
	['div-e-sepid', 'Harry', '[shouts] یَخ بِزَن!']
] as const;
const model = 'eleven_v4';
const usage = 'Use preview [fighter] or render <fighter>. Rendering one line can spend credits.';

type Local = {
	project: string;
	home: string;
	env: Record<string, string | undefined>;
	fetch: (url: string, init: RequestInit) => Promise<Response>;
};

// Never print file contents, supplied arguments, provider responses or raw exceptions.
class AuditionError extends Error {}

async function optionalFile(path: string) {
	try {
		return await readFile(path, 'utf8');
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === 'ENOENT') return '';
		throw new AuditionError('Unable to read a local credentials file.');
	}
}

async function credentials({ env, project, home }: Local) {
	const direct = env.ELEVENLABS_API_KEY?.trim();
	if (direct) return direct;
	for (const name of ['.env.local', '.env']) {
		const value = parseEnv(await optionalFile(join(project, name))).ELEVENLABS_API_KEY?.trim();
		if (value) return value;
	}
	const value = (await optionalFile(join(home, '.config/da-va/elevenlabs.key'))).trim();
	if (!value) throw new AuditionError('No local ElevenLabs key found. See docs/voice-audition.md.');
	return value;
}

type Model = {
	model_id: string;
	can_do_text_to_speech: boolean;
	languages: { language_id: string }[];
};
type Voice = { voice_id: string; category: string; name: string };

async function synthesize(local: Local, speaker: string, text: string) {
	const key = await credentials(local);
	async function request(path: string, body?: string) {
		const response = await local.fetch('https://api.elevenlabs.io/' + path, {
			method: body ? 'POST' : 'GET',
			headers: { 'xi-api-key': key, ...(body && { 'Content-Type': 'application/json' }) },
			redirect: 'error',
			signal: AbortSignal.timeout(60_000),
			body
		});
		if (!response.ok) throw new AuditionError('ElevenLabs returned HTTP ' + response.status + '.');
		return response;
	}

	const models = (await (await request('v1/models')).json()) as Model[];
	const available = models.some(
		(m) =>
			m.model_id === model &&
			m.can_do_text_to_speech &&
			m.languages?.some((l) => l.language_id === 'fa')
	);
	if (!available) throw new AuditionError('Persian speech is unavailable for ' + model + '.');

	const { voices } = (await (await request('v2/voices?page_size=100')).json()) as {
		voices: Voice[];
	};
	const matches = voices.filter(
		(v) => v.category === 'premade' && v.name.split(' - ')[0] === speaker
	);
	const id = matches.length === 1 ? matches[0].voice_id : undefined;
	if (typeof id !== 'string' || !/^[A-Za-z0-9_-]+$/.test(id))
		throw new AuditionError('No unique premade voice found for ' + speaker + '.');

	const response = await request(
		'v1/text-to-speech/' + id + '?output_format=mp3_44100_128',
		JSON.stringify({ text, language_code: 'fa', model_id: model })
	);
	if (!/^audio\/(mpeg|mp3)(;|$)/i.test(response.headers.get('content-type') ?? ''))
		throw new AuditionError('ElevenLabs did not return an MP3.');
	const audio = new Uint8Array(await response.arrayBuffer());
	if (!audio.length) throw new AuditionError('Empty audio response.');
	return audio;
}

export async function audition(args: string[], local: Local) {
	const [command = 'preview', id] = args;
	const chosen = lines.find(([name]) => name === id);
	if (args.length > 2 || (id !== undefined && !chosen)) throw new AuditionError(usage);
	if (command === 'preview' || command === '--dry-run') {
		return [
			'Offline preview · ' + model + ' · fa',
			...(chosen ? [chosen] : lines).map((line) => line.join(' · '))
		].join('\n');
	}
	if (command !== 'render' || !chosen) throw new AuditionError(usage);

	const [fighter, speaker, text] = chosen;
	const folder = join(local.home, '.local/share/da-va/voice-auditions');
	await mkdir(folder, { recursive: true, mode: 0o700 });
	const dir = await realpath(folder);
	const project = await realpath(local.project);
	if (dir === project || dir.startsWith(project + sep))
		throw new AuditionError('Auditions must be outside the repository.');
	const output = join(dir, fighter + '.mp3');
	// Reserve the name before contacting the service. Two simultaneous runs
	// for the same line must not both spend credits.
	const file = await open(output, 'wx', 0o600).catch((error: NodeJS.ErrnoException) => {
		if (error.code === 'EEXIST')
			throw new AuditionError('Move the existing audition before rendering again.');
		throw error;
	});
	try {
		await file.writeFile(await synthesize(local, speaker, text));
	} catch (error) {
		await unlink(output);
		throw error;
	} finally {
		await file.close();
	}
	return 'Saved ' + output;
}

if (import.meta.main) {
	try {
		console.log(
			await audition(process.argv.slice(2), {
				project: join(import.meta.dirname, '..'),
				home: homedir(),
				env: process.env,
				fetch
			})
		);
	} catch (error) {
		console.error(
			error instanceof AuditionError
				? error.message
				: 'Audition failed. Check file permissions and network access.'
		);
		process.exitCode = 1;
	}
}
