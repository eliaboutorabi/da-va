import { expect, test, type Page } from '@playwright/test';
import { roster } from '../lib/game/roster';

async function openSelection(page: Page, { freeze = false } = {}) {
	const start = new Date('2026-01-01T00:00:00Z');
	if (freeze) await page.clock.install({ time: start });
	await page.goto('/');
	// SvelteKit adds the announcer when the server-rendered buttons have handlers.
	await page.locator('#svelte-announcer').waitFor({ state: 'attached' });
	await expect(page.getByRole('heading', { name: 'انتخاب مبارز' })).toBeVisible();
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
	await page.getByRole('button', { name: 'دونفره' }).click();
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

	const guide = page.getByRole('dialog', { name: 'راهنمای بازی و فنون' });
	const pairs = [
		['kaveh', 'anahita'],
		['div-e-sepid', 'sudabeh'],
		['gordafarid', 'ibn-sina'],
		['zahak', 'rostam']
	] as const;
	for (const pair of pairs) {
		for (const [side, id] of pair.entries()) {
			await page.getByRole('button', { name: 'بازیکن ' + (side ? '۲' : '۱') }).click();
			await grid.getByRole('button', { name: roster[id].name, exact: true }).click();
			await expect(page.locator('.portrait.side' + side)).toHaveAttribute('data-id', id);
		}
		const names = pair.map((id) => roster[id].name);
		await expect(page.locator('.fighter .name')).toHaveText(names);
		await page.getByRole('button', { name: 'راهنما' }).click();
		await guide.getByRole('button', { name: 'حرکات' }).click();
		await expect(guide.getByRole('heading')).toHaveText(names);
		const moves = pair.flatMap((id) => roster[id].moves.map(([name]) => name));
		await expect(guide.locator('.move strong')).toContainText(moves);
		await expect(guide.locator('.move small')).toHaveText([
			'ویژه',
			'جلو + ویژه',
			'نهایی',
			'پایین + ویژه',
			'ویژه',
			'جلو + ویژه',
			'نهایی',
			'پایین + ویژه'
		]);
		await guide.getByRole('button', { name: 'بستن' }).click();
	}
});

