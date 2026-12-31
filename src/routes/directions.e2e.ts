import { expect, test, type Page } from '@playwright/test';
import { dialogue } from '../lib/game/dialogue';
import { weapons } from '../lib/game/moves';
import { finales, technique } from '../lib/game/techniques';

async function ready(page: Page) {
	await page.goto('/');
	await page.locator('#svelte-announcer').waitFor({ state: 'attached' });
}

declare function recordSelection(id: string): Promise<void>;

test('the announcer speaks settled selections, skips passing faces and respects mute', async ({
	page
}) => {
	const calls: string[] = [];
	await page.exposeFunction('recordSelection', (id: string) => {
		calls.push(id);
	});
	// A downloaded name may never play. Follow each buffer to its actual start.
	await page.addInitScript(() => {
		const names = new WeakMap<ArrayBuffer | AudioBuffer, string>();
		/* eslint-disable @typescript-eslint/unbound-method -- Forward calls with their original receivers. */
		const read = Response.prototype.arrayBuffer;
		const decode = BaseAudioContext.prototype.decodeAudioData;
		const play = AudioBufferSourceNode.prototype.start;
		/* eslint-enable @typescript-eslint/unbound-method */
		Response.prototype.arrayBuffer = async function () {
			const bytes = await read.call(this);
			// An unversioned URL can serve the older victory-call excerpts.
			const id = this.url.match(/\/audio\/selection\/([\w-]+)\.mp3\?v=\d+$/)?.[1];
			if (id) names.set(bytes, id);
			return bytes;
		};
		BaseAudioContext.prototype.decodeAudioData = async function (bytes, ...callbacks) {
			const buffer = await decode.call(this, bytes, ...callbacks);
			const id = names.get(bytes);
			if (id) names.set(buffer, id);
			return buffer;
		};
		AudioBufferSourceNode.prototype.start = function (...args) {
			play.apply(this, args);
			const id = this.buffer && names.get(this.buffer);
			if (id) void recordSelection(id);
		};
	});
	await page.emulateMedia({ reducedMotion: 'no-preference' });
	const start = new Date('2026-02-01T00:00:00Z');
	await page.clock.install({ time: start });
	await ready(page);
	await page.locator('.roster button[data-id="kaveh"]').click();
	await expect.poll(() => calls).toEqual(['kaveh']);

	// Freeze time so even a busy runner sends the three keys inside the debounce window.
	await page.clock.pauseAt(new Date(start.getTime() + 60_000));
	for (const key of ['d', 'd', 's']) await page.keyboard.press(key);
	const player = page.locator('.fighter.side0');
	await expect(player).toHaveAttribute('data-fighter', 'simurgh');
	await page.clock.resume();
	await expect.poll(() => calls).toEqual(['kaveh', 'simurgh']);

	const draw = page.getByRole('button', { name: 'انتخاب تصادفی مبارز' });
	await draw.click();
	await expect(draw).toHaveAttribute('aria-busy', 'false');
	const winner = (await player.getAttribute('data-fighter'))!;
	await expect.poll(() => calls).toEqual(['kaveh', 'simurgh', winner]);

	await page.getByRole('button', { name: 'قطع صدا' }).click();
	const mutedPick = winner === 'kaveh' ? 'simurgh' : 'kaveh';
	await page.locator(`.roster button[data-id="${mutedPick}"]`).click();
	await expect(player).toHaveAttribute('data-fighter', mutedPick);
	await page.clock.fastForward(1500);
	expect(calls).toEqual(['kaveh', 'simurgh', winner]);
});

test('the question mark flashes six candidates, locks the reveal and keeps the opponent', async ({
	page
}) => {
	await page.emulateMedia({ reducedMotion: 'no-preference' });
	await ready(page);
	await page.locator('.fighter.side1 .tag').click();
	const draw = page.getByRole('button', { name: 'انتخاب تصادفی مبارز' });
	await page.evaluate(() => {
		const target = document.querySelector('.portrait.side1')!;
		const log: string[] = [];
		new MutationObserver(() => {
			log.push(target.getAttribute('data-id')!);
			target.setAttribute('data-spin', log.join(','));
		}).observe(target, { attributes: true, attributeFilter: ['data-id'] });
	});
	await draw.click();
	await expect(page.locator('.fight')).toBeDisabled();
	await page.keyboard.press('r');
	await expect(draw).toHaveAttribute('aria-busy', 'false');
	const faces = (await page.locator('.portrait.side1').getAttribute('data-spin'))!.split(',');
	expect(new Set(faces).size).toBe(7);
	expect(faces).not.toContain('rostam');
	expect(faces).not.toContain('zahak');
	await expect(page.locator('.fighter.side1')).toHaveAttribute('data-fighter', faces[6]);
	await expect(page.locator('.fighter.side0')).toHaveAttribute('data-fighter', 'rostam');
	await expect(page.locator('.fight')).toBeEnabled();
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await page.keyboard.press('r');
	await expect(page.locator('.fighter.side1')).not.toHaveAttribute('data-fighter', faces[6]);
	await expect(draw).toHaveAttribute('aria-busy', 'false');
});

