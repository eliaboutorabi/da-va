import { MathUtils, Vector3, type Group } from 'three';
import type { FighterId, GameEvent, Match, Side } from '../game/types';
import { roster } from '../game/roster';
import { contactX } from './crossing';
import { ease, unit } from './direction';
import { haze, light, rand, type Trails } from './trails';
import { strikingPoint } from './weapon-wake';

type Actors = { model: { root: Group } }[];
const grip = new Vector3(),
	edge = new Vector3(),
	elbow = new Vector3();
const { clamp } = MathUtils;

// Follow-through in the striking fighter's plane. The hammer drives
// fragments down, while a thrust sends them past the guard.
type Blow = 'crush' | 'pierce' | 'slice' | 'fan';
const strokes: Record<FighterId, readonly [Blow, number]> = {
	rostam: ['crush', -1.13],
	zahak: ['slice', -0.81],
	gordafarid: ['pierce', 0.03],
	'ibn-sina': ['pierce', 0.19],
	kaveh: ['crush', -1.38],
	anahita: ['slice', 0.68],
	'div-e-sepid': ['crush', -1.26],
	sudabeh: ['pierce', 0.36],
	jamshid: ['pierce', -0.18],
	akvan: ['crush', -0.96],
	barbad: ['fan', -0.32],
	'fatemeh-khanum': ['fan', 0.62],
	ezhdeha: ['slice', -0.49],
	rudabeh: ['slice', -0.93],
	simurgh: ['fan', 0.34],
	manticore: ['slice', 0.48]
};

export function contact(e: GameEvent, m: Match) {
	const blocked = e.type === 'block' || e.type === 'parry';
	const dust =
		e.type === 'jump' ||
		e.type === 'forward' ||
		(e.type === 'parry' && (e.action === 'dash' || e.action === 'jump'));
	const perfect = e.type === 'perfect';
	// The KO cue belongs to the winner. It isn't another blow.
	if (!dust && !blocked && !perfect && e.type !== 'heavy' && e.type !== 'hit') return;
	const side: Side = blocked ? (e.side === 1 ? 0 : 1) : e.side;
	const f = m.fighters[side];
	const weapon = e.strike === 'weapon';
	const [blow, direction] = strokes[f.id];
	const charged = weapon && !!f.weaponPerfect;
	const finisher = !blocked && !!e.strike && (charged || f.chainStep === 3);
	const heavy = e.type === 'heavy' || e.type === 'parry' || !!e.punish;
	return {
		side,
		blow,
		direction,
		strike: e.strike,
		start: m.frame,
		point: new Vector3(e.x, dust ? 0 : e.y, 0.25),
		dir: f.facing as number,
		latched: false,
		blocked,
		dust,
		perfect,
		heavy,
		weapon,
		charged,
		parry: e.type === 'parry',
		finisher: finisher ? f.id : undefined,
		tint: blocked ? '#96dbff' : e.punish ? '#ffb657' : roster[f.id].color,
		size: charged ? 1.38 : weapon ? 1.12 : heavy ? 1 : blocked ? 0.7 : 0.78,
		duration: finisher ? 24 : dust ? 15 : perfect ? 12 : weapon ? 16 : heavy ? 13 : 10,
		seed: (m.frame * 37 + side * 7) % 127
	};
}
export type Contact = NonNullable<ReturnType<typeof contact>>;

// Latch after both meshes have been posed. The combat event supplies
// the target envelope. A wall bounce, trade or lingering trap may
// outlive the attacker's pose, in which case use that envelope directly.
export function placeContact(b: Contact, m: Match, actors: Actors) {
	if (b.latched) return;
	b.latched = true;
	const p = b.point;
	if (b.dust || b.perfect) return;
	const from = actors[b.side].model.root;
	const to = actors[1 - b.side].model.root;
	p.z += to.position.z;
	const f = m.fighters[b.side];
	p.x = contactX(p.x, m, actors);
	b.dir = Math.sign(to.position.x - from.position.x) || b.dir;
	const direct =
		b.weapon ||
		b.strike === 'punch' ||
		b.strike === 'cross' ||
		b.strike === 'uppercut' ||
		b.strike === 'kick' ||
		b.strike === 'roundhouse';
	if (!direct || b.strike !== f.action || !strikingPoint(f, from, edge)) return;
	if (b.weapon) {
		// Inside the tip's reach, find where the cutting edge crosses the target.
		const haft = from.getObjectByName('weapon')!;
		haft.getWorldPosition(grip);
		const span = edge.x - grip.x;
		if (Math.abs(span) > 0.05) edge.lerp(grip, clamp((edge.x - p.x) / span, 0, 0.4));
	}
	if (b.blocked) {
		const fist = to.getObjectByName('lead fist');
		const arm = to.getObjectByName('lead forearm');
		if (fist && arm) {
			fist.getWorldPosition(grip);
			arm.getWorldPosition(elbow);
			const span = elbow.y - grip.y;
			if (Math.abs(span) > 0.02) grip.lerp(elbow, unit((edge.y - grip.y) / span));
			edge.lerp(grip, 0.72);
		}
	}
	p.x += clamp(edge.x - p.x, -0.22, 0.22);
	p.y += clamp(edge.y - p.y, -0.44, 0.44);
	p.z = clamp(edge.z + 0.1, to.position.z + 0.23, to.position.z + 0.48);
}

