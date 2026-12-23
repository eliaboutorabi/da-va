import { expect, test, type Page } from '@playwright/test';
import { roster } from '../lib/game/roster';

async function openSelection(page: Page, { freeze = false } = {}) {
	const start = new Date('2026-01-01T00:00:00Z');
	if (freeze) await page.clock.install({ time: start });
	await page.goto('/');
	// SvelteKit adds the announcer when the server-rendered buttons have handlers.
	await page.locator('#svelte-announcer').waitFor({ state: 'attached' });
	await expect(page.getByRole('heading', { name: 'Fighter Select' })).toBeVisible();
	if (freeze) await page.clock.pauseAt(new Date(start.getTime() + 60_000));
}

// The game caps catch-up at 100 ms per animation frame. Advance in batches
// within that limit to keep the fight deterministic without drawing every tick.
async function advance(page: Page, milliseconds: number) {
	for (let left = milliseconds; left > 0; left -= 100) {
		await page.clock.fastForward(Math.min(left, 100));
	}
}

test('all eight fighters can be selected and have a guide for their attacks', async ({ page }) => {
	await openSelection(page);
	await page.getByRole('button', { name: 'Local VS' }).click();
	const grid = page.locator('.roster');
	await expect(grid.getByRole('button')).toHaveCount(8);
	await expect
		.poll(() =>
			grid
				.locator('img')
				.evaluateAll(
					(images) =>
						images.filter((img) => img instanceof HTMLImageElement && img.naturalWidth > 0).length
				)
		)
		.toBe(8);

	const guide = page.getByRole('dialog', { name: 'Controls and moves' });
	const pairs = [
		['kaveh', 'anahita'],
		['div-e-sepid', 'sudabeh'],
		['gordafarid', 'ibn-sina'],
		['zahak', 'rostam']
	] as const;
	for (const pair of pairs) {
		for (const [side, id] of pair.entries()) {
			await page.getByRole('button', { name: 'Player ' + (side + 1) }).click();
			await grid.getByRole('button', { name: roster[id].name, exact: true }).click();
			await expect(page.locator('.portrait.side' + side)).toHaveAttribute('data-id', id);
		}
		const names = pair.map((id) => roster[id].name);
		await expect(page.locator('.fighter .name')).toHaveText(names);
		await page.getByRole('button', { name: 'Controls' }).click();
		await guide.getByRole('button', { name: 'Moves' }).click();
		await expect(guide.getByRole('heading')).toHaveText(names);
		const moves = pair.flatMap((id) => roster[id].moves.map(([name]) => name));
		await expect(guide.locator('.move strong')).toContainText(moves);
		await expect(guide.locator('.move small')).toHaveText([
			'Special',
			'Forward + Special',
			'Super',
			'Special',
			'Forward + Special',
			'Super'
		]);
		await guide.getByRole('button', { name: 'Close' }).click();
	}
});

test('the Tech guide explains directional attacks, movement and throw escapes', async ({
	page
}) => {
	await openSelection(page);
	await page.getByRole('button', { name: 'Controls' }).click();
	const guide = page.getByRole('dialog', { name: 'Controls and moves' });
	await guide.getByRole('button', { name: 'Tech' }).click();
	for (const [move, input] of [
		['Dash', /twice/i],
		['Double strike', /punch twice/i],
		['Launcher', /down \+ punch/i],
		['Cross', /toward \+ punch/i],
		['Overhead', /toward \+ kick/i],
		['Sweep', /down \+ kick/i],
		['Throw', /punch \+ kick.*escape/i]
	] as const) {
		await expect(
			guide.locator('.move').filter({ has: page.getByText(move, { exact: true }) })
		).toContainText(input);
	}
});

