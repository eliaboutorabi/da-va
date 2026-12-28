import { expect, test } from '@playwright/test';
import { roster } from '../lib/game/roster';
import { ids } from '../lib/game/types';

test('the 3D shortcut follows every selectable fighter', async ({ page }) => {
	await page.goto('/');
	await page.locator('#svelte-announcer').waitFor({ state: 'attached' });
	for (const id of ids) {
		await page.locator('.roster').getByRole('button', { name: roster[id].name }).click();
		await expect(
			page.getByRole('link', { name: 'نمای سه‌بعدی ' + roster[id].name })
		).toHaveAttribute('href', new RegExp('/' + id + '/?$'));
	}
});

test('all studio links have a static entry point', async ({ request }) => {
	for (const id of ids) {
		const response = await request.get('/' + id + '/');
		expect(response.ok()).toBe(true);
		expect(await response.text()).toContain('<title>' + roster[id].name);
	}
});

test('the ribbon wraps and keeps the chosen detail across fighters and orientation changes', async ({
	page
}) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await page.setViewportSize({ width: 360, height: 740 });
	const failures: string[] = [];
	page.on('response', (response) => {
		if (response.status() >= 400) failures.push(response.url());
	});
	page.on('pageerror', (error) => failures.push(error.message));
	const link = (name: string) => page.getByRole('link', { name, exact: true });
	const button = (name: string) => page.getByRole('button', { name, exact: true });
	await page.goto('/rostam/?pose=weapon&view=hand');
	await expect(button('دست')).toHaveAttribute('aria-pressed', 'true', { timeout: 20000 });
	await link('مبارز قبلی').click();
	await expect(link(roster.manticore.name)).toHaveAttribute('aria-current', 'page');
	await expect(button('دست')).toHaveAttribute('aria-pressed', 'true', { timeout: 20000 });
	await page.setViewportSize({ width: 740, height: 360 });
	await expect(link(roster.manticore.name)).toBeInViewport({ ratio: 0.99 });
	await expect(link('بازگشت به بازی')).toBeInViewport({ ratio: 0.99 });
	await link(roster['fatemeh-khanum'].name).click();
	await expect(button('بادبزن')).toHaveAttribute('aria-pressed', 'true', { timeout: 20000 });
	await button('ایستاده').click();
	await button('طرح مرجع').click();
	await expect(page.getByRole('img', { name: /طرح مرجع پیکرهٔ/ })).toBeVisible();
	await link('بازگشت به بازی').click();
	await expect(page.locator('.fighter.side0')).toHaveAttribute('data-fighter', 'fatemeh-khanum');
	expect(failures).toEqual([]);
});

test('focusing a pose keeps the studio ribbon and controls in view', async ({ page }) => {
	await page.goto('/barbad/');
	const echo = page.getByRole('button', { name: roster.barbad.moves[0][0], exact: true });
	await expect(echo).toBeEnabled({ timeout: 20000 });
	for (const [width, height] of [
		[1380, 850],
		[844, 390],
		[390, 844]
	]) {
		await page.setViewportSize({ width, height });
		await echo.click();
		await echo.evaluate((button) => button.scrollIntoView({ block: 'center', inline: 'center' }));
		await expect(page.locator('.rail.top')).toBeInViewport({ ratio: 0.99 });
		await expect(echo).toBeInViewport({ ratio: 0.99 });
	}
});

test('the studio follows the speaking face, cycles release takes and interrupts playback on a pose change', async ({
	page
}) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	const assets: string[] = [];
	page.on('request', (request) => {
		const path = new URL(request.url()).pathname;
		if (path.endsWith('.mp3')) assets.push(path);
	});
	await page.goto('/zahak/?pose=punch&view=hand');
	const button = (name: string) => page.getByRole('button', { name, exact: true });
	const listen = button('پخش صدا · ورود');
	await expect(listen).toBeEnabled({ timeout: 15000 });
	await listen.click();
	await expect(button('چهره')).toHaveAttribute('aria-pressed', 'true');
	await expect(button('گارد')).toHaveAttribute('aria-pressed', 'true');
	await expect(button('توقف صدا')).toBeVisible();
	const rival = button('پخش صدا · رویارویی');
	await expect(rival).toBeVisible({ timeout: 6500 });
	await rival.click();
	await expect
		.poll(() => assets)
		.toEqual(['/audio/fa/zahak/intro-1.mp3', '/audio/fa/zahak/rival-4.mp3']);
	await button('مشت').click();
	await expect(rival).toBeVisible();
	await expect(button('توقف صدا')).toHaveCount(0);
});