export function contactLight(b: Contact, ticks: number) {
	if (b.dust || b.perfect) return 0;
	const decay = 1 - ease((ticks - 0.6) / (b.charged ? 8 : b.heavy ? 6 : 4.5));
	return decay * decay * b.size * (b.parry ? 1.1 : b.blocked ? 0.45 : b.weapon ? 1 : 0.62);
}

export function scatter(fx: Trails, b: Contact, ticks: number, compact: boolean) {
	const { size, tint, heavy, weapon, blocked, charged, seed } = b;
	const { y, z } = b.point;
	const age = ticks / b.duration;
	const pulse = contactLight(b, ticks);
	const hot = blocked ? '#edfbff' : '#ffefce';
	const hue = weapon || blocked || b.finisher ? tint : '#ffbd78';
	const fade = 1 - ease(age * 1.3);
	// A tight incandescent core dies before the end of hitstop.
	// All three volumes share the existing trail batch.
	if (pulse > 0) {
		const r = size * (0.2 + 0.045 * pulse);
		fx.glow(hue, 1.14 * pulse, 0, y, z, r, r * 0.84);
		fx.glow(hot, 2.65 * Math.sqrt(pulse), 0, y, z + 0.027, 0.086 * size, 0.077 * size);
		fx.glow(hot, 1.7 * pulse, 0, y, z + 0.046, 0.038 * size, 0.041 * size);
	}
	if (fx.reducedMotion || !fade) return;
	if (weapon && !blocked) weaponContact(fx, b, ticks);
	const spread =
		weapon && !blocked ? (b.blow === 'pierce' ? 1.2 : b.blow === 'slice' ? 1.6 : 2.34) : 2.64;
	const count = charged ? 19 : weapon ? 12 : b.parry ? 10 : heavy ? 7 : blocked ? 5 : 4;
	const angle =
		b.strike === 'uppercut'
			? 1.12
			: b.strike === 'roundhouse'
				? 0.31
				: blocked
					? 1.44
					: weapon
						? b.direction
						: 0.02;
	// Hot flecks separate on short ballistic paths. Vary the launch
	// angles between hits while keeping the same pose on a paused draw.
	for (let i = 0; i < Math.ceil(count * (compact ? 0.68 : 1)); i++) {
		const j = seed + 17 * i;
		const life = age * (1.23 + rand(j) * 0.63);
		if (life >= 1) continue;
		const a = angle + (rand(j + 4) - 0.5) * spread + (i % 3 === 0 ? Math.PI : 0);
		const speed = (0.32 + 0.42 * rand(j + 1)) * size;
		const x = Math.cos(a) * speed,
			up = Math.sin(a) * speed + 0.063;
		const depth = (rand(j + 2) - 0.4) * 0.53;
		const t = (life + 0.115) * (1.35 - 0.4 * life);
		const prev = Math.max(0, t - (0.078 + 0.136 * rand(j + 3)) * (1 - life));
		const weight = weapon ? 0.27 : 0.16;
		fx.arc(
			i % 3 ? hue : hot,
			fade * (1 - life) * 1.09,
			(0.006 + 0.007 * rand(j + 5)) * size,
			x * prev,
			y + prev * (up - weight * prev),
			z + depth * prev,
			x * t,
			y + t * (up - weight * t),
			z + depth * t
		);
	}
}

// A quick edge reflection, a compressed burst beneath the hammer face,
// or a wake carrying on along the spear. Use the depth-tested batch
// so an intervening shoulder occludes the far side.
function weaponContact(fx: Trails, b: Contact, ticks: number) {
	const { direction, blow, tint, size, charged } = b;
	const { y, z } = b.point;
	const age = unit(ticks / (charged ? 12 : 8));
	const alpha = (1 - age) ** 2;
	if (!alpha) return;
	const dx = Math.cos(direction),
		dy = Math.sin(direction);
	const t = ease(age * 0.85 + 0.14);
	if (blow === 'crush') {
		for (const sign of [-1, 1]) {
			const radius = size * (0.08 + t * 0.33);
			fx.curve(tint, 0.46 * alpha, haze, 16, (u, p) => {
				const a = (u - 0.5) * 2.5;
				const x = sign * (radius + 0.08) * Math.cos(a);
				p.set(x, y + radius * Math.sin(a) - t * 0.45, z - 0.17 * Math.abs(x) - t * 0.15);
				return 0.084 * Math.sin(u * Math.PI);
			});
		}
		return;
	}
	const n = blow === 'fan' ? 4 : 1;
	for (let i = 0; i < n; i++) {
		const fan = (i - (n - 1) / 2) * 0.29;
		const start = blow === 'slice' ? -0.3 : blow === 'pierce' ? -0.17 : -0.08;
		const end = blow === 'pierce' ? 0.34 + 0.68 * t : 0.29 + 0.44 * t;
		for (const rim of [true, false]) {
			fx.curve(
				rim ? '#ffefce' : tint,
				(alpha * (rim ? 0.84 : 0.68)) / Math.sqrt(n),
				rim ? light : haze,
				13,
				(u, p) => {
					const len = (start + (end - start) * u + 0.14 * t) * size;
					const shift = len * fan + (blow === 'slice' ? len * len * 0.51 : 0);
					p.set(dx * len - dy * shift, y + dy * len + dx * shift, z + 0.035 - 0.16 * len * len);
					return (rim ? 0.014 : 0.063) * Math.sin(u * Math.PI);
				}
			);
		}
	}
}
