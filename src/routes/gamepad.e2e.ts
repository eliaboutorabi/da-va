import { expect, test } from '@playwright/test';

test('two gamepads select fighters, trade hits and keep their slots after a disconnect', async ({
	page
}) => {
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	await page.addInitScript(() => {
		const pads = [0, 1].map((index) => ({
			index,
			connected: true,
			mapping: 'standard',
			axes: [0, 0, 0, 0],
			buttons: Array.from({ length: 17 }, () => ({ pressed: false }))
		}));
		Object.defineProperty(navigator, 'getGamepads', {
			value: () => pads.map((pad) => (pad.connected ? pad : null))
		});
	});

	type State = { button?: number; x?: number; connected?: boolean };
	async function pad(side: 0 | 1, { button, x = 0, connected = true }: State = {}) {
		await page.evaluate(
			async ({ side, button, x, connected }) => {
				const device = navigator.getGamepads()[side]!;
				Object.assign(device, {
					connected,
					axes: [x, 0, 0, 0],
					buttons: device.buttons.map((_, i) => ({ pressed: i === button }))
				});
				// Let the game's polling loop observe this state before changing it again.
				await new Promise<void>((resolve) =>
					requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
				);
			},
			{ side, button, x, connected }
		);
	}

	await page.goto('/');
	await page.locator('#svelte-announcer').waitFor({ state: 'attached' });
	await expect(page.getByRole('heading', { name: 'انتخاب مبارز' })).toBeVisible();
	await pad(0, { button: 4 }); // LB
	await expect(page.getByRole('button', { name: 'دونفره' })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	await pad(0, { button: 13 });
	await pad(1, { button: 13 });
	await expect(page.locator('.fighter.side0 .name')).toContainText('جمشید');
	await expect(page.locator('.fighter.side1 .name')).toContainText('فاطمه خانم');
	await pad(0, { button: 12 });
	await pad(1, { button: 12 });
	await pad(1, { button: 14 }); // P2 D-pad left
	await expect(page.locator('.fighter.side1 .name')).toContainText('ابن‌سینا');
	await pad(1);
	await pad(0, { button: 15 }); // P1 D-pad right, even though P2 was the last to select
	await expect(page.locator('.fighter.side0 .name')).toContainText('گُردآفرید');

	await pad(0, { button: 0 }); // A
	await expect(page.locator('.timer')).toBeVisible({ timeout: 15000 });
	await expect(page.locator('.overlay')).toHaveCount(0, { timeout: 15000 });
	await pad(0); // Release the menu's confirm before skipping the entrances.
	await pad(0, { button: 0, x: 1 });
	await pad(0, { x: 1 });
	await expect(page.locator('.skip')).toHaveCount(0);
	await expect(page.locator('.timer')).toHaveText(/۵[۰-۹]/, { timeout: 16000 });
	await pad(0, { button: 2 }); // X, punch
	await expect(page.locator('.side1 .health')).toHaveAttribute(
		'aria-label',
		/^سلامتی ابن‌سینا [۰-۹]{1,2}$/
	);
	await expect(page.locator('.side0 .health')).toHaveAttribute('aria-label', 'سلامتی گُردآفرید ۱۰۰');

	await pad(0, { connected: false });
	await expect(page.getByText('ارتباط با دسته قطع شد')).toBeVisible();
	await expect(page.getByRole('heading', { name: 'مکث' })).toBeVisible();
	await pad(1, { button: 9 }); // Start
	await expect(page.locator('.overlay')).toHaveCount(0);
	await expect(page.locator('.side0 .prompt')).toHaveCount(0); // Wait for hit stun to end.
	await pad(1, { button: 0 }); // A, kick
	await expect(page.locator('.side0 .health')).toHaveAttribute(
		'aria-label',
		/^سلامتی گُردآفرید [۰-۹]{1,2}$/
	);
	expect(errors).toEqual([]);
});
