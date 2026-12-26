import { basics, sweep, weapons, type Basic, type Move } from './moves';
import { ids, type FighterId } from './types';

export type Bearing = 'in' | 'out' | 'low' | 'inLow' | 'outLow';
export type Button = 'punch' | 'kick' | 'weapon' | 'special';
export type Motion =
	| 'drive'
	| 'hook'
	| 'palm'
	| 'rise'
	| 'hammer'
	| 'heel'
	| 'crescent'
	| 'reap'
	| 'thrust'
	| 'cleave'
	| 'cut'
	| 'draw';

export type Technique = {
	name: string;
	action: Basic | 'weapon';
	move: Move;
	motion: Motion;
	next: Button;
	finish: Button;
};

export const finales: Record<FighterId, string> = {
	rostam: 'خشمِ تهمتن',
	zahak: 'کامِ اژدهایان',
	gordafarid: 'عقابِ دژ سپید',
	'ibn-sina': 'آخرین نبض',
	kaveh: 'درفشِ کاویان',
	anahita: 'طغیانِ اروند',
	'div-e-sepid': 'زمستانِ ابدی',
	sudabeh: 'بوسهٔ زهرآگین',
	jamshid: 'فرّ جمشید',
	akvan: 'جهانِ وارونه',
	barbad: 'آخرین زخمه',
	'fatemeh-khanum': 'حکمِ همایونی',
	ezhdeha: 'آتش‌فشان',
	rudabeh: 'گیسوی شب',
	simurgh: 'توفانِ قاف',
	manticore: 'آخرین شکار'
};

// Each row is ordered by the initiating button. Forward and down specials
// belong to the signature kit. All other entries offer a three-hit route.
const P = 'punch',
	K = 'kick',
	W = 'weapon',
	S = 'special';
const column: Record<Button, number> = { punch: 0, kick: 1, weapon: 2, special: 3 };
type Route = (id: FighterId) => Technique;
type School = {
	in: [Route, Route, Route];
	out: [Route, Route, Route, Route];
	low: [Route, Route, Route];
	inLow: [Route, Route, Route, Route];
	outLow: [Route, Route, Route, Route];
};

function opener(
	action: Technique['action'],
	motion: Motion,
	move: Move | ((id: FighterId) => Move)
) {
	return (name: string, next: Exclude<Button, 'special'>, finish: Button): Route =>
		(id) => ({
			name,
			action,
			motion,
			move: typeof move === 'function' ? move(id) : move,
			next,
			finish
		});
}

// Keep the familiar forward and down timings. A shortened pop-up on a
// diagonal lets the next grounded strike catch the opponent on the rise.
const cross = opener('cross', 'drive', basics.cross);
const hook = opener('cross', 'hook', basics.cross);
const press = opener('cross', 'palm', basics.cross);
// Keep a normal kick available after this launcher for the air-recovery drill.
const upper = opener('uppercut', 'rise', basics.uppercut);
const wheel = opener('roundhouse', 'crescent', basics.roundhouse);
const reap = opener('kick', 'reap', sweep);

// Fists. A slip yields to lows. The slower shoulder and overhand let
// the attacker absorb a single basic during the committed wind-up.
const slip = opener('punch', 'hook', {
	startup: 10,
	active: 3,
	recovery: 15,
	damage: 5,
	reach: 1.33,
	height: 'high',
	retreat: [0.19, 4],
	advance: 0.3,
	evade: [2, 6]
});
const backhand = opener('punch', 'palm', {
	startup: 8,
	active: 3,
	recovery: 12,
	damage: 5,
	reach: 1.39,
	height: 'high',
	advance: 0.09
});
const shoulder = opener('cross', 'drive', {
	startup: 15,
	active: 4,
	recovery: 21,
	damage: 8,
	reach: 1.35,
	advance: 0.54,
	armor: true
});
const hammer = opener('cross', 'hammer', {
	startup: 17,
	active: 5,
	recovery: 23,
	damage: 9,
	reach: 1.38,
	advance: 0.3,
	height: 'overhead',
	armor: true
});
const chop = opener('cross', 'hammer', {
	startup: 13,
	active: 4,
	recovery: 18,
	damage: 7,
	reach: 1.42,
	advance: 0.36,
	height: 'overhead'
});
const scoop = opener('uppercut', 'rise', {
	startup: 14,
	active: 4,
	recovery: 19,
	damage: 7,
	reach: 1.38,
	advance: 0.49,
	launch: 0.072
});
const snare = opener('uppercut', 'rise', {
	startup: 15,
	active: 4,
	recovery: 22,
	damage: 7,
	reach: 1.45,
	retreat: [0.22, 5],
	advance: 0.5,
	evade: [3, 8],
	launch: 0.07
});
const rush = opener('cross', 'palm', {
	startup: 11,
	active: 3,
	recovery: 15,
	damage: 6,
	reach: 1.42,
	advance: 0.57
});
const body = opener('cross', 'hook', {
	startup: 9,
	active: 4,
	recovery: 13,
	damage: 6,
	reach: 1.32,
	advance: 0.22
});

