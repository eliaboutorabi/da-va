import { expect, test } from 'vitest';
import {
	practicePair,
	followUp,
	drillNames,
	drills,
	replenish,
	spar,
	type Drill
} from './training';
import { ids, neutral, type Controls } from './types';
import { step, type Battle } from './combat';

function practise(m: Battle, mode: Drill, input: Partial<Controls> = {}) {
	replenish(m);
	step(m, [{ ...neutral(), ...input }, spar(m, mode, neutral())]);
}

test('the original drills retain their order before new encounters', () => {
	expect(drillNames).toEqual([
		'آزاد',
		'دفاع ایستاده',
		'دفاع نشسته',
		'مشت',
		'زیرپا',
		'پرتاب',
		'لگد پرشی',
		'پرتاب به هوا',
		'خیز و ضربه',
		'جا خالی و پاسخ',
		'زمان‌بندیِ ویژه',
		'مشت، مستقیم و سلاح',
		'ضربهٔ سنگین با سلاح'
	]);
});

test.each(drills)('practice partner obeys %s using normal combat controls', (mode) => {
	const m = practicePair('rostam', 'zahak');
	expect(m.fighters.map((f) => f.meter)).toEqual([100, 100]);
	const human = { ...neutral(), special: true };
	expect(spar(m, mode, human)).toEqual(human);
	let lowest = 100;
	const actions = new Set<string>();
	for (let i = 0; i < 100; i++) {
		practise(m, mode);
		lowest = Math.min(lowest, m.fighters[0].health);
		const rival = m.fighters[1];
		actions.add((rival.crouching ? 'low ' : '') + rival.action);
	}
	const expected = {
		Free: 'idle',
		'High guard': 'block',
		'Low guard': 'low block',
		Jab: 'punch',
		Sweep: 'low kick',
		Throw: 'throw',
		'Jump kick': 'jump',
		Launcher: 'uppercut',
		'Running mix-up': 'dash',
		'Dodge and punish': 'roundhouse',
		Signature: 'special',
		'Weapon combo': 'weapon',
		'Weapon release': 'weapon'
	};
	expect(actions.has(expected[mode])).toBe(true);
	if (mode !== 'Free' && !mode.endsWith('guard')) expect(lowest).toBeLessThan(100);
});

test.each(['barbad', 'fatemeh-khanum', 'ezhdeha', 'rudabeh', 'simurgh', 'manticore'] as const)(
	'%s demonstrates the timed special with ordinary press and release inputs',
	(id) => {
		const m = practicePair('rostam', id);
		let timed = false;
		for (let i = 0; i < 240; i++) {
			practise(m, 'Signature');
			if (m.events.some((e) => e.type === 'perfect' && e.side === 1)) timed = true;
		}
		expect(timed).toBe(true);
	}
);

test.each(ids)('%s can rehearse a backstep and returning punch in either corner', (id) => {
	for (const side of [1, -1]) {
		const m = practicePair(id, 'kaveh');
		const [player, rival] = m.fighters;
		player.x = side * 4;
		rival.x = -side * 1.2;
		const mode = 'Dodge and punish';
		for (let i = 0; i < 240 && !player.timing; i++) {
			const tap = rival.action === 'roundhouse' && (rival.age === 11 || rival.age === 14);
			practise(m, mode, { [side === 1 ? 'right' : 'left']: tap });
		}
		expect(player).toMatchObject({ action: 'dash', timing: 1, health: 100 });
		expect(m.events).toMatchObject([{ type: 'parry', action: 'dash' }]);
		practise(m, mode, { punch: true });
		for (let i = 0; i < 25 && !player.combo; i++) practise(m, mode);
		expect(m.events).toMatchObject([{ action: 'cross', punish: true, side: 0 }]);
		expect(player.comboDamage).toBe(9);
	}
});

test.each([1.2, 2.46, 5])('jump kicks descend into a standing guard from %s units', (spacing) => {
	for (const down of [true, false]) {
		const m = practicePair('zahak', 'gordafarid');
		const [player, rival] = m.fighters;
		player.x = spacing / 2;
		rival.x = -spacing / 2;
		let contact = '';
		for (let i = 0; i < 230 && !contact; i++) {
			practise(m, 'Jump kick', { block: true, down });
			const impact = m.events.find((e) => e.type === 'hit' || e.type === 'block');
			if (!impact) continue;
			contact = impact.type;
			expect(rival.action).toBe('kick');
			expect(rival.airborne).toBe(true);
			expect(rival.vy).toBeLessThan(0);
		}
		expect(contact).toBe(down ? 'hit' : 'block');
	}
});

test.each(['open', 'guard', 'recover'])('launcher drill responds to %s defense', (defense) => {
	const m = practicePair('kaveh', 'div-e-sepid');
	const [player, rival] = m.fighters;
	let hits = 0;
	let kick = false;
	let recovered = false;
	for (let i = 0; i < 100; i++) {
		const block = defense === 'guard' || (defense === 'recover' && player.knocked);
		practise(m, 'Launcher', { block });
		hits = Math.max(hits, rival.combo);
		if (rival.action === 'kick') kick = true;
		if (player.recovering) recovered = true;
	}
	expect(kick).toBe(defense !== 'guard');
	expect(recovered).toBe(defense === 'recover');
	expect(hits).toBe(defense === 'open' ? 2 : defense === 'recover' ? 1 : 0);
});

