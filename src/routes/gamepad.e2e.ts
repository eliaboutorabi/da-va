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

test('simultaneous gamepad input cannot leak across skip, pause, resume or disconnect', async ({
	page
}) => {
	type State = { buttons?: number[]; x?: number; y?: number; disconnected?: boolean };
	const start = new Date('2026-01-01T00:00:00Z');
	await page.clock.install({ time: start });
	await page.addInitScript(() => {
		let states: State[] = [];
		Object.defineProperty(navigator, 'getGamepads', {
			value: () =>
				states.map((state, index) =>
					state.disconnected
						? null
						: {
								index,
								connected: true,
								mapping: 'standard',
								axes: [state.x ?? 0, state.y ?? 0, 0, 0],
								buttons: Array.from({ length: 17 }, (_, i) => ({
									pressed: state.buttons?.includes(i) ?? false
								}))
							}
				)
		});
		window.addEventListener('pads', (e) => {
			states = (e as CustomEvent<State[]>).detail;
		});
	});
	await page.goto('/');
	await page.locator('#svelte-announcer').waitFor({ state: 'attached' });
	await page.clock.pauseAt(new Date(start.getTime() + 60000));

	// Sample both gamepads in the same browser frame.
	async function frame(one: State, two: State, ticks = 1) {
		await page.evaluate(
			(detail) => window.dispatchEvent(new CustomEvent('pads', { detail })),
			[one, two]
		);
		for (let i = 0; i < ticks; i++) await page.clock.fastForward(100);
	}
	const accept = { buttons: [0] },
		weapon = { buttons: [1] },
		menu = { buttons: [9] };
	const disconnected = { disconnected: true };
	const p1 = page.locator('.side0 .health');
	const p2 = page.locator('.side1 .health');
	await frame({}, {});
	await page.getByRole('button', { name: 'تمرین' }).click();
	await page.locator('.fight').click();
	await page.locator('.skip').waitFor({ timeout: 15000 });
	await frame(accept, weapon, 5);
	await expect(page.locator('.practice')).toContainText('L3');
	await frame({}, {});
	// Reset puts both players in weapon range. A simultaneous weapon input
	// must be released before the new practice exchange can start.
	await frame({ buttons: [10] }, weapon, 5);
	await expect(p1).toHaveAttribute('aria-label', /۱۰۰$/);
	await frame({}, {});
	await frame(menu, menu);
	await expect(page.getByRole('heading', { name: 'مکث' })).toBeVisible();
	await frame({}, {});
	await frame(weapon, weapon, 6);
	await expect(page.locator('.overlay')).toHaveCount(0);
	await expect(p1).toHaveAttribute('aria-label', /۱۰۰$/);
	await expect(p2).toHaveAttribute('aria-label', /۱۰۰$/);

	// A fresh B is a weapon. L3 resets the drill, even from the other pad.
	await frame({}, {});
	await frame({}, weapon);
	await frame({}, {}, 2);
	await expect(p1).toHaveAttribute('aria-label', /۹۲$/);
	await frame({ buttons: [10] }, {});
	await expect(p1).toHaveAttribute('aria-label', /۱۰۰$/);
	// The same button, held through Zahak's gold cue, waits for a
	// release and earns the additional seven damage on the second pad.
	await frame({}, weapon, 7);
	await expect(page.locator('.side1 .weapon-wind.ready')).toHaveText('رها کن');
	await expect(p1).toHaveAttribute('aria-label', /۱۰۰$/);
	await frame({}, {}, 2);
	await expect(p1).toHaveAttribute('aria-label', /۸۵$/);
	await frame({ buttons: [10] }, {});
	await frame(disconnected, weapon);
	await expect(page.getByText('ارتباط با دسته قطع شد')).toBeVisible();
	await frame(disconnected, {});
	await frame(disconnected, menu);
	await expect(page.locator('.overlay')).toHaveCount(0);

	// The remaining controller still belongs to player two. Player one
	// can use a keyboard to escape a grab and continue the same round.
	await frame(disconnected, { buttons: [6] }, 2);
	await expect(page.locator('.side0 .escape kbd')).toHaveText('B');
	await page.keyboard.press('b');
	await frame(disconnected, {}, 5);
	await expect(page.locator('.side0 .escape')).toHaveCount(0);
	await expect(p1).toHaveAttribute('aria-label', /۱۰۰$/);
	await page.keyboard.press('v');
	await frame(disconnected, {}, 4);
	await expect(p2).toHaveAttribute('aria-label', /۹۰$/);
	// P2 resets and answers both a weapon and a sweep with the stick alone.
	await frame(disconnected, { buttons: [10] });
	await page.keyboard.press('v');
	await frame(disconnected, { x: 0.6 }, 4);
	await expect(p2).toHaveAttribute('aria-label', /۱۰۰$/);
	await frame(disconnected, { buttons: [10] });
	await page.keyboard.down('s');
	await page.keyboard.press('g');
	await frame(disconnected, { x: 0.56, y: 0.56 }, 2);
	await page.keyboard.up('s');
	await expect(p2).toHaveAttribute('aria-label', /۱۰۰$/);
});
