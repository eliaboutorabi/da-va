import { expect, test } from '@playwright/test';

test('Rostam study compares the live rigs, freezes attacks and opens the reference on a phone', async ({
	page
}) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	const failures: string[] = [];
	page.on('pageerror', (error) => failures.push(error.message));
	page.on('response', (response) => {
		if (response.status() >= 400) failures.push(response.url());
	});
	await page.goto('/rostam/?pose=rest&view=back');
	const button = (name: string) => page.getByRole('button', { name, exact: true });
	await expect(button('پیکرهٔ تازه')).toBeEnabled({ timeout: 20000 });
	await expect(button('ایستاده')).toHaveAttribute('aria-pressed', 'true');
	await expect(button('پشت')).toHaveAttribute('aria-pressed', 'true');
	const preview = page.locator('canvas');
	await button('گرز گاوسر').click();
	await button('دست').click();
	const hand = await preview.screenshot();
	await button('پیکرهٔ پیشین').click();
	await expect(button('دست')).toHaveAttribute('aria-pressed', 'true');
	await expect(button('گرز گاوسر')).toHaveAttribute('aria-pressed', 'true');
	expect((await preview.screenshot()).equals(hand)).toBe(false);
	await button('پیکرهٔ تازه').click();
	await button('ایستاده').click();
	await page.setViewportSize({ width: 390, height: 844 });
	await button('طرح مرجع').click();
	await expect(page.getByRole('img', { name: 'طرح مرجع پیکرهٔ رستم' })).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(preview).toBeVisible();
	await button('چهره').click();
	await page.keyboard.press('ArrowLeft');
	await expect(button('چهره')).toHaveAttribute('aria-pressed', 'false');
	await button('بازنشانی دوربین').click();
	await expect(button('روبه‌رو')).toHaveAttribute('aria-pressed', 'true');
	await page.getByRole('link', { name: 'بازگشت به بازی' }).click();
	await expect(page.getByRole('heading', { name: 'انتخاب مبارز' })).toBeVisible();
	expect(failures).toEqual([]);
});
