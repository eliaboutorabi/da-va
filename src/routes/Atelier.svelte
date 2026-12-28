<script lang="ts">
	import { asset, resolve } from '$app/paths';
	import {
		ArrowRight,
		ChevronLeft,
		ChevronRight,
		Image as Picture,
		Minus,
		Plus,
		RotateCcw,
		Rotate3d,
		Volume2,
		Square,
		X
	} from '@lucide/svelte';
	import { lines, lineNames } from '../lib/game/voice-review';
	import { dialogue } from '../lib/game/dialogue';
	import { weapons } from '../lib/game/moves';
	import { roster } from '../lib/game/roster';
	import { ids } from '../lib/game/types';
	import { portrait } from './portrait';
	import type { Atelier, StudyFighter, StudyPose, StudyView } from '../lib/render/atelier';

	let { id }: { id: StudyFighter } = $props();
	const character = $derived(roster[id]);
	const index = $derived(ids.indexOf(id));
	const previousId = $derived(ids[(index + ids.length - 1) % ids.length]);
	const nextId = $derived(ids[(index + 1) % ids.length]);
	const poses = $derived([
		['idle', 'گارد'],
		['rest', 'ایستاده'],
		['punch', 'مشت'],
		['kick', 'لگد'],
		['weapon', weapons[id].name],
		['special', character.moves[0][0]]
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
	let lineIndex = $state(0);
	let playing = $state(false);
	let soundError = $state(false);
	let attempt = 0;
	const line = $derived(lines[lineIndex]);
	const audioLabel = $derived(playing ? 'توقف صدا' : 'پخش صدا · ' + lineNames[line]);
	function silence() {
		attempt++;
		playing = false;
		soundError = false;
		studio?.stop();
	}
	async function listen() {
		if (!studio) return;
		if (playing) return silence();
		if (pose !== 'idle') select('idle');
		if (view !== 'face') frame('face');
		const token = ++attempt;
		playing = true;
		soundError = false;
		const heard = await studio.speak(line).catch(() => false);
		if (token !== attempt) return;
		playing = false;
		if (heard) lineIndex = (lineIndex + 1) % lines.length;
		else soundError = !document.hidden;
	}
	// A change of fighter should retain the chosen detail or move for comparison.
	const angle = $derived(view === 'viper' ? 'face' : view);
	const lens = $derived(pose === 'idle' && angle === 'front' ? '' : `?pose=${pose}&view=${angle}`);

	function followSelection(strip: HTMLElement) {
		const current = strip.querySelector('[aria-current]')!;
		const observer = new ResizeObserver(() => {
			// Scroll the portrait strip alone. Scrolling its ancestors can also
			// move the stage when a phone rotates to landscape.
			const bounds = strip.getBoundingClientRect();
			const icon = current.getBoundingClientRect();
			strip.scrollBy(icon.x - bounds.x + (icon.width - bounds.width) / 2, 0);
		});
		observer.observe(strip);
		return () => observer.disconnect();
	}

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
			attempt++;
			studio?.dispose();
		};
	}

	function select(choice: StudyPose) {
		silence();
		if (choice === 'rest' && previous) {
			previous = false;
			studio?.compare(false);
		}
		orbited = false;
		pose = choice;
		view = studio?.select(choice) ?? 'front';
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
	style:--tint={character.color}
	class={[
		'atelier',
		id,
		{ reference, detail: view === 'face' || view === 'hand' || view === 'viper' }
	]}
>
	<img class="mural" src={portrait(id)} alt="" />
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
		<a class="return" href={resolve(`/?fighter=${id}`)} aria-label="بازگشت به بازی">
			<ArrowRight /><span>بازگشت به بازی</span>
		</a>
		<nav aria-label="پیکرهٔ مبارز">
			<a class="step" href={resolve(`${previousId}/${lens}`)} aria-label="مبارز قبلی">
				<ChevronRight />
			</a>
			<div class="strip" {@attach followSelection}>
				{#each ids as fighter (fighter)}
					<a
						href={resolve(`${fighter}/${lens}`)}
						aria-current={fighter === id ? 'page' : undefined}
						aria-label={roster[fighter].name}
						title={roster[fighter].name}
					>
						<img src={asset(`art/thumb/${fighter}.webp`)} alt="" />
					</a>
				{/each}
			</div>
			<a class="step" href={resolve(`${nextId}/${lens}`)} aria-label="مبارز بعدی">
				<ChevronLeft />
			</a>
		</nav>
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
				<img src={portrait(id)} alt="نگارهٔ چهرهٔ {character.name}" />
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
		<div class="studies">
			<button
				class="art"
				aria-pressed={reference}
				onclick={() => {
					silence();
					reference = !reference;
				}}
			>
				<Picture /><span>طرح مرجع</span>
			</button>
			<button
				class="listen"
				disabled={!studio}
				aria-label={audioLabel}
				title={audioLabel + ' · ' + dialogue[id][line]}
				aria-pressed={playing}
				onclick={listen}
			>
				{#if playing}<Square fill="currentColor" />{:else}<Volume2 />{/if}
				<span>{playing ? 'توقف' : lineIndex === 0 ? 'پخش صدا' : lineNames[line]}</span>
			</button>
		</div>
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
	{#if soundError}<div class="audio-error" role="status">صدا پخش نشد. دوباره تلاش کنید.</div>{/if}
	<div class="hint"><Rotate3d /> برای چرخاندن بکشید</div>
</main>

<style>
	.atelier {
		/* Keep the oversized mural from letting focus scroll the whole stage. */
		overflow: clip;
		--edge: max(4vw, env(safe-area-inset-right), env(safe-area-inset-left));
		--bar: clamp(54px, 9dvh, 100px);
		--warm: #eac787;
		--muted: #c3bbac;
		--light: color-mix(in srgb, var(--tint) 36%, #473445);
		--shade: color-mix(in srgb, var(--tint) 14%, #0d0c16);
		--deep: color-mix(in srgb, var(--tint) 6%, #0d0c16);
		background:
			radial-gradient(ellipse at 50% 82%, #b779362e, transparent 40%),
			radial-gradient(
				ellipse at 58% 34%,
				var(--light),
				var(--shade) 32%,
				var(--deep) 57%,
				#0b0a10 84%
			);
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
	.rostam {
		--light: #446961;
		--shade: #1a3130;
		--deep: #10181b;
	}
	.zahak {
		--light: #8e4b4c;
		--shade: #461a28;
		--deep: #21111d;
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
	.top {
		display: grid;
		grid-template-columns: minmax(10em, 1fr) auto minmax(10em, 1fr);
		gap: 0.9em;
	}
	.return {
		justify-self: start;
	}
	.versions {
		justify-self: end;
	}
	nav {
		margin: 0;
		min-width: 0;
		gap: 0;
	}
	.step {
		width: 2.25em;
		justify-content: center;
		color: var(--warm);
		flex: none;
	}
	.strip {
		display: flex;
		align-items: center;
		overflow-x: auto;
		scrollbar-width: none;
		mask-image: linear-gradient(90deg, transparent, #000 6px calc(100% - 6px), transparent);
		scroll-snap-type: x proximity;
		overscroll-behavior-inline: contain;
	}
	.strip a {
		flex: none;
		justify-content: center;
		position: relative;
		width: clamp(40px, min(3.6vw, 6.1dvh), 62px);
		height: var(--bar);
		scroll-snap-align: center;
	}
	.strip a:focus-visible {
		outline-offset: -2px;
	}
	.strip img {
		width: min(82%, 5.25dvh);
		border-radius: 50%;
		aspect-ratio: 1;
		object-fit: cover;
		border: 1px solid #aa9370b0;
		background: #180f16;
		filter: saturate(0.56) brightness(0.88);
		transition:
			filter 150ms,
			transform 150ms;
	}
	.strip [aria-current] img,
	.strip a:hover img,
	.strip a:focus-visible img {
		filter: none;
		border-color: var(--gold);
		box-shadow: 0 0 1.05em #eea74038;
		transform: scale(1.06);
	}
	.strip [aria-current] img {
		outline: 1px solid var(--gold);
		outline-offset: 2px;
	}
	.strip [aria-current]::after {
		content: '';
		position: absolute;
		width: 0.35em;
		aspect-ratio: 1;
		background: var(--gold);
		top: calc(50% + min(40%, 2.6dvh) - 0.12em);
		transform: rotate(45deg);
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
		font: 700 min(2.45vw, 3.2dvh, 36px)/1.5 var(--display);
	}
	h1 {
		position: static;
		transform: none;
		display: block;
		margin-block: -0.4em 0.04em;
		padding-inline: 0.18em;
		font: 700 min(6.5vw, 10dvh)/1.98 var(--script);
		background: linear-gradient(#fff5c9 38%, #e3af65 71%, #9e622b);
		background-clip: text;
		color: transparent;
		filter: drop-shadow(0 0.06em 0.12em #0c0a07);
	}
	h1:before,
	h1:after {
		display: none;
	}
	.rostam h1 {
		font-size: min(9vw, 11dvh);
	}
	.gordafarid h1,
	.ibn-sina h1,
	.manticore h1 {
		font-size: min(5.5vw, 9dvh);
	}
	.fatemeh-khanum h1,
	.div-e-sepid h1,
	.akvan h1 {
		font-size: min(4.6vw, 8.6dvh);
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
	.studies {
		gap: 1.4em;
	}
	.listen {
		gap: 0.52em;
		color: var(--warm);
		min-width: 5.75em;
	}
	.audio-error {
		position: absolute;
		bottom: calc(var(--bar) + 0.8em);
		right: var(--edge);
		color: var(--paper);
		background: #0d1318ef;
		padding: 0.4em 0.9em;
	}
	@media (max-width: 1020px) and (orientation: landscape) {
		.listen span {
			display: none;
		}
		.listen {
			min-width: 38px;
			justify-content: center;
		}
		.studies {
			gap: 0.4em;
		}
	}
	@media (max-width: 720px) and (orientation: landscape) {
		.art span {
			position: absolute;
			clip-path: inset(50%);
		}
		.art {
			width: 34px;
		}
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
	@media (max-width: 940px) {
		.rail a span,
		.versions button span {
			display: none;
		}
		.rail {
			gap: 0.6em;
		}
		.top {
			grid-template-columns: auto minmax(0, 1fr) auto;
		}
		.step {
			width: 1.9em;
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
		.signature h1 {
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
			font-size: min(1em, 3.5vw);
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
		.reference .listen,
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
		.signature h1 {
			margin-top: 0;
			font-size: min(5vw, 8dvh);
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
		.strip a {
			width: max(32px, min(4.6vw, 10dvh));
		}
		.strip img {
			width: min(79%, 7.65dvh);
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
		.art span {
			position: absolute;
			clip-path: inset(50%);
		}
		.art {
			width: 32px;
		}
		.listen {
			min-width: 32px;
		}
		.views {
			font-size: min(13px, 3vw);
			gap: 0.45em;
		}
		.studies {
			gap: 0;
		}
		.tools button {
			width: min(28px, 6.5vw);
		}
	}
</style>