async function frozenSelection(page: Page) {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	const start = new Date('2026-02-01T00:00:00Z');
	await page.clock.install({ time: start });
	await ready(page);
	await page.clock.pauseAt(new Date(start.getTime() + 60_000));
}

async function enterPractice(page: Page) {
	await page.getByRole('button', { name: 'تمرین', exact: true }).click();
	await page.locator('.fight').click();
	await page.locator('.skip').waitFor({ timeout: 16_000 });
	await page.locator('.skip').click();
	const run = async (n: number) => {
		for (let i = 0; i < n; i++) await page.clock.fastForward(50);
	};
	await run(6);
	await page.keyboard.press('Backspace');
	await run(2);
	return run;
}

test('the guide and timed follow-ups use the selected fighter on the same diagonal', async ({
	page
}) => {
	await frozenSelection(page);
	await page.getByRole('button', { name: 'راهنما' }).click();
	await page.getByRole('button', { name: 'فنون' }).click();
	const route = technique('rostam', 'inLow', 'special')!;
	await expect(page.locator('.formula').last()).toContainText(route.name);
	await page.locator('.students button').last().click();
	await expect(page.locator('.formula').last()).toContainText(
		technique('zahak', 'inLow', 'special')!.name
	);
	await page.getByRole('button', { name: 'بستن' }).click();
	const run = await enterPractice(page);
	await page.keyboard.down('d');
	await page.keyboard.down('s');
	await page.keyboard.press('h');
	await page.keyboard.up('s');
	await page.keyboard.up('d');
	const prompt = page.locator('.side0 .sequence');
	for (const [i, key] of ['f', 'h'].entries()) {
		for (
			let frame = 0;
			frame < 14 && !(await page.locator(`.side0 .sequence[data-step="${i + 2}"]`).count());
			frame++
		)
			await run(1);
		await expect(prompt).toHaveAttribute('data-next', i === 0 ? route.next : route.finish);
		await page.keyboard.press(key);
		await run(2);
	}
	await run(6);
	await expect(page.locator('.side0 .chain strong')).toHaveText('۳');
	await expect(page.locator('.side0 .cue')).toHaveText(finales.rostam);
});

for (const control of ['keyboard', 'touch', 'gamepad'] as const) {
	test.describe(control, () => {
		if (control === 'touch') test.use({ hasTouch: true, viewport: { width: 640, height: 360 } });

		test('double taps evade a sword in either direction and run into a cross', async ({ page }) => {
			if (control === 'gamepad') {
				await page.addInitScript(() => {
					const pad = {
						index: 0,
						connected: true,
						mapping: 'standard',
						axes: [0, 0, 0, 0],
						buttons: Array.from({ length: 17 }, () => ({ pressed: false }))
					};
					Object.defineProperty(navigator, 'getGamepads', { value: () => [pad] });
				});
			}
			await frozenSelection(page);
			const run = await enterPractice(page);
			const tap = async (key: 'up' | 'down' | 'right' | 'punch') => {
				if (control === 'keyboard') {
					await page.keyboard.press({ up: 'w', down: 's', right: 'd', punch: 'f' }[key]);
				} else if (control === 'touch') {
					await page.locator(`.touch .${key}`).tap();
				} else {
					await page.evaluate((button) => {
						Object.assign(navigator.getGamepads()[0]!.buttons[button], { pressed: true });
					}, { up: 12, down: 13, right: 15, punch: 2 }[key]);
				}
				await run(1);
				if (control === 'gamepad') {
					await page.evaluate(() => {
						for (const button of navigator.getGamepads()[0]!.buttons)
							Object.assign(button, { pressed: false });
					});
				}
				await run(1);
			};
			const health = page.locator('.side0 .health');
			// Prove the same swing connects on a single tap, then double tap
			// 100 ms apart. Player two uses the actual keyboard weapon binding.
			for (const direction of ['down', 'up'] as const) {
				for (const twice of [false, true]) {
					await page.keyboard.press('Backspace');
					await page.keyboard.press('u');
					await tap(direction);
					if (twice) await tap(direction);
					await run(twice ? 3 : 5);
					await expect(health).toHaveAttribute('aria-label', twice ? /۱۰۰$/ : /۹۲$/);
				}
			}
			// Back away out of dash range. No direction is held during the
			// chase, and the punch comes after a short dash would have ended.
			await page.keyboard.press('Backspace');
			await page.keyboard.down('ArrowRight');
			await run(21);
			await page.keyboard.up('ArrowRight');
			await tap('right');
			await tap('right');
			await run(4);
			await tap('punch');
			await run(2);
			await expect(page.locator('.side1 .health')).toHaveAttribute('aria-label', /۹۳$/);
			await expect(page.locator('.side0 .cue')).toHaveText(
				technique('rostam', 'in', 'punch')!.name
			);
		});
	});
}

