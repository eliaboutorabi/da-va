import type { Cue } from './audio';
import type { FighterId } from './game/types';

// Air and equipment move during the swing. The body and material layers
// belong to the contact tick. Pitch also colours the draw and charge cue.
export const weaponAudio = {
	rostam: { swing: 'arc', body: 'slam', material: 'smite', pitch: 0.83 },
	zahak: { swing: 'swipe', body: 'solid', material: 'steel', pitch: 0.89 },
	gordafarid: { swing: 'cross', body: 'blunt', material: 'clash', pitch: 1.09 },
	'ibn-sina': { swing: 'sleeve', body: 'blunt', material: 'shimmer', pitch: 1.02 },
	kaveh: { swing: 'chain', body: 'slam', material: 'forge', pitch: 0.72 },
	anahita: { swing: 'spray', body: 'solid', material: 'frost', pitch: 1.16 },
	'div-e-sepid': { swing: 'rush', body: 'hook', material: 'frost', pitch: 0.68 },
	sudabeh: { swing: 'swipe', body: 'impact', material: 'steel', pitch: 1.24 },
	jamshid: { swing: 'chain', body: 'heel', material: 'gong', pitch: 1.01 },
	akvan: { swing: 'arc', body: 'slam', material: 'brace', pitch: 0.74 },
	barbad: { swing: 'sleeve', body: 'heel', material: 'blunt', pitch: 1.07 },
	'fatemeh-khanum': { swing: 'sleeve', body: 'impact', material: 'whip', pitch: 1.14 },
	ezhdeha: { swing: 'ember', body: 'hook', material: 'clash', pitch: 0.76 },
	rudabeh: { swing: 'whip', body: 'solid', material: 'chain', pitch: 1.12 },
	simurgh: { swing: 'swipe', body: 'heel', material: 'gale', pitch: 0.93 },
	manticore: { swing: 'rattle', body: 'blunt', material: 'hiss', pitch: 0.87 }
} as const satisfies Record<FighterId, { swing: Cue; body: Cue; material: Cue; pitch: number }>;

// Source seconds to the attack of each material in effects.mp3. In the
// arena the full rise of a spell is heard on cast. At contact, play only
// its crest. A short fade lets us enter the wave away from a zero.
const attacks: Partial<Record<Cue, number>> = {
	heel: 0.003,
	slam: 0.002,
	guard: 0.003,
	parry: 0.038,
	clash: 0.016,
	steel: 0.018,
	forge: 0.015,
	chain: 0.077,
	hiss: 0.086,
	whip: 0.215,
	ember: 0.087,
	gale: 0.881,
	surge: 0.872,
	gong: 0.016,
	drum: 0.013
};

export type Envelope = { when: number; trim: number; decay?: number; cutoff?: number };

// The last few ticks of a swing need the air rush, not the full lead-in
// of a slow cloth sample. Place its crest just before contact even for
// short directional techniques.
const windCrest: Partial<Record<Cue, number>> = {
	swipe: 0.209,
	sleeve: 0.151,
	whip: 0.226,
	chain: 0.09,
	ember: 0.097,
	rush: 0.098
};
export function windUp(cue: Cue, when: number, lead: number, rate: number): Envelope {
	return { when, trim: Math.max(0, (windCrest[cue] ?? 0) - lead * 0.7 * rate) };
}

// Take the brittle edge off the recorded body strikes. The shorter
// material accent above this band still identifies the striking object.
const cutoffs: Partial<Record<Cue, number>> = {
	drop: 1450,
	slam: 1450,
	impact: 2300,
	blunt: 2300,
	solid: 2300,
	heel: 2300,
	hook: 2300,
	brace: 3400,
	guard: 3400
};
export function contact(cue: Cue, when: number, decay: number): Envelope {
	return { when, trim: attacks[cue] ?? 0, decay, cutoff: cutoffs[cue] };
}

// Retain the initial snap. A second bass peak late in many of the
// recordings would otherwise land on top of the next strike in a chain.
export function shapeEnvelope(gain: AudioParam, volume: number, { when, trim, decay }: Envelope) {
	if (trim) {
		gain.setValueAtTime(0, when);
		gain.linearRampToValueAtTime(volume, when + 0.0014);
	}
	if (!decay) return;
	gain.setTargetAtTime(volume * 0.33, when + 0.009, decay * 0.064);
	gain.setTargetAtTime(0, when + 0.03, decay * 0.24);
}

// Cold launch, skipped entrance or unavailable effects bank. One short
// membrane strike with a noisy edge, prepared once on first use. Loading
// the bank later never replays the hit.
const cache = new WeakMap<BaseAudioContext, AudioBuffer>();
export function fallbackContact(ctx: BaseAudioContext) {
	const ready = cache.get(ctx);
	if (ready) return ready;
	const rate = 24000;
	const sample = ctx.createBuffer(1, 4320, rate);
	const pcm = sample.getChannelData(0);
	let seed = 1729;
	for (let i = 0; i < pcm.length; i++) {
		const t = i / rate;
		seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
		const edge = (seed / 2147483648 - 1) * 0.48 * Math.exp(-175 * t);
		const body =
			Math.sin(2 * Math.PI * (92 * t + 1.3 * (1 - Math.exp(-205 * t)))) * 0.69 * Math.exp(-32 * t);
		pcm[i] = Math.min(1, i / 12, (pcm.length - i) / 256) * (edge + body);
	}
	cache.set(ctx, sample);
	return sample;
}
