<script lang="ts">
	import { onMount, tick } from 'svelte';
	import {
		ChevronLeft,
		ChevronRight,
		Volume2,
		VolumeX,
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
		RotateCcw,
		Play,
		LayoutGrid,
		BookOpen
	} from '@lucide/svelte';
	import { GameAudio } from '../lib/audio';
	import {
		createMatch,
		step,
		FIRST_INTRO_FRAMES,
		READY_FRAMES,
		type Battle
	} from '../lib/game/combat';
	import { drills, practicePair, replenish, spar } from '../lib/game/training';
	import { createCpu } from '../lib/game/cpu';
	import { FightClock } from '../lib/game/clock';
	import { Input, bindings, type Command } from '../lib/game/input';
	import {
		ids,
		type FighterId,
		type Side,
		type Controls,
		type Difficulty
	} from '../lib/game/types';
	import { roster } from '../lib/game/roster';
	import type { createArena } from '../lib/render/arena';
	const sides = [0, 1] as const;
	const order = [ids[0], ids[2], ids[3], ids[1], ...ids.slice(4)];
	const portrait = (id: FighterId) => './art/' + id + (ids.indexOf(id) < 4 ? '-ii' : '') + '.webp';
	const lessons = [
		['Dash', 'Tap either direction twice. Roll on landing with a direction.'],
		['Double strike', 'Punch twice. Add a kick, then tap Special during the ring.'],
		['Launcher', 'Down + Punch. Catch them in the air with a kick or cross.'],
		['Cross', 'Toward + Punch. Close the gap to extend your attack.'],
		['Overhead', 'Toward + Kick beats a low guard. Stand and guard to stop it.'],
		['Sweep', 'Down + Kick. Crouch and guard against low attacks.'],
		['Throw', 'Punch + Kick at close range. Use the same input to escape.']
	];
	const levels: Difficulty[] = ['easy', 'normal', 'hard'];
	const help = [
		['Move', 'A D', '← →', 'Stick / D-pad'],
		['Jump', 'W', '↑', 'Up'],
		['Crouch', 'S', '↓', 'Down'],
		['Punch', 'F', 'J', 'X / □'],
		['Kick', 'G', 'K', 'A / ×'],
		['Guard', 'R', 'I', 'LB / L1'],
		['Special', 'H', 'L', 'Y / △'],
		['Super', 'T', 'O', 'RB / R1']
	];
	const touchKeys = [
		'left',
		'right',
		'up',
		'down',
		'punch',
		'kick',
		'block',
		'special',
		'super'
	] as const;
	const touchLabels = ['◀', '▶', '▲', '▼', 'P', 'K', 'G', 'S', '★'];
	const audio = new GameAudio();
	const input = new Input();
	let picks = $state<[FighterId, FighterId]>(['rostam', 'zahak']);
	let active = $state<Side>(0);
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
	let playerTags = $derived(['P1', local ? 'P2' : training ? 'Spar' : 'CPU']);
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
	let cpu = createCpu('normal');
	const clock = new FightClock();
	let notice = $state(''),
		cue = $state(['', '']);
	let cueTime = [0, 0];
	let destroyed = false;
	function sound() {
		muted = !muted;
		audio.setMuted(muted);
		if (!muted) {
			audio.unlock();
			audio.play('select');
		}
	}
	async function fullscreen() {
		try {
			if (document.fullscreenElement) await document.exitFullscreen();
			else await document.documentElement.requestFullscreen();
		} catch {
			notice = 'Fullscreen is unavailable in this browser.';
		}
	}
	function choose(id: FighterId, side: Side = active) {
		active = side;
		const other = side === 0 ? 1 : 0;
		if (picks[other] === id) return;
		picks[side] = id;
		audio.play(id);
	}
	function cycle(s: Side, d: number) {
		const options = order.filter((id) => id !== picks[1 - s]);
		choose(options[(options.indexOf(picks[s]) + d + options.length) % options.length], s);
	}
	function mode(v: boolean, practice = false) {
		training = practice;
		local = v;
		active = 0;
		audio.play('select');
	}
	function difficulty(d: number) {
		level = (level + d + levels.length) % levels.length;
		audio.play('select');
	}
	function skip() {
		if (game.phase !== 'ready' || screen !== 'game') return;
		game.phaseFrame = (game.round === 1 ? FIRST_INTRO_FRAMES : READY_FRAMES) - 1;
		input.reset();
	}
	function resetPractice() {
		if (screen !== 'game' || !training || game.phase === 'ready') return;
		game = practicePair(...picks);
		arena?.reset();
		cue = ['', ''];
		input.reset();
		clock.reset(performance.now());
		audio.play('select');
	}
	function nextDrill() {
		if (screen !== 'game' || !training || game.phase !== 'fight') return;
		drill = (drill + 1) % drills.length;
		audio.play('select');
	}
	function resume() {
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
	async function start() {
		screen = 'loading';
		notice = '';
		audio.unlock();
		audio.play('confirm');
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
			if (!arena) {
				const mod = await import('../lib/render/arena');
				if (destroyed) return;
				arena = mod.createArena(canvas, fx, bg, game);
			} else arena.reset();
			arena.draw(game, 0);
			resume();
			if (document.hidden) pause();
		} catch (error) {
			console.error(error);
			screen = 'error';
		}
	}
	function controls() {
		moves = 0;
		guide = true;
		audio.play('select');
		dialog.showModal();
	}
	function close() {
		guide = false;
		dialog.close();
	}
	function option(i: number) {
		if (i === 0) {
			if (screen === 'paused') resume();
			else void start();
		} else if (i === 1 && screen === 'paused') controls();
		else home();
	}
	function command(cmd: Command, side?: Side) {
		if (guide) {
			if (['back', 'guide', 'accept', 'menu'].includes(cmd)) close();
			else if (['left', 'right'].includes(cmd)) moves = (moves + (cmd === 'left' ? 2 : 1)) % 3;
			return;
		}
		if (menu) {
			if (cmd === 'left' || cmd === 'right')
				cycle(
					local && pads[1] && side !== undefined ? side : side === 1 ? 1 : active,
					cmd === 'right' ? 1 : -1
				);
			if (cmd === 'other' || cmd === 'up' || cmd === 'down') active = active === 1 ? 0 : 1;
			if (cmd === 'mode') mode(!local && !training, local);
			if (cmd === 'level' && !local && !training) difficulty(1);
			if (cmd === 'menu' || cmd === 'accept') void start();
			if (cmd === 'guide') controls();
		} else if (screen === 'game') {
			if (cmd === 'menu') pause();
			else if (cmd === 'accept') skip();
			else if (cmd === 'back') resetPractice();
			else if (cmd === 'drill') nextDrill();
		} else if (screen !== 'loading') {
			if (cmd === 'back' || cmd === 'menu') {
				if (screen === 'paused') resume();
				else home();
				return;
			}
			if (screen === 'error') {
				if (cmd === 'accept') home();
				return;
			}
			const length = screen === 'paused' ? 3 : 2;
			if (cmd === 'up' || cmd === 'down')
				index = (index + (cmd === 'up' ? -1 : 1) + length) % length;
			if (cmd === 'accept') option(index);
		}
	}
	function keydown(e: KeyboardEvent) {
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
			e.target instanceof HTMLButtonElement &&
			e.target.matches(':focus-visible')
		)
			return;
		if (e.code === 'Enter' && !guide) {
			e.preventDefault();
			command('accept');
			return;
		}
		if (guide && (e.code === 'ArrowRight' || e.code === 'ArrowLeft')) {
			moves = (moves + (e.code === 'ArrowLeft' ? 2 : 1)) % 3;
			return;
		}
		if (menu && !guide) {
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
			audio.play(e.type, Math.max(-0.7, Math.min(0.7, e.x * 0.2)), id);
			arena?.event(e, game);
			let message = '';
			if (e.type === 'perfect') message = 'Perfect!';
			if (e.type === 'parry') message = 'Parry!';
			if ((e.type === 'forward' || e.type === 'special') && cue[e.side] !== 'Perfect!')
				message = roster[id].moves[e.type === 'forward' ? 1 : 0][0];
			if (message) {
				cue[e.side] = message;
				cueTime[e.side] = game.frame + 40;
			}
		}
		for (const s of sides) if (cue[s] && game.frame >= cueTime[s]) cue[s] = '';
	}
	onMount(() => {
		let raf = 0;
		function frame(now: number) {
			raf = requestAnimationFrame(frame);
			const next = input.poll(command, (s) => {
				if (s === 0 || local || training) pause('Controller disconnected');
			});
			if (next[0] !== pads[0] || next[1] !== pads[1]) pads = next;
			if (screen !== 'game') return;
			const ticks = clock.advance(now);
			if (!ticks) return;
			for (let i = 0; i < ticks; i++) update();
			arena?.draw(game, clock.drawMs);
			game = { ...game };
			if (game.phase === 'over') {
				screen = 'over';
				index = 0;
			}
		}
		raf = requestAnimationFrame(frame);
		const hide = () => {
			if (document.hidden) pause();
		};
		const change = () => (full = !!document.fullscreenElement);
		document.addEventListener('visibilitychange', hide);
		document.addEventListener('fullscreenchange', change);
		return () => {
			destroyed = true;
			cancelAnimationFrame(raf);
			arena?.dispose();
			audio.dispose();
			document.removeEventListener('visibilitychange', hide);
			document.removeEventListener('fullscreenchange', change);
		};
	});