test.each(ids)('%s dashes in and alternates sweeps and overheads against each guard', (id) => {
	for (const down of [true, false]) {
		const m = practicePair('rostam', id);
		const attacks: string[] = [];
		const impacts: string[] = [];
		const rival = m.fighters[1];
		for (let i = 0; i < 190; i++) {
			const running = rival.action === 'dash';
			practise(m, 'Running mix-up', { block: true, down });
			if (running && rival.action !== 'dash') {
				attacks.push(rival.crouching ? 'sweep' : rival.action);
			}
			for (const e of m.events) {
				if (e.type === 'hit' || e.type === 'heavy' || e.type === 'block') impacts.push(e.type);
			}
		}
		expect(attacks).toEqual(['sweep', 'roundhouse']);
		expect(impacts).toEqual(down ? ['block', 'heavy'] : ['hit', 'block']);
	}
});

test.each([
	['fatemeh-khanum', 'div-e-sepid'],
	['div-e-sepid', 'fatemeh-khanum'],
	['anahita', 'div-e-sepid'],
	['rostam', 'zahak']
] as const)('%s can guard the sweep then hold back for the overhead from %s', (player, rival) => {
	for (const delay of [0, 40]) {
		const m = practicePair(player, rival);
		const attacks: string[] = [];
		let blocks = 0;
		let standAt = Infinity;
		for (let i = 0; i < 190; i++) {
			practise(m, 'Running mix-up', { left: true, down: i < standAt });
			for (const e of m.events) {
				if (e.type === 'kick') attacks.push(e.action!);
				if (e.type === 'block' && ++blocks === 1) standAt = i + 1 + delay;
			}
		}
		expect(attacks).toEqual(['kick', 'roundhouse']);
		expect(blocks).toBe(2);
		expect(m.fighters[0].health).toBe(100);
	}
});

test.each(ids)('%s can finish both guided four-hit strings with a special on contact', (id) => {
	for (const third of ['kick', 'weapon'] as const) {
		const m = practicePair(id, id === 'fatemeh-khanum' ? 'div-e-sepid' : 'fatemeh-khanum');
		const player = m.fighters[0];
		for (const key of ['punch', 'punch', third, 'special'] as const) {
			const before = player.combo;
			practise(m, 'Free', { [key]: true });
			for (let i = 0; i < 50 && player.combo === before; i++) practise(m, 'Free');
			expect(player.combo).toBe(before + 1);
		}
	}
});

test.each([
	['rostam', 2],
	['barbad', 4],
	['fatemeh-khanum', 6]
] as const)('%s shows weapon only while the defender cannot guard it', (id, available) => {
	for (const side of [0, 1] as const)
		for (const delay of [available - 1, available]) {
			const m = side === 0 ? practicePair(id, 'zahak') : practicePair('zahak', id);
			const hero = m.fighters[side];
			const tick = (control: Partial<Controls> = {}, guard = false) => {
				const mine = { ...neutral(), ...control },
					theirs = { ...neutral(), block: guard };
				step(m, side === 0 ? [mine, theirs] : [theirs, mine]);
			};
			tick({ punch: true, [side === 0 ? 'right' : 'left']: true });
			for (let i = 0; i < 8; i++) tick();
			expect(hero.action).toBe('cross');
			expect(followUp(m, side)).toEqual({ next: 'weapon', timing: 1 });
			while (m.freeze) tick();
			expect(followUp(m, side).timing).toBe(1);
			for (let i = 0; i < delay; i++) tick();
			const hint = followUp(m, side);
			if (delay < available) {
				expect(hint.next).toBe('weapon');
				expect(hint.timing).toBeCloseTo(1 / available);
			} else expect(hint).toEqual({ next: 'special', timing: hero.timing });
			tick({ weapon: true }, true);
			for (let i = 0; i < 16; i++) tick({}, true);
			expect(hero.combo).toBe(delay < available ? 2 : 1);
		}
});

test('late jab prompts revert to special while the bonus still applies', () => {
	const m = practicePair('rostam', 'zahak');
	for (let i = 0; i < 7; i++) practise(m, 'Free', { punch: true });
	expect(followUp(m, 0)).toEqual({ next: 'punch', timing: 1 });
	for (let i = 0; i < 12; i++) practise(m, 'Free');
	expect(followUp(m, 0)).toEqual({ next: 'special', timing: m.fighters[0].timing });
	practise(m, 'Free', { special: true });
	expect(m.fighters[0].perfect).toBe(true);
	const beat = practicePair('barbad', 'rostam');
	for (let i = 0; i < 8; i++) practise(beat, 'Free', { special: true });
	expect(beat.fighters[0].beat).toBe('tap');
	expect(followUp(beat, 0)).toEqual({ next: 'special', timing: beat.fighters[0].timing });
});
