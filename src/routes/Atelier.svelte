<script lang="ts">
	import { asset, resolve } from '$app/paths';
	import {
		ArrowRight,
		Image as Picture,
		Minus,
		Plus,
		RotateCcw,
		Rotate3d,
		X
	} from '@lucide/svelte';
	import { weapons } from '../lib/game/moves';
	import { roster } from '../lib/game/roster';
	import type { Atelier, StudyFighter, StudyPose, StudyView } from '../lib/render/atelier';

	const fighters = ['rostam', 'zahak'] as const;
	let { id }: { id: StudyFighter } = $props();
	const character = $derived(roster[id]);
	const poses = $derived([
		['idle', 'گارد'],
		['rest', 'ایستاده'],
		['punch', 'مشت'],
		['kick', 'لگد'],
		['weapon', weapons[id].name],
		...(id === 'zahak' ? [['special', character.moves[0][0]] as const] : [])
	] as const);
	const views = $derived([
		['front', 'روبه‌رو'],
		['quarter', 'سه‌رخ'],
		['back', 'پشت'],
		['face', 'چهره'],
		['hand', 'دست'],
		...(id === 'zahak' ? [['viper', 'افعی'] as const] : [])
	] as const);

	let studio = $state.raw<Atelier>();
	let failed = $state(false);
	let previous = $state(false);
	let reference = $state(false);
	let pose = $state<StudyPose>('idle');
	let view = $state<StudyView>('front');
	let orbited = $state(false);

	function display(canvas: HTMLCanvasElement) {
		let active = true;
		void import('../lib/render/atelier')
			.then(({ createAtelier }) =>
				active ? createAtelier(canvas, id, () => (orbited = true)) : undefined
			)
			.then((instance) => {
				if (!instance) return;
				if (!active) return instance.dispose();
				studio = instance;
				// Keep shared study links usable on a static host without a router query store.
				const query = new URLSearchParams(location.search);
				const position = poses.find(([key]) => key === query.get('pose'));
				const camera = views.find(([key]) => key === query.get('view'));
				if (position) select(position[0]);
				if (camera) frame(camera[0]);
				if (query.get('reference') === '1' && matchMedia('(orientation: landscape)').matches)
					reference = true;
			})
			.catch(() => (failed = true));
		return () => {
			active = false;
			studio?.dispose();
		};
	}

	function select(choice: StudyPose) {
		if (choice === 'rest' && previous) {
			previous = false;
			studio?.compare(false);
		}
		orbited = false;
		pose = choice;
		view = choice === 'rest' || choice === 'idle' ? 'front' : 'quarter';
		studio?.select(choice);
	}
	function compare(old: boolean) {
		if (matchMedia('(max-aspect-ratio: 1/1)').matches) reference = false;
		if (old && pose === 'rest') {
			// Only the imported mesh has a neutral bind pose.
			const previousView = view;
			select('idle');
			frame(previousView);
		}
		previous = old;
		studio?.compare(old);
	}
	function frame(choice: StudyView) {
		orbited = false;
		view = choice;
		studio?.view(choice);
	}
	function shortcut(event: KeyboardEvent) {
		if (event.key === 'Escape') reference = false;
		if (!studio || event.metaKey || event.altKey || event.ctrlKey || !studioVisible()) return;
		const step = 1 / 18;
		switch (event.key) {
			case 'Home':
				frame('front');
				break;
			case 'ArrowLeft':
				studio.drag(-step, 0);
				break;
			case 'ArrowRight':
				studio.drag(step, 0);
				break;
			case 'ArrowUp':
				studio.drag(0, -step);
				break;
			case 'ArrowDown':
				studio.drag(0, step);
				break;
			case '+':
			case '=':
				studio.magnify(1.25);
				break;
			case '-':
				studio.magnify(0.8);
				break;
			default:
				return;
		}
		event.preventDefault();
	}

	function studioVisible() {
		return !(reference && matchMedia('(max-aspect-ratio: 1/1)').matches);
	}
</script>

<svelte:head>
	<title>{character.name} | پیکرهٔ سه‌بعدی | دعوا</title>
</svelte:head>
<svelte:window onkeydown={shortcut} />

