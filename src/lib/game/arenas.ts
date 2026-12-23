export const arenas = [
	{
		id: 'damavand',
		verse: 'آنجا که ضحّاک در بند است',
		name: 'دامنهٔ دماوند',
		art: 'ember-pass',
		sun: 0xffdaab,
		rim: 0xffa658,
		sky: 0xfff1e1,
		ground: 0x807992,
		tile: 0xc6c9d2
	},
	{
		id: 'persepolis',
		verse: 'در سایهٔ ستون‌های شاهان',
		name: 'تخت جمشید',
		art: 'persepolis',
		sun: 0xffedc6,
		rim: 0xffcf84,
		sky: 0xfff6ed,
		ground: 0xb39279,
		tile: 0xffe0b0
	},
	{
		id: 'isfahan',
		verse: 'میانِ سرو و صدای آب',
		name: 'باغِ اصفهان',
		art: 'isfahan',
		sun: 0xffe3cc,
		rim: 0x8ce3ff,
		sky: 0xdce1ff,
		ground: 0x566692,
		tile: 0x9abadb
	},
	{
		id: 'forge',
		verse: 'زیرِ درفشِ آهنگر',
		name: 'کورهٔ کاوه',
		art: 'forge',
		sun: 0xffba82,
		rim: 0xff672b,
		sky: 0xdac1bb,
		ground: 0xff714e,
		tile: 0x948384
	}
] as const;
export type Arena = (typeof arenas)[number];
