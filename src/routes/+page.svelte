<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { resolve } from '$app/paths';
	import { portrait } from './portrait';
	import {
		ChevronLeft,
		ChevronRight,
		Volume2,
		VolumeX,
		AudioLines,
		Check,
		Headphones,
		Pencil,
		Layers,
		Flag,
		Copy,
		Download,
		Save,
		RotateCw,
		Rotate3d,
		Square,
		Maximize,
		Minimize,
		Gamepad2,
		Users,
		Cpu,
		Target,
		Swords,
		Pause,
		X,
		Keyboard,
		Play,
		BookOpen
	} from '@lucide/svelte';
	import { performances } from '../lib/game/performances';
	import waves from '../lib/game/voice-waves.json';
	import { GameAudio, hasRecording, variants } from '../lib/audio';
	import {
		ballotReport,
		trialPicks,
		readVotes,
		votesKey,
		voteReport,
		type Vote,
		type Votes
	} from '../lib/game/voice-votes';
	import {
		eleven,
		defaultVariant,
		lineNames,
		lines,
		noteKey,
		picksKey,
		readNotes,
		readPicks,
		reviewKey,
		storageKey,
		maxNote,
		report,
		variantNames,
		type Notes,
		type Picks,
		type Take,
		type Variant
	} from '../lib/game/voice-review';
	import {
		createMatch,
		stringPrompt,
		AIR_RECOVERY_COST,
		step,
		FIRST_INTRO_FRAMES,
		READY_FRAMES,
		type Battle
	} from '../lib/game/combat';
	import {
		drillNames,
		drills,
		followUp,
		comboRoute,
		practicePair,
		replenish,
		spar
	} from '../lib/game/training';
	import { createCpu } from '../lib/game/cpu';
	import { FightClock } from '../lib/game/clock';
	import { directionPad, directions } from '../lib/game/stick';
	import { Input, bindings, keys, type Command } from '../lib/game/input';
	import { drawFighters } from '../lib/game/draw';
	import { finales, technique, type Bearing } from '../lib/game/techniques';
	import { bearings, buttons, directionNames, forms } from '../lib/game/strings';
	import { releaseWeapon, weaponEffects } from '../lib/game/weapon-charge';
	import { weapons } from '../lib/game/moves';
	import {
		ids,
		type FighterId,
		type Side,
		type Controls,
		type Difficulty
	} from '../lib/game/types';
	import { arenas } from '../lib/game/arenas';
	import { dialogue } from '../lib/game/dialogue';
	import { roster } from '../lib/game/roster';
	import type { createArena } from '../lib/render/arena';
	const sides = [0, 1] as const;
	const order = [ids[0], ids[2], ids[3], ids[1], ...ids.slice(4)];
	const lessons = [
		[
			'خیز',
			'جلو را دو بار بزن. از نزدیک خیز برمی‌داری و از دور می‌دوی. بعد از پرتاب حریف هم می‌توانی دنبالش بدوی. برای توقف، عقب یا دفاع را بگیر.'
		],
		[
			'گام به پهلو',
			'پایین را دو بار بزن تا به دوربین نزدیک شوی، یا بالا را دو بار بزن تا به عمق میدان بروی. از مسیر حملهٔ مستقیم کنار برو و همان لحظه پاسخ بده. مراقب زیرپا و لگد چرخشی باش.'
		],
		[
			'جا خالی دادن',
			'درست پیش از ضربه یا پرتاب، عقب را دو بار بزن. وقتی حلقه روشن شد، مشت یا ویژه بزن. از زیرپا، دام و ضربهٔ نهایی نمی‌توان این‌طور گریخت.'
		],
		[
			'پاسخ کوبنده',
			'اگر ضربهٔ حریف به خطا رفت، پیش از آنکه دوباره گارد بگیرد با مشت یا لگد پاسخ بده تا آسیب بیشتری ببیند.'
		],
		[
			'ضربه در خیز',
			'در حال دویدن با مشت، لگد یا سلاح زنجیره‌ای را شروع کن و با دکمهٔ روشن‌شده ادامه بده. برای پرتاب به حریف نزدیک شو. با ویژه، فن رو به جلو را اجرا کن.'
		],
		[
			'ضربه‌های پی‌درپی',
			'جهت را رها کن. دو بار مشت بزن. به محض برخورد ضربهٔ دوم، با مشت سوم حریف را به هوا بفرست. پیش از فرودش دو مشت دیگر بزن.'
		],
		[
			'تغییر ضربه',
			'دو مشت را با دو لگد ادامه بده، یا بعد از مشت دوم سلاح بکش و با فن ویژه کار را تمام کن. برای لگد چرخشی دو بار پشت سر هم لگد بزن.'
		],
		['پرش مورب', 'بالا و جلو یا عقب را با هم نگه دار. برای پرش کوتاه به جلو، بالا را زود رها کن.'],
		[
			'دفاع',
			'عقب را نگه دار تا ضربه‌های بالا و میانی را بگیری. برای مهار زیرپا، پایین و عقب را هم‌زمان نگه دار.'
		],
		['پرتاب به هوا', 'پایین + مشت. حریف را در هوا با سلاح، لگد یا مشت مستقیم بگیر.'],
		['مشت مستقیم', 'جلو + مشت. فاصله را کم کن و به حمله ادامه بده.'],
		['ضربه از بالا', 'جلو + لگد دفاع نشسته را می‌شکند. برای مهار آن ایستاده دفاع کن.'],
		['زیرپا', 'پایین + لگد. برای مهار آن پایین و عقب را با هم نگه دار.'],
		[
			'پرتاب',
			'از نزدیک دکمهٔ پرتاب را بزن یا مشت و لگد را هم‌زمان فشار بده. برای رهایی از پرتاب عادی، همین کار را بلافاصله تکرار کن.'
		],
		[
			'گریز هوایی',
			'وقتی به هوا پرتاب شدی، دفاع را بزن و جهتی را بگیر. با شروع فرود، ۲۰ واحد نیرو مصرف می‌شود و از ضربهٔ بعدی می‌گریزی.'
		]
	];
	const levels: Difficulty[] = ['easy', 'normal', 'hard'];
	const levelNames = ['آسان', 'معمولی', 'دشوار'];
	const help = [
		['حرکت', 'A D', '← →', 'دستهٔ چپ یا جهت‌ها'],
		['پرش', 'W', '↑', 'بالا'],
		['نشستن', 'S', '↓', 'پایین'],
		['مشت', 'F', 'J', 'X / □'],
		['لگد', 'G', 'K', 'A / ×'],
		['سلاح', 'V', 'U', 'B / ○'],
		['پرتاب و رهایی', 'B', 'P', 'LT / L2'],
		['دفاع', 'R', 'I', 'LB / L1'],
		['ویژه', 'H', 'L', 'Y / △'],
		['نهایی', 'T', 'O', 'RB / R1']
	];
	const fa = (n: number) => String(n).replace(/[0-9]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);
	const touchNames: Record<keyof Controls, string> = {
		left: 'چپ',
		right: 'راست',
		up: 'پرش',
		down: 'نشستن',
		punch: 'مشت',
		kick: 'لگد',
		block: 'دفاع',
		special: 'ویژه',
		super: 'نهایی',
		weapon: 'سلاح',
		grab: 'پرتاب'
	};
	const attacks = ['punch', 'kick', 'weapon', 'grab', 'block', 'special', 'super'] as const;
	const touchLabels = { ...touchNames, left: '◀', right: '▶', up: '▲', down: '▼' };
	const padLabels = {
		punch: 'X',
		kick: 'A',
		weapon: 'B',
		grab: 'LT',
		block: 'LB',
		special: 'Y',
		super: 'RB'
	};
	function binding(side: Side, action: keyof typeof padLabels) {
		return pads[side] ? padLabels[action] : keys[side][action].slice(3);
	}
	function touchHint(match: Battle) {
		const f = match.fighters[0];
		if (f.knocked && !f.weaponFall && f.meter >= AIR_RECOVERY_COST) return 'block';
		if (f.grapple && !f.grapple.command) return 'grab';
		return (
			stringPrompt(match, 0)?.next ??
			comboRoute(match, 0)?.next ??
			(f.timing > 0 ? followUp(match, 0).next : null)
		);
	}
	const audio = new GameAudio();
	const cast = ids.filter((id) => lines.some((line) => hasRecording(id, line)));
	const playlist = cast.flatMap((id) =>
		lines
			.filter((line) => hasRecording(id, line))
			.map((line) => ({ id, line, takes: variants(id, line) }))
	);
	const revised = playlist.flatMap((clip, i) => (clip.takes.length > 1 ? [i] : []));
	const ballots = playlist.flatMap((clip, i) => (clip.takes.some((v) => v >= eleven) ? [i] : []));
	const votingCast = cast.filter((id) => ballots.some((i) => playlist[i].id === id));
	const featured = playlist.findIndex(({ id, line }) => id === 'rostam' && line === 'rival');
	const firstClip = featured >= 0 ? featured : (ballots[0] ?? 0);
	function wavePath(id: string) {
		const bars = (waves as Record<string, string>)[id] ?? '';
		return Array.from(bars, (bar, i) => {
			const height = parseInt(bar, 36);
			return 'M' + (i * 4 + 2) + ' ' + (36 - height) + 'v' + 2 * height;
		}).join('');
	}
	let voting = $state(ballots.length > 0);
	let editing = $state<number | null>(null);
	let votes = $state<Votes>({});
	let voted = $derived(ballots.filter((i) => votes[reviewKey(playlist[i])]?.vote).length);
	let voteSummary = $derived(voteReport(votes));
	let hasVotes = $derived(voteSummary.length > 0);
	function changeView(showVotes: boolean) {
		voting = showVotes;
		dialog.scrollTop = 0;
		focusLine(showVotes && !ballots.includes(selected) ? ballots[0] : selected);
	}
	function focusLine(index: number) {
		stopPreview();
		selected = index;
		feedback = '';
		editing = null;
		audition = undefined;
	}
	function browse(step: number, skipVoted = false) {
		const start = ballots.indexOf(selected);
		for (let n = 1; n <= ballots.length; n++) {
			const target = ballots[(start + step * n + ballots.length) % ballots.length];
			if (!skipVoted || !votes[reviewKey(playlist[target])]?.vote) {
				focusLine(target);
				return;
			}
		}
	}
	function voteFor(index: number, choice: Vote) {
		hold();
		const record = votes[reviewKey(playlist[index])];
		saveVote(index, { ...record, vote: record?.vote === choice ? undefined : choice });
	}
	function saveVote(index: number, value: { vote?: Vote; note?: string }) {
		const key = reviewKey(playlist[index]);
		if (!value.vote && !value.note) delete votes[key];
		else votes[key] = value;
		persistReview(votesKey, votes);
	}
	function playAll() {
		void listen(selected, voting ? 'ballot' : 'all');
	}
	let playing = $state<number | null>(null);
	let selected = $state(firstClip);
	let selectedTake = $derived(playlist[selected]);
	let candidates = $derived(performances(selectedTake));
	let hasAlternates = $derived(selectedTake.takes.length > 1);
	let voicePicks = $state<Picks>({});
	let notes = $state<Notes>({});
	let trial = $state(false);
	let trialVoices = $derived(trialPicks(votes, notes));
	let trialCount = $derived(Object.keys(trialVoices).length);
	let playback = $derived(trial ? { ...voicePicks, ...trialVoices } : voicePicks);
	function toggleTrial() {
		stopPreview();
		audition = undefined;
		trial = !trial;
		feedback = trial
			? 'در نبرد، اجراهای برگزیده را می‌شنوی. اجراهای علامت‌خورده کنار گذاشته می‌شوند.'
			: 'صداهای ذخیره‌شدهٔ بازی برگشتند.';
	}
	let lineKey = $derived(reviewKey(selectedTake));
	let currentVote = $derived(votes[lineKey]);
	function gameTake(take: Take) {
		return playback[reviewKey(take)] ?? defaultVariant(take);
	}
	let preferred = $derived(gameTake(selectedTake));
	let audition = $state<Variant | undefined>();
	let variant = $derived(audition ?? preferred);
	let key = $derived(noteKey(selectedTake, variant));
	let count = $derived(Object.keys(notes).length);
	let choices = $derived(Object.keys(voicePicks).length);
	let summary = $derived([voteSummary, report(notes, voicePicks)].filter(Boolean).join('\n\n'));
	let ballotText = $derived(voting ? ballotReport(votes, notes) : '');
	let flagged = $derived(notes[key] !== undefined);
	let feedback = $state('');
	let persistent = $state(true);
	let saving = $state(false);
	let localReview = $state(false);
	function loadReview(storage: string | null = null) {
		feedback = '';
		try {
			if (!storage || storage === votesKey)
				votes = readVotes(JSON.parse(localStorage.getItem(votesKey) ?? '{}'));
			if (!storage || storage === storageKey)
				notes = readNotes(JSON.parse(localStorage.getItem(storageKey) ?? '{}'));
			if (!storage || storage === picksKey)
				voicePicks = readPicks(JSON.parse(localStorage.getItem(picksKey) ?? '{}'));
			if (!trialCount) trial = false;
		} catch {
			persistent = false;
		}
	}
	function persistReview(storage: string, value: Notes | Picks | Votes) {
		feedback = '';
		try {
			if (!trialCount) trial = false;
			localStorage.setItem(storage, JSON.stringify(value));
			persistent = true;
		} catch {
			persistent = false;
		}
	}
	function updateReview(value?: string, takeKey = key) {
		if (value === undefined) delete notes[takeKey];
		else notes[takeKey] = value;
		persistReview(storageKey, notes);
	}
	function chooseTake(take = variant) {
		hold();
		if (voicePicks[lineKey] === take) delete voicePicks[lineKey];
		else voicePicks[lineKey] = take;
		persistReview(picksKey, voicePicks);
		if (trial) {
			trial = false;
			if (persistent) feedback = 'آزمایش پایان یافت. صدای بازی به‌روز شد.';
		}
	}
	function hold() {
		// Keep the current line selected when the listener starts typing.
		if (sequence) stopPreview();
	}
	async function sendReview(toProject: boolean) {
		hold();
		const snapshot = summary;
		saving = true;
		try {
			if (toProject) {
				const response = await fetch('/__dava_voice_review', {
					method: 'POST',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify({ notes, picks: voicePicks, votes })
				});
				if (response.status !== 201) throw new Error('Local save failed');
			} else await navigator.clipboard.writeText(ballotText || snapshot);
			if (snapshot === summary)
				feedback = toProject
					? 'در این رایانه ثبت شد. در گفتگو خبر بده تا بررسی کنم.'
					: 'فهرست کپی شد. آن را در گفتگو بفرست.';
		} catch {
			feedback = 'فهرست را دانلود کن و در گفتگو بفرست.';
		} finally {
			saving = false;
		}
	}
	type PlaylistMode = 'all' | 'compare' | 'ballot';
	let sequence = $state<PlaylistMode | null>(null);
	let failed = $state(false);
	let previewSession = 0;
	function stopPreview() {
		previewSession++;
		audio.stopPreview();
		playing = null;
		sequence = null;
		failed = false;
	}
	function advance(direction: number) {
		void listen((selected + direction + playlist.length) % playlist.length);
	}
	async function listen(index: number, mode: Variant | PlaylistMode = gameTake(playlist[index])) {
		const stop =
			typeof mode === 'string' ? sequence === mode : index === playing && mode === variant;
		stopPreview();
		if (stop) return;
		if (muted) sound();
		const session = previewSession;
		sequence = typeof mode === 'string' ? mode : null;
		const queue =
			mode === 'all'
				? playlist.map((clip, i) => ({ i, v: gameTake(clip) }))
				: (mode === 'ballot'
						? candidates.map(({ v }) => v)
						: mode === 'compare'
							? playlist[index].takes.slice(1)
							: [mode]
					).map((v) => ({ i: index, v }));
		for (const { i, v } of queue) {
			playing = i;
			selected = i;
			audition = v;
			const { id, line } = playlist[i];
			const played = await audio.preview(id, line, v);
			if (session !== previewSession) return;
			if (!played) failed = true;
			if (!played || !sequence) break;
			// Give the listener a beat to mark the line that just ended.
			await new Promise((resolve) => setTimeout(resolve, 380));
			if (session !== previewSession) return;
		}
		playing = null;
		sequence = null;
	}
	const input = new Input();
	const stick = directionPad(input);
	let picks = $state<[FighterId, FighterId]>(['rostam', 'zahak']);
	let active = $state<Side>(0);
	const study = $derived(picks[active]);
	let rolling = $state<Side | null>(null);
	let spinTimer: ReturnType<typeof setTimeout>;
	let sample = $state<FighterId>();
	const displayed = $derived(sides.map((s) => (s === rolling && sample ? sample : picks[s])));
	let bearing = $state<Bearing>('inLow');
	let lessonSide = $state<Side>(0);
	let openingIssue = $state<'waiting' | 'missing' | 'device' | null>(null);
	let loadingPass = 0;
	function shuffle(s: Side) {
		if (rolling !== null || guide || !menu) return;
		audio.cancelSelection();
		const run = drawFighters(picks[s], picks[1 - s]);
		const chosen = run[run.length - 1];
		// Only download the winning portrait. The reel reuses the sixteen
		// thumbnails already in the roster, even on a cold mobile connection.
		new Image().src = portrait(chosen);
		active = s;
		let i = matchMedia('(prefers-reduced-motion: reduce)').matches ? run.length - 1 : 0;
		const spin = () => {
			if (destroyed || !menu) return;
			if (i === run.length - 1) {
				rolling = null;
				sample = undefined;
				choose(chosen, s);
				return;
			}
			rolling = s;
			sample = run[i++];
			audio.play('select', s === 0 ? -0.55 : 0.55);
			spinTimer = setTimeout(spin, 60 + i * i * 6);
		};
		spin();
	}
	let training = $state(false);
	let drill = $state(0);
	let local = $state(false),
		level = $state(1),
		muted = $state(false),
		full = $state(false);
	let pads = $state([false, false]);
	let screen = $state<'menu' | 'loading' | 'game' | 'paused' | 'over' | 'error'>('menu');
	let guide = $state(false),
		moves = $state(0),
		index = $state(0);
	let menu = $derived(screen === 'menu');
	let playerTags = $derived(['۱', local ? '۲' : training ? 'تمرین' : 'رایانه']);
	let venue = $state(0);
	let place = $derived(arenas[venue]);
	const echoKey = 'dava:echo:1';
	let echo = $state(true);
	function changeEcho() {
		stopPreview();
		echo = !echo;
		audio.setEcho(echo, place.id);
		try {
			localStorage.setItem(echoKey, String(echo));
		} catch {
			feedback = 'تنظیم پژواک فقط تا پایان این نوبت می‌ماند.';
		}
		void listen(
			selected,
			voting && !candidates.some(({ v }) => v === variant) ? defaultVariant(selectedTake) : variant
		);
	}
	let backdrop = $derived("background-image:url('./art/" + place.art + ".webp')");
	let subtitle = $state('');
	function changeArena(direction: number) {
		venue = (venue + direction + arenas.length) % arenas.length;
		audio.setEcho(echo, place.id);
		audio.play('venue', direction);
	}
	let game = $state.raw<Battle>(createMatch('rostam', 'zahak'));
	let introducing = $derived(
		game.phase === 'ready' && game.round === 1 && game.phaseFrame < FIRST_INTRO_FRAMES * 0.82
	);
	let entrant = $derived(game.phaseFrame < FIRST_INTRO_FRAMES * 0.41 ? 0 : 1);
	let superSide = $derived(
		game.fighters.findIndex((f) => f.action === 'super' && f.progress < 0.3)
	);
	let arena: ReturnType<typeof createArena> | undefined;
	let canvas: HTMLCanvasElement, fx: HTMLCanvasElement, bg: HTMLDivElement;
	let dialog: HTMLDialogElement;
	let prologue: HTMLDivElement;
	let reveal: Animation | undefined;
	let cpu = createCpu('normal');
	const clock = new FightClock();
	let notice = $state(''),
		cue = $state(['', '']);
	let cueTime = [0, 0];
	let destroyed = false;
	audio.onLine = (id, line) => {
		subtitle = line ? dialogue[id][line] : '';
	};
	function sound() {
		muted = !muted;
		if (muted) stopPreview();
		audio.setMuted(muted);
		if (!muted) {
			audio.unlock();
			if (menu && !guide && rolling === null) audio.announceSelection(picks[active]);
			audio.play('select');
		}
	}
	async function fullscreen() {
		try {
			if (document.fullscreenElement) await document.exitFullscreen();
			else await document.documentElement.requestFullscreen();
		} catch {
			notice = 'این مرورگر از نمایش تمام‌صفحه پشتیبانی نمی‌کند.';
		}
	}
	function activate(side: Side) {
		if (rolling !== null) return;
		active = side;
		audio.play('select', side === 0 ? -0.62 : 0.62);
		audio.announceSelection(picks[side]);
	}
	function choose(id: FighterId, side: Side = active) {
		if (rolling !== null) return;
		active = side;
		const other = side === 0 ? 1 : 0;
		if (picks[other] === id) return;
		picks[side] = id;
		audio.announceSelection(id);
		audio.play(id, side === 0 ? -0.62 : 0.62);
	}
	function cycle(s: Side, d: number, vertical = false) {
		if (rolling !== null) return;
		const columns = 8;
		const current = order.indexOf(picks[s]);
		const row = Math.floor(current / columns);
		const targetRow = vertical ? 1 - row : row;
		let col = current % columns;
		if (!vertical) col = (col + d + columns) % columns;
		// Skip the opponent's cell when both players choose the same fighter.
		const cell = () => order[targetRow * columns + col];
		if (cell() === picks[1 - s]) col = (col + d + columns) % columns;
		choose(cell(), s);
	}
	function mode(v: boolean, practice = false) {
		if (rolling !== null) return;
		training = practice;
		local = v;
		active = 0;
		audio.play('mode');
	}
	function difficulty(d: number) {
		level = (level + d + levels.length) % levels.length;
		audio.play('level', d);
	}
	function skip() {
		if (game.phase !== 'ready' || screen !== 'game') return;
		game.phaseFrame = (game.round === 1 ? FIRST_INTRO_FRAMES : READY_FRAMES) - 1;
		input.reset({ keepDirections: true });
	}
	function resetPractice() {
		if (screen !== 'game' || !training || game.phase === 'ready') return;
		game = practicePair(...picks);
		arena?.reset();
		audio.resetPractice();
		cue = ['', ''];
		input.reset({ keepDirections: true });
		clock.reset(performance.now());
		audio.play('select');
	}
	function nextDrill() {
		if (screen !== 'game' || !training || game.phase !== 'fight') return;
		drill = (drill + 1) % drills.length;
		audio.play('select');
	}
	function resume() {
		if (screen === 'paused' && introducing) {
			// The mixer stops speech on pause. Return to the beginning of the
			// interrupted close-up so the complete line fits the camera cut.
			game.frame = game.phaseFrame = entrant === 0 ? 0 : Math.ceil(FIRST_INTRO_FRAMES * 0.41);
		}
		notice = '';
		screen = 'game';
		input.reset();
		clock.reset(performance.now());
		audio.setScene('fight');
	}
	function pause(reason = '') {
		if (screen !== 'game') return;
		screen = 'paused';
		notice = reason;
		index = 0;
		input.reset();
		audio.setScene('pause');
		arena?.draw(game, 0, audio.articulation, true);
	}
	function home() {
		arena?.dispose();
		arena = undefined;
		screen = 'menu';
		guide = false;
		notice = '';
		audio.setScene('menu');
		input.reset();
	}
	function enterArena() {
		openingIssue = null;
		loadingPass++;
		resume();
		if (document.hidden) pause();
	}
	async function checkOpening(opening: Promise<void> | undefined) {
		const pass = ++loadingPass;
		openingIssue = 'waiting';
		if (!muted) await opening;
		if (pass !== loadingPass || destroyed) return;
		if (audio.entranceMissing) openingIssue = 'missing';
		else if (audio.needsGesture) openingIssue = 'device';
		else enterArena();
	}
	function retryOpening() {
		if (!openingIssue || openingIssue === 'waiting') return;
		audio.unlock();
		void checkOpening(audio.prepare(...picks));
	}
	function silentStart() {
		if (!openingIssue) return;
		if (!muted) sound();
		enterArena();
	}
	async function start() {
		if (rolling !== null) return;
		screen = 'loading';
		openingIssue = null;
		notice = '';
		audio.unlock();
		audio.play('confirm');
		// Freeze the mix for the match. Auditions pass an explicit version to the mixer.
		audio.setPicks({ ...playback });
		const opening = audio.prepare(...picks);
		subtitle = '';
		game = createMatch(...picks);
		if (training) {
			drill = 0;
			replenish(game);
		}
		cpu = createCpu(levels[level], Math.random() * 2 ** 32);
		cue = ['', ''];
		cueTime = [0, 0];
		try {
			await tick();
			if (destroyed) return;
			reveal = prologue.getAnimations()[0];
			// The panorama and the renderer load concurrently. A reduced-motion
			// preference disables the CSS animation, so no timer delays the cut.
			const title = reveal?.finished.catch(() => {});
			if (!arena) {
				const mod = await import('../lib/render/arena');
				const costume = await mod.loadCostume(picks);
				if (destroyed) return;
				arena = mod.createArena(canvas, fx, bg, game, place, costume);
			} else arena.reset();
			arena.draw(game, 0);
			await title;
			reveal = undefined;
			if (destroyed) return;
			await checkOpening(opening);
		} catch (error) {
			console.error(error);
			screen = 'error';
		}
	}
	function controls() {
		if (rolling !== null) return;
		audio.cancelSelection();
		lessonSide = active;
		moves = 0;
		guide = true;
		audio.play('select');
		dialog.showModal();
	}
	function voices(allTakes = false) {
		if (rolling !== null) return;
		audio.cancelSelection();
		changeView(!allTakes && ballots.length > 0);
		moves = 3;
		guide = true;
		dialog.showModal();
	}
	function close() {
		stopPreview();
		guide = false;
		dialog.close();
	}
	const commands = $derived([
		...(screen === 'paused' ? ['ادامه', 'راهنما'] : ['نبرد دوباره']),
		'انتخاب مبارز',
		muted ? 'وصل صدا' : 'قطع صدا'
	]);
	// CSS variables resolve relative URLs beside the generated stylesheet.
	// Use the page URL so static deployments under a subdirectory work too.
	function menuImage(name: 'slash' | 'indigo') {
		return 'url("' + new URL('./art/arena/' + name + '.webp', document.baseURI).href + '")';
	}
	function aimAt(i: number) {
		if (index !== i) audio.play('select');
		index = i;
	}
	function option(i: number) {
		if (i === 0) {
			if (screen === 'paused') resume();
			else void start();
		} else if (i === 1 && screen === 'paused') controls();
		else if (i === commands.length - 1) sound();
		else home();
	}
	function command(cmd: Command, side?: Side) {
		if (guide) {
			if (moves === 3) {
				if (['back', 'menu', 'guide'].includes(cmd)) close();
				else if (cmd === 'accept') playAll();
				return;
			}
			if (moves === 2 && (cmd === 'up' || cmd === 'down')) {
				bearing =
					bearings[
						(bearings.indexOf(bearing) + (cmd === 'up' ? -1 : 1) + bearings.length) %
							bearings.length
					];
			} else if (moves === 2 && cmd === 'other') lessonSide = lessonSide === 1 ? 0 : 1;
			else if (['back', 'guide', 'accept', 'menu'].includes(cmd)) close();
			else if (['left', 'right'].includes(cmd)) moves = (moves + (cmd === 'left' ? 2 : 1)) % 3;
			return;
		}
		if (menu) {
			if (rolling !== null) return;
			if (cmd === 'random') shuffle(local && pads[1] && side !== undefined ? side : active);
			const vertical = cmd === 'up' || cmd === 'down';
			if (cmd === 'left' || cmd === 'right' || vertical)
				cycle(
					local && pads[1] && side !== undefined ? side : side === 1 ? 1 : active,
					cmd === 'right' || cmd === 'down' ? 1 : -1,
					vertical
				);
			if (cmd === 'other') activate(active === 1 ? 0 : 1);
			if (cmd === 'mode') mode(!local && !training, local);
			if (cmd === 'back') changeArena(1);
			if (cmd === 'level' && !local && !training) difficulty(1);
			if (cmd === 'menu' || cmd === 'accept') void start();
			if (cmd === 'guide') controls();
		} else if (screen === 'game') {
			if (cmd === 'menu') pause();
			else if (cmd === 'accept') skip();
			else if (cmd === 'reset') resetPractice();
			else if (cmd === 'drill') nextDrill();
		} else if (screen === 'loading') {
			if (openingIssue) {
				if (cmd === 'back') silentStart();
				else if (cmd === 'accept' || cmd === 'menu') retryOpening();
			} else if (cmd === 'accept' || cmd === 'menu') reveal?.finish();
		} else {
			if (cmd === 'back' || cmd === 'menu') {
				if (screen === 'paused') resume();
				else home();
				return;
			}
			if (screen === 'error') {
				if (cmd === 'accept') home();
				return;
			}
			const length = commands.length;
			if (cmd === 'up' || cmd === 'down')
				aimAt((index + (cmd === 'up' ? -1 : 1) + length) % length);
			if (cmd === 'accept') option(index);
		}
	}
	function keydown(e: KeyboardEvent) {
		if (e.target instanceof HTMLInputElement || e.isComposing) return;
		if (e.metaKey || e.altKey || e.ctrlKey) return;
		audio.unlock();
		if (screen === 'game' && bindings.has(e.code)) {
			e.preventDefault();
			if (!e.repeat) input.key(e.code, true);
			return;
		}
		if (e.repeat) return;
		if (e.code === 'Escape') {
			e.preventDefault();
			command('menu');
			return;
		}
		if (screen === 'game' && training && (e.code === 'Backspace' || e.code === 'KeyQ')) {
			e.preventDefault();
			if (e.code === 'KeyQ') nextDrill();
			else resetPractice();
			return;
		}
		if (e.code === 'KeyM') {
			sound();
			return;
		}
		if (
			e.code === 'Enter' &&
			(e.target instanceof HTMLButtonElement || e.target instanceof HTMLAnchorElement) &&
			e.target.matches(':focus-visible') &&
			!e.target.closest('.edict')
		)
			return;
		if (e.code === 'Enter' && !guide) {
			e.preventDefault();
			command('accept');
			return;
		}
		if (guide && moves !== 3 && (e.code === 'ArrowRight' || e.code === 'ArrowLeft')) {
			moves = (moves + (e.code === 'ArrowLeft' ? 2 : 1)) % 3;
			return;
		}
		if (menu && !guide) {
			if (e.code === 'KeyR' || e.code === 'Slash') {
				e.preventDefault();
				shuffle(active);
				return;
			}
			if (e.code === 'KeyQ' || e.code === 'KeyE') {
				changeArena(e.code === 'KeyQ' ? -1 : 1);
				return;
			}
			if (
				e.code === 'KeyW' ||
				e.code === 'KeyS' ||
				e.code === 'ArrowDown' ||
				e.code === 'ArrowUp'
			) {
				e.preventDefault();
				cycle(
					e.code.startsWith('Key') ? 0 : 1,
					e.code === 'KeyW' || e.code === 'ArrowUp' ? -1 : 1,
					true
				);
				return;
			}
			if (e.code === 'KeyA' || e.code === 'KeyD') {
				cycle(0, e.code === 'KeyD' ? 1 : -1);
				return;
			}
			if (e.code === 'ArrowRight' || e.code === 'ArrowLeft') {
				cycle(1, e.code === 'ArrowRight' ? 1 : -1);
				return;
			}
		}
		if (e.code === 'ArrowUp' || e.code === 'ArrowDown')
			command(e.code === 'ArrowUp' ? 'up' : 'down');
		if (e.code === 'KeyC') command('guide');
	}
	function pointer(e: PointerEvent, k: keyof Controls) {
		(e.currentTarget as HTMLButtonElement).setPointerCapture(e.pointerId);
		input.pointer(e.pointerId, k);
	}
	function update() {
		if (training) replenish(game);
		const opponent = training
			? spar(game, drills[drill], input.take(1))
			: local
				? input.take(1)
				: cpu(game, 1);
		step(game, [input.take(0), opponent]);
		audio.motion(game);
		for (const e of game.events) {
			const id = game.fighters[e.side].id;
			audio.play(e.type, Math.max(-0.7, Math.min(0.7, e.x * 0.2)), id, e.action);
			arena?.event(e, game);
			let message = '';
			if (e.type === 'perfect') message = 'بی‌نقص!';
			if (e.type === 'parry')
				message =
					e.action === 'jump' ? 'گریز هوایی' : e.action === 'dash' ? 'جا خالی!' : 'دفع ضربه';
			if (e.punish) message = 'پاسخ کوبنده!';
			else if (e.type === 'heavy' && e.action === 'weapon')
				message = weapons[id].name + (game.fighters[e.side].weaponPerfect ? ' · بی‌نقص!' : '');
			if ((e.type === 'forward' || e.type === 'special') && cue[e.side] !== 'بی‌نقص!')
				message = roster[id].moves[e.action === 'down' ? 3 : e.type === 'forward' ? 1 : 0][0];
			const actor = game.fighters[e.side];
			if (
				actor.route &&
				actor.chainStep &&
				(e.type === 'punch' || e.type === 'kick' || e.type === 'hit' || e.type === 'heavy')
			) {
				message =
					actor.chainStep === 3 && (e.type === 'heavy' || e.type === 'hit')
						? finales[id]
						: actor.route.name;
			}
			if (message) {
				cue[e.side] = message;
				cueTime[e.side] = game.frame + 40;
			}
		}
		for (const s of sides) if (cue[s] && game.frame >= cueTime[s]) cue[s] = '';
	}
	function warmEntrances() {
		if (guide || muted || rolling !== null) return;
		const [first, second] = picks;
		const takes = { ...playback };
		const timer = setTimeout(() => audio.preloadEntrances(first, second, takes), 260);
		return () => clearTimeout(timer);
	}
	onMount(() => {
		localReview =
			import.meta.env.DEV && ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
		loadReview();
		try {
			echo = localStorage.getItem(echoKey) !== 'false';
		} catch {
			// Leave the default on if this browser blocks storage.
		}
		audio.setEcho(echo, place.id);
		const params = new URLSearchParams(location.search);
		training = params.get('practice') === '1';
		const returning = ids.find((id) => id === params.get('fighter'));
		if (returning) picks = [returning, returning === 'zahak' ? 'rostam' : 'zahak'];
		const gallery = params.get('voices');
		if (gallery !== null) {
			const requested = playlist.findIndex((clip) => reviewKey(clip) === gallery);
			if (requested >= 0) selected = requested;
			voices(gallery === 'all' || (requested >= 0 && !ballots.includes(requested)));
		}
		let raf = 0;
		function frame(now: number) {
			raf = requestAnimationFrame(frame);
			const next = input.poll(command, (s) => {
				if (s === 0 || local || training) pause('ارتباط با دسته قطع شد');
			});
			if (next[0] !== pads[0] || next[1] !== pads[1]) pads = next;
			if (screen !== 'game') return;
			if (game.phase === 'ready' && audio.needsGesture) {
				pause('برای فعال کردن صدا، «ادامه» را بزن.');
				return;
			}
			const ticks = clock.advance(now);
			if (!ticks) return;
			for (let i = 0; i < ticks; i++) update();
			arena?.draw(game, clock.drawMs, audio.articulation);
			game = { ...game };
			if (game.phase === 'over') {
				screen = 'over';
				index = 0;
			}
		}
		raf = requestAnimationFrame(frame);
		const hide = () => {
			if (document.hidden) {
				stopPreview();
				pause();
			}
		};
		const change = () => (full = !!document.fullscreenElement);
		document.addEventListener('visibilitychange', hide);
		document.addEventListener('fullscreenchange', change);
		return () => {
			destroyed = true;
			clearTimeout(spinTimer);
			reveal?.cancel();
			cancelAnimationFrame(raf);
			arena?.dispose();
			audio.dispose();
			document.removeEventListener('visibilitychange', hide);
			document.removeEventListener('fullscreenchange', change);
		};
	});