// Kicks. A long high check can be ducked. The shin cut gives up
// a launcher for reach while the shorter scythe catches a retreat.
const check = opener('kick', 'heel', {
	startup: 9,
	active: 4,
	recovery: 14,
	damage: 6,
	reach: 1.59,
	height: 'high',
	advance: 0.13
});
const feint = opener('kick', 'heel', {
	startup: 13,
	active: 4,
	recovery: 17,
	damage: 6,
	reach: 1.52,
	advance: 0.36,
	retreat: [0.26, 5],
	evade: [2, 7]
});
const stamp = opener('kick', 'heel', {
	startup: 14,
	active: 5,
	recovery: 19,
	damage: 8,
	reach: 1.44,
	advance: 0.49
});
const arc = opener('roundhouse', 'crescent', {
	startup: 14,
	active: 4,
	recovery: 18,
	damage: 8,
	reach: 1.53,
	advance: 0.25,
	height: 'overhead',
	launch: 0.065
});
const recoil = opener('roundhouse', 'crescent', {
	startup: 17,
	active: 4,
	recovery: 23,
	damage: 8,
	reach: 1.58,
	advance: 0.55,
	retreat: [0.28, 6],
	evade: [3, 8],
	height: 'overhead'
});
const shin = opener('kick', 'reap', {
	startup: 12,
	active: 4,
	recovery: 17,
	damage: 6,
	reach: 1.56,
	advance: 0.35,
	height: 'low'
});
const scythe = opener('kick', 'reap', {
	startup: 15,
	active: 4,
	recovery: 22,
	damage: 7,
	reach: 1.46,
	advance: 0.51,
	height: 'low',
	launch: 0.067
});
const trip = opener('kick', 'reap', {
	startup: 14,
	active: 4,
	recovery: 20,
	damage: 6,
	reach: 1.45,
	advance: 0.37,
	retreat: [0.19, 4],
	evade: [2, 6],
	height: 'low'
});

// Build each attack from its own weapon so, for example, a dagger
// changes direction sooner than a mace but cannot match its reach.
function armed(motion: Motion, adjust: (weapon: (typeof weapons)[FighterId]) => Partial<Move>) {
	return opener('weapon', motion, (id) => {
		const weapon = weapons[id];
		const { startup, active, recovery, damage, reach, advance } = weapon;
		return { startup, active, recovery, damage, reach, advance, ...adjust(weapon) };
	});
}
const thrust = armed('thrust', (w) => ({
	startup: w.startup - 2,
	recovery: w.recovery - 1,
	advance: w.advance + 0.16,
	damage: w.damage - 1,
	height: 'high'
}));
const point = armed('thrust', (w) => ({
	startup: w.startup + 1,
	recovery: w.recovery + 1,
	advance: w.advance + 0.18
}));
const pullback = armed('thrust', (w) => ({
	startup: w.startup + 1,
	recovery: w.recovery + 2,
	damage: w.damage - 1,
	retreat: [0.24, 5],
	evade: [3, 7],
	advance: w.advance + 0.12,
	height: 'high'
}));
const cleave = armed('cleave', (w) => ({
	startup: w.startup + 2,
	recovery: w.recovery + 3,
	reach: w.reach - 0.09,
	height: 'overhead',
	damage: w.damage + 1
}));
const crush = armed('cleave', (w) => ({
	startup: w.startup + 4,
	recovery: w.recovery + 4,
	reach: w.reach - 0.15,
	height: 'overhead',
	armor: true
}));
const cut = armed('cut', (w) => ({
	startup: w.startup + 1,
	recovery: w.recovery + 2,
	damage: w.damage - 1,
	height: 'low'
}));
const slice = armed('cut', (w) => ({
	startup: w.startup + 2,
	recovery: w.recovery + 3,
	damage: w.damage - 2,
	height: 'low',
	retreat: [0.21, 5],
	evade: [2, 6],
	advance: w.advance + 0.14
}));
const draw = armed('draw', (w) => ({
	startup: w.startup + 1,
	recovery: w.recovery + 2,
	reach: w.reach - 0.12,
	launch: 0.072
}));
const rake = armed('draw', (w) => ({
	startup: w.startup + 3,
	recovery: w.recovery + 3,
	reach: w.reach - 0.1,
	retreat: [0.24, 5],
	advance: w.advance + 0.22,
	launch: 0.068
}));

