import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { audition } from './voice-audition.ts';

type Local = Parameters<typeof audition>[1];
const actor = ['render', 'rostam'];
const base = 'https://api.elevenlabs.io/';
const premade = { name: 'Adam - Example', category: 'premade', voice_id: 'sample1' };
const model = {
	model_id: 'eleven_v4',
	can_do_text_to_speech: true,
	languages: [{ language_id: 'fa' }]
};

// Every directory, environment value and HTTP response belongs to a disposable fixture.
async function fixture(t: TestContext) {
	const root = await mkdtemp(join(tmpdir(), 'audition-'));
	t.after(() => rm(root, { force: true, recursive: true }));
	const project = join(root, 'repo');
	const home = join(root, 'home');
	const folder = join(home, '.local/share/da-va/voice-auditions');
	const output = join(folder, 'rostam.mp3');
	await mkdir(project);
	const calls: { url: string; init: RequestInit }[] = [];
	const api = {
		models: [model],
		voices: [premade, { ...premade, category: 'cloned', voice_id: 'skip' }],
		render: () => new Response('fixture', { headers: { 'content-type': 'audio/mpeg' } })
	};
	const local: Local = {
		env: { ELEVENLABS_API_KEY: 'mock' },
		home,
		project,
		fetch: (url, init) => {
			calls.push({ url, init });
			if (url === base + 'v1/models') return Promise.resolve(Response.json(api.models));
			if (url === base + 'v2/voices?page_size=100')
				return Promise.resolve(Response.json({ voices: api.voices }));
			assert.equal(url, base + 'v1/text-to-speech/sample1?output_format=mp3_44100_128');
			return Promise.resolve(api.render());
		}
	};
	return { local, output, folder, calls, api };
}

await test('preview lists all six prompts offline and only one valid render target is accepted', async (t) => {
	const { local, folder, calls } = await fixture(t);
	Object.defineProperty(local.env, 'ELEVENLABS_API_KEY', {
		get: () => assert.fail('Unexpected credential lookup')
	});
	const preview = await audition([], local);
	assert.equal(preview.split('\n').length, 7);
	assert.match(await audition(['--dry-run', 'ibn-sina'], local), /Brian · نَبضَت/);
	for (const args of [
		['render'],
		['render', '../other'],
		['render', 'rostam', 'zahak'],
		['render', '--catalog'],
		['render', 'rostam', 'rival'],
		['render', 'rostam', 'rival', '9'],
		['render', 'rostam', 'rival', '05'],
		['render', 'rostam', 'rival', '5', '6'],
		['render', 'zahak', 'rival', '8'],
		['render', 'kaveh', '../intro', '0'],
		['--key', 'dummy']
	])
		await assert.rejects(audition(args, local), /Use preview/);
	assert.equal(calls.length, 0);
	assert.equal(existsSync(folder), false);
});

await test('all 118 stock performances are individually addressable offline by published ID', async (t) => {
	const { local, folder, calls } = await fixture(t);
	Object.defineProperty(local.env, 'ELEVENLABS_API_KEY', {
		get: () => assert.fail('Unexpected credential lookup')
	});
	const rows = (await audition(['preview', '--catalog'], local)).split('\n').slice(1);
	assert.equal(rows.length, 118);
	const fighters = [
		'rostam',
		'zahak',
		'gordafarid',
		'ibn-sina',
		'kaveh',
		'anahita',
		'div-e-sepid',
		'sudabeh',
		'jamshid',
		'akvan',
		'barbad',
		'fatemeh-khanum',
		'ezhdeha',
		'rudabeh',
		'simurgh',
		'manticore'
	];
	for (const fighter of fighters) {
		for (const cue of ['intro', 'rival', 'super', 'win']) {
			const variants = fighters.indexOf(fighter) < 8 ? ['5', '6'] : ['0'];
			if (fighter === 'kaveh' || fighter === 'gordafarid') variants.push('0');
			if (fighter === 'rudabeh') variants.push('5', '6');
			if (['rostam/rival', 'anahita/intro', 'sudabeh/win'].includes(fighter + '/' + cue))
				variants.push('7', '8');
			for (const variant of variants) {
				const preview = await audition(['preview', fighter, cue, variant], local);
				const row = rows.find((line) =>
					line.startsWith(fighter + '/' + cue + '-' + variant + ' · ')
				);
				assert.ok(row);
				assert.equal(preview.split('\n')[1], row);
			}
		}
	}
	assert.ok(rows.includes('ibn-sina/rival-5 · George · [calmly] هَر /ɢætˈɾe/، جَهانی‌ست.'));
	assert.ok(rows.includes('gordafarid/super-0 · Alice · [shouts] پَرواز کُن!'));
	assert.ok(rows.includes('anahita/intro-7 · Sarah · صِدایِ آب را /ˈbeʃno/.'));
	assert.deepEqual(
		rows.filter((line) => line.startsWith('sudabeh/win-')),
		[
			'sudabeh/win-5 · Lily · [smug] فَریبَم را خوردی.',
			'sudabeh/win-6 · Lily · [amused] فَریبَم را خُوردی!',
			'sudabeh/win-7 · Lily · [amused] /fæˈɾi.bæm ɾɒ/ [triumphant] خُوردی!',
			'sudabeh/win-8 · Lily · [slyly] فریبم‌ را [emphasis] خُوردی!'
		]
	);
	assert.equal(calls.length, 0);
	assert.equal(existsSync(folder), false);
});

