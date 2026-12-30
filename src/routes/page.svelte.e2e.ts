import { expect, test, type Page } from '@playwright/test';
import { dialogue } from '../lib/game/dialogue';
import { weapons } from '../lib/game/moves';
import { roster } from '../lib/game/roster';
import { lineNames } from '../lib/game/voice-review';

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

test('all sixteen fighters can be selected and have a guide for their attacks', async ({
	page
}) => {
	await openSelection(page);
	await page.getByRole('button', { name: 'دونفره' }).click();
	const grid = page.locator('.roster');
	await expect(grid.locator('button[data-id]')).toHaveCount(16);
	await expect(grid.getByRole('button', { name: 'انتخاب تصادفی مبارز' })).toBeVisible();
	await expect
		.poll(() =>
			grid
				.locator('img')
				.evaluateAll(
					(images) =>
						images.filter((img) => img instanceof HTMLImageElement && img.naturalWidth > 0).length
				)
		)
		.toBe(16);

	const guide = page.getByRole('dialog', { name: 'راهنمای بازی و فنون' });
	const pairs = [
		['kaveh', 'anahita'],
		['div-e-sepid', 'sudabeh'],
		['gordafarid', 'ibn-sina'],
		['zahak', 'rostam'],
		['jamshid', 'akvan'],
		['barbad', 'fatemeh-khanum'],
		['ezhdeha', 'simurgh'],
		['rudabeh', 'manticore']
	] as const;
	for (const pair of pairs) {
		for (const [side, id] of pair.entries()) {
			await page.getByRole('button', { name: 'بازیکن ' + (side ? '۲' : '۱') }).click();
			await grid.getByRole('button', { name: roster[id].name, exact: true }).click();
			await expect(page.locator('.portrait.side' + side)).toHaveAttribute('data-id', id);
		}
		const names = pair.map((id) => roster[id].name);
		await expect(page.locator('.fighter .name')).toHaveText(names);
		await expect(page.locator('.armament')).toHaveText(pair.map((id) => weapons[id].name));
		await page.getByRole('button', { name: 'راهنما' }).click();
		await guide.getByRole('button', { name: 'حرکات' }).click();
		await expect(guide.getByRole('heading')).toHaveText(names);
		const moves = pair.flatMap((id) => [
			weapons[id].name,
			...roster[id].moves.map(([name]) => name)
		]);
		await expect(guide.locator('.move strong')).toContainText(moves);
		await expect(guide.locator('.move small')).toHaveText([
			'سلاح · V',
			'ویژه',
			'جلو + ویژه',
			'نهایی',
			'پایین + ویژه',
			'سلاح · U',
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
	await expect(guide.getByRole('row').filter({ hasText: 'سلاح' }).locator('td')).toHaveText([
		'سلاح',
		'V',
		'U',
		'B / ○'
	]);
	await expect(guide.getByRole('row').filter({ hasText: 'پرتاب' }).locator('td')).toHaveText([
		'پرتاب و رهایی',
		'B',
		'P',
		'LT / L2'
	]);
	await guide.getByRole('button', { name: 'فنون' }).click();
	for (const [move, input] of [
		['خیز', /دو بار/],
		['ضربه‌های پی‌درپی', /دو بار مشت/],
		['پرتاب به هوا', /پایین \+ مشت/],
		['مشت مستقیم', /جلو \+ مشت/],
		['ضربه از بالا', /جلو \+ لگد/],
		['زیرپا', /پایین \+ لگد/],
		['پرتاب', /مشت و لگد.*رهایی/],
		['پرش مورب', /بالا و جلو/],
		['دفاع', /پایین و عقب/],
		['گریز هوایی', /۲۰ واحد نیرو/]
	] as const) {
		await expect(
			guide.locator('.move').filter({ has: page.getByText(move, { exact: true }) })
		).toContainText(input);
	}
});

test('the motion comparison links preselect a fighter and practice before the match', async ({
	page
}) => {
	for (const mode of ['', '&motion=classic']) {
		await page.goto('/?fighter=rostam&practice=1' + mode);
		await page.locator('#svelte-announcer').waitFor({ state: 'attached' });
		await expect(page.locator('.fighter.side0 .name')).toContainText('رستم');
		await expect(page.getByRole('button', { name: 'تمرین', exact: true })).toHaveAttribute(
			'aria-pressed',
			'true'
		);
		await expect(page.getByRole('button', { name: 'نبرد', exact: true })).toBeVisible();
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
	// A standing jab passes overhead, a forward kick breaks the low guard.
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
	const pause = page.locator('.edict');
	await expect(pause.getByRole('button')).toHaveCount(4);
	await page.keyboard.press('ArrowUp');
	await expect(pause.locator('button.focus')).toHaveText('قطع صدا');
	await page.keyboard.press('Enter');
	await expect(pause.locator('button.focus')).toHaveText('وصل صدا');
	await page.keyboard.press('Enter');
	await page.keyboard.press('ArrowDown');
	await expect(pause.locator('button.focus')).toHaveText('ادامه');
	await expect(timer).toHaveText(clock);
	await page.keyboard.press('Enter');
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

function trackVoices(page: Page) {
	const files: string[] = [];
	page.on('request', (request) => {
		const path = new URL(request.url()).pathname.split('/audio/fa/')[1];
		if (path) files.push(path);
	});
	return files;
}

declare function recordLine(file: string): Promise<void>;

// The selection screen is free to prefetch both entrances while the player
// opens the gallery. Observe the actual Web Audio sources, including cache hits.
async function trackPlayedLines(page: Page) {
	const played: string[] = [];
	await page.exposeFunction('recordLine', (file: string) => {
		played.push(file);
	});
	await page.addInitScript(() => {
		const names = new WeakMap<ArrayBuffer | AudioBuffer, string>();
		/* eslint-disable @typescript-eslint/unbound-method -- Forward each call with its original receiver. */
		const read = Response.prototype.arrayBuffer;
		const decode = BaseAudioContext.prototype.decodeAudioData;
		const play = AudioBufferSourceNode.prototype.start;
		/* eslint-enable @typescript-eslint/unbound-method */
		Response.prototype.arrayBuffer = async function () {
			const bytes = await read.call(this);
			const file = this.url.split('/audio/fa/')[1];
			if (file) names.set(bytes, file);
			return bytes;
		};
		BaseAudioContext.prototype.decodeAudioData = async function (bytes, ...callbacks) {
			const file = names.get(bytes);
			const buffer = await decode.call(this, bytes, ...callbacks);
			if (file) names.set(buffer, file);
			return buffer;
		};
		AudioBufferSourceNode.prototype.start = function (...args) {
			play.apply(this, args);
			const file = this.buffer && names.get(this.buffer);
			if (file) void recordLine(file);
		};
	});
	return played;
}

test('voice gallery plays local Persian recordings and interrupts a playlist on close', async ({
	page
}) => {
	await page.goto('/?voices=all');
	const gallery = page.getByRole('dialog', { name: 'صدای مبارزان' });
	await expect(gallery).toBeVisible();
	await expect(gallery.locator('.voice-row button')).toHaveCount(64);
	const clip = page.waitForResponse((r) => r.url().endsWith('/audio/fa/rostam/intro.mp3'));
	await gallery.getByText('پخش همه').click();
	expect((await clip).ok()).toBe(true);
	await expect(gallery.locator('.line-display')).toContainText('ایران');
	const stream = page.waitForResponse((r) => r.url().endsWith('/audio/fa/anahita/super-5.mp3'));
	await gallery.getByRole('button', { name: 'نهایی آناهیتا' }).click();
	expect((await stream).ok()).toBe(true);
	await expect(gallery.locator('.line-display')).toContainText('خروش');
	await expect(gallery.locator('.voice-row button[aria-pressed=true]')).toHaveCount(1);
	await page.keyboard.press('Escape');
	await expect(gallery).toBeHidden();
	await page.locator('.hear').click();
	await expect(gallery.locator('.ballot')).toHaveCount(1);
	await expect(gallery.locator('.voice-row')).toHaveCount(0);
	await expect(gallery.locator('.sample[aria-pressed=true]')).toHaveCount(0);
	await expect(gallery.locator('.listen-all')).not.toContainText('توقف');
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
	const zahak = gallery.getByRole('button', { name: 'ورود ' + roster.zahak.name, exact: true });
	await expect(gallery.locator('.take-nav')).toContainText('۲ از ۶۴');
	await expect(gallery.locator('.line-display')).toContainText(dialogue.rostam.rival);
	await next.click();
	await expect(gallery.locator('.line-display')).toContainText(dialogue.rostam.super);
	await zahak.click();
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
	await zahak.click();
	expect((await stream).ok()).toBe(true);
	await expect(gallery.locator('.take-list .current')).toContainText('برداشت ۲');
	const href = await gallery.locator('.report a').getAttribute('href');
	expect(decodeURIComponent(href ?? '')).toContain('انتخاب برای بازی · برداشت ۲');
	await gallery.locator('.pick').click();
	await expect(gallery.locator('.take-actions span')).toContainText('برداشت ۱');
	await gallery.getByRole('button', { name: 'پخش نسخهٔ قبلی' }).click();
	await expect(gallery.locator('.note')).toHaveValue('قبلی');
});

test('compare plays all seven non-original takes of the current line in order', async ({
	page
}) => {
	const files = trackVoices(page);
	await page.goto('/?voices=all');
	await page.locator('.compare').click();
	await expect(page.locator('.compare')).toContainText('توقف');
	await expect(page.locator('.compare')).toContainText('مقایسه', { timeout: 25000 });
	expect(files).toEqual([1, 2, 4, 5, 6, 7, 8].map((id) => `rostam/rival-${id}.mp3`));
	await expect(page.locator('.take-list .current')).toHaveText('اجرای ۴');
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
	await expect(page.locator('.take-list .current')).toContainText('اجرای ۴');
});

test('the voting gallery plays only the current line, starting with the original comparison take', async ({
	page
}) => {
	const files = await trackPlayedLines(page);
	await openSelection(page);
	await page.locator('.hear').click();
	const gallery = page.locator('dialog.gallery');
	await expect(gallery.locator('.voice-cast button')).toHaveCount(9);
	await expect(gallery.locator('.voice-lines button')).toHaveCount(4);
	await expect(gallery).toContainText(dialogue.rostam.rival);
	await expect(gallery.locator('.ballot .performance')).toHaveCount(6);
	const listen = gallery.locator('.listen-all');
	const idle = await listen.innerText();
	await listen.click();
	await expect(listen).toContainText('توقف');
	await expect(listen).toHaveText(idle, { timeout: 25000 });
	expect(files).toEqual([2, 4, 5, 6, 7, 8].map((id) => `rostam/rival-${id}.mp3`));
	await expect(gallery.locator('.sample[aria-pressed=true]')).toHaveCount(0);
	await expect(gallery.locator('.report a')).toHaveCount(0);
});

test('a single sample interrupts the comparison and rejecting all takes survives reload', async ({
	page
}) => {
	const files = trackVoices(page);
	await page.goto('/?voices=1');
	const listen = page.locator('.listen-all');
	const sample = page.locator('.ballot .performance').nth(4).locator('.sample');
	await listen.click();
	await expect(listen).toContainText('توقف');
	await expect.poll(() => files).toEqual(['rostam/rival-2.mp3']);
	await sample.click();
	await expect(sample).toHaveAttribute('aria-pressed', 'true');
	await expect(listen).not.toContainText('توقف');
	await expect(sample).toHaveAttribute('aria-pressed', 'false', { timeout: 7000 });
	expect(files).toEqual(['rostam/rival-2.mp3', 'rostam/rival-7.mp3']);
	await page.locator('.reject').click();
	await page.reload();
	await expect(page.locator('.reject')).toHaveAttribute('aria-pressed', 'true');
	await expect(page.locator('.performance .vote[aria-pressed=true]')).toHaveCount(0);
	const href = await page.locator('.report a').getAttribute('href');
	expect(decodeURIComponent(href ?? '')).toContain('رأی من · هیچ‌کدام');
});

test('old votes and notes stay attached to their lines when voting for a new performance', async ({
	page
}) => {
	await openSelection(page);
	await page.evaluate(() => {
		localStorage.setItem(
			'dava:voice-votes:1',
			JSON.stringify({
				'rostam/rival': { vote: 'eleven', note: 'خوان هفتم' },
				'zahak/rival': { vote: 'game', note: 'آهنگر' }
			})
		);
	});
	await page.goto('/?voices=1');
	const options = page.locator('.ballot .performance');
	const originalVote = options.nth(1).locator('.vote');
	const newVote = options.nth(5).locator('.vote');
	await expect(originalVote).toHaveAttribute('aria-pressed', 'true');
	await newVote.click();
	await expect(originalVote).toHaveAttribute('aria-pressed', 'false');
	await expect(newVote).toHaveAttribute('aria-pressed', 'true');
	const tabs = page.locator('.voice-tabs');
	await tabs.getByText('همهٔ صداها', { exact: true }).click();
	await expect(page.locator('.take-actions span')).toContainText('اجرای ۴');
	await tabs.getByText('رأی‌گیری الون‌لبز ۴', { exact: true }).click();
	await page.reload();
	await expect(newVote).toHaveAttribute('aria-pressed', 'true');
	await page
		.locator('.voice-cast')
		.getByRole('button', { name: roster.zahak.name, exact: true })
		.click();
	await page
		.locator('.voice-lines')
		.getByRole('button', { name: lineNames.rival, exact: true })
		.click();
	await expect(options.first().locator('.vote')).toHaveAttribute('aria-pressed', 'true');
	const href = await page.locator('.report a').getAttribute('href');
	const report = decodeURIComponent(href ?? '');
	expect(report).toContain('رأی من · اجرای ۴');
	expect(report).toContain('خوان هفتم');
	expect(report).toContain('آهنگر');
	expect(report).not.toContain('انتخاب برای بازی');
});

test('per-take notes, a vote and an explicit game pick remain independent after a refresh', async ({
	page
}) => {
	await page.goto('/?voices=1');
	const options = page.locator('.ballot .performance');
	const first = options.nth(2);
	const second = options.nth(3);
	await first.locator('.annotate').click();
	await first.getByRole('textbox').fill('تلفظ خوان');
	await second.locator('.annotate').click();
	await second.getByRole('textbox').fill('تکیهٔ هفتم');
	await first.locator('.vote').click();
	await second.locator('.apply').click();
	await page.reload();
	await expect(first.locator('.vote')).toHaveAttribute('aria-pressed', 'true');
	await expect(second.locator('.apply')).toHaveAttribute('aria-pressed', 'true');
	const href = await page.locator('.report a').getAttribute('href');
	const report = decodeURIComponent(href ?? '');
	expect(report).toContain('رأی من · اجرای ۱');
	expect(report).toContain('تلفظ خوان');
	expect(report).toContain('تکیهٔ هفتم');
	await page.locator('.voice-tabs').getByText('همهٔ صداها', { exact: true }).click();
	await expect(page.locator('.take-actions span')).toContainText('اجرای ۲');
	await expect(page.locator('.note')).toHaveValue('تکیهٔ هفتم');
	await page.getByRole('button', { name: 'پخش اجرای ۱', exact: true }).click();
	await expect(page.locator('.note')).toHaveValue('تلفظ خوان');
});

test('Kaveh, Gordafarid and Rudabeh have four voiced cues each and the selected cue survives tab changes', async ({
	page
}) => {
	await page.goto('/?voices=1');
	const gallery = page.locator('dialog.gallery');
	const cast = gallery.locator('.voice-cast');
	const lines = gallery.locator('.voice-lines');
	const options = gallery.locator('.ballot .performance');
	const tabs = gallery.locator('.voice-tabs');
	for (const id of ['kaveh', 'gordafarid', 'rudabeh'] as const) {
		await cast.getByRole('button', { name: roster[id].name, exact: true }).click();
		await expect(gallery).toContainText(dialogue[id].intro);
		for (const line of ['intro', 'rival', 'super', 'win'] as const) {
			if (line !== 'intro')
				await lines.getByRole('button', { name: lineNames[line], exact: true }).click();
			await expect(gallery).toContainText(dialogue[id][line]);
			await expect(options).toHaveCount(3);
		}
		const stream = page.waitForResponse((r) => r.url().endsWith('/audio/fa/' + id + '/win-6.mp3'));
		await options.last().locator('.sample').click();
		expect((await stream).ok()).toBe(true);
		await tabs.getByText('همهٔ صداها', { exact: true }).click();
		await expect(gallery.locator('.line-display')).toContainText(dialogue[id].win);
		await tabs.getByText('رأی‌گیری الون‌لبز ۴', { exact: true }).click();
		await expect(gallery).toContainText(dialogue[id].win);
	}
});

test('a link to Anahita keeps the same speaker for two new readings and can skip rated lines', async ({
	page
}) => {
	await page.goto('/?voices=anahita/intro');
	await expect(page.locator('.ballot-quote')).toContainText(dialogue.anahita.intro);
	const takes = page.locator('.performance');
	await expect(takes).toHaveCount(6);
	for (const i of [1, 2, 4]) await expect(takes.nth(i).locator('small')).toHaveText('سارا');
	await page.locator('.voice-lines button').nth(1).click();
	await page.locator('.reject').click();
	await page.locator('.voice-lines button').first().click();
	await takes.nth(4).locator('.vote').click();
	await page.locator('.next-voice').click();
	await expect(page.locator('.ballot-quote')).toContainText(dialogue.anahita.super);
	await expect(page.locator('.ballot-end span')).toHaveText('۲ از ۳۶ رأی');
});

test('Sudabeh’s re-recordings keep the previous vote and note while a trial skips the flagged reading', async ({
	page
}) => {
	await openSelection(page);
	const saved = { 'sudabeh/win': 3, 'kaveh/intro': 0 };
	await page.evaluate((picks) => {
		localStorage.setItem('dava:voice-picks:1', JSON.stringify(picks));
		localStorage.setItem(
			'dava:voice-votes:1',
			JSON.stringify({ 'sudabeh/win': { vote: 6 }, 'kaveh/intro': { vote: 5 } })
		);
		localStorage.setItem(
			'dava:voice-review:1',
			JSON.stringify({ 'sudabeh/win-6': 'تکیه روی خوردی' })
		);
	}, saved);
	const files = trackVoices(page);
	await page.goto('/?voices=sudabeh/win');
	const options = page.locator('.performance');
	await expect(options).toHaveCount(5);
	await expect(options.nth(2).locator('.vote')).toHaveAttribute('aria-pressed', 'true');
	await options.nth(2).locator('.annotate').click();
	await expect(options.nth(2).locator('input')).toHaveValue('تکیه روی خوردی');
	await options.nth(2).locator('.annotate').click();
	const trial = page.locator('.try-votes');
	await expect(trial).toContainText('۱ رأی');
	await trial.click();
	await expect(options.first().locator('.apply')).toHaveAttribute('aria-pressed', 'true');
	for (const i of [3, 4]) {
		await options.nth(i).locator('.sample').click();
		await expect.poll(() => files.at(-1)).toBe('sudabeh/win-' + (i + 4) + '.mp3');
	}
	await options.last().locator('.vote').click();
	await expect(options.last().locator('.apply')).toContainText('آزمایشی');
	await trial.click();
	await expect(trial).toContainText('۲ رأی');
	await expect(options.first().locator('.apply')).toHaveAttribute('aria-pressed', 'true');
	await trial.click();
	await page.reload();
	await expect(trial).toHaveAttribute('aria-pressed', 'false');
	await expect(options.first().locator('.apply')).toHaveAttribute('aria-pressed', 'true');
	await expect(options.last().locator('.vote')).toHaveAttribute('aria-pressed', 'true');
	expect(await page.evaluate(() => localStorage.getItem('dava:voice-picks:1'))).toBe(
		JSON.stringify(saved)
	);
});

test('the lower row opens on the requested performance, and notes stay with its file', async ({
	page
}) => {
	await page.goto('/?voices=simurgh/super');
	const gallery = page.locator('dialog.gallery');
	await expect(gallery.locator('.line-display')).toContainText(dialogue.simurgh.super);
	await expect(gallery.locator('.compare')).toHaveCount(0);
	await gallery.locator('.flag').click();
	await gallery.locator('.note').fill('تکیه روی قاف');
	const loaded = page.waitForResponse((r) => r.url().endsWith('/audio/fa/simurgh/win.mp3'));
	await gallery.getByRole('button', { name: 'جملهٔ بعدی' }).click();
	expect((await loaded).ok()).toBe(true);
	await expect(gallery.locator('.line-display')).toContainText(dialogue.simurgh.win);
	await expect(gallery.locator('.note')).toHaveCount(0);
	await page.reload();
	await expect(gallery.locator('.note')).toHaveValue('تکیه روی قاف');
});

test('both keyboard players can switch rows and use the timed follow-up in training', async ({
	page
}) => {
	await openSelection(page, { freeze: true });
	await page.getByRole('button', { name: 'تمرین' }).click();
	await page.keyboard.press('s');
	await page.keyboard.press('ArrowDown');
	await page.keyboard.press('d');
	await page.keyboard.press('d');
	await expect(page.locator('.fighter .name')).toHaveText([
		roster.barbad.name,
		roster['fatemeh-khanum'].name
	]);
	await page.getByRole('button', { name: 'نبرد', exact: true }).click();
	await expect(page.locator('.overlay')).toHaveCount(0, { timeout: 15000 });
	await expect(page.locator('.entry strong')).toHaveText(roster.barbad.name);
	await page.getByRole('button', { name: /رد کردن معرفی/ }).click();
	await advance(page, 100);
	await page.keyboard.press('h');
	await advance(page, 150);
	await expect(page.locator('.side0 .prompt')).toContainText('دوباره بزن');
	await page.keyboard.press('h');
	await advance(page, 630);
	await expect(page.locator('.side0 .chain')).toContainText(/۲\s*ضربه/);
});

test('training prompts lead into a weapon strike and a single-key escape', async ({ page }) => {
	await openSelection(page, { freeze: true });
	await page.getByRole('button', { name: 'تمرین' }).click();
	await page.locator('.fight').click();
	await page.locator('.skip').waitFor({ timeout: 15000 });
	await page.keyboard.press('Enter');
	await advance(page, 100);
	await page.keyboard.press('Backspace');
	await advance(page, 34);
	const prompt = page.locator('.power.side0 .prompt');
	for (const [key, delay, next] of [
		['f', 130, 'F'],
		['f', 240, 'V'],
		['v', 385, 'H']
	] as const) {
		await page.keyboard.press(key);
		await advance(page, delay);
		await expect(prompt.locator('b')).toHaveText(next);
	}
	await expect(page.locator('.side0 .chain')).toContainText(/۳\s*ضربه/);
	await expect(page.locator('.side0 .cue')).toHaveText(weapons.rostam.name);
	await page.keyboard.press('Backspace');
	await advance(page, 34);
	await page.keyboard.press('p');
	await advance(page, 180);
	await expect(prompt).toContainText('رهایی');
	await expect(prompt.locator('kbd')).toHaveText('B');
	await page.keyboard.press('b');
	await advance(page, 130);
	await expect(prompt).toHaveCount(0);
	await expect(page.locator('.side0 .health')).toHaveAttribute('aria-label', /۱۰۰$/);
});

test.describe('Touch controls', () => {
	test.use({ hasTouch: true, viewport: { width: 640, height: 360 } });

	test('a landscape tap skips the entrance and the weapon button lands a strike', async ({
		page
	}) => {
		await openSelection(page, { freeze: true });
		await page.getByRole('button', { name: 'تمرین' }).tap();
		await page.locator('.fight').tap();
		await page.locator('.skip').waitFor({ timeout: 15000 });
		await advance(page, 100);
		await page.locator('.skip').tap();
		await advance(page, 500);
		const reset = page.getByRole('button', { name: /بازنشانی/ });
		await reset.tap();
		await advance(page, 34);
		await page.locator('.touch .weapon').tap();
		await advance(page, 300);
		await expect(page.locator('.side1 .health')).toHaveAttribute('aria-label', /۹۰$/);
		await expect(page.locator('.touch .suggested')).toHaveText('ویژه');
		await page.setViewportSize({ width: 320, height: 568 });
		await advance(page, 40);
		for (const button of await page.locator('.touch button, .practice button, .pause').all()) {
			await button.tap({ trial: true, timeout: 3000 });
		}
	});

	test('one thumb can slide to a diagonal, then tap through a five-hit sequence', async ({
		page
	}) => {
		await openSelection(page, { freeze: true });
		await page.getByRole('button', { name: 'تمرین' }).tap();
		await page.locator('.fight').tap();
		await page.locator('.skip').waitFor({ timeout: 20000 });
		await page.locator('.skip').tap();
		await advance(page, 520);
		const pad = page.locator('.compass');
		const { x, y, width: w, height: h } = (await pad.boundingBox())!;
		await page.mouse.move(x + w * 0.8, y + h * 0.5);
		await page.mouse.down();
		await expect(pad.locator('.right')).toHaveClass(/held/);
		await page.mouse.move(x + w * 0.75, y + h * 0.25);
		await expect(pad.locator('.up')).toHaveClass(/held/);
		await expect(pad.locator('.right')).toHaveClass(/held/);
		await page.mouse.up();
		await expect(pad.locator('.held')).toHaveCount(0);
		await page.getByRole('button', { name: /بازنشانی/ }).tap();
		await advance(page, 50);
		const punch = page.locator('.touch .punch');
		for (let i = 1; i <= 5; i++) {
			await punch.tap();
			await advance(page, 50);
			const count = page.locator('.side0 .chain strong');
			const confirmed =
				i === 1 ? page.locator('.side0 .prompt') : count.filter({ hasText: '۰۱۲۳۴۵'[i] });
			for (let t = 0; t < 20 && !(await confirmed.count()); t++) await advance(page, 33);
			if (i < 5) await expect(punch).toHaveClass(/suggested/);
			if (i >= 2) await expect(count).toHaveText('۰۱۲۳۴۵'[i]);
		}
	});
});

test('the match reuses both preloaded entrances and waits for a slow second voice', async ({
	page
}) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	const files = trackVoices(page);
	const played = await trackPlayedLines(page);
	const delayed = 'zahak/intro-1.mp3';
	const response = Promise.withResolvers<void>();
	await page.route('**/audio/fa/' + delayed, async (route) => {
		await response.promise;
		await route.continue();
	});
	try {
		await openSelection(page);
		await expect.poll(() => files.slice().sort()).toEqual(['rostam/intro.mp3', delayed]);
		await page.locator('.fight').click();
		await expect(page.locator('.prologue')).toBeVisible();
		// The entrance must remain queued even after the former 600 ms timeout.
		await page.waitForTimeout(950);
		await expect(page.locator('.skip')).toHaveCount(0);
		expect(played).toEqual([]);
	} finally {
		response.resolve();
	}
	await expect(page.locator('.skip')).toBeVisible({ timeout: 15000 });
	await expect(page.locator('.subtitle')).toHaveText(dialogue.rostam.intro);
	await expect.poll(() => played).toEqual(['rostam/intro.mp3', delayed]);
	expect(files.filter((f) => f.includes('/intro')).sort()).toEqual(['rostam/intro.mp3', delayed]);
});
