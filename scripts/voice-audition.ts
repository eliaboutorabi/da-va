import { mkdir, open, readFile, realpath, unlink } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join, sep } from 'node:path';
import { parseEnv } from 'node:util';

type Prompt = readonly [
	fighter: string,
	cue: string,
	variant: number,
	speaker: string,
	text: string
];

const original: Prompt[] = [
	['rostam', 'rival', 4, 'Adam', '[determined] نوبَتِ خوانِ هَفتُم اَست!'],
	['zahak', 'rival', 4, 'Callum', '[angry] آهَنگَر، زانو بِزَن!'],
	['anahita', 'intro', 4, 'Sarah', '[softly] صِدایِ آب را بِشنَو.'],
	['sudabeh', 'super', 4, 'Lily', '[shouts] دَر آتَش بِسوز!'],
	['ibn-sina', 'intro', 4, 'Brian', 'نَبضَت تُند می‌زَنَد.'],
	['div-e-sepid', 'super', 4, 'Harry', '[shouts] یَخ بِزَن!']
];

// These are the source performances behind the published file IDs, including
// replacement takes. Keep the Persian vowel marks, IPA and delivery tags intact.
const stock: Prompt[] = [
	['rostam', 'intro', 5, 'Brian', '[deep voice] به نامِ ایران!'],
	['rostam', 'intro', 6, 'Bill', '[shouts] بِه نامِ ایران!'],
	['rostam', 'rival', 5, 'Brian', '[deep voice] نوبتِ خوانِ هفتم است!'],
	['rostam', 'rival', 6, 'Bill', '[angry] نوبَتِ خانِ هَفتُم اَست!'],
	['rostam', 'rival', 7, 'George', '[growling] نوبَتِ خوانِ هَفتُم اَست!'],
	['rostam', 'rival', 8, 'Charlie', '[deep voice] [shouts] نوبتِ خانِ هَفْتُم اَست!'],
	['rostam', 'super', 5, 'Brian', '[roars] هَفت خان!'],
	['rostam', 'super', 6, 'Bill', '[shouts] هَفت‌خوان!'],
	['rostam', 'win', 5, 'Brian', '[deep voice] هَنوز ایستاده‌اَم.'],
	['rostam', 'win', 6, 'Bill', '[proudly] هَنوز ایستاده‌ام!'],
	['zahak', 'intro', 5, 'Callum', '[menacing] ترس را می‌بینم.'],
	['zahak', 'intro', 6, 'Callum', '[quietly] تَرس را می‌بینم.'],
	['zahak', 'rival', 5, 'Callum', '[sternly] آهَنگَر، زانو بِزَن!'],
	['zahak', 'rival', 6, 'Callum', '[shouts] آهَنگَر! زانو بِزَن!'],
	['zahak', 'super', 5, 'Callum', '[angry] بِدَرید!'],
	['zahak', 'super', 6, 'Callum', '[shouts] بِدَرید!'],
	['zahak', 'win', 5, 'Callum', '[firmly] تَخت از آنِ مَنَست!'],
	['zahak', 'win', 6, 'Callum', '[coldly] تَخت، اَز آنِ مَن اَست.'],
	['gordafarid', 'intro', 0, 'Alice', '[sternly] اَز این دِژ نِمی‌گُذَری.'],
	['gordafarid', 'intro', 5, 'Bella', '[defiant] اَز این دِژ نِمی‌گُذَری!'],
	['gordafarid', 'intro', 6, 'Laura', '[confidently] اَز این دِژ نِمی‌گُذَری.'],
	['gordafarid', 'rival', 0, 'Alice', '[confidently] نِیرَنگَت را می‌شِناسَم.'],
	['gordafarid', 'rival', 5, 'Bella', '[wryly] نِیرَنگَت را می‌شِناسَم!'],
	['gordafarid', 'rival', 6, 'Laura', '[angry] نِیرَنگَت را می‌شِناسَم.'],
	['gordafarid', 'super', 0, 'Alice', '[shouts] پَرواز کُن!'],
	['gordafarid', 'super', 5, 'Bella', '[commanding] پَرواز کُن!'],
	['gordafarid', 'super', 6, 'Laura', '[angry] پَرواز کُن!'],
	['gordafarid', 'win', 0, 'Alice', '[proudly] دِژ پابَرجاست!'],
	['gordafarid', 'win', 5, 'Bella', 'دِژ پا بَرجاست!'],
	['gordafarid', 'win', 6, 'Laura', '[confidently] دِژ، پابَرجاست!'],
	['ibn-sina', 'intro', 5, 'George', '[calmly] نَبضَت تُند می‌زَنَد.'],
	['ibn-sina', 'intro', 6, 'Daniel', '[concerned] نَبضَت تُند می‌زَنَد.'],
	['ibn-sina', 'rival', 5, 'George', '[calmly] هَر /ɢætˈɾe/، جَهانی‌ست.'],
	['ibn-sina', 'rival', 6, 'Daniel', 'هَر قَطرِه، جَهانی‌ست.'],
	['ibn-sina', 'super', 5, 'George', '[commanding] /næb.ze/ حَیات!'],
	['ibn-sina', 'super', 6, 'Daniel', '[shouts] نَبضِ حَیات!'],
	['ibn-sina', 'win', 5, 'George', '[confidently] دَردَت را شِناختَم.'],
	['ibn-sina', 'win', 6, 'Daniel', 'دَردَت را شِناختَم.'],
	['kaveh', 'intro', 0, 'Adam', '[angry] دیگَر بَس اَست!'],
	['kaveh', 'intro', 5, 'Chris', '[serious] دیگَر بَس اَست!'],
	['kaveh', 'intro', 6, 'Eric', '[shouts] دیگَر بَس اَست!'],
	['kaveh', 'rival', 0, 'Adam', '[angry] زَهّاک! پِسَرانَم را پَس بِدِه!'],
	['kaveh', 'rival', 5, 'Chris', '[angry] زَهّاک، پِسَرانَم را پَس بِدِه!'],
	['kaveh', 'rival', 6, 'Eric', '[shouts] زَهّاک! پِسَرانَم را پَس بِدِه!'],
	['kaveh', 'super', 0, 'Adam', '[shouts] بَرخیز، ایران!'],
	['kaveh', 'super', 5, 'Chris', '[triumphant] بَرخیز ایران!'],
	['kaveh', 'super', 6, 'Eric', '[shouts] بَرخیز، ایران!'],
	['kaveh', 'win', 0, 'Adam', '[proudly] این دِرَفش نِمی‌اُفتَد.'],
	['kaveh', 'win', 5, 'Chris', 'این دِرَفش نِمی‌اُفتَد!'],
	['kaveh', 'win', 6, 'Eric', '[defiant] این دِرَفش نِمی‌اُفتَد.'],
	['anahita', 'intro', 5, 'Sarah', '[warmly] صِدایِ آب را بِشْنو.'],
	['anahita', 'intro', 6, 'Matilda', '[calmly] صِدایِ آب را /ˈbeʃ.no/.'],
	['anahita', 'intro', 7, 'Sarah', 'صِدایِ آب را /ˈbeʃno/.'],
	['anahita', 'intro', 8, 'Bella', '[serious] صِدایِ آب را بِشْنُو!'],
	['anahita', 'rival', 5, 'Sarah', '[curious] ای حَکیم، آب را می‌شِناسی؟'],
	['anahita', 'rival', 6, 'Matilda', 'ای حَکیم، آب را می‌شناسی؟'],
	['anahita', 'super', 5, 'Sarah', '[shouts] خُروشِ رود!'],
	['anahita', 'super', 6, 'Matilda', '[commanding] خُروشِ رود!'],
	['anahita', 'win', 5, 'Sarah', '[warmly] رود راهَش را یافت.'],
	['anahita', 'win', 6, 'Matilda', 'رود، راهَش را یافت.'],
	['div-e-sepid', 'intro', 5, 'Charlie', '[deep voice] بویِ آدَمی می‌آیَد!'],
	['div-e-sepid', 'intro', 6, 'Roger', '[growling] بویِ آدَمی می‌آیَد.'],
	['div-e-sepid', 'rival', 5, 'Charlie', '[angry] رُستَم، گُورَت هَمین‌جاست!'],
	['div-e-sepid', 'rival', 6, 'Roger', '[menacing] رُستَم، گورَت هَمین جاست.'],
	['div-e-sepid', 'super', 5, 'Charlie', '[deep voice] [shouts] یَخ بِزَن!'],
	['div-e-sepid', 'super', 6, 'Roger', '[angry] یَخ بِزَن!'],
	['div-e-sepid', 'win', 5, 'Charlie', '[deep voice] کوه اَز جا نَرَفت.'],
	['div-e-sepid', 'win', 6, 'Roger', '[proudly] کوه اَز جا نَرَفت!'],
	['sudabeh', 'intro', 5, 'Lily', '[softly] به چَشمَم نِگاه کُن.'],
	['sudabeh', 'intro', 6, 'Lily', '[commanding] به چَشمَم نِگاه کُن!'],
	['sudabeh', 'rival', 5, 'Lily', '[mocking] زِرِه، دِل را نِمی‌پوشانَد.'],
	['sudabeh', 'rival', 6, 'Lily', '[wryly] زِرِه دِل را نِمی‌پوشانَد.'],
	['sudabeh', 'super', 5, 'Lily', '[angry] دَر آتَش بِسوز!'],
	['sudabeh', 'super', 6, 'Lily', '[shouts] دَر آتَش، بِسوز!'],
	['sudabeh', 'win', 5, 'Lily', '[smug] فَریبَم را خوردی.'],
	['sudabeh', 'win', 6, 'Lily', '[amused] فَریبَم را خُوردی!'],
	['sudabeh', 'win', 7, 'Lily', '[amused] /fæˈɾi.bæm ɾɒ/ [triumphant] خُوردی!'],
	['sudabeh', 'win', 8, 'Lily', '[slyly] فریبم‌ را [emphasis] خُوردی!'],
	['jamshid', 'intro', 0, 'George', '[regal, measured] جامِ مَن دُروغ نِمی\u200cگویَد.'],
	['jamshid', 'rival', 0, 'George', '[stern] اَکْوان، سایَه\u200cاَت را هَم می\u200cبینَم!'],
	['jamshid', 'super', 0, 'George', '[commanding] نَوروز، فَرا رِسید!'],
	['jamshid', 'win', 0, 'George', '[quiet pride] جَهان اَز نَو شِکُفت.'],
	['akvan', 'intro', 0, 'Callum', '[mischievous] زیرِ پایَت را نِگاه کُن!'],
	['akvan', 'rival', 0, 'Callum', '[taunting] شاه، کُدامِ ما را می\u200cبینی؟'],
	['akvan', 'super', 0, 'Callum', '[shouts] بُرو تا آسِمان!'],
	['akvan', 'win', 0, 'Callum', '[mocking] فُرودَت چِطُور بود؟'],
	['barbad', 'intro', 0, 'Chris', '[warmly] گوش کُن، این نَغمِه\u200cیِ توست.'],
	['barbad', 'rival', 0, 'Chris', '[playfully] خانُم، بِه سازِ مَن بِرَقص!'],
	['barbad', 'super', 0, 'Chris', '[shouts] هَفت خُسرَوانی!'],
	['barbad', 'win', 0, 'Chris', '[wryly] سازِ مَن حَرفِ آخَر را زَد.'],
	['fatemeh-khanum', 'intro', 0, 'Matilda', '[impatient] /sæbɾ kon/، چایَم سَرد نَشَوَد!'],
	['fatemeh-khanum', 'rival', 0, 'Matilda', '[teasing] باربَد جان، یِکی شاد بِزَن!'],
	['fatemeh-khanum', 'super', 0, 'Matilda', '[shocked shout] وای، سَماوَرَم!'],
	['fatemeh-khanum', 'win', 0, 'Matilda', '[gleefully] حالا یِک چایِ دیگَر!'],
	['ezhdeha', 'intro', 0, 'Adam', '[deep growl] نَفَسَم آتَش اَست.'],
	['ezhdeha', 'rival', 0, 'Adam', '[menacing] سیمُرغ، پَرَت را می\u200cسوزانَم!'],
	['ezhdeha', 'super', 0, 'Adam', '[commanding shout] زَمین، شُعلِه\u200cوَر شُو!'],
	['ezhdeha', 'win', 0, 'Adam', '[gravelly] خاکِستَر شُدی.'],
	['rudabeh', 'intro', 0, 'Bella', '[confidently] این گیسو، کَمَندِ مَن اَست.'],
	['rudabeh', 'rival', 0, 'Bella', '[boldly] شیر هَم بِه کَمَندَم می\u200cاُفتَد!'],
	['rudabeh', 'super', 0, 'Bella', '[fierce shout] بِه بَندَت می\u200cکِشَم!'],
	['rudabeh', 'win', 0, 'Bella', '[teasing] گِرِه را باز کُنَم؟'],
	['rudabeh', 'intro', 5, 'Alice', '[regal] این گیسو، کَمَندِ من است.'],
	['rudabeh', 'intro', 6, 'Alice', '[confident] این گیسو کَمَندِ مَنَست!'],
	['rudabeh', 'rival', 5, 'Alice', '[taunting] شیر هَم بِ\u200cکمندم می\u200cاُفتَد!'],
	['rudabeh', 'rival', 6, 'Laura', '[taunting] شیر هَم /be/ کَمَندَم می\u200cاُفتَد!'],
	['rudabeh', 'super', 5, 'Alice', '[angry, forceful] بِ\u200cبَندَت می\u200cکِشَم!'],
	['rudabeh', 'super', 6, 'Alice', '[fierce] /be bænˈdæt/ می\u200cکِشَم!'],
	['rudabeh', 'win', 5, 'Alice', '[with a wry smile] گِرِه را باز کُنَم؟'],
	['rudabeh', 'win', 6, 'Alice', '[teasing] گِرِه را باز کُنَم؟'],
	['simurgh', 'intro', 0, 'Sarah', '[majestic] اَز فَرازِ اَلبُرز آمَدِه\u200cاَم.'],
	['simurgh', 'rival', 0, 'Sarah', '[unafraid] آتَش بِه پَرِ مَن نِمی\u200cگیرَد.'],
	['simurgh', 'super', 0, 'Sarah', '[powerful shout] /tuː.fɒː.ne ɢɒːf/!'],
	['simurgh', 'win', 0, 'Sarah', '[serene] باد آرام گِرِفت.'],
	['manticore', 'intro', 0, 'Harry', '[snarls] بویِ خون می\u200cآیَد.'],
	['manticore', 'rival', 0, 'Harry', '[threatening] کَمَندَت به نیشَم نِمی\u200cرِسَد!'],
	['manticore', 'super', 0, 'Harry', '[roars] بارانِ زَهر!'],
	['manticore', 'win', 0, 'Harry', '[menacing] شِکارِ بَعدی کیست؟']
];