await test('one targeted render uses the corrected prompt and reserves its own filename', async (t) => {
	const { local, output, folder, calls, api } = await fixture(t);
	api.voices = [{ ...premade, name: 'Brian - Example' }];
	const target = ['render', 'rostam', 'rival', '5'];
	await audition(target, local);
	assert.equal(await readFile(join(folder, 'rostam-rival-5.mp3'), 'utf8'), 'fixture');
	assert.equal(existsSync(output), false);
	await assert.rejects(audition(target, local), /existing audition/);
	assert.deepEqual(
		calls.map(({ init }) => init.method),
		['GET', 'GET', 'POST']
	);
	const body = calls[2].init.body;
	assert.ok(typeof body === 'string');
	assert.deepEqual(JSON.parse(body), {
		text: '[deep voice] نوبتِ خوانِ هفتم است!',
		language_code: 'fa',
		model_id: 'eleven_v4'
	});
});

await test('render sends one fixed Persian prompt with redirects disabled and refuses overwrite before any request', async (t) => {
	const { local, output, calls } = await fixture(t);
	await audition(actor, local);
	assert.equal(await readFile(output, 'utf8'), 'fixture');
	await assert.rejects(audition(actor, local), /existing audition/);
	await assert.rejects(audition(['render', 'rostam', 'rival', '4'], local), /existing audition/);
	assert.deepEqual(
		calls.map(({ init }) => init.method),
		['GET', 'GET', 'POST']
	);
	for (const { init } of calls) {
		assert.equal(init.redirect, 'error');
		assert.equal(new Headers(init.headers).get('xi-api-key'), 'mock');
	}
	const body = calls[2].init.body;
	assert.ok(typeof body === 'string');
	assert.deepEqual(JSON.parse(body), {
		text: '[determined] نوبَتِ خوانِ هَفتُم اَست!',
		language_code: 'fa',
		model_id: 'eleven_v4'
	});
});

await test('key discovery respects environment, project overrides and home fallback', async (t) => {
	const { local, output, calls } = await fixture(t);
	const config = join(local.home, '.config/da-va');
	await mkdir(config, { recursive: true });
	const files = [
		join(local.project, '.env.local'),
		join(local.project, '.env'),
		join(config, 'elevenlabs.key')
	];
	await writeFile(files[0], 'ELEVENLABS_API_KEY="local" # fixture');
	await writeFile(files[1], 'ELEVENLABS_API_KEY=project');
	await writeFile(files[2], 'fallback\n');
	for (const [i, expected] of ['mock', 'local', 'project', 'fallback'].entries()) {
		await audition(actor, local);
		assert.equal(new Headers(calls.at(-1)?.init.headers).get('xi-api-key'), expected);
		await rm(output);
		if (i === 0) delete local.env.ELEVENLABS_API_KEY;
		else await rm(files[i - 1]);
	}
	await assert.rejects(audition(actor, local), /No local ElevenLabs key/);
	assert.equal(existsSync(output), false);
});

await test('unsupported models, private voices and unsafe voice IDs never reach synthesis', async (t) => {
	const { local, calls, api, output } = await fixture(t);
	api.models = [];
	await assert.rejects(audition(actor, local), /unavailable/);
	api.models = [model];
	for (const voices of [
		[{ ...premade, category: 'cloned' }],
		[premade, premade],
		[{ ...premade, voice_id: '../other' }]
	]) {
		api.voices = voices;
		await assert.rejects(audition(actor, local), /premade/);
	}
	assert.equal(existsSync(output), false);
	assert.ok(calls.every(({ init }) => init.method === 'GET'));
});

await test('an API error or a non-audio response releases the output without printing the response', async (t) => {
	const { local, api, output } = await fixture(t);
	api.render = () => new Response('do not print', { status: 403 });
	await assert.rejects(audition(actor, local), { message: 'ElevenLabs returned HTTP 403.' });
	api.render = () => Response.json({ message: 'do not print' });
	await assert.rejects(audition(actor, local), /did not return an MP3/);
	assert.equal(existsSync(output), false);
});

await test('a symlink into the project cannot redirect an audition into the game', async (t) => {
	const { local, folder, calls } = await fixture(t);
	await mkdir(join(local.home, '.local/share/da-va'), { recursive: true });
	await symlink(local.project, folder, 'dir');
	await assert.rejects(audition(actor, local), /outside the repository/);
	assert.equal(calls.length, 0);
});
