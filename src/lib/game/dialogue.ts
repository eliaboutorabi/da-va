import type { FighterId } from './types';
export const dialogue = {
	rostam: {
		rival: 'نوبتِ خوان هفتم است!',
		intro: 'به نامِ ایران!',
		super: 'هفت‌خوان!',
		win: 'هنوز ایستاده‌ام.'
	},
	zahak: {
		rival: 'آهنگر، زانو بزن!',
		intro: 'ترس را می‌بینم.',
		super: 'بِدَرید!',
		win: 'تخت از آنِ من است.'
	},
	gordafarid: {
		rival: 'نیرنگت را می‌شناسم.',
		intro: 'از این دژ نمی‌گذری.',
		super: 'پرواز کن!',
		win: 'دژ پابرجاست.'
	},
	'ibn-sina': {
		rival: 'هر قطره، جهانی‌ست.',
		intro: 'نبضت تند می‌زند.',
		super: 'نبضِ حیات!',
		win: 'دردت را شناختم.'
	},
	kaveh: {
		rival: 'ضَحّاک! پسرانم را پس بده!',
		intro: 'دیگر بس است!',
		super: 'برخیز، ایران!',
		win: 'این درفش نمی‌افتد.'
	},
	anahita: {
		rival: 'ای حکیم، آب را می‌شناسی؟',
		intro: 'صدای آب را بشنو.',
		super: 'خروشِ رود!',
		win: 'رود راهش را یافت.'
	},
	'div-e-sepid': {
		rival: 'رستم، گورت همین‌جاست!',
		intro: 'بوی آدمی می‌آید.',
		super: 'یخ بزن!',
		win: 'کوه از جا نرفت.'
	},
	sudabeh: {
		rival: 'زره، دل را نمی‌پوشاند.',
		intro: 'به چشمم نگاه کن.',
		super: 'در آتش بسوز!',
		win: 'فریبم را خوردی.'
	},
	jamshid: {
		intro: 'جامِ من دروغ نمی‌گوید.',
		rival: 'اَکوان، سایه‌ات را هم می‌بینم!',
		super: 'نوروز فرا رسید!',
		win: 'جهان از نو شکفت.'
	},
	akvan: {
		intro: 'زیرِ پایت را نگاه کن!',
		rival: 'شاه، کدامِ ما را می‌بینی؟',
		super: 'برو تا آسمان!',
		win: 'فرودت چطور بود؟'
	},
	barbad: {
		intro: 'گوش کن، این نغمهٔ توست.',
		rival: 'خانم، به سازِ من برقص!',
		super: 'هفت خسروانی!',
		win: 'سازِ من حرفِ آخر را زد.'
	},
	'fatemeh-khanum': {
		intro: 'صبر کن، چایم سرد نشود!',
		rival: 'باربَد جان، یکی شاد بزن!',
		super: 'وای، سماورم!',
		win: 'حالا یک چای دیگر!'
	},
	ezhdeha: {
		intro: 'نَفَسم آتش است.',
		rival: 'سیمرغ، پَرَت را می‌سوزانم!',
		super: 'زمین، شعله‌ور شو!',
		win: 'خاکستر شدی.'
	},
	rudabeh: {
		intro: 'این گیسو، کمندِ من است.',
		rival: 'شیر هم به کمندم می‌افتد!',
		super: 'به بندت می‌کشم!',
		win: 'گره را باز کنم؟'
	},
	simurgh: {
		intro: 'از فرازِ البرز آمده‌ام.',
		rival: 'آتش به پَرِ من نمی‌گیرد.',
		super: 'توفانِ قاف!',
		win: 'باد آرام گرفت.'
	},
	manticore: {
		intro: 'بوی خون می‌آید.',
		rival: 'کمندت به نیشم نمی‌رسد!',
		super: 'بارانِ زهر!',
		win: 'شکارِ بعدی کیست؟'
	}
} as const satisfies Record<FighterId, Record<'intro' | 'rival' | 'super' | 'win', string>>;

// These pairs have a separate exchange in either player order.
const rivals = {
	rostam: 'div-e-sepid',
	'div-e-sepid': 'rostam',
	kaveh: 'zahak',
	zahak: 'kaveh',
	gordafarid: 'sudabeh',
	sudabeh: 'gordafarid',
	anahita: 'ibn-sina',
	'ibn-sina': 'anahita',
	jamshid: 'akvan',
	akvan: 'jamshid',
	barbad: 'fatemeh-khanum',
	'fatemeh-khanum': 'barbad',
	ezhdeha: 'simurgh',
	simurgh: 'ezhdeha',
	rudabeh: 'manticore',
	manticore: 'rudabeh'
} as const satisfies Record<FighterId, FighterId>;
export function openingLine(id: FighterId, other: FighterId) {
	return rivals[id] === other ? 'rival' : 'intro';
}