const schools: Record<FighterId, School> = {
	// Rostam breaks a high guard with weight, then closes for a short hook.
	rostam: {
		in: [cross('مشتِ سیستان', P, W), wheel('سمِ رخش', P, S), crush('گرزِ گران', K, P)],
		out: [
			body('دستِ دستان', K, P),
			feint('گامِ زابل', P, W),
			rake('بازگشتِ گرز', P, K),
			hammer('پنجهٔ ببر', W, S)
		],
		low: [upper('خیزِ تهمتن', P, K), reap('خاکِ هامون', W, P), cut('داسِ یل', K, W)],
		inLow: [
			shoulder('شانهٔ سپر', K, S),
			scythe('پیچِ کمند', P, W),
			draw('شاخِ گاوسر', K, P),
			scoop('خیزِ رخش', P, S)
		],
		outLow: [
			snare('دامِ پهلوان', P, W),
			trip('زیرپای شیر', P, K),
			cleave('فرودِ البرز', W, S),
			stamp('گامِ پولادین', W, P)
		]
	},
	// Zahak coils out of reach, then strikes from either side of a crouch.
	zahak: {
		in: [hook('گازِ افعی', W, K), wheel('چرخِ ماردوش', P, W), thrust('زبانِ مار', K, S)],
		out: [
			slip('پوست‌انداز', P, W),
			feint('ردِ مار', W, P),
			pullback('زهرِ پنهان', K, W),
			snare('کمینِ کبرا', P, S)
		],
		low: [upper('سرِ مار', P, W), reap('پیچِ ضحاک', P, S), cut('هلالِ خون', K, P)],
		inLow: [
			rush('نیشِ دوم', W, P),
			shin('خزشِ افعی', P, W),
			draw('دندانِ اژدها', P, K),
			body('فشارِ حلقه', K, S)
		],
		outLow: [
			backhand('سیلیِ زهر', K, P),
			trip('کمندِ مار', W, S),
			slice('دمِ افعی', P, K),
			chop('فرمانِ ماردوش', W, K)
		]
	},
	// Gordafarid controls distance with the tip, then changes sides under a kick.
	gordafarid: {
		in: [cross('مشتِ دژبان', K, W), wheel('پروازِ شاهین', K, S), point('پیکانِ سپید', W, K)],
		out: [
			backhand('لبهٔ سپر', W, K),
			recoil('بازِ شکاری', P, W),
			pullback('پاسِ بارو', K, S),
			check('گامِ پیشاهنگ', W, P)
		],
		low: [upper('اوجِ شاهین', P, W), reap('خندق', W, K), cut('تیغِ دروازه', K, P)],
		inLow: [
			scoop('خیزِ سوار', K, P),
			scythe('رکابِ گرد', W, S),
			thrust('نیزهٔ پیشرو', K, W),
			arc('چرخِ گردآفرید', P, S)
		],
		outLow: [
			slip('سایهٔ نیزه', K, S),
			trip('بندِ رکاب', P, W),
			rake('نوکِ برگشته', K, P),
			rush('فتحِ بارو', W, K)
		]
	},
	// Ibn Sina prefers short open-hand checks and uses his staff for distance.
	'ibn-sina': {
		in: [press('نبضِ دست', P, S), wheel('مدارِ زهره', W, P), thrust('خطِ مستقیم', P, K)],
		out: [
			backhand('رگِ خواب', P, W),
			check('ترازوی حکیم', W, S),
			pullback('پاسخِ طبیب', P, S),
			feint('دم و بازدم', W, P)
		],
		low: [upper('نبضِ جهنده', W, S), reap('گردشِ خون', P, K), cut('خطِ افق', P, W)],
		inLow: [
			body('زیرِ دنده', P, K),
			shin('رگِ ساق', W, P),
			draw('کمانِ زحل', K, S),
			rush('کفِ شفابخش', P, W)
		],
		outLow: [
			snare('خوابِ سنگین', K, P),
			trip('لغزشِ میزان', P, S),
			slice('هلالِ عطارد', K, P),
			slip('تپشِ پنهان', W, K)
		]
	},
	// Kaveh braces through a hit and drives a short, heavy hammer down.
	kaveh: {
		in: [cross('مشتِ آهنگر', W, S), wheel('چرخِ سنگ', P, W), crush('پتکِ داد', W, P)],
		out: [
			body('مشتِ داغ', P, W),
			stamp('پایِ سندان', W, K),
			cleave('کوبشِ آهن', P, S),
			shoulder('پیش‌بندِ چرمین', K, W)
		],
		low: [upper('جرقهٔ کوره', P, S), reap('خاکسترِ سرخ', W, P), cut('زنجیرگسل', K, W)],
		inLow: [
			hammer('چکشِ خشم', W, K),
			scythe('دروِ زنجیر', P, W),
			draw('پتکِ خیزان', P, S),
			scoop('دمِ آهنگر', W, P)
		],
		outLow: [
			chop('لبهٔ فولاد', K, P),
			feint('خاکسترِ سرد', P, S),
			rake('سندانِ واژگون', K, P),
			arc('قوسِ اخگر', W, S)
		]
	},
	// Anahita carries the previous motion through the next change of direction.
	anahita: {
		in: [press('موجِ نخست', K, S), wheel('هلالِ آب', P, W), thrust('نوکِ باران', K, P)],
		out: [
			slip('کشند', W, P),
			recoil('موجِ برگشتی', K, W),
			slice('آبِ پنهان', P, S),
			rush('جریانِ تند', K, W)
		],
		low: [upper('جوششِ آب', W, P), reap('پایِ رود', P, W), cut('کفِ دریا', K, S)],
		inLow: [
			scoop('فواره', W, K),
			shin('رودِ لغزان', W, S),
			draw('تیغِ آبشار', K, W),
			arc('چرخِ باران', P, K)
		],
		outLow: [
			backhand('نمِ بامداد', W, S),
			trip('بسترِ رود', P, K),
			rake('چشمهٔ نهان', P, S),
			feint('پس‌رویِ آب', W, P)
		]
	},
	// The White Div punishes a low guard with enormous overheads.
	'div-e-sepid': {
		in: [hook('پنجهٔ یخ', P, W), wheel('گردشِ کولاک', P, S), cleave('ستونِ یخ', K, P)],
		out: [
			hammer('سقفِ غار', W, S),
			stamp('لرزشِ قله', W, P),
			rake('یخِ شکسته', P, K),
			chop('لبهٔ صخره', P, W)
		],
		low: [upper('خیزِ غول', W, P), reap('دامنهٔ برفی', W, S), cut('داسِ زمستان', K, W)],
		inLow: [
			shoulder('هجومِ برف', P, S),
			scythe('ریزشِ کوه', W, K),
			crush('چماقِ غار', P, K),
			body('فشارِ سنگ', W, P)
		],
		outLow: [
			snare('پناهِ غار', W, P),
			shin('ترکِ یخ', P, W),
			draw('قندیلِ وارونه', K, S),
			arc('لبِ پرتگاه', K, W)
		]
	},
	// Sudabeh trades raw damage for a retreating, evasive dagger game.
	sudabeh: {
		in: [press('لمسِ مخمل', W, K), wheel('رقصِ حریر', W, S), thrust('خارِ سرخ', P, W)],
		out: [
			slip('پشتِ نقاب', W, S),
			feint('وعدهٔ دروغ', W, P),
			pullback('خنجرِ نهان', P, K),
			backhand('سیلیِ ملکه', K, W)
		],
		low: [upper('خیزِ شعله', P, S), reap('بندِ دامن', W, P), cut('لبِ خنجر', P, K)],
		inLow: [
			rush('وسوسه', K, P),
			scythe('پیچِ دامن', P, S),
			draw('تیغِ آینه', K, W),
			chop('خشمِ ملکه', W, P)
		],
		outLow: [
			snare('فریبِ آخر', W, K),
			trip('لغزشِ حریر', P, W),
			slice('زخمِ ابریشم', K, S),
			recoil('رقصِ آتش', P, K)
		]
	},
	// Jamshid keeps his cup level, leading with the free hand or scepter.
	jamshid: {
		in: [press('فرمانِ جم', W, S), wheel('چرخِ زرین', W, P), point('پرتوی سحر', K, W)],
		out: [
			backhand('اشارهٔ شاه', P, W),
			check('مرزِ تخت', P, S),
			pullback('عصای نگهبان', K, P),
			chop('تاجِ خورشید', W, K)
		],
		low: [upper('سپیده‌دم', W, P), reap('گردشِ سال', P, K), cut('خطِ اعتدال', K, S)],
		inLow: [
			rush('فروغِ تاج', K, W),
			stamp('گامِ تخت', W, S),
			draw('طلوعِ زر', P, W),
			hammer('حکمِ خورشید', P, K)
		],
		outLow: [
			snare('اخترِ نهان', K, W),
			feint('سایهٔ تخت', W, P),
			cleave('افولِ آفتاب', K, P),
			arc('مدارِ جام', P, S)
		]
	},
	// Akvan reverses the expected line, retreating into an overhead or a lift.
	akvan: {
		in: [hook('مشتِ وارونه', K, S), wheel('چرخِ دیو', P, W), draw('گرزِ سرکش', K, P)],
		out: [
			snare('خیزِ واژگون', P, W),
			recoil('پاشنهٔ فریب', K, P),
			rake('دامِ استخوان', K, S),
			shoulder('بادِ مخالف', P, K)
		],
		low: [upper('چرخشِ زمین', P, S), reap('خاکِ معلق', W, K), cut('داسِ اکوان', P, W)],
		inLow: [
			slip('مشتِ گمراه', W, K),
			arc('ماهِ وارونه', W, S),
			crush('سنگِ آسمان', P, K),
			trip('پایِ گریز', W, P)
		],
		outLow: [
			hammer('سقوطِ دیو', P, S),
			feint('گامِ سایه', P, W),
			slice('پشتِ تیغ', K, P),
			scoop('زمین بر آسمان', W, S)
		]
	},
	// Barbad has quick, syncopated changes of tempo between foot, palm and lute.
	barbad: {
		in: [hook('ضربِ نخست', K, W), wheel('رقصِ خسروانی', W, S), thrust('زخمهٔ تیز', P, K)],
		out: [
			backhand('ریزِ چپ', K, S),
			feint('سکوتِ کوتاه', P, W),
			pullback('پاسخِ بربط', K, P),
			check('ضربِ پا', W, K)
		],
		low: [upper('درآمد', W, S), reap('فرودِ نرم', P, W), cut('سیمِ بم', K, P)],
		inLow: [
			rush('پیش‌درآمد', W, K),
			shin('ضربِ لنگ', P, S),
			draw('سیمِ زیر', K, W),
			chop('مضرابِ راست', P, K)
		],
		outLow: [
			slip('سازِ مخالف', W, P),
			recoil('چرخِ نغمه', P, K),
			slice('پردهٔ نهان', P, S),
			arc('نوروزِ خارا', W, S)
		]
	},
	// Fatemeh's quick slap and deceptive fan set up a heavy planted heel.
	'fatemeh-khanum': {
		in: [press('سیلیِ شاهانه', P, K), wheel('چرخِ شلیته', W, P), thrust('نوکِ بادبزن', K, S)],
		out: [
			backhand('گوش‌مالی', K, W),
			check('پاشنهٔ قجری', P, S),
			pullback('تعارفِ قاجاری', P, K),
			stamp('پاشنهٔ سنگین', W, P)
		],
		low: [upper('جوشِ سماور', W, K), reap('بندِ چارقد', P, S), cut('چینِ دامن', K, W)],
		inLow: [
			body('مشتِ ملوکانه', W, S),
			shin('لگدِ زیرمیزی', K, P),
			draw('بادِ اندرونی', P, W),
			hammer('غضبِ خانم', P, K)
		],
		outLow: [
			slip('قهرِ سلطنتی', W, P),
			trip('فرشِ لغزان', K, S),
			slice('چشم‌غره', P, K),
			feint('یک حبه قند', W, S)
		]
	},
	// Ezhdeha drives through the guard and finishes in wide, descending arcs.
	ezhdeha: {
		in: [cross('مشتِ گدازان', W, K), wheel('چرخِ آتش', K, S), point('زبانِ شعله', K, W)],
		out: [
			chop('چنگِ سرخ', K, P),
			recoil('آتشِ برگشتی', P, W),
			cleave('تیغِ دوزخ', W, S),
			hammer('پنجهٔ گدازه', P, K)
		],
		low: [upper('شرارهٔ سرکش', W, S), reap('خاکِ سوخته', P, K), cut('خطِ آتش', K, W)],
		inLow: [
			shoulder('هجومِ گدازه', W, P),
			stamp('گامِ اژدها', K, W),
			crush('شکافِ سنگ', P, S),
			scythe('حلقهٔ شعله', W, K)
		],
		outLow: [
			body('دمِ سوزان', P, W),
			shin('اخگرِ پنهان', W, P),
			rake('فورانِ سرخ', K, S),
			scoop('خیزِ آتش', K, P)
		]
	},
	// Rudabeh's long reach invites a step back before the coils return.
	rudabeh: {
		in: [hook('پیچِ گیسو', W, S), wheel('چرخِ کابل', W, K), point('تابِ کمند', K, W)],
		out: [
			slip('نازِ رودابه', K, P),
			feint('گامِ ایوان', W, S),
			rake('بازگشتِ کمند', K, W),
			backhand('سیلیِ گل', W, P)
		],
		low: [upper('خیزِ پیچک', P, K), reap('بندِ پا', W, P), cut('خارِ بوته', K, S)],
		inLow: [
			rush('نسیمِ کابل', K, S),
			scythe('گرهِ کور', P, W),
			draw('کمندِ بلند', K, P),
			arc('هلالِ زلف', W, K)
		],
		outLow: [
			snare('دامِ شب', P, S),
			trip('پیچکِ پنهان', P, K),
			slice('تارِ گسسته', K, W),
			recoil('تابِ گیسوان', W, P)
		]
	},
	// Simurgh's rising lines and long kicks keep a wounded target aloft.
	simurgh: {
		in: [press('نسیمِ قاف', K, W), wheel('گردشِ بال', P, S), thrust('نوکِ شاه‌پر', K, P)],
		out: [
			backhand('تکانِ بال', W, K),
			recoil('بادِ شمال', P, W),
			pullback('پناهِ پر', K, S),
			snare('خیزِ آشیان', W, P)
		],
		low: [upper('بالِ گشوده', P, S), reap('سایهٔ پرواز', W, K), cut('پرِ برنده', P, W)],
		inLow: [
			scoop('صعودِ البرز', W, P),
			arc('چنگالِ هلالی', K, W),
			draw('پروازِ زرین', P, S),
			rush('تندباد', K, P)
		],
		outLow: [
			slip('پَرکِ رها', P, K),
			feint('بالِ برگشته', W, S),
			slice('بادِ دره', K, P),
			check('چنگالِ بلند', P, W)
		]
	},
	// Manticore closes quickly from a low stalking stance and attacks the legs.
	manticore: {
		in: [cross('پنجهٔ شکار', K, S), wheel('چرخِ کژدم', W, P), thrust('خارِ زهر', P, W)],
		out: [
			slip('کمینِ شیر', W, S),
			check('دفعِ شکار', P, K),
			pullback('نیشِ برگشته', K, W),
			body('چنگِ درنده', P, S)
		],
		low: [upper('چنگالِ شیر', W, K), reap('دامِ بوته', P, W), cut('خارِ ساق', K, S)],
		inLow: [
			rush('جهشِ شکارچی', W, P),
			scythe('دروِ پنجه', K, W),
			point('نیشِ بلند', P, K),
			shin('ردِ خون', W, S)
		],
		outLow: [
			snare('دامِ درنده', K, P),
			trip('چنگِ پنهان', W, K),
			slice('کمانِ کژدم', P, S),
			feint('گامِ خاموش', P, W)
		]
	}
};

// Resolve the weapon measurements once. All readers (combat, preview
// and move list) see the same stable Move throughout the match.
const styles = new Map<FighterId, Record<Bearing, Technique[]>>();
for (const id of ids) {
	const school = schools[id];
	styles.set(id, {
		in: school.in.map((build) => build(id)),
		out: school.out.map((build) => build(id)),
		low: school.low.map((build) => build(id)),
		inLow: school.inLow.map((build) => build(id)),
		outLow: school.outLow.map((build) => build(id))
	});
}

export function technique(id: FighterId, bearing: Bearing, button: Button): Technique | undefined {
	return styles.get(id)?.[bearing][column[button]];
}