</script>

<svelte:head>
	<title>دعوا | اسطوره‌های ایران</title>
	<meta
		name="description"
		content="مبارز خود را انتخاب کن و در میدان‌های ایران باستان بجنگ. نبرد سه‌بعدی تن‌به‌تن با یک دوست یا رایانه."
	/>
</svelte:head>
<svelte:window
	onstorage={(event: StorageEvent) => {
		if (!event.key || event.key === storageKey || event.key === picksKey || event.key === votesKey)
			loadReview(event.key);
	}}
	onkeydown={keydown}
	onkeyup={(e: KeyboardEvent) => input.key(e.code, false)}
	onblur={() => pause()}
	onpointerdown={() => audio.unlock()}
/>
<main class={{ playing: !menu }}>
	{#if menu}
		<div class="scene" style={backdrop} {@attach warmEntrances}></div>
		<div class="sky"></div>
		{#each sides as s (s)}
			{const id = $derived(displayed[s])}
			<div class={['portrait', 'side' + s, { rolling: rolling === s }]} data-id={id}>
				{#key id}<img
						src={rolling === s ? './art/thumb/' + id + '.webp' : portrait(id)}
						alt=""
						fetchpriority="high"
					/>{/key}
			</div>
		{/each}
		<div class="shade"></div>
		<div class="sparks" aria-hidden="true">
			{#each Array.from({ length: 38 }, (_, i) => i) as i (i)}<i
					style={'left:' +
						((i * 37) % 100) +
						'%;animation-delay:-' +
						i * 0.73 +
						's;animation-duration:' +
						(4 + (i % 6)) +
						's'}
				></i>{/each}
		</div>
		<header>
			<div class="brand"><img src="./crest.svg" alt="" />دعوا</div>
			<h1><span>انتخاب مبارز</span></h1>
			<div class="utilities">
				<a
					href={resolve(`${study}/`)}
					aria-label={'نمای سه‌بعدی ' + roster[study].name}
					title={'نمای سه‌بعدی ' + roster[study].name}
				>
					<Rotate3d />
				</a>
				<button
					class={{ hear: true, trial }}
					aria-label="صدای مبارزان"
					title={trial ? 'آزمایش رأی‌ها در بازی' : 'صدای مبارزان'}
					onclick={() => voices()}
				>
					<AudioLines /><span>{trial ? 'آزمایش صدا' : 'صداها'}</span>
				</button>
				<button aria-label={muted ? 'وصل صدا' : 'قطع صدا'} onclick={sound}>
					{#if muted}<VolumeX />{:else}<Volume2 />{/if}
				</button>
				<button
					aria-label={full ? 'خروج از تمام‌صفحه' : 'تمام‌صفحه'}
					onclick={() => void fullscreen()}
				>
					{#if full}<Minimize />{:else}<Maximize />{/if}
				</button>
			</div>
		</header>
		<div class="modes">
			<button
				class={{ chosen: !local && !training }}
				aria-pressed={!local && !training}
				onclick={() => mode(false)}
			>
				<Cpu />تک‌نفره
			</button>
			<button class={{ chosen: local }} aria-pressed={local} onclick={() => mode(true)}>
				<Users />دونفره
			</button>
			<button
				class={{ chosen: training }}
				aria-pressed={training}
				onclick={() => mode(false, true)}
			>
				<Target /> تمرین
			</button>
		</div>
		<div class="versus" aria-hidden="true"><img src="./duel.svg" alt="" /></div>
		<div class="venue" aria-label="میدان نبرد">
			<button aria-label="میدان قبلی" onclick={() => changeArena(-1)}><ChevronLeft /></button>
			<button title="تغییر میدان نبرد" onclick={() => changeArena(1)}>
				<small>میدان نبرد</small><strong>{place.name}</strong>
			</button>
			<button aria-label="میدان بعدی" onclick={() => changeArena(1)}><ChevronRight /></button>
		</div>
		{#each sides as s (s)}
			{const fighter = $derived(roster[displayed[s]])}
			<section
				class={['fighter', 'side' + s, { active: active === s, rolling: rolling === s }]}
				data-fighter={displayed[s]}
			>
				<button class="tag" aria-pressed={active === s} onclick={() => activate(s)}>
					{s === 0 ? 'بازیکن ۱' : local ? 'بازیکن ۲' : training ? 'حریف تمرینی' : 'رایانه'}
				</button>
				<div class="name">
					<button aria-label={'مبارز قبلی برای ' + playerTags[s]} onclick={() => cycle(s, -1)}>
						<ChevronLeft />
					</button>
					<button onclick={() => activate(s)}>
						{#key displayed[s]}<span>{fighter.name}</span>{/key}
					</button>
					<button aria-label={'مبارز بعدی برای ' + playerTags[s]} onclick={() => cycle(s, 1)}>
						<ChevronRight />
					</button>
				</div>
				<div class="epithet">
					{fighter.title}<span class="armament">{weapons[displayed[s]].name}</span>
				</div>
			</section>
		{/each}
		<div class="roster" aria-label="مبارزان">
			{#each order as id (id)}
				{const s = $derived(displayed.indexOf(id))}
				<button
					class={['thumb', 'side' + s, { current: s === active }]}
					data-id={id}
					aria-pressed={s >= 0}
					aria-label={roster[id].name}
					title={roster[id].name}
					onclick={() => choose(id, s === -1 ? active : (s as Side))}
				>
					<span><img src={'./art/thumb/' + id + '.webp'} alt="" /></span>
					{#if s >= 0}<b>{playerTags[s]}</b>{/if}
				</button>
			{/each}
			<button
				class={['fate', { spinning: rolling !== null }]}
				aria-label="انتخاب تصادفی مبارز"
				title="انتخاب تصادفی · R / R3"
				aria-busy={rolling !== null}
				onclick={() => shuffle(active)}
			>
				<span aria-hidden="true">؟</span>
			</button>
		</div>
		<footer>
			<button class="guide" onclick={controls}><Gamepad2 /> راهنما</button>
			<button disabled={rolling !== null} class="gold fight" onclick={() => void start()}>
				<Swords /> نبرد
			</button>
			{#if training}<div class="training-status">
					<small>تمرین</small> نیروی نامحدود
				</div>{:else if !local}
				<div class="difficulty">
					<small>درجهٔ سختی</small>
					<div>
						<button aria-label="کاهش سختی" onclick={() => difficulty(-1)}>
							<ChevronLeft />
						</button>{levelNames[level]}<button
							aria-label="افزایش سختی"
							onclick={() => difficulty(1)}
						>
							<ChevronRight />
						</button>
					</div>
				</div>
			{:else}
				<div class="sources">
					{#each sides as s (s)}<span>
							{playerTags[s]}
							{#if pads[s]}<Gamepad2 />{:else}<Keyboard />{/if}
						</span>{/each}
				</div>
			{/if}
		</footer>
		{#if notice}<div class="notice">{notice}</div>{/if}
	{:else}
		<div
			class={[
				'arena',
				{
					introducing,
					paused: screen === 'paused',
					chargedScene: superSide !== -1,
					finished: screen === 'over'
				}
			]}
		>
			<div
				class="scene"
				style={backdrop}
				{@attach (node: HTMLDivElement) => {
					bg = node;
				}}
			></div>
			<canvas
				{@attach (node: HTMLCanvasElement) => {
					canvas = node;
				}}
				aria-label={'میدان نبرد ' + place.name}
			></canvas>
			<canvas
				{@attach (node: HTMLCanvasElement) => {
					fx = node;
				}}
				aria-hidden="true"
			></canvas>
			{#if introducing && screen === 'game'}
				{const id = $derived(picks[entrant])}
				{#key id}
					<div class={['entry', 'entry' + entrant]}>
						<strong>{roster[id].name}</strong>
						<small>{roster[id].title}</small>
					</div>
				{/key}
				<button class="skip" onclick={skip}>
					رد کردن معرفی <kbd>{pads[0] ? 'A' : 'Enter'}</kbd>
				</button>
			{/if}
			{#if superSide !== -1}
				{const casting = $derived(picks[superSide])}
				<div class="unleash" style:--tint={roster[casting].color}>
					{roster[casting].moves[2][0]}
				</div>
			{/if}
			{#if subtitle && screen === 'game'}<div class="subtitle" aria-live="polite">
					{subtitle}
				</div>{/if}
			<div class="hud">
				{#each sides as s (s)}
					{const f = $derived({ ...game.fighters[s] })}
					{const route = $derived(comboRoute(game, s))}
					{const chain = $derived(stringPrompt(game, s))}
					<div class="stats side{s}">
						<div class="statname">
							<small>{playerTags[s]}</small>{roster[f.id].name}
							<div class="rounds">
								{#each sides as marker (marker)}<i class={{ won: f.wins > marker }}></i>{/each}
							</div>
						</div>
						<div class="health" aria-label={'سلامتی ' + roster[f.id].name + ' ' + fa(f.health)}>
							<i style:width={f.health + '%'}></i>
							<div style:width={f.health + '%'}></div>
						</div>
						{#if f.combo >= 2}
							{#key f.combo}<div class="chain">
									<strong>{fa(f.combo)}</strong> ضربه <span>{fa(f.comboDamage)} آسیب</span>
								</div>{/key}
						{/if}
						{#if cue[s]}<div class="cue">{cue[s]}</div>{/if}
					</div>
					<div
						class={['power', 'side' + s, { charged: f.meter === 100 }]}
						style:--aura={roster[f.id].color}
					>
						{#if (local || training || s === 0) && game.phase === 'fight' && f.knocked && !f.weaponFall && f.meter >= AIR_RECOVERY_COST}
							<div class={['prompt escape', { armed: !!f.recoveryDirection }]}>
								<kbd>{binding(s, 'block')}</kbd> گریز هوایی
							</div>
						{:else if (local || training || s === 0) && f.grapple && !f.grapple.command}
							<div class="prompt escape">
								<kbd>{binding(s, 'grab')}</kbd> رهایی
							</div>
						{:else if f.weaponHolding && (local || training || s === 0)}
							<div
								class={['prompt', 'weapon-wind', { ready: f.weaponCharge === 1 }]}
								style:--wind={(f.weaponCharge ?? 0) * 100 + '%'}
							>
								<strong>{f.weaponCharge === 1 ? 'رها کن' : 'نگه دار'}</strong>
								<i aria-hidden="true"></i>
							</div>
						{:else if chain && (local || training || s === 0)}
							<div class="prompt follow sequence" data-next={chain.next} data-step={chain.step}>
								<b style:--timer={chain.timing * 360 + 'deg'}>{binding(s, chain.next)}</b>
								{touchNames[chain.next]}
								<i class={{ final: chain.step === 3 }} aria-hidden="true">
									{chain.step === 3 ? '◆ ◆ ◇' : '◆ ◇ ◇'}
								</i>
							</div>
						{:else if (f.timing > 0 || route) && (local || training || s === 0)}
							{const { next, timing } = $derived(followUp(game, s))}
							<div class={['prompt', 'follow', { linked: !!route }]} data-next={next}>
								{#if route}
									<span class="route" style:--timer={route.timing * 360 + 'deg'}>
										<kbd>{binding(s, route.next)}</kbd>
										{route.label}
									</span>
								{/if}
								<span class="standard">
									<b style:--timer={timing * 360 + 'deg'}>{binding(s, next)}</b>
									{#if next === 'weapon'}سلاح
									{:else if next === 'punch'}{f.action === 'dash' ? 'ضدحمله' : 'مشت مستقیم'}
									{:else}{f.beat === 'release'
											? 'رها کن'
											: f.beat === 'tap'
												? 'دوباره بزن'
												: 'ویژه'}{/if}
								</span>
								{#if next !== 'special' && !route}
									<span class="alternative">یا <kbd>{binding(s, 'special')}</kbd> ویژه</span>
								{/if}
							</div>{/if}
						<div class="bar"><div style:width={f.meter + '%'}></div></div>
						<small>
							{#if f.meter === 100}<span class="meter-key">{binding(s, 'super')} · </span>{/if}نهایی
							{#if f.heat}
								· گرما ×{fa(f.heat)}{/if}{#if f.chill > 0}
								· یخ‌زدگی{/if}
						</small>
					</div>
				{/each}
				{#if training && game.phase === 'fight' && superSide === -1}
					<div class="practice">
						<button onclick={nextDrill} aria-label="تغییر تمرین حریف">
							<kbd>{pads[0] ? 'View' : 'Q'}</kbd>{drillNames[drill]}
						</button>
						<button onclick={resetPractice}><kbd>{pads[0] ? 'L3' : '⌫'}</kbd>بازنشانی</button>
					</div>
				{/if}
				<div class="timer">{training ? '∞' : fa(game.seconds)}</div>
				<button class="pause" onclick={() => pause()} aria-label="مکث">
					<Pause size={18} fill="currentColor" />
				</button>
			</div>
			{#if !introducing && (game.phase === 'ready' || (game.phase === 'ko' && game.phaseFrame < 45) || (game.phase === 'fight' && game.phaseFrame < 23))}
				{#key game.phase}<div class={['shout', { finish: game.phase === 'ko' }]}>
						{game.phase === 'ko'
							? game.winner === null
								? 'مساوی'
								: game.seconds === 0
									? 'پایان وقت'
									: 'ضربهٔ فنی'
							: game.phase === 'ready'
								? training
									? 'تمرین'
									: 'دور ' + fa(game.round)
								: 'نبرد'}
					</div>{/key}
			{/if}
		</div>
		{#if screen === 'game'}
			<div class={['touch', { intro: introducing }]}>
				{const hint = $derived(touchHint(game))}
				<div class="compass" role="group" aria-label="حرکت در هشت جهت" {@attach stick}>
					{#each directions as key (key)}
						<button
							aria-label={touchNames[key]}
							class={key}
							onclick={(event) => {
								if (event.detail === 0) {
									input.pointer(-1, key);
									input.pointer(-1);
								}
							}}
						>
							{touchLabels[key]}
						</button>
					{/each}
					<i aria-hidden="true"></i>
				</div>
				{#each attacks as key (key)}
					{const primed = $derived(
						key === 'weapon' &&
							game.fighters[0].weaponHolding &&
							game.fighters[0].weaponCharge === 1
					)}
					<button
						aria-label={touchNames[key]}
						class={[
							key,
							{
								suggested: hint === key,
								primed,
								available: key === 'super' && game.fighters[0].meter === 100
							}
						]}
						onpointerdown={(e) => pointer(e, key)}
						onlostpointercapture={(e) => input.pointer(e.pointerId)}
					>
						{primed ? 'رها کن' : key === 'grab' && hint === 'grab' ? 'رهایی' : touchNames[key]}
					</button>
				{/each}
			</div>
		{:else if screen === 'loading'}
			<div
				class="overlay prologue"
				{@attach (node: HTMLDivElement) => {
					prologue = node;
				}}
			>
				<div class="vista" style={backdrop}></div>
				<div class="sparks" aria-hidden="true">
					{#each Array.from({ length: 32 }, (_, i) => i) as i (i)}
						<i style:left={((i * 43) % 100) + '%'} style:animation-delay={-i * 0.61 + 's'}></i>
					{/each}
				</div>
				<div class="inscription">
					<img src="./crest.svg" alt="" />
					<h2>{place.name}</h2>
					<small>{place.verse}</small>
				</div>
				{#if openingIssue}
					<div class="entry-audio" role="status">
						{#if openingIssue === 'waiting'}
							<span>در حال آماده‌سازی صدا…</span>
						{:else}
							<button onclick={retryOpening}>
								<Volume2 size={17} />{openingIssue === 'missing'
									? 'صدا بارگیری نشد · تلاش دوباره'
									: 'فعال کردن صدا'}
							</button>
						{/if}
						<button onclick={silentStart}><VolumeX size={17} />شروع بی‌صدا</button>
					</div>
				{:else}
					<button class="pass" onclick={() => reveal?.finish()}>رد کردن <ChevronLeft /></button>
				{/if}
			</div>
		{:else if screen === 'error'}
			<div class="overlay">
				<div class="panel">
					<h2>میدان بارگذاری نشد</h2>
					<p>از فعال بودن WebGL 2 در مرورگر مطمئن شو و دوباره تلاش کن.</p>
					<button onclick={home}>انتخاب مبارز</button>
				</div>
			</div>
		{:else}
			{const victory = $derived(screen === 'over')}
			{const winner = $derived(game.fighters[game.winner ?? 0])}
			<div
				class={['overlay', 'edict', { result: victory, west: victory && winner.facing === -1 }]}
				style:--silk={menuImage('indigo')}
				style:--cinnabar={menuImage('slash')}
			>
				<section>
					<header>
						<h2 aria-label={victory ? roster[winner.id].name + ' پیروز شد' : 'مکث'}>
							<img alt="" src={'./art/arena/' + (victory ? 'glory' : 'pause') + '.webp'} />
						</h2>
						<div class="fillet">
							<span>{victory ? roster[winner.id].name : notice || place.name}</span>
						</div>
						{#if victory}
							<div class="tally">
								{fa(winner.wins)} <i aria-hidden="true"></i><span class="sr-only">به</span>
								{fa(game.fighters[game.winner === 0 ? 1 : 0].wins)}
							</div>
						{/if}
					</header>
					<nav aria-label={victory ? 'پایان نبرد' : 'مکث'}>
						{#each commands as choice, i (i)}
							<button
								class={{ focus: index === i }}
								onfocus={() => aimAt(i)}
								onpointermove={() => aimAt(i)}
								onclick={() => option(i)}
							>
								{choice}
							</button>
						{/each}
					</nav>
				</section>
			</div>
		{/if}
	{/if}
</main>
<dialog
	{@attach (node: HTMLDialogElement) => {
		dialog = node;
	}}
	oncancel={close}
	class={{ gallery: moves === 3, voting: moves === 3 && voting }}
	aria-label={moves === 3 ? 'صدای مبارزان' : 'راهنمای بازی و فنون'}
>
	<button class="close" aria-label="بستن" onclick={close}><X /></button>
	{#if moves === 3}
		<div class="cast-title">
			<h2>صدای مبارزان</h2>
			<button
				class="echo"
				role="switch"
				aria-checked={echo}
				title="تغییر پژواک بازی و پخش دوبارهٔ همین جمله"
				onclick={changeEcho}
			>
				پژواک<span></span>
			</button>
			<button class="listen-all" onclick={playAll}>
				{#if sequence === 'all' || sequence === 'ballot'}<Square />توقف{:else if voting}<Headphones
					/>مقایسه{:else}<Play />پخش همه{/if}
			</button>
		</div>
		{#if ballots.length}
			<div class="voice-tabs">
				<button aria-pressed={voting} onclick={() => changeView(true)}>رأی‌گیری الون‌لبز ۴</button>
				<button aria-pressed={!voting} onclick={() => changeView(false)}>همهٔ صداها</button>
			</div>
		{/if}
		{#if voting}
			<div class="voice-cast" role="group" aria-label="انتخاب مبارز">
				{#each votingCast as id (id)}
					{const first = $derived(ballots.find((i) => playlist[i].id === id))}
					{const complete = $derived(lines.every((line) => votes[reviewKey({ id, line })]?.vote))}
					<button
						aria-pressed={selectedTake.id === id}
						aria-label={roster[id].name}
						disabled={first === undefined}
						onclick={() => first !== undefined && focusLine(first)}
					>
						<img src={'./art/thumb/' + id + '.webp'} alt="" />
						<span>{roster[id].name}</span>
						{#if complete}<Check />{/if}
					</button>
				{/each}
			</div>
			<div class="voice-lines" role="group" aria-label="موقعیت">
				{#each lines as line (line)}
					{const index = $derived(
						ballots.find((i) => playlist[i].id === selectedTake.id && playlist[i].line === line)
					)}
					<button
						aria-label={lineNames[line]}
						aria-pressed={selectedTake.line === line}
						disabled={index === undefined}
						onclick={() => index !== undefined && focusLine(index)}
					>
						{lineNames[line]}
						{#if votes[reviewKey({ id: selectedTake.id, line })]?.vote}<Check />{/if}
					</button>
				{/each}
			</div>
			<div class="ballot-quote">
				<button aria-label="جملهٔ قبلی" onclick={() => browse(-1)}><ChevronRight /></button>
				<p aria-live="polite">«{dialogue[selectedTake.id][selectedTake.line]}»</p>
				<button aria-label="جملهٔ بعدی" onclick={() => browse(1)}><ChevronLeft /></button>
			</div>
			<div class="ballot" role="group" aria-label={'رأی به صدای ' + roster[selectedTake.id].name}>
				{#each candidates as { v, vote, speaker } (v)}
					{const label = $derived(
						vote === 'game' ? 'نسخهٔ مبنا' : v === eleven ? 'الون‌لبز ۴' : variantNames[v]
					)}
					{const takeKey = $derived(noteKey(selectedTake, v))}
					{const active = $derived(playing === selected && variant === v)}
					{const votedFor = $derived(currentVote?.vote === vote)}
					{const applied = $derived(preferred === v)}
					<div class={{ performance: true, active, votedFor }}>
						<button
							class="sample"
							aria-label={'پخش ' + label + (speaker ? '، ' + speaker : '')}
							aria-pressed={active}
							onclick={() => void listen(selected, v)}
						>
							<span class="play-icon">
								{#if active}<Square />{:else}<Play />{/if}
							</span>
							<span class="take-label">{label}</span>
							<small>{speaker ?? (v ? variantNames[v] : 'ضبط اصلی')}</small>
							<svg class="wave" aria-hidden="true" preserveAspectRatio="none" viewBox="0 0 224 72">
								<path d={wavePath(takeKey)} />
							</svg>
						</button>
						<button
							class="vote"
							aria-label={'رأی به ' + label}
							aria-pressed={votedFor}
							title={votedFor ? 'پس گرفتن رأی' : 'رأی به این اجرا'}
							onclick={() => voteFor(selected, vote)}
						>
							{#if votedFor}<Check />رأی من{:else}رأی بده{/if}
						</button>
						<button
							class="apply"
							aria-label={'انتخاب برای بازی، ' + label}
							aria-pressed={applied}
							title={trial
								? 'پایان آزمایش و تغییر صدای بازی'
								: voicePicks[lineKey] === v
									? 'بازگشت به پیش‌فرض'
									: 'انتخاب برای بازی'}
							disabled={applied && !trial && voicePicks[lineKey] === undefined}
							onclick={() => chooseTake(v)}
						>
							<Gamepad2 />{applied
								? trial && trialVoices[lineKey] === v
									? 'آزمایشی'
									: 'در بازی'
								: 'برای بازی'}
						</button>
						<button
							class={{ annotate: true, written: notes[takeKey] !== undefined }}
							aria-label={'یادداشت تلفظ برای ' + label}
							aria-expanded={editing === v}
							title="یادداشت تلفظ یا لحن"
							onclick={() => {
								hold();
								editing = editing === v ? null : v;
							}}
						>
							<Pencil />
						</button>
						{#if editing === v}
							<input
								class="note"
								aria-label={'توضیح تلفظ ' + label}
								placeholder="تلفظ یا لحن این اجرا چه ایرادی دارد؟"
								maxlength={maxNote}
								value={notes[takeKey] ?? ''}
								onfocus={hold}
								oninput={(e) => updateReview(e.currentTarget.value || undefined, takeKey)}
							/>
						{/if}
					</div>
				{/each}
			</div>
			{#if failed}<small role="alert">صدا پخش نشد. اتصال اینترنت را بررسی کن.</small>{/if}
			<div class="ballot-end">
				<button
					class="reject"
					aria-pressed={currentVote?.vote === 'neither'}
					onclick={() => voteFor(selected, 'neither')}
				>
					<X /> هیچ‌کدام
				</button>
				<button
					class={{ written: !!currentVote?.note }}
					aria-label="یادداشت برای جمله"
					aria-expanded={editing === -1}
					onclick={() => {
						hold();
						editing = editing === -1 ? null : -1;
					}}
				>
					<Pencil /> یادداشت
				</button>
				<span>{fa(voted)} از {fa(ballots.length)} رأی</span>
				{#if voted < ballots.length}
					<button class="next-voice" onclick={() => browse(1, true)}>
						بعدیِ بدون رأی<ChevronLeft />
					</button>
				{/if}
			</div>
			{#if editing === -1}
				<input
					class="note"
					aria-label="یادداشت جمله"
					placeholder="توضیح دربارهٔ این جمله"
					maxlength={maxNote}
					value={currentVote?.note ?? ''}
					onfocus={hold}
					oninput={(e) => saveVote(selected, { ...currentVote, note: e.currentTarget.value })}
				/>
			{/if}
		{:else}
			<div class="review">
				{#if playlist.length > 1}
					<div class="take-nav">
						<button aria-label="جملهٔ قبلی" onclick={() => advance(-1)}><ChevronRight /></button>
						<span>جملهٔ {fa(selected + 1)} از {fa(playlist.length)}</span>
						<button aria-label="جملهٔ بعدی" onclick={() => advance(1)}><ChevronLeft /></button>
					</div>
				{/if}
				<div class="listen-line">
					<button
						class="replay"
						aria-label="پخش دوباره"
						onclick={() => void listen(selected, variant)}
					>
						{#if playing === selected}<Square />{:else}<RotateCw />{/if}
					</button>
					<div class="line-display" aria-live="polite">
						<strong>{roster[selectedTake.id].name} · {lineNames[selectedTake.line]}</strong>
						«{dialogue[selectedTake.id][selectedTake.line]}»
					</div>
					{#if hasAlternates}
						<button class="compare" onclick={() => void listen(selected, 'compare')}>
							{#if sequence === 'compare'}<Square />توقف{:else}<Headphones />مقایسه{/if}
						</button>
					{/if}
				</div>
				{#if hasAlternates}
					<div class="take-list">
						{#each selectedTake.takes as v (v)}
							<button
								class={{
									current: v === variant,
									marked: notes[noteKey(selectedTake, v)] !== undefined
								}}
								aria-label={v ? 'پخش ' + variantNames[v] : 'پخش نسخهٔ قبلی'}
								aria-pressed={playing === selected && v === variant}
								aria-current={v === variant}
								onclick={() => void listen(selected, v)}
							>
								{#if playing === selected && v === variant}<AudioLines />{:else}<Play />{/if}
								{variantNames[v]}
								{#if notes[noteKey(selectedTake, v)] !== undefined}<Flag />{/if}
							</button>
						{/each}
					</div>
				{/if}
				<div class="take-actions">
					{#if hasAlternates}
						<span>
							{trial && trialVoices[lineKey] !== undefined ? 'آزمایشی' : 'در بازی'} · {variantNames[
								preferred
							]}
						</span>
						<button
							class="pick"
							aria-pressed={voicePicks[lineKey] === variant}
							onclick={() => chooseTake()}
							title={voicePicks[lineKey] === variant ? 'بازگشت به پیش‌فرض' : variantNames[variant]}
						>
							<Check />{voicePicks[lineKey] === variant ? 'لغو انتخاب' : 'انتخاب برای بازی'}
						</button>
					{/if}
					<button
						class="flag"
						aria-pressed={flagged}
						onclick={() => {
							hold();
							updateReview(flagged ? undefined : '');
						}}
					>
						<Flag />
						{flagged ? 'حذف علامت' : 'نیاز به اصلاح'}
					</button>
				</div>
				{#if flagged}
					<input
						class="note"
						aria-label="توضیح تلفظ"
						placeholder="تلفظ درست یا دلیل بازخوانی (اختیاری)"
						maxlength={maxNote}
						value={notes[key] ?? ''}
						onfocus={hold}
						oninput={(e) => updateReview(e.currentTarget.value)}
					/>
				{/if}
				{#if failed}<small>صدا پخش نشد. اتصال اینترنت را بررسی کن.</small>{/if}
			</div>
			{#each cast as id (id)}
				<div class="voice-row">
					<div><img src={'./art/thumb/' + id + '.webp'} alt="" />{roster[id].name}</div>
					{#each lines as line (line)}
						{const index = $derived(
							playlist.findIndex((clip) => clip.id === id && clip.line === line)
						)}
						{const hasNote = $derived(
							playlist[index]?.takes.some((v) => notes[noteKey({ id, line }, v)] !== undefined)
						)}
						{const chosen = $derived(voicePicks[reviewKey({ id, line })] !== undefined)}
						<button
							disabled={index < 0}
							class={{
								marked: hasNote && !chosen,
								chosen,
								revised: revised.includes(index),
								selected: selected === index
							}}
							aria-label={lineNames[line] + ' ' + roster[id].name}
							aria-pressed={playing === index}
							title={dialogue[id][line]}
							onclick={() => void listen(index)}
						>
							{#if playing === index}<AudioLines />{:else if chosen}<Check />{:else if hasNote}<Flag
								/>{:else if revised.includes(index)}<Layers />{:else}<Play />{/if}
							{lineNames[line]}
						</button>
					{/each}
				</div>
			{/each}
			{#if cast.length < ids.length}
				<p class="unrecorded">
					برای {ids
						.filter((id) => !cast.includes(id))
						.map((id) => roster[id].name)
						.join(' و ')} هنوز صدایی ضبط نشده است. در نبرد، اگر مرورگر صدای فارسی داشته باشد، متن را می‌خواند.
				</p>
			{/if}
		{/if}
		<div class="report">
			{#if count || choices || hasVotes}
				{#if trial || (voting && trialCount)}
					<button
						class="try-votes"
						aria-pressed={trial}
						onclick={toggleTrial}
						title="آزمایش موقت رأی‌ها در نبرد، بدون تغییر صداهای ذخیره‌شده"
					>
						<Gamepad2 />{trial ? 'پایان آزمایش' : 'آزمایش ' + fa(trialCount) + ' رأی در بازی'}
					</button>
				{:else}
					<span>
						{#if voting}{persistent
								? 'رأی‌ها و انتخاب‌ها در این مرورگر ذخیره می‌شوند.'
								: ''}{:else}{fa(choices)} انتخاب · {fa(count)} علامت{/if}
					</span>
				{/if}
				{#if localReview}
					<button disabled={saving} onclick={() => void sendReview(true)}>
						<Save /> ثبت در رایانه
					</button>
				{/if}
				<button disabled={saving} onclick={() => void sendReview(false)}>
					<Copy />{ballotText ? 'کپی رأی‌ها' : 'کپی فهرست'}
				</button>
				<a
					download="dava-retakes.txt"
					aria-label="دانلود فهرست"
					title="دانلود فهرست"
					href={'data:text/plain;charset=utf-8,' + encodeURIComponent(summary.toWellFormed())}
				>
					<Download />
				</a>
			{:else}
				<span>
					{voting
						? '«مقایسه» اجراهای این جمله را پشت سر هم پخش می‌کند. رأی دادن صدای بازی را تغییر نمی‌دهد.'
						: 'با «مقایسه» برداشت‌های تازه را پشت سر هم بشنو و یکی را برای بازی انتخاب کن.'}
				</span>
			{/if}
		</div>
		<small class="save-status" role="status">
			{feedback ||
				(!persistent
					? 'انتخاب‌ها و یادداشت‌ها در این مرورگر ذخیره نمی‌شوند.'
					: !voting && (count || choices || hasVotes)
						? 'انتخاب‌ها و یادداشت‌ها در این مرورگر ذخیره می‌شوند.'
						: '')}
		</small>
	{:else}
		<nav>
			<button class={{ chosen: !moves }} onclick={() => (moves = 0)}>
				<Gamepad2 /> راهنما
			</button><button class={{ chosen: moves === 1 }} onclick={() => (moves = 1)}>
				<BookOpen /> حرکات
			</button>
			<button class={{ chosen: moves === 2 }} onclick={() => (moves = 2)}><Swords /> فنون</button>
		</nav>
		{#if moves === 2}
			<div class="tech-lessons">
				<div class="students">
					{#each sides as s (s)}
						<button aria-pressed={lessonSide === s} onclick={() => (lessonSide = s)}>
							<img alt="" src={'./art/thumb/' + picks[s] + '.webp'} />{roster[picks[s]].name}
						</button>
					{/each}
				</div>
				<p>جهت را تنها با ضربهٔ اول بگیر. با هر برخورد، دکمهٔ بعدی را بزن.</p>
				{#if pads[0]}<small>بالا و پایین · تغییر جهت · <bdi>RB</bdi> · تغییر مبارز</small>{/if}
				<div class="angles">
					{#each bearings as key (key)}
						<button aria-pressed={bearing === key} onclick={() => (bearing = key)}>
							{directionNames[key]}
						</button>
					{/each}
				</div>
				{#each buttons as first (first)}
					{const id = $derived(picks[lessonSide])}
					{const entry = $derived(technique(id, bearing, first))}
					<div class="formula">
						<strong>{entry?.name ?? roster[id].moves[bearing === 'in' ? 1 : 3][0]}</strong>
						<span dir="rtl">
							{#each entry ? [first, entry.next, entry.finish] : [first] as button, i (i)}
								{#if i}←{/if}<span>
									<kbd>{binding(lessonSide, button)}</kbd>{touchNames[button]}
								</span>
							{/each}
						</span>
					</div>
				{/each}
			</div>
			{#each lessons as lesson (lesson[0])}<div class="move">
					<strong>{lesson[0]}</strong><span>{lesson[1]}</span>
				</div>{/each}
		{:else if moves === 1}
			{#each picks as id, side (id)}
				{const weapon = $derived(weapons[id])}
				<h3>{roster[id].name}</h3>
				<div class="move weapon-move">
					<strong>
						{weapon.name}<small>سلاح · <kbd>{binding(side === 0 ? 0 : 1, 'weapon')}</kbd></small>
					</strong>
					<span>
						{weapon.startup <= 12
							? 'سبک و سریع'
							: weapon.startup >= 16
								? 'سنگین و کوبنده'
								: 'میان‌وزن'} · {fa(weapon.damage)} آسیب. بدون جهت نگه دار و با درخشش طلایی رها کن تا
						{fa(releaseWeapon(id, 1, true).damage)} آسیب بزنی. {weaponEffects[forms[id].impact]}
						اگر ضربه با قدرت کامل به حریف بخورد، زمین می‌خورد. پیش از درخشش می‌توانی با دفاع از حمله منصرف
						شوی.
					</span>
				</div>
				{#each roster[id].moves as move, i (move)}
					<div class="move">
						<strong>
							{move[0]}<small>{['ویژه', 'جلو + ویژه', 'نهایی', 'پایین + ویژه'][i]}</small>
						</strong><span>{move[1]}</span>
					</div>
				{/each}
			{/each}
		{:else}
			<table>
				<thead>
					<tr><th>حرکت</th><th>بازیکن ۱</th><th>بازیکن ۲</th><th>دسته</th></tr>
				</thead><tbody>
					{#each help as row (row)}<tr>
							{#each row as cell (cell)}<td>{cell}</td>{/each}
						</tr>{/each}
				</tbody>
			</table>
			<p class="mobile-help">
				انگشتت را روی دایرهٔ سمت چپ بکش. برای پرش به جلو، مورب به بالا و برای دفاع نشسته، مورب به
				پایین و عقب بکش. هم‌زمان با انگشت دیگر دکمهٔ روشن را بزن.
			</p>
			<p>
				برای اتصال هر دسته یکی از دکمه‌های آن را بزن. تعداد دسته‌های متصل {fa(
					pads.filter(Boolean).length
				)} است. برای مکث <bdi>Esc</bdi> یا <bdi>Start</bdi> را بزن.
			</p>
			<p>
				برای انتخاب تصادفی، «؟» را بزن یا از کلید <bdi>R</bdi> یا دکمهٔ <bdi>R3</bdi> دسته استفاده کن.
			</p>
			<p>
				در صفحهٔ انتخاب، با <bdi>W A S D</bdi> مبارز اول، با پیکان‌ها حریف و با <bdi>Q / E</bdi>
				میدان را عوض کن. روی دسته با <bdi>RB</bdi> طرف، با <bdi>LB</bdi> حالت بازی، با <bdi>Y</bdi>
				سختی و با
				<bdi>B</bdi> میدان را انتخاب کن.
			</p>
			<p>
				در تمرین، با <bdi>Q</bdi> یا <bdi>View</bdi> رفتار حریف را تغییر بده و با <bdi>⌫</bdi> یا
				<bdi>L3</bdi> مبارزان را به فاصلهٔ نزدیک برگردان.
			</p>
			<p>
				با کلید <bdi>M</bdi> صدا را قطع و وصل کن. در بخش «صداها» گفت‌وگوهای ضبط‌شده را بشنو. برای جمله‌های
				ضبط‌نشده، بازی از صدای فارسیِ دستگاه، در صورت دسترسی، استفاده می‌کند. زیرنویس‌ها همیشه نمایش داده
				می‌شوند.
			</p>
		{/if}
		<p>
			<strong>دفاع</strong> · عقب را نگه دار و برای زیرپا، پایین و عقب را بگیر. برای دفع ضربه، درست پیش
			از برخورد دکمهٔ دفاع را بزن.
		</p>
		<p>
			<strong>زمان‌بندی</strong> · تا حلقه روشن است دکمهٔ درون آن را بزن یا با فن ویژه حمله را تمام کن.
			روی صفحهٔ لمسی، دکمهٔ پیشنهادی روشن می‌شود.
		</p>
	{/if}
</dialog>
