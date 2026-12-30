import { Vector3 } from 'three';
import { expect, test, vi } from 'vitest';
import { createMatch, step } from '../game/combat';
import { ids, neutral } from '../game/types';
import { contact, contactLight, placeContact, scatter } from './contact';
import { createFighter } from './fighter';
import { Trails } from './trails';
import { strikingPoint } from './weapon-wake';

test.each(ids)('%s lights the posed limb or guard once, from either side', (id) => {
	const fake = () => ({ sync() {}, dispose() {} });
	const actors = [id, 'zahak' as const].map((name) => ({ model: createFighter(name, fake) }));
	const tip = new Vector3();
	try {
		for (const facing of [1, -1] as const) {
			for (const kind of ['punch', 'kick', 'weapon', 'block'] as const) {
				const m = createMatch(id, 'zahak');
				m.phase = 'fight';
				const [a, b] = m.fighters;
				a.x = -0.6 * facing;
				b.x = -a.x;
				const strike = kind === 'block' ? 'weapon' : kind;
				let seen = false;
				for (let t = -10; t < 25; t++) {
					const c = neutral(),
						d = neutral();
					c[strike] = t === 0;
					d.block = kind === 'block';
					step(m, [c, d]);
					actors.forEach(({ model }, i) => {
						const f = m.fighters[i];
						model.root.position.set(f.x, f.y, 0);
						model.pose(f, 1, m.fighters[1 - i], 1, 0, m.freeze);
					});
					const event = m.events.find((e) => ['hit', 'heavy', 'block'].includes(e.type));
					if (!event) continue;
					seen = true;
					const hit = contact(event, m)!;
					expect(hit).toMatchObject({ side: 0, strike, blocked: kind === 'block', start: m.frame });
					placeContact(hit, m, actors);
					expect(hit.dir).toBe(facing);
					expect(hit.point.toArray().every(Number.isFinite)).toBe(true);
					const root = actors[0].model.root;
					expect(strikingPoint(a, root, tip)).toBe(true);
					if (kind === 'block') {
						expect(hit.tint).toBe('#96dbff');
						expect(hit.point.y).toBeGreaterThan(0.75);
					} else if (kind !== 'weapon') {
						expect(hit.point.y).toBeCloseTo(tip.y, 2);
						expect(Math.abs(hit.point.x - tip.x)).toBeLessThan(0.23);
					}
					const position = hit.point.clone();
					root.position.x += 2;
					placeContact(hit, m, actors);
					expect(hit.point).toEqual(position);
					expect(contactLight(hit, 0)).toBeGreaterThan(contactLight(hit, 2));
					expect(contactLight(hit, 9)).toBe(0);
					break;
				}
				expect(seen, kind).toBe(true);
			}
		}
	} finally {
		for (const { model } of actors) model.dispose();
	}
});

test('a trade keeps both original weapons and a KO adds no hit on the winner', () => {
	const m = createMatch('rostam', 'rostam');
	m.phase = 'fight';
	const [a, b] = m.fighters;
	a.x = -0.6;
	b.x = 0.6;
	for (let i = 0; i < 25; i++) {
		const c = neutral();
		c.weapon = i === 0;
		step(m, [c, c]);
		if (m.freeze) break;
	}
	const bursts = m.events.map((e) => contact(e, m)).filter(Boolean);
	expect(bursts).toHaveLength(2);
	for (const side of [0, 1] as const) {
		expect(bursts[side]).toMatchObject({ side, weapon: true, heavy: true });
		expect(contact({ type: 'ko', side, x: 0, y: 1 }, m)).toBeUndefined();
	}
});

test('reduced motion preserves the contact core without flight paths or weapon trails', () => {
	const m = createMatch('gordafarid', 'akvan');
	m.fighters[1].weaponPerfect = true;
	const hit = contact({ type: 'heavy', strike: 'weapon', side: 1, x: 1, y: 1.3 }, m)!;
	expect(hit.finisher).toBe('akvan');
	const fx = new Trails();
	const glow = vi.spyOn(fx, 'glow');
	const arc = vi.spyOn(fx, 'arc');
	const curve = vi.spyOn(fx, 'curve');
	try {
		fx.begin(0, true, false);
		fx.origin(hit.point.x, hit.dir);
		scatter(fx, hit, 0, false);
		expect(glow).toHaveBeenCalledTimes(3);
		expect(arc).not.toHaveBeenCalled();
		fx.end();
		fx.begin(0, false, false);
		scatter(fx, hit, 0, false);
		expect(arc).toHaveBeenCalled();
		expect(curve).toHaveBeenCalled();
		fx.end();
	} finally {
		fx.dispose();
	}
});
