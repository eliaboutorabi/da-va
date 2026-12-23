import { expect, test } from '@playwright/test';

test('pick fighters, inspect controls, fight and return to selection', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	page.on('response', (r) => {
		if (r.status() >= 400) errors.push(r.url());
	});
	await page.goto('/');
	await expect(page.getByRole('heading', { name: 'Fighter Select' })).toBeVisible();
	await page.getByRole('button', { name: 'Local VS' }).click();
	await page.locator('.thumb').nth(1).click();
	await page.getByRole('button', { name: 'Next P2 fighter' }).click();
	await expect(page.locator('.fighter.side0 .name')).toContainText('Gordafarid');
	await page.getByRole('button', { name: 'Controls' }).click();
	await page.getByRole('button', { name: 'Moves' }).click();
	await expect(page.getByText('Skybreaker')).toBeVisible();
	await page.keyboard.press('Escape');
	await page.locator('.fight').click();
	await expect(page.locator('.overlay')).toHaveCount(0, { timeout: 15000 });
	await expect(page.locator('.timer')).toHaveText(/5\d/, { timeout: 8000 });
	await page.keyboard.down('d');
	await page.waitForTimeout(600);
	await page.keyboard.up('d');
	await page.keyboard.press('f');
	await expect(page.locator('.side1 .health')).not.toHaveAttribute('aria-label', /100$/);
	await page.keyboard.press('Escape');
	await expect(page.getByText('Paused')).toBeVisible();
	const clock = await page.locator('.timer').textContent();
	await page.waitForTimeout(1100);
	expect(await page.locator('.timer').textContent()).toBe(clock);
	await page.getByRole('button', { name: 'Resume' }).click();
	await page.getByRole('button', { name: 'Pause' }).click();
	await page.getByRole('button', { name: 'Fighter Select' }).click();
	await expect(page.locator('.fighter.side0 .name')).toContainText('Gordafarid');
	expect(errors).toEqual([]);
});

test('CPU takes initiative and uses specials', async ({ page }) => {
	await page.goto('/');
	await page.getByRole('button', { name: 'Increase difficulty' }).click();
	await expect(page.locator('.difficulty')).toContainText('hard');
	await page.getByRole('button', { name: 'Fight', exact: true }).click();
	await expect(page.locator('.health').first()).toHaveAttribute(
		'aria-label',
		/^Rostam health \d{1,2}$/,
		{ timeout: 17000 }
	);
});