test('training skips the intro, shows a multi-hit super, then resets health and meter', async ({
	page
}) => {
	await openSelection(page, { freeze: true });
	await page.getByRole('button', { name: 'Training' }).click();
	await expect(page.getByText('Unlimited super')).toBeVisible();
	await expect(page.getByRole('button', { name: 'Increase difficulty' })).toHaveCount(0);
	await page.locator('.roster').getByRole('button', { name: 'Anahita' }).click();
	await page.getByRole('button', { name: 'Fight', exact: true }).click();
	await expect(page.locator('.timer')).toHaveText('∞');
	await expect(page.locator('.overlay')).toHaveCount(0, { timeout: 15000 });
	await expect(page.locator('.entry strong')).toHaveText('Anahita');
	const skip = page.getByRole('button', { name: /Skip intro/ });
	await skip.click();
	await advance(page, 100);
	await expect(skip).toHaveCount(0);
	await expect(page.locator('.shout')).toHaveText('Fight');
	await expect(page.locator('.power.charged')).toHaveCount(2);
	await page.keyboard.press('t');
	await advance(page, 100);
	await expect(page.locator('.unleash')).toHaveText('Four Rivers');
	await expect(page.locator('.power.side0.charged')).toHaveCount(0);
	await advance(page, 1150);
	await expect(page.locator('.side0 .chain')).toContainText(/4\s*hits\s*\d+ damage/i);
	await expect(page.locator('.side1 .health')).toHaveAttribute(
		'aria-label',
		/^Zahak health \d{1,2}$/
	);
	await advance(page, 1800);
	await expect(page.locator('.chain')).toHaveCount(0);
	await expect(page.locator('.side1 .health')).toHaveAttribute('aria-label', 'Zahak health 100');
	await expect(page.locator('.power.charged')).toHaveCount(2);
	await expect(page.locator('.timer')).toHaveText('∞');
	// The second control set stays available for a human training partner.
	await page.keyboard.press('o');
	await advance(page, 100);
	await expect(page.locator('.unleash')).toHaveText('Twin Eclipse');
	await page.keyboard.press('Backspace');
	await advance(page, 100);
	await expect(page.locator('.power.charged')).toHaveCount(2);
	await expect(page.locator('.unleash')).toHaveCount(0);
	await page.keyboard.press('q');
	await expect(page.locator('.practice')).toContainText('High guard');
	await page.getByRole('button', { name: 'Change sparring drill' }).click();
	await expect(page.locator('.practice')).toContainText('Low guard');
	await advance(page, 150);
	// A standing jab is guarded, a forward kick breaks the low guard.
	await page.keyboard.press('f');
	await advance(page, 400);
	await expect(page.locator('.side1 .health')).toHaveAttribute('aria-label', 'Zahak health 100');
	await page.keyboard.down('d');
	await page.keyboard.press('g');
	await advance(page, 350);
	await page.keyboard.up('d');
	await expect(page.locator('.side1 .health')).toHaveAttribute(
		'aria-label',
		/^Zahak health (?!100)\d+$/
	);
});

test('pick fighters, inspect controls, fight and return to selection', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	page.on('response', (r) => {
		if (r.status() >= 400) errors.push(r.url());
	});
	await openSelection(page, { freeze: true });
	await page.getByRole('button', { name: 'Local VS' }).click();
	await page.locator('.roster').getByRole('button', { name: 'Gordafarid' }).click();
	await page.getByRole('button', { name: 'Next P2 fighter' }).click();
	await expect(page.locator('.fighter.side0 .name')).toContainText('Gordafarid');
	await expect(page.locator('.fighter.side1 .name')).toContainText('Kaveh');
	await page.getByRole('button', { name: 'Controls' }).click();
	await page.getByRole('button', { name: 'Moves' }).click();
	await expect(page.getByText('Skybreaker')).toBeVisible();
	await page.keyboard.press('Escape');
	await page.locator('.fight').click();
	await expect(page.locator('.timer')).toHaveText('60');
	await expect(page.locator('.overlay')).toHaveCount(0, { timeout: 15000 });
	await page.keyboard.press('Enter');
	await advance(page, 100);
	await expect(page.locator('.shout')).toHaveText('Fight');
	await page.keyboard.down('d');
	await advance(page, 700);
	await page.keyboard.up('d');
	await page.keyboard.press('f');
	await advance(page, 500);
	await expect(page.locator('.side1 .health')).toHaveAttribute(
		'aria-label',
		/^Kaveh health \d{1,2}$/
	);
	await page.keyboard.press('Escape');
	await expect(page.getByText('Paused')).toBeVisible();
	const timer = page.locator('.timer');
	const clock = await timer.innerText();
	await advance(page, 1100);
	await expect(timer).toHaveText(clock);
	await page.getByRole('button', { name: 'Resume' }).click();
	await advance(page, 1100);
	await expect(timer).not.toHaveText(clock);
	await page.getByRole('button', { name: 'Pause' }).click();
	await page.getByRole('button', { name: 'Fighter Select' }).click();
	await expect(page.locator('.fighter.side0 .name')).toContainText('Gordafarid');
	expect(errors).toEqual([]);
});

test('hard CPU takes the initiative and damages an idle opponent', async ({ page }) => {
	await openSelection(page);
	await page.getByRole('button', { name: 'Increase difficulty' }).click();
	await expect(page.locator('.difficulty')).toContainText('hard');
	await page.getByRole('button', { name: 'Fight', exact: true }).click();
	await expect(page.locator('.health').first()).toHaveAttribute(
		'aria-label',
		/^Rostam health \d{1,2}$/,
		{ timeout: 17000 }
	);
});