test('the Tech guide explains directional attacks, movement and throw escapes', async ({
	page
}) => {
	await openSelection(page);
	await page.getByRole('button', { name: 'راهنما' }).click();
	const guide = page.getByRole('dialog', { name: 'راهنمای بازی و فنون' });
	await guide.getByRole('button', { name: 'فنون' }).click();
	for (const [move, input] of [
		['خیز', /دو بار/],
		['ضربه‌های پی‌درپی', /دو بار مشت/],
		['پرتاب به هوا', /پایین \+ مشت/],
		['مشت مستقیم', /جلو \+ مشت/],
		['ضربه از بالا', /جلو \+ لگد/],
		['زیرپا', /پایین \+ لگد/],
		['پرتاب', /مشت و لگد.*رهایی/],
		['گریز هوایی', /۲۰ واحد نیرو/]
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
	await page.getByRole('button', { name: 'تمرین' }).click();
	await expect(page.getByText('نیروی نامحدود')).toBeVisible();
	await expect(page.getByRole('button', { name: 'افزایش سختی' })).toHaveCount(0);
	await page.locator('.roster').getByRole('button', { name: 'آناهیتا' }).click();
	await page.getByRole('button', { name: 'نبرد', exact: true }).click();
	await expect(page.locator('.timer')).toHaveText('∞');
	await expect(page.locator('.overlay')).toHaveCount(0, { timeout: 15000 });
	await expect(page.locator('.entry strong')).toHaveText('آناهیتا');
	const skip = page.getByRole('button', { name: /رد کردن معرفی/ });
	await skip.click();
	await advance(page, 100);
	await expect(skip).toHaveCount(0);
	await expect(page.locator('.shout')).toHaveText('نبرد');
	await expect(page.locator('.power.charged')).toHaveCount(2);
	await page.keyboard.press('t');
	await advance(page, 100);
	await expect(page.locator('.unleash')).toHaveText('چهار رود');
	await expect(page.locator('.power.side0.charged')).toHaveCount(0);
	await advance(page, 1150);
	await expect(page.locator('.side0 .chain')).toContainText(/۴\s*ضربه\s*[۰-۹]+ آسیب/i);
	await expect(page.locator('.side1 .health')).toHaveAttribute(
		'aria-label',
		/^سلامتی ضَحّاک [۰-۹]{1,2}$/
	);
	await advance(page, 1800);
	await expect(page.locator('.chain')).toHaveCount(0);
	await expect(page.locator('.side1 .health')).toHaveAttribute('aria-label', 'سلامتی ضَحّاک ۱۰۰');
	await expect(page.locator('.power.charged')).toHaveCount(2);
	await expect(page.locator('.timer')).toHaveText('∞');
	// The second control set stays available for a human training partner.
	await page.keyboard.press('o');
	await advance(page, 100);
	await expect(page.locator('.unleash')).toHaveText('دو نیشِ تاریکی');
	await page.keyboard.press('Backspace');
	await advance(page, 100);
	await expect(page.locator('.power.charged')).toHaveCount(2);
	await expect(page.locator('.unleash')).toHaveCount(0);
	await page.keyboard.press('q');
	await expect(page.locator('.practice')).toContainText('دفاع ایستاده');
	await page.getByRole('button', { name: 'تغییر تمرین حریف' }).click();
	await expect(page.locator('.practice')).toContainText('دفاع نشسته');
	await advance(page, 150);
	// A standing jab is guarded, a forward kick breaks the low guard.
	await page.keyboard.press('f');
	await advance(page, 400);
	await expect(page.locator('.side1 .health')).toHaveAttribute('aria-label', 'سلامتی ضَحّاک ۱۰۰');
	await page.keyboard.down('d');
	await page.keyboard.press('g');
	await advance(page, 350);
	await page.keyboard.up('d');
	await expect(page.locator('.side1 .health')).toHaveAttribute(
		'aria-label',
		/^سلامتی ضَحّاک (?!۱۰۰)[۰-۹]+$/
	);
});

test('pick fighters, inspect controls, fight and return to selection', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	page.on('response', (r) => {
		if (r.status() >= 400) errors.push(r.url());
	});
	await openSelection(page, { freeze: true });
	await page.getByRole('button', { name: 'دونفره' }).click();
	await page.locator('.roster').getByRole('button', { name: 'گُردآفرید' }).click();
	await page.getByRole('button', { name: 'مبارز بعدی برای ۲' }).click();
	await expect(page.locator('.fighter.side0 .name')).toContainText('گُردآفرید');
	await expect(page.locator('.fighter.side1 .name')).toContainText('کاوه');
	await page.getByRole('button', { name: 'راهنما' }).click();
	await page.getByRole('button', { name: 'حرکات' }).click();
	await expect(page.getByText('آسمان‌شکن')).toBeVisible();
	await page.keyboard.press('Escape');
	await page.locator('.fight').click();
	await expect(page.locator('.timer')).toHaveText('۶۰');
	await expect(page.locator('.overlay')).toHaveCount(0, { timeout: 15000 });
	await page.keyboard.press('Enter');
	await advance(page, 100);
	await expect(page.locator('.shout')).toHaveText('نبرد');
	await page.keyboard.down('d');
	await advance(page, 700);
	await page.keyboard.up('d');
	await page.keyboard.press('f');
	await advance(page, 500);
	await expect(page.locator('.side1 .health')).toHaveAttribute(
		'aria-label',
		/^سلامتی کاوه [۰-۹]{1,2}$/
	);
	await page.keyboard.press('Escape');
	await expect(page.getByRole('heading', { name: 'مکث' })).toBeVisible();
	const timer = page.locator('.timer');
	const clock = await timer.innerText();
	await advance(page, 1100);
	await expect(timer).toHaveText(clock);
	await page.getByRole('button', { name: 'ادامه' }).click();
	await advance(page, 1100);
	await expect(timer).not.toHaveText(clock);
	await page.getByRole('button', { name: 'مکث' }).click();
	await page.getByRole('button', { name: 'انتخاب مبارز' }).click();
	await expect(page.locator('.fighter.side0 .name')).toContainText('گُردآفرید');
	expect(errors).toEqual([]);
});

test('hard CPU takes the initiative and damages an idle opponent', async ({ page }) => {
	await openSelection(page);
	await page.getByRole('button', { name: 'افزایش سختی' }).click();
	await expect(page.locator('.difficulty')).toContainText('دشوار');
	await page.getByRole('button', { name: 'نبرد', exact: true }).click();
	await expect(page.locator('.health').first()).toHaveAttribute(
		'aria-label',
		/^سلامتی رستم [۰-۹]{1,2}$/,
		{ timeout: 17000 }
	);
});

test('the Persian arena picker cycles in both directions', async ({ page }) => {
	await openSelection(page);
	await expect(page.locator('html')).toHaveAttribute('lang', 'fa');
	await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
	const stage = page.locator('.venue strong');
	for (const name of ['دامنهٔ دماوند', 'تخت جمشید', 'باغِ اصفهان', 'کورهٔ کاوه']) {
		await expect(stage).toHaveText(name);
		await page.keyboard.press('e');
	}
	await expect(stage).toHaveText('دامنهٔ دماوند');
	await page.getByRole('button', { name: 'میدان قبلی' }).click();
	await expect(stage).toHaveText('کورهٔ کاوه');
	await page.getByRole('button', { name: 'میدان بعدی' }).click();
	await expect(stage).toHaveText('دامنهٔ دماوند');
});

test('rival dialogue follows the entrance and a down-special can be recognised on either side', async ({
	page
}) => {
	await openSelection(page, { freeze: true });
	await page.getByRole('button', { name: 'تمرین', exact: true }).click();
	await page.locator('.thumb[data-id=kaveh]').click();
	await page.locator('.fight').click();
	await expect(page.locator('.overlay')).toHaveCount(0, { timeout: 15000 });
	await advance(page, 300);
	await expect(page.locator('.subtitle')).toHaveText('ضَحّاک! پسرانم را پس بده!');
	await advance(page, 2100);
	await expect(page.locator('.subtitle')).toHaveText('آهنگر، زانو بزن!');
	await page.keyboard.press('Enter');
	await advance(page, 100);
	await expect(page.locator('.subtitle')).toHaveCount(0);
	for (const [dir, key, side, move] of [
		['s', 'h', 0, 'دمِ کوره'],
		['ArrowDown', 'l', 1, 'خیزش افعی']
	] as const) {
		await page.keyboard.press('Backspace');
		await advance(page, 100);
		await page.keyboard.down(dir);
		await page.keyboard.press(key);
		await advance(page, 100);
		await page.keyboard.up(dir);
		await expect(page.locator('.side' + side + ' .cue')).toHaveText(move);
	}
});

test('voice gallery plays local Persian recordings and interrupts a playlist on close', async ({
	page
}) => {
	await page.goto('/?voices=all');
	const gallery = page.getByRole('dialog', { name: 'صدای مبارزان' });
	await expect(gallery).toBeVisible();
	await expect(gallery.locator('.voice-row button')).toHaveCount(24);
	const clip = page.waitForResponse((r) => r.url().endsWith('/audio/fa/rostam/intro.mp3'));
	await gallery.getByText('پخش همه').click();
	expect((await clip).ok()).toBe(true);
	await expect(gallery.locator('.line-display')).toContainText('ایران');
	const stream = page.waitForResponse((r) => r.url().endsWith('/audio/fa/anahita/super.mp3'));
	await gallery.getByRole('button', { name: 'نهایی آناهیتا' }).click();
	expect((await stream).ok()).toBe(true);
	await expect(gallery.locator('.line-display')).toContainText('خروش');
	await expect(gallery.locator('.voice-row button[aria-pressed=true]')).toHaveCount(1);
	await page.keyboard.press('Escape');
	await expect(gallery).toBeHidden();
	await page.locator('.hear').click();
	await expect(gallery.locator('.voice-row button[aria-pressed=true]')).toHaveCount(0);
	await expect(gallery.getByText('پخش همه')).toBeVisible();
});

test('review flags survive a refresh and export the speaker, line and pronunciation', async ({
	page
}) => {
	await page.goto('/?voices=all');
	const row = page.getByRole('button', { name: 'رویارویی آناهیتا' });
	await row.click();
	await page.getByRole('button', { name: 'نیاز به اصلاح' }).click();
	const note = page.getByRole('textbox', { name: 'توضیح تلفظ' });
	await note.fill('آب را');
	await note.press('m');
	await expect(note).toHaveValue('آب راm');
	await page.reload();
	await expect(row).toHaveClass(/marked/);
	await row.click();
	await expect(note).toHaveValue('آب راm');
	const href = await page.getByRole('link', { name: 'دانلود فهرست' }).getAttribute('href');
	expect(decodeURIComponent(href ?? '')).toContain(
		'آناهیتا · رویارویی (anahita/rival)\n«ای حکیم، آب را می‌شناسی؟»\nآب راm'
	);
	await page.getByRole('button', { name: 'حذف علامت' }).click();
	await expect(page.locator('.marked')).toHaveCount(0);
	await expect(note).toHaveCount(0);
});

test('auditioning takes keeps flags separate and only the chosen take plays after a reload', async ({
	page
}) => {
	await page.goto('/?voices=all');
	const gallery = page.locator('dialog.gallery');
	const next = gallery.getByRole('button', { name: 'جملهٔ بعدی' });
	await expect(gallery.locator('.take-nav')).toContainText('۱ از ۱۱');
	await next.click();
	await expect(gallery.locator('.line-display')).toContainText('ترس');
	await gallery.getByRole('button', { name: 'پخش نسخهٔ قبلی' }).click();
	await gallery.locator('.flag').click();
	await gallery.locator('.note').fill('قبلی');
	await gallery.getByRole('button', { name: 'پخش برداشت ۲' }).click();
	await expect(gallery.locator('.note')).toHaveCount(0);
	await gallery.getByText('انتخاب برای بازی', { exact: true }).click();
	await gallery.getByRole('button', { name: 'پخش برداشت ۱' }).click();
	await expect(gallery.locator('.take-actions span')).toContainText('برداشت ۲');
	await page.reload();
	const stream = page.waitForResponse((r) => r.url().endsWith('/audio/fa/zahak/intro-2.mp3'));
	await next.click();
	expect((await stream).ok()).toBe(true);
	await expect(gallery.locator('.take-list .current')).toContainText('برداشت ۲');
	const href = await gallery.locator('.report a').getAttribute('href');
	expect(decodeURIComponent(href ?? '')).toContain('انتخاب برای بازی · برداشت ۲');
	await gallery.locator('.pick').click();
	await expect(gallery.locator('.take-actions span')).toContainText('برداشت ۱');
	await gallery.getByRole('button', { name: 'پخش نسخهٔ قبلی' }).click();
	await expect(gallery.locator('.note')).toHaveValue('قبلی');
});

test('compare plays only new takes of the current line and stops at the end', async ({ page }) => {
	const files: string[] = [];
	page.on('request', (req) => {
		if (req.url().includes('/audio/fa/')) files.push(req.url().split('/').pop()!);
	});
	await page.goto('/?voices=all');
	await page.locator('.compare').click();
	await expect(page.locator('.compare')).toContainText('توقف');
	await expect(page.locator('.compare')).toContainText('مقایسه', { timeout: 10000 });
	expect(files).toEqual(['rival-1.mp3', 'rival-2.mp3', 'rival-4.mp3']);
	await expect(page.locator('.take-list .current')).toHaveText('الون‌لبز ۴');
	await expect(page.locator('.report a')).toHaveCount(0);
});

test('the arena panorama names the chosen venue and can be skipped', async ({ page }) => {
	await openSelection(page);
	await page.emulateMedia({ reducedMotion: 'no-preference' });
	await page.keyboard.press('e');
	await page.locator('.fight').click();
	const panorama = page.locator('.prologue');
	await expect(panorama.locator('h2')).toHaveText('تخت جمشید');
	await expect(panorama.locator('.panel')).toHaveCount(0);
	await page.keyboard.press('Enter');
	await expect(panorama).toHaveCount(0, { timeout: 15000 });
	await expect(page.locator('.entry strong')).toHaveText('رستم');
});

test('echo replays the current take and remembers the setting independently', async ({ page }) => {
	await page.goto('/?voices=all');
	const toggle = page.getByRole('switch', { name: 'پژواک' });
	await expect(toggle).toBeChecked();
	await page.locator('.take-list button').nth(1).click();
	await toggle.click();
	await expect(toggle).not.toBeChecked();
	await expect(page.locator('.take-list .current')).toHaveAttribute('aria-pressed', 'true');
	await expect(page.locator('.take-list .current')).toContainText('برداشت ۱');
	await page.reload();
	await expect(toggle).not.toBeChecked();
	await expect(page.locator('.take-list .current')).toContainText('برداشت ۲');
});

test('the in-game voice button opens all six Eleven v4 ballots and keeps votes separate from game picks', async ({
	page
}) => {
	await openSelection(page);
	await page.locator('.hear').click();
	const row = page.getByRole('group', { name: 'رأی به صدای رستم' });
	await expect(page.locator('.ballot')).toHaveCount(6);
	const files: string[] = [];
	page.on('request', (req) => {
		if (req.url().includes('/audio/fa/')) files.push(req.url().split('/fa/')[1]);
	});
	await row.getByRole('button', { name: 'پخش هر دو صدای رستم' }).click();
	const v4 = row.getByRole('button', { name: 'پخش الون‌لبز ۴ رستم' });
	await expect(v4).toHaveAttribute('aria-pressed', 'true', { timeout: 7000 });
	expect(files).toEqual(['rostam/rival-2.mp3', 'rostam/rival-4.mp3']);
	const vote = row.getByRole('button', { name: 'رأی من برای رستم، الون‌لبز ۴' });
	await vote.click();
	await row.getByRole('button', { name: 'یادداشت برای رستم' }).click();
	await row.getByRole('textbox').fill('خوان هفتم');
	await page.goto('/?voices=1');
	await expect(vote).toHaveAttribute('aria-pressed', 'true');
	const href = await page.locator('.report a').getAttribute('href');
	expect(decodeURIComponent(href ?? '')).toContain('رأی من · الون‌لبز');
	expect(decodeURIComponent(href ?? '')).toContain('خوان هفتم');
	await page.getByText('همهٔ صداها', { exact: true }).click();
	await expect(page.locator('.take-actions span')).toContainText('برداشت ۲');
	await page.getByRole('button', { name: 'پخش الون‌لبز ۴', exact: true }).click();
	await page.locator('.pick').click();
	await page.reload();
	await page.getByText('همهٔ صداها', { exact: true }).click();
	await expect(page.locator('.take-actions span')).toContainText('الون‌لبز ۴');
});