for (const control of ['keyboard', 'touch'] as const) {
	test.describe(control, () => {
		if (control === 'touch') test.use({ hasTouch: true, viewport: { width: 640, height: 360 } });

		test('holding the mace prompts a timed release and lands the precision strike', async ({
			page
		}) => {
			await frozenSelection(page);
			const run = await enterPractice(page);
			const wind = page.locator('.side0 .weapon-wind');
			const health = page.locator('.side1 .health');
			const button = page.locator('.touch .weapon');
			if (control === 'touch') {
				// Hold the on-screen button through its pointer capture and release handlers.
				await button.hover();
				await page.mouse.down();
			} else await page.keyboard.down('v');
			await run(6);
			await expect(wind).toHaveText('نگه دار');
			await expect(wind).not.toHaveClass(/ready/);

			// At 750 ms the mace is primed, with no damage until the swing connects.
			await run(9);
			await expect(wind).toHaveClass(/ready/);
			await expect(wind).toHaveText('رها کن');
			await expect(health).toHaveAttribute('aria-label', /۱۰۰$/);
			if (control === 'touch') {
				await expect(button).toHaveClass(/primed/);
				await expect(button).toHaveText('رها کن');
				await page.mouse.up();
			} else await page.keyboard.up('v');
			await run(5);
			await expect(wind).toHaveCount(0);
			if (control === 'touch') await expect(button).toHaveText('سلاح');
			await expect(page.locator('.side0 .cue')).toHaveText(weapons.rostam.name + ' · بی‌نقص!');
			await expect(health).toHaveAttribute('aria-label', /۸۳$/);
		});
	});
}

test('a failed opening waits for retry and plays both chosen recordings after recovery', async ({
	page
}) => {
	let requests = 0;
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await page.route('**/audio/fa/rostam/intro.mp3', (route) =>
		++requests <= 2 ? route.fulfill({ status: 503 }) : route.continue()
	);
	await ready(page);
	await page.locator('.fight').click();
	const retry = page.getByRole('button', { name: /تلاش دوباره/ });
	await expect(retry).toBeVisible({ timeout: 18000 });
	await expect(page.locator('.skip')).toHaveCount(0);
	await retry.click();
	await expect(page.locator('.subtitle')).toHaveText(dialogue.rostam.intro);
	await expect(page.locator('.subtitle')).toHaveText(dialogue.zahak.intro);
	expect(requests).toBe(3);
});

test('a click and the right stick can each draw for the active player', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await page.addInitScript(() => {
		const pad = {
			index: 0,
			connected: true,
			axes: [0, 0],
			buttons: Array.from({ length: 16 }, () => ({ pressed: false }))
		};
		Object.defineProperty(navigator, 'getGamepads', { value: () => [pad] });
	});
	await ready(page);
	await page.evaluate(() =>
		Object.assign(navigator.getGamepads()[0]!.buttons[11], { pressed: true })
	);
	await expect(page.locator('.fighter.side0')).not.toHaveAttribute('data-fighter', 'rostam');
	const selected = await page.locator('.fighter.side0').getAttribute('data-fighter');
	await page.locator('.fighter.side1 .tag').click();
	await page.getByRole('button', { name: 'انتخاب تصادفی مبارز' }).click();
	expect(await page.locator('.fighter.side1').getAttribute('data-fighter')).not.toBe(selected);
	await expect(page.locator('.fighter.side1')).not.toHaveAttribute('data-fighter', 'zahak');
});