</script>

<svelte:head>
	<title>Da’va — Legends of Persia</title>
	<meta
		name="description"
		content="Choose your warrior and duel on Mount Damavand. A Persian 3D fighting game for two local players or one against the CPU."
	/>
</svelte:head>
<svelte:window
	onkeydown={keydown}
	onkeyup={(e: KeyboardEvent) => input.key(e.code, false)}
	onblur={() => pause()}
	onpointerdown={() => audio.unlock()}
/>
<main class={{ playing: !menu }}>
	{#if menu}
		<div class="scene" style="background-image:url('./art/ember-pass.webp')"></div>
		<div class="sky"></div>
		{#each sides as s (s)}
			{const id = $derived(picks[s])}
			<div class="portrait side{s}" data-id={id}>
				{#key id}<img src={portrait(id)} alt="" fetchpriority="high" />{/key}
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
			<div class="brand"><img src="./crest.svg" alt="" />Da’va</div>
			<h1><span>Fighter Select</span></h1>
			<div class="utilities">
				<button aria-label={muted ? 'Enable sound' : 'Mute sound'} onclick={sound}>
					{#if muted}<VolumeX />{:else}<Volume2 />{/if}
				</button>
				<button
					aria-label={full ? 'Exit fullscreen' : 'Fullscreen'}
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
				<Cpu />Vs CPU
			</button>
			<button class={{ chosen: local }} aria-pressed={local} onclick={() => mode(true)}>
				<Users />Local VS
			</button>
			<button
				class={{ chosen: training }}
				aria-pressed={training}
				onclick={() => mode(false, true)}
			>
				<Target /> Training
			</button>
		</div>
		<div class="versus" aria-hidden="true"><span>VS</span></div>
		{#each sides as s (s)}
			{const fighter = $derived(roster[picks[s]])}
			<section class={['fighter', 'side' + s, { active: active === s }]}>
				<button class="tag" aria-pressed={active === s} onclick={() => (active = s)}>
					{s === 0 ? 'Player 1' : local ? 'Player 2' : training ? 'Spar' : 'CPU'}
				</button>
				<div class="name">
					<button
						aria-label={'Previous ' + playerTags[s] + ' fighter'}
						onclick={() => cycle(s, -1)}
					>
						<ChevronLeft />
					</button>
					<button class={{ long: fighter.name.length > 8 }} onclick={() => (active = s)}>
						{fighter.name}
					</button>
					<button aria-label={'Next ' + playerTags[s] + ' fighter'} onclick={() => cycle(s, 1)}>
						<ChevronRight />
					</button>
				</div>
				<div class="epithet">{fighter.title}</div>
			</section>
		{/each}
		<div class="roster" aria-label="Fighters">
			{#each order as id (id)}
				{const s = $derived(picks.indexOf(id))}
				<button
					class={['thumb', 'side' + s, { current: s === active }]}
					data-id={id}
					aria-label={roster[id].name}
					title={roster[id].name}
					onclick={() => {
						if (s === -1) choose(id);
						else {
							active = s as Side;
							audio.play(id);
						}
					}}
				>
					<span><img src={'./art/thumb/' + id + '.webp'} alt="" /></span>
					{#if s >= 0}<b>{playerTags[s]}</b>{/if}
				</button>
			{/each}
		</div>
		<footer>
			<button class="guide" onclick={controls}><Gamepad2 /> Controls</button>
			<button class="gold fight" onclick={() => void start()}><Swords />Fight</button>
			{#if training}<div class="training-status">
					<small>Training</small> Unlimited super
				</div>{:else if !local}
				<div class="difficulty">
					<small>Difficulty</small>
					<div>
						<button aria-label="Decrease difficulty" onclick={() => difficulty(-1)}>
							<ChevronLeft />
						</button>{levels[level]}<button
							aria-label="Increase difficulty"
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
				{ introducing, chargedScene: superSide !== -1, finished: screen === 'over' }
			]}
		>
			<div
				class="scene"
				style="background-image:url('./art/ember-pass.webp')"
				{@attach (node: HTMLDivElement) => {
					bg = node;
				}}
			></div>
			<canvas
				{@attach (node: HTMLCanvasElement) => {
					canvas = node;
				}}
				aria-label="3D arena at Mount Damavand"
			></canvas>
			<canvas
				{@attach (node: HTMLCanvasElement) => {
					fx = node;
				}}
				aria-hidden="true"
			></canvas>
			{#if introducing}
				{const id = $derived(picks[entrant])}
				{#key id}
					<div class={['entry', 'entry' + entrant]}>
						<small>{roster[id].title}</small>
						<strong>{roster[id].name}</strong>
					</div>
				{/key}
				<button class="skip" onclick={skip}>Skip intro <kbd>{pads[0] ? 'A' : 'Enter'}</kbd></button>
			{/if}
			{#if superSide !== -1}
				{const casting = $derived(picks[superSide])}
				<div class="unleash" style:--tint={roster[casting].color}>
					{roster[casting].moves[2][0]}
				</div>
			{/if}
			<div class="hud">
				{#each sides as s (s)}
					{const f = $derived({ ...game.fighters[s] })}
					<div class="stats side{s}">
						<div class="statname">
							<small>{playerTags[s]}</small>{roster[f.id].name}
							<div class="rounds">
								{#each sides as marker (marker)}<i class={{ won: f.wins > marker }}></i>{/each}
							</div>
						</div>
						<div class="health" aria-label={roster[f.id].name + ' health ' + f.health}>
							<i style:width={f.health + '%'}></i>
							<div style:width={f.health + '%'}></div>
						</div>
						{#if f.combo >= 2}
							{#key f.combo}<div class="chain">
									<strong>{f.combo}</strong> hits <span>{f.comboDamage} damage</span>
								</div>{/key}
						{/if}
						{#if cue[s]}<div class="cue">{cue[s]}</div>{/if}
					</div>
					<div class={['power', 'side' + s, { charged: f.meter === 100 }]}>
						{#if f.timing > 0 && (local || training || s === 0)}<div class="prompt">
								{#if training && f.action === 'punch'}<span>
										{pads[s] ? 'X' : s ? 'J' : 'F'} Cross ·
									</span>
								{:else if training && (f.action === 'cross' || f.action === 'uppercut')}<span>
										{pads[s] ? 'A' : s ? 'K' : 'G'} Kick ·
									</span>{/if}
								<b style={'--timer:' + f.timing * 360 + 'deg'}>{pads[s] ? 'Y' : s ? 'L' : 'H'}</b> Special
							</div>{/if}
						<div class="bar"><div style:width={f.meter + '%'}></div></div>
						<small>
							{f.meter === 100 ? (pads[s] ? 'RB' : s ? 'O' : 'T') + ' · Super' : 'Super'}
							{#if f.heat}
								· Heat ×{f.heat}{/if}{#if f.chill > 0}
								· Frost{/if}
						</small>
					</div>
				{/each}
				{#if training && game.phase === 'fight' && superSide === -1}
					<div class="practice">
						<button onclick={nextDrill} aria-label="Change sparring drill">
							<kbd>{pads[0] ? 'View' : 'Q'}</kbd>{drills[drill]}
						</button>
						<button onclick={resetPractice}><kbd>{pads[0] ? 'B' : '⌫'}</kbd>Reset</button>
					</div>
				{/if}
				<div class="timer">{training ? '∞' : game.seconds}</div>
				<button class="pause" onclick={() => pause()} aria-label="Pause">
					<Pause size={18} fill="currentColor" />
				</button>
			</div>
			{#if !introducing && (game.phase === 'ready' || (game.phase === 'ko' && game.phaseFrame < 45) || (game.phase === 'fight' && game.phaseFrame < 23))}
				{#key game.phase}<div class={['shout', { finish: game.phase === 'ko' }]}>
						{game.phase === 'ko'
							? game.winner === null
								? 'Draw'
								: game.seconds === 0
									? 'Time'
									: 'K.O.'
							: game.phase === 'ready'
								? training
									? 'Training'
									: 'Round ' + game.round
								: 'Fight'}
					</div>{/key}
			{/if}
		</div>
		{#if screen === 'game'}
			<div class="touch">
				{#each touchKeys as key, i (key)}
					<button
						aria-label={key}
						class={key}
						onpointerdown={(e) => pointer(e, key)}
						onlostpointercapture={(e) => input.pointer(e.pointerId)}
					>
						{touchLabels[i]}
					</button>
				{/each}
			</div>
		{:else}
			<div
				class={[
					'overlay',
					{
						result: screen === 'over',
						west: screen === 'over' && game.fighters[game.winner ?? 0].facing === -1
					}
				]}
			>
				<div class="panel">
					{#if screen === 'loading'}<h2>Mount Damavand</h2>
						<p>Entering the arena…</p>
					{:else if screen === 'error'}<h2>Arena unavailable</h2>
						<p>Check that WebGL 2 is enabled and try again.</p>
						<button onclick={home}>Fighter Select</button>
					{:else}
						{#if screen === 'over'}<small>
								Victory · {game.fighters[game.winner ?? 0].wins} – {game.fighters[
									game.winner === 0 ? 1 : 0
								].wins}
							</small>{:else}<small>{notice || 'Mount Damavand'}</small>{/if}
						<h2>{screen === 'over' ? roster[picks[game.winner ?? 0]].name + ' wins' : 'Paused'}</h2>
						<button class={{ focus: index === 0 }} onclick={() => option(0)}>
							{#if screen === 'over'}<RotateCcw />Rematch{:else}<Play />Resume{/if}
						</button>
						{#if screen === 'paused'}<button class={{ focus: index === 1 }} onclick={controls}>
								<Gamepad2 />Controls
							</button>{/if}
						<button class={{ focus: index === (screen === 'paused' ? 2 : 1) }} onclick={home}>
							<LayoutGrid />Fighter Select
						</button>
						<button onclick={sound}>
							{#if muted}<VolumeX />Enable sound{:else}<Volume2 />Mute sound{/if}
						</button>
					{/if}
				</div>
			</div>
		{/if}
	{/if}
</main>
<dialog
	{@attach (node: HTMLDialogElement) => {
		dialog = node;
	}}
	oncancel={close}
	aria-label="Controls and moves"
>
	<button class="close" aria-label="Close" onclick={close}><X /></button>
	<nav>
		<button class={{ chosen: !moves }} onclick={() => (moves = 0)}>
			<Gamepad2 />Controls
		</button><button class={{ chosen: moves === 1 }} onclick={() => (moves = 1)}>
			<BookOpen />Moves
		</button>
		<button class={{ chosen: moves === 2 }} onclick={() => (moves = 2)}><Swords /> Tech</button>
	</nav>
	{#if moves === 2}
		{#each lessons as lesson (lesson[0])}<div class="move">
				<strong>{lesson[0]}</strong><span>{lesson[1]}</span>
			</div>{/each}
	{:else if moves === 1}
		{#each picks as id (id)}
			<h3>{roster[id].name}</h3>
			{#each roster[id].moves as move, i (move)}
				<div class="move">
					<strong>
						{move[0]}<small>{['Special', 'Forward + Special', 'Super'][i]}</small>
					</strong><span>{move[1]}</span>
				</div>
			{/each}
		{/each}
	{:else}
		<table>
			<thead>
				<tr><th>Action</th><th>Player 1</th><th>Player 2</th><th>Gamepad</th></tr>
			</thead><tbody>
				{#each help as row (row)}<tr>
						{#each row as cell (cell)}<td>{cell}</td>{/each}
					</tr>{/each}
			</tbody>
		</table>
		<p>
			Press a button on each controller to connect. {pads.filter(Boolean).length} connected. Use Esc or
			Start to pause.
		</p>
		<p>
			On select, use A / D for P1 and the arrows for the rival. On a pad, use left or right to pick,
			RB to switch sides, LB for mode, Y for difficulty and A to fight.
		</p>
	{/if}
	<p>
		<strong>Timing</strong> · Guard just before impact to parry. Tap Special when the ring appears after
		a hit or parry. Hold toward your rival for the second special. Fill the meter for a super.
	</p>
</dialog>
