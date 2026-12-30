import type { FighterId } from './game/types';
import type { dialogue } from './game/dialogue';

// Visible sounds in the Persian performances. Keep short vowels and ezafe,
// which are often absent from the text. A = long â, u = oo, S = sh.
// These guides describe order, not timings or word boundaries. Alternate
// readings of the same line get their own timings from the decoded audio.
export const visemes = {
	rostam: {
		intro: 'be nAme irAn',
		rival: 'nowbate khAne haftom ast',
		super: 'haft khAn',
		win: 'hanuz istAde am'
	},
	zahak: {
		intro: 'tars rA mibinam',
		rival: 'Ahangar zAnu bezan',
		super: 'bedarid',
		win: 'takht az Ane man ast'
	},
	gordafarid: {
		intro: 'az in dezh nemigozari',
		rival: 'neyrangat rA miSenAsam',
		super: 'parvAz kon',
		win: 'dezh pAbarjAst'
	},
	'ibn-sina': {
		intro: 'nabzat tond mizanad',
		rival: 'har qatre jahAnist',
		super: 'nabze hayAt',
		win: 'dardat rA SenAkhtam'
	},
	kaveh: {
		intro: 'digar bas ast',
		rival: 'zahhAk pesarAnam rA pas bedeh',
		super: 'barkhiz irAn',
		win: 'in derafS nemioftad'
	},
	anahita: {
		intro: 'sedAye Ab rA beSno',
		rival: 'ey hakim Ab rA miSenAsi',
		super: 'khuruSe rud',
		win: 'rud rAhaS rA yAft'
	},
	'div-e-sepid': {
		intro: 'buye Adami miAyad',
		rival: 'rostam gurat haminjAst',
		super: 'yakh bezan',
		win: 'kuh az jA naraft'
	},
	sudabeh: {
		intro: 'be cheSmam negAh kon',
		rival: 'zereh del rA nemipuSAnad',
		super: 'dar AtaS besuz',
		win: 'faribam rA khordi'
	},
	jamshid: {
		intro: 'jAme man doruq nemiguyad',
		rival: 'akvAn sAyeat rA ham mibinam',
		super: 'nowruz farA resid',
		win: 'jahAn az now Sekoft'
	},
	akvan: {
		intro: 'zire pAyat rA negAh kon',
		rival: 'SAh kodAme mA rA mibini',
		super: 'boro tA AsemAn',
		win: 'forudat chetor bud'
	},
	barbad: {
		intro: 'guS kon in naqmeye tost',
		rival: 'khAnom be sAze man beraqs',
		super: 'haft khosravAni',
		win: 'sAze man harfe Akhar rA zad'
	},
	'fatemeh-khanum': {
		intro: 'sabr kon chAyam sard naSavad',
		rival: 'bArbad jAn yeki SAd bezan',
		super: 'vAy samAvaram',
		win: 'hAlA yek chAye digar'
	},
	ezhdeha: {
		intro: 'nafasam AtaS ast',
		rival: 'simorq parat rA misuzAnam',
		super: 'zamin Solevar So',
		win: 'khAkestar Sodi'
	},
	rudabeh: {
		intro: 'in gisu kamande man ast',
		rival: 'Sir ham be kamandam mioftad',
		super: 'be bandat mikeSam',
		win: 'gereh rA bAz konam'
	},
	simurgh: {
		intro: 'az farAze alborz Amade am',
		rival: 'AtaS be pare man nemigirad',
		super: 'tufAne qAf',
		win: 'bAd ArAm gereft'
	},
	manticore: {
		intro: 'buye khun miAyad',
		rival: 'kamandat be niSam nemiresad',
		super: 'bArAne zahr',
		win: 'SekAre badi kist'
	}
} as const satisfies Record<FighterId, Record<keyof (typeof dialogue)[FighterId], string>>;

// Jaw aperture, pursing, lateral stretch, upper teeth.
const vowels = {
	a: [0.93, 0.02, 0.22, 0.08],
	A: [1, 0.27, 0, 0],
	e: [0.57, 0, 0.59, 0.27],
	i: [0.37, 0, 0.91, 0.35],
	o: [0.54, 0.84, 0, 0],
	u: [0.31, 0.97, 0, 0]
} as const;
export function syllables(script: string) {
	return [...script.matchAll(/[aAeiou]/g)].map((m) => ({
		at: m.index,
		shape: vowels[m[0] as keyof typeof vowels]
	}));
}