<main
	class={[
		'atelier',
		id,
		{ reference, detail: view === 'face' || view === 'hand' || view === 'viper' }
	]}
>
	<img class="mural" src={asset(`art/${id}-ii.webp`)} alt="" />
	<div class="stage">
		<svg
			class="seal"
			aria-hidden="true"
			viewBox="-250 -250 500 500"
			fill="none"
			stroke="currentColor"
			stroke-width="0.65"
		>
			<circle r="208" />
			<circle r="213" stroke-dasharray="1 4.58" stroke-width="3" />
			<circle r="238" />
			<circle r="242" />
			{#each Array(48).keys() as i (i)}
				<path
					d="M-14 218Q-8 218 0 234Q8 218 14 218Q8 218 0 215Q-8 218 -14 218Z"
					transform={'rotate(' + i * 7.5 + ')'}
				/>
			{/each}
			{#each Array(12).keys() as i (i)}
				<g transform={'rotate(' + i * 30 + ')'}>
					<path
						d="M0 92Q-52 132 0 203Q52 132 0 92ZM0 106Q-39 137 0 197Q39 137 0 106Z"
						opacity=".48"
					/>
					<path d="M0 235L4 240L0 248L-4 240Z" fill="currentColor" />
				</g>
			{/each}
		</svg>
		<canvas
			{@attach display}
			aria-label="پیکرهٔ سه‌بعدی {character.name}، با کلیدهای جهت بچرخانید و با مثبت و منفی بزرگ و کوچک کنید."
		></canvas>
		{#if failed}
			<div class="message" role="alert">
				پیکره باز نشد. <button onclick={() => location.reload()}>تلاش دوباره</button>
			</div>
		{:else if !studio}
			<div class="message busy" role="status">در حال بارگذاری پیکره…</div>
		{/if}
	</div>

	<div class="rail top">
		<a href={resolve('/')} aria-label="بازگشت به بازی"><ArrowRight /><span>بازگشت به بازی</span></a>
		<div class="rule"></div>
		<nav aria-label="پیکرهٔ مبارز">
			{#each fighters as fighter (fighter)}
				<a
					href={resolve(`/${fighter}`)}
					aria-current={fighter === id ? 'page' : undefined}
					aria-label={roster[fighter].name}
				>
					<img src={asset(`art/thumb/${fighter}.webp`)} alt="" />
					<span>{roster[fighter].name}</span>
				</a>
			{/each}
		</nav>
		<div class="rule"></div>
		<div class="versions" role="group" aria-label="مقایسهٔ پیکره‌ها">
			<button
				disabled={!studio}
				aria-label="پیکرهٔ تازه"
				aria-pressed={!previous}
				onclick={() => compare(false)}
			>
				<span>پیکرهٔ</span> تازه
			</button>
			<button
				disabled={!studio}
				aria-label="پیکرهٔ پیشین"
				aria-pressed={previous}
				onclick={() => compare(true)}
			>
				<span>پیکرهٔ</span> پیشین
			</button>
		</div>
	</div>

	<div class="choices">
		<div class="signature">
			<h1>{character.name}</h1>
			<div>{character.title}</div>
		</div>
		<div class="poses" role="group" aria-label="حالت {character.name}">
			{#each poses as [key, label] (key)}
				<button disabled={!studio} aria-pressed={pose === key} onclick={() => select(key)}>
					{label}
				</button>
			{/each}
		</div>
	</div>

	{#if reference}
		<div class="artwork">
			{#if view === 'face' || view === 'viper' || (id === 'zahak' && pose === 'special')}
				<img src={asset(`art/${id}-ii.webp`)} alt="نگارهٔ چهرهٔ {character.name}" />
			{:else}
				<img
					class="study"
					src={asset(`art/${id}-study.webp`)}
					alt="طرح مرجع پیکرهٔ {character.name}"
				/>
			{/if}
			<button class="dismiss" aria-label="بستن نگاره" onclick={() => (reference = false)}>
				<X />
			</button>
		</div>
	{/if}

	<div class="rail bottom">
		<button class="art" aria-pressed={reference} onclick={() => (reference = !reference)}>
			<Picture /><span>طرح مرجع</span>
		</button>
		<div class="views" role="group" aria-label="زاویهٔ دید">
			{#each views as [key, label] (key)}
				<button
					disabled={!studio}
					aria-pressed={view === key && !orbited}
					onclick={() => frame(key)}
				>
					{label}
				</button>
			{/each}
		</div>
		<div class="tools" dir="ltr">
			<button
				disabled={!studio}
				onclick={() => studio?.magnify(0.8)}
				aria-label="کوچک‌نمایی"
				title="کوچک‌نمایی"
			>
				<Minus />
			</button>
			<button
				disabled={!studio}
				onclick={() => studio?.magnify(1.25)}
				aria-label="بزرگ‌نمایی"
				title="بزرگ‌نمایی"
			>
				<Plus />
			</button>
			<button
				disabled={!studio}
				onclick={() => frame('front')}
				aria-label="بازنشانی دوربین"
				title="بازنشانی دوربین"
			>
				<RotateCcw />
			</button>
		</div>
	</div>
	<div class="hint"><Rotate3d /> برای چرخاندن بکشید</div>
</main>

<style>
	.atelier {
		--edge: max(4vw, env(safe-area-inset-right), env(safe-area-inset-left));
		--bar: clamp(54px, 9dvh, 100px);
		--warm: #eac787;
		--muted: #c3bbac;
		background:
			radial-gradient(ellipse at 50% 82%, #b779362e, transparent 40%),
			radial-gradient(ellipse at 58% 34%, #446961, #1a3130 32%, #10181b 57%, #0b0d10 84%);
		font: 500 clamp(14px, 1.92dvh, 19px)/1.5 var(--sans);
		color: var(--muted);
	}
	.atelier::after {
		content: '';
		pointer-events: none;
		position: absolute;
		inset: 0;
		background: linear-gradient(#0504048f, transparent 23%, transparent 68%, #09080acc);
		z-index: -1;
	}
	.zahak {
		background:
			radial-gradient(ellipse at 50% 82%, #d272222e, transparent 40%),
			radial-gradient(ellipse at 58% 34%, #8e4b4c, #461a28 32%, #21111d 57%, #100a10 84%);
	}
	.mural {
		height: 110%;
		position: absolute;
		inset: 1% auto auto -40dvh;
		max-width: none;
		filter: grayscale(0.66) sepia(0.32);
		mask-image: radial-gradient(ellipse closest-side at 72% 37%, #000 23%, transparent 99%);
		opacity: 0.24;
		z-index: -2;
	}
	.stage,
	.artwork {
		position: absolute;
		inset: var(--bar) 18%;
		display: grid;
		place-items: center;
	}
	.stage {
		inset-block: calc(var(--bar) / 2);
	}
	.seal {
		position: absolute;
		height: min(85%, 60vw);
		top: 44%;
		transform: translateY(-50%);
		color: #f6d493;
		opacity: 0.24;
		pointer-events: none;
	}
	canvas {
		pointer-events: all;
		cursor: grab;
		touch-action: none;
		mask-image:
			linear-gradient(transparent, #000 7% 90%, transparent 100%),
			linear-gradient(90deg, transparent, #000 9% 91%, transparent 100%);
		mask-composite: intersect;
	}
	canvas:active {
		cursor: grabbing;
	}
	.message {
		font-size: 1.14em;
		z-index: 1;
		color: var(--paper);
	}
	.message button {
		color: var(--gold);
	}
	.busy {
		animation: pulse 1.6s ease-in-out infinite alternate;
	}
	@keyframes pulse {
		to {
			opacity: 0.58;
		}
	}
	.rail,
	.rail a,
	.rail > div,
	.choices,
	.hint,
	.signature {
		display: flex;
		align-items: center;
	}
	.rail {
		position: absolute;
		inset: 0 var(--edge) auto;
		height: var(--bar);
		justify-content: space-between;
		gap: 2em;
	}
	.rule {
		flex: 1;
		height: 1px;
		background: linear-gradient(90deg, #e4b7720d, #e4b77276, #e4b7720d);
	}
	nav {
		gap: 1em;
		margin: 0;
	}
	nav::after {
		content: '';
		order: 1;
		width: 0.42em;
		height: 0.42em;
		background: var(--warm);
		transform: rotate(45deg);
		box-shadow:
			0 0 0 3px #1b2525,
			0 0 0 4px #d6b98299;
	}
	nav a {
		font: 700 1.32em/1 var(--display);
	}
	nav a:first-child {
		flex-direction: row-reverse;
	}
	nav a:last-child {
		order: 2;
	}
	nav img {
		width: min(2.2em, 7dvh);
		aspect-ratio: 1;
		border-radius: 50%;
		border: 1px solid #aa9370;
		background: #180f16;
		filter: saturate(0.45);
	}
	nav [aria-current] {
		color: var(--gold);
	}
	nav [aria-current] img,
	nav a:hover img {
		filter: none;
		border-color: var(--gold);
		box-shadow: 0 0 1.05em #eea74038;
	}
	.rail a,
	.rail button,
	.choices button {
		min-height: 44px;
		letter-spacing: 0;
	}
	.rail a,
	.art,
	.hint {
		gap: 0.6em;
	}
	.atelier :global(svg.lucide) {
		width: 1.22em;
		height: 1.22em;
		stroke-width: 1.6;
	}
	.rail a:hover,
	.atelier button:hover {
		color: var(--paper);
	}
	.rail a:focus-visible {
		outline: 2px solid var(--warm);
	}
	.atelier button:disabled {
		cursor: default;
	}
	button[aria-pressed='true'] {
		color: var(--gold);
	}
	.views,
	.versions {
		gap: 1.7em;
	}
	.views button,
	.versions button {
		position: relative;
		gap: 0.25em;
	}
	.views button::after,
	.versions button::after {
		content: '';
		position: absolute;
		bottom: 0.15em;
		width: 100%;
		height: 2px;
		background: linear-gradient(90deg, transparent, currentColor, transparent);
		transform: scaleX(0);
		transition: transform 0.22s;
	}
	.rail button[aria-pressed='true']::after {
		transform: scaleX(1);
	}
	.choices {
		position: absolute;
		right: 5%;
		width: 14%;
		top: 50%;
		transform: translateY(-50%);
		flex-direction: column;
		gap: 5dvh;
	}
	.signature {
		flex-direction: column;
		white-space: nowrap;
		color: var(--warm);
		font: 700 clamp(20px, 3.2dvh, 36px)/1.5 var(--display);
	}
	h1 {
		position: static;
		transform: none;
		display: block;
		margin-block: -0.4em 0.04em;
		padding-inline: 0.18em;
		font: 700 min(9vw, 11dvh)/1.98 var(--script);
		background: linear-gradient(#fff5c9 38%, #e3af65 71%, #9e622b);
		background-clip: text;
		color: transparent;
		filter: drop-shadow(0 0.06em 0.12em #0c0a07);
	}
	h1:before,
	h1:after {
		display: none;
	}
	.rostam h1:first-letter {
		margin-inline-end: -0.32em;
	}
	.zahak h1 {
		font-size: min(7.2vw, 10.3dvh);
	}
	.signature div::after {
		content: '';
		display: block;
		background: url('../lib/assets/palmette.svg') center / contain no-repeat;
		width: 4em;
		height: 0.82em;
		margin: 0.22em auto 0;
	}
	.poses {
		display: grid;
		align-items: center;
		text-align: right;
	}
	.poses button {
		gap: 0.94em;
		justify-content: start;
		height: 6.3dvh;
		font-size: 1.14em;
		white-space: nowrap;
	}
	.poses button:before {
		content: '';
		width: 0.45em;
		height: 0.45em;
		transform: rotate(45deg);
		border: 1px solid #d4bb8299;
		transition: background 0.2s;
	}
	.poses button[aria-pressed='true']:before {
		background: var(--warm);
		border-color: var(--warm);
		box-shadow:
			0 0 0 3px #122322,
			0 0 0 4px #e8cb8e99,
			0 0 0.95em #eec367;
	}
	.bottom {
		top: auto;
		bottom: 0;
	}
	.views {
		position: absolute;
		left: 50%;
		transform: translateX(-50%);
	}
	.tools {
		margin-left: -0.66em;
	}
	.tools button {
		width: 44px;
	}
	.hint {
		position: absolute;
		left: var(--edge);
		bottom: calc(var(--bar) + 1.25em);
		color: #c6baa7;
		font-size: 0.88em;
	}
	.reference .choices,
	.reference .hint,
	.reference .mural {
		visibility: hidden;
	}
	.reference .stage {
		left: 0;
		right: 49%;
	}
	.artwork {
		left: 51%;
		right: var(--edge);
	}
	.artwork img {
		position: absolute;
		height: 100%;
		width: 100%;
		object-fit: contain;
	}
	/* Align the reference with the upright model in side-by-side view. */
	@media (orientation: landscape) {
		.artwork .study {
			top: 4%;
			height: 90%;
		}
	}
	.dismiss {
		position: absolute;
		top: 0;
		right: 0;
		background: #090806ad;
		border: 1px solid #f5cd8433;
		color: var(--paper);
		width: 44px;
		aspect-ratio: 1;
		border-radius: 50%;
	}
	@media (max-aspect-ratio: 4/3) {
		.stage {
			left: 6%;
			right: 21%;
		}
		.mural {
			opacity: 0.14;
		}
		.hint {
			display: none;
		}
	}
	@media (max-width: 740px) {
		.rail a span,
		.versions button span {
			display: none;
		}
		.rail {
			gap: 0.6em;
		}
		nav {
			gap: 0.6em;
		}
		nav a {
			width: 44px;
			justify-content: center;
		}
		.versions {
			gap: 0.5em;
		}
		.versions button {
			min-width: 44px;
		}
	}
	@media (max-aspect-ratio: 1/1) {
		.atelier {
			--bar: 58px;
		}
		.rail {
			gap: 0.5em;
		}
		.signature div,
		.detail .signature,
		.mural {
			display: none;
		}
		.stage {
			inset: var(--bar) 0 156px;
		}
		.seal {
			height: min(94vw, 92%);
			width: auto;
		}
		.choices {
			display: contents;
		}
		.signature {
			position: absolute;
			top: var(--bar);
			right: var(--edge);
			pointer-events: none;
		}
		h1,
		.zahak h1 {
			margin-top: 0;
			font-size: min(10vw, 5dvh);
		}
		.poses,
		.bottom {
			inset: auto var(--edge) 0;
			justify-content: space-between;
		}
		.poses {
			display: flex;
			position: absolute;
			bottom: 102px;
		}
		.poses button {
			min-height: 42px;
			height: 44px;
			font-size: min(1em, 3.85vw);
		}
		.poses button:before {
			display: none;
		}
		.views {
			bottom: 52px;
			width: 100%;
			justify-content: space-evenly;
			gap: 0.4em;
		}
		.bottom {
			border-top: 1px solid #d4bb8230;
			height: 52px;
		}
		.reference .stage,
		.reference .choices .poses,
		.reference .tools,
		.reference .views {
			display: none;
		}
		.artwork {
			inset: var(--bar) var(--edge);
		}
	}
	@media (max-height: 640px) and (orientation: landscape) {
		.atelier {
			--bar: 44px;
			font-size: 13px;
		}
		.choices {
			gap: 1dvh;
		}
		h1,
		.zahak h1 {
			margin-top: 0;
			font-size: min(7vw, 9dvh);
		}
		.poses button {
			min-height: 0;
			height: min(9dvh, calc((81dvh - 90px) / 6));
			font-size: 1em;
		}
		.hint,
		.signature div {
			display: none;
		}
		.views,
		.versions {
			gap: 1.2em;
		}
		.tools button {
			width: 35px;
		}
	}
	@media (max-width: 480px) and (orientation: landscape) {
		.choices {
			right: 3%;
			width: 22%;
		}
		.poses button {
			gap: 0.35em;
		}
		.bottom {
			gap: 0.2em;
		}
		.views {
			position: static;
			transform: none;
			gap: 0.55em;
		}
		.tools button {
			width: 28px;
		}
		.art span {
			position: absolute;
			clip-path: inset(50%);
		}
		.art {
			width: 40px;
		}
	}
</style>
