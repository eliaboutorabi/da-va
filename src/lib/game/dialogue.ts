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
	'ibn-sina': 'anahita'
} as const satisfies Record<FighterId, FighterId>;
export function openingLine(id: FighterId, other: FighterId) {
	return rivals[id] === other ? 'rival' : 'intro';
}
