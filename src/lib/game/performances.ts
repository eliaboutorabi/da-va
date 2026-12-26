import { eleven, ballotBase, type Take, type Variant } from './voice-review';
import type { Vote } from './voice-votes';
import type { FighterId } from './types';

// The same voice can give multiple performances. Keep their file IDs stable,
// so an earlier vote is still attached to the recording that earned it.
const speakers: Record<FighterId, Partial<Record<Variant, string>>> = {
	jamshid: { 0: 'جورج' },
	akvan: { 0: 'کالوم' },
	barbad: { 0: 'کریس' },
	'fatemeh-khanum': { 0: 'ماتیلدا' },
	ezhdeha: { 0: 'آدام' },
	rudabeh: { 0: 'بلا', 5: 'آلیس', 6: 'آلیس' },
	simurgh: { 0: 'سارا' },
	manticore: { 0: 'هری' },
	rostam: { 4: 'آدام', 5: 'برایان', 6: 'بیل', 7: 'جورج', 8: 'چارلی' },
	anahita: { 4: 'سارا', 5: 'سارا', 6: 'ماتیلدا', 7: 'سارا', 8: 'بلا' },
	zahak: { 4: 'کالوم', 5: 'کالوم', 6: 'کالوم' },
	sudabeh: { 4: 'لیلی', 5: 'لیلی', 6: 'لیلی', 7: 'لیلی', 8: 'لیلی' },
	'ibn-sina': { 4: 'برایان', 5: 'جورج', 6: 'دنیل' },
	'div-e-sepid': { 4: 'هری', 5: 'چارلی', 6: 'راجر' },
	kaveh: { 0: 'آدام', 5: 'کریس', 6: 'اریک' },
	gordafarid: { 0: 'آلیس', 5: 'بلا', 6: 'لورا' }
};

export function performances(clip: Take & { takes: Variant[] }) {
	const base = ballotBase(clip);
	const takes = [base, ...clip.takes.filter((v) => v >= eleven && v !== base)];
	return takes.map((v) => {
		const vote: Vote =
			v === eleven ? 'eleven' : v === 5 || v === 6 || v === 7 || v === 8 ? v : 'game';
		const speaker =
			clip.id === 'rudabeh' && clip.line === 'rival' && v === 6 ? 'لورا' : speakers[clip.id][v];
		return { v, vote, speaker };
	});
}
