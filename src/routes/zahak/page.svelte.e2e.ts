import { expect, test } from '@playwright/test';
import { roster } from '../../lib/game/roster';
import { weapons } from '../../lib/game/moves';

test('Zahak study tracks the striking viper, switches rigs and links to Rostam', async ({
	page
}) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	const failures: string[] = [];
	const models: string[] = [];
	page.on('pageerror', (error) => failures.push(error.message));
	page.on('response', (response) => {
		if (response.status() >= 400) failures.push(response.url());
		if (response.url().endsWith('.glb')) models.push(new URL(response.url()).pathname);
	});
	await page.goto('/zahak/?pose=special&view=viper');
	const button = (name: string) => page.getByRole('button', { name, exact: true });
	const portrait = (name: string) => page.getByRole('link', { name, exact: true });
	await expect(button('پیکرهٔ تازه')).toBeEnabled({ timeout: 20000 });
	await expect(portrait(roster.zahak.name)).toHaveAttribute('aria-current', 'page');
	await expect(button(roster.zahak.moves[0][0])).toHaveAttribute('aria-pressed', 'true');
	await expect(button('افعی')).toHaveAttribute('aria-pressed', 'true');
	expect(models).toContain('/models/zahak.glb');
	expect(models).toContain('/models/zahak-viper.glb');
	expect(models).not.toContain('/models/rostam.glb');
	const canvas = page.locator('canvas');
	const viper = await canvas.screenshot();
	await button('پیکرهٔ پیشین').click();
	await expect(button('افعی')).toHaveAttribute('aria-pressed', 'true');
	expect((await canvas.screenshot()).equals(viper)).toBe(false);
	await button('ایستاده').click();
	await expect(button('پیکرهٔ تازه')).toHaveAttribute('aria-pressed', 'true');
	await button('طرح مرجع').click();
	await expect(
		page.getByRole('img', { name: 'طرح مرجع پیکرهٔ ' + roster.zahak.name })
	).toBeVisible();
	await button('بستن نگاره').click();
	await page.setViewportSize({ width: 360, height: 740 });
	await button(weapons.zahak.name).click();
	await button('دست').click();
	await expect(button(weapons.zahak.name)).toHaveAttribute('aria-pressed', 'true');
	await portrait(roster.rostam.name).click();
	await expect(portrait(roster.rostam.name)).toHaveAttribute('aria-current', 'page');
	await expect(button(weapons.rostam.name)).toBeEnabled({ timeout: 20000 });
	expect(models).toContain('/models/rostam.glb');
	await expect(button('افعی')).toHaveCount(0);
	expect(failures).toEqual([]);
});