const model = 'eleven_v4';
const usage =
	'Use preview [fighter] or preview --catalog. To preview or render one take, supply fighter, cue and variant. Rendering one line can spend credits.';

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
	const [command = 'preview', fighter, cue, variant] = args;
	const preview = command === 'preview' || command === '--dry-run';
	if (args.length > 4 || (!preview && command !== 'render')) throw new AuditionError(usage);
	const matches =
		cue === undefined
			? fighter === '--catalog'
				? stock
				: original.filter(([id]) => fighter === undefined || id === fighter)
			: [...original, ...stock].filter(
					([id, line, n]) =>
						id === fighter && line === cue && (variant === undefined || String(n) === variant)
				);
	if (!matches.length) throw new AuditionError(usage);
	if (preview) {
		return [
			'Offline preview · ' + model + ' · fa',
			...matches.map(([id, line, n, speaker, text]) => {
				const label = n === 4 && cue === undefined ? id : id + '/' + line + '-' + n;
				return [label, speaker, text].join(' · ');
			})
		].join('\n');
	}
	// A render must specify one original shortcut or one exact catalog entry.
	if (matches.length !== 1 || (args.length !== 2 && args.length !== 4))
		throw new AuditionError(usage);
	const [id, line, n, speaker, text] = matches[0];
	const stem = n === 4 ? id : id + '-' + line + '-' + n;
	const folder = join(local.home, '.local/share/da-va/voice-auditions');
	await mkdir(folder, { recursive: true, mode: 0o700 });
	const dir = await realpath(folder);
	const project = await realpath(local.project);
	if (dir === project || dir.startsWith(project + sep))
		throw new AuditionError('Auditions must be outside the repository.');
	const output = join(dir, stem + '.mp3');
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
