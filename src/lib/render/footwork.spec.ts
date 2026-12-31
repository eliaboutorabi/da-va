import { expect, test } from 'vitest';
import { createMatch, FPS, step } from '../game/combat';
import { ids, neutral } from '../game/types';
import { createFighter } from './fighter';
import { speeds } from '../game/moves';

test.each(ids)('%s walks at actual ground speed and comes to rest against the wall', (id) => {
	const actor = createFighter(id, () => ({ sync() {}, dispose() {} }));
	const [f, rival] = createMatch(id, 'zahak').fighters;
	const boots = ['rear', 'lead'].map((side) => {
		const foot = actor.root.getObjectByName(side + ' boot')!;
		return { foot, prev: foot.position.clone() };
	});
	f.x = -3.3;
	rival.x = 2;
	let residual = 0,
		rest = 0,
		plants = 0;
	try {
		for (let i = -9; i < 115; i++) {
			const displacement = i < 0 || i >= 72 ? 0 : speeds[id] * 0.52;
			f.x += displacement;
			f.time += 1 / FPS;
			f.action = i < 0 ? 'idle' : 'walk';
			f.moving = i < 0 ? 0 : 1;
			actor.pose(f, 1, rival);
			for (const { foot, prev } of boots) {
				if (i >= 12 && i < 72 && foot.position.y <= 9.900001 && prev.y <= 9.900001) {
					residual = Math.max(
						residual,
						Math.abs((foot.position.x - prev.x) * actor.root.scale.x + displacement)
					);
					plants++;
				}
				if (i >= 94) rest = Math.max(rest, prev.distanceTo(foot.position));
				prev.copy(foot.position);
			}
		}
		expect(plants).toBeGreaterThan(48);
		expect(residual).toBeLessThan(0.001);
		expect(rest).toBeLessThan(0.001);
	} finally {
		actor.dispose();
	}
});
test.each(ids)(
	'%s springs off the rear foot, settles on the lead foot and mirrors a retreat',
	(id) => {
		const actor = createFighter(id, () => ({ sync() {}, dispose() {} }));
		try {
			for (const side of [0, 1] as const) {
				for (const backward of [false, true]) {
					const m = createMatch(id, id);
					m.phase = 'fight';
					const f = m.fighters[side],
						other = m.fighters[1 - side];
					f.x = side ? 1.28 : -1.28;
					const first = actor.root.getObjectByName((backward ? 'rear' : 'lead') + ' boot')!;
					const second = actor.root.getObjectByName((backward ? 'lead' : 'rear') + ' boot')!;
					const head = actor.root.getObjectByName('head')!.position;
					const previous = head.clone();
					let speed = 0;
					const direction = +backward === side ? 'right' : 'left';
					let apex = 0,
						landing = 0,
						slip = 0,
						count = 0;
					for (let i = -7; i < 13; i++) {
						const c = neutral();
						c[direction] = i === -2 || i >= 0;
						step(m, side ? [neutral(), c] : [c, neutral()]);
						actor.pose(f, 1, other);
						if (i >= 0) speed = Math.max(speed, head.distanceTo(previous));
						previous.copy(head);
						if (i < 0) continue;
						expect(f.action).toBe('dash');
						expect(f.running).toBe(false);
						apex = Math.max(apex, Math.min(first.position.y, second.position.y));
						const x = first.position.x * actor.root.scale.x + f.x;
						if (i === 10) landing = x;
						if (i > 10) {
							slip = Math.max(slip, Math.abs(landing - x));
							count++;
						}
					}
					expect(speed).toBeLessThan(16);
					expect(apex).toBeGreaterThan(16);
					expect(count).toBe(2);
					expect(slip).toBeLessThan(0.013);
				}
			}
		} finally {
			actor.dispose();
		}
	}
);

test.each(ids)('%s holds the airborne guard through landing before relaxing the wrists', (id) => {
	const actor = createFighter(id, () => ({ sync() {}, dispose() {} }));
	const match = createMatch(id, 'zahak');
	match.phase = 'fight';
	const [f, rival] = match.fighters;
	const head = actor.root.getObjectByName('head')!;
	const hands = ['rear fist', 'lead fist'].map((name) => {
		const hand = actor.root.getObjectByName(name)!;
		return { hand, previous: hand.position.clone() };
	});
	// At this distance the resting hands may be down near the waist.
	f.x = -2.4;
	rival.x = 2.4;
	let airborne = false,
		landing = 0,
		travel = 0,
		clearance = Infinity;
	try {
		for (let tick = -8; tick < 45; tick++) {
			const c = neutral();
			c.up = tick === 0;
			step(match, [c, neutral()]);
			actor.pose(f, 1, rival);
			airborne ||= f.airborne;
			if (airborne && !f.airborne) landing++;
			for (const { hand, previous } of hands) {
				if (landing > 0) travel = Math.max(travel, hand.position.distanceTo(previous));
				if (f.airborne) clearance = Math.min(clearance, hand.position.distanceTo(head.position));
				previous.copy(hand.position);
			}
		}
		expect(landing).toBeGreaterThan(5);
		expect(travel).toBeLessThan(15);
		expect(clearance).toBeGreaterThan(32);
	} finally {
		actor.dispose();
	}
});

test.each(ids)('%s transfers weight one support at a time when stopping', (id) => {
	const actor = createFighter(id, () => ({ sync() {}, dispose() {} }));
	const feet = ['rear boot', 'lead boot'].map((name) => {
		const part = actor.root.getObjectByName(name)!;
		return { part, previous: part.position.clone() };
	});
	const head = actor.root.getObjectByName('head')!.position;
	const prev = head.clone();
	let drift = 0,
		bob = 0;
	try {
		for (const back of [false, true]) {
			const [f, rival] = createMatch(id, id).fighters;
			f.x = back ? 1.7 : -2.5;
			rival.x = 4.2;
			for (let t = -24; t < 96; t++) {
				const moving = t >= 0 && t < 70;
				f.action = moving ? 'walk' : 'idle';
				f.moving = moving ? (back ? -1 : 1) : 0;
				f.time += 1 / FPS;
				if (moving) f.x += speeds[id] * (back ? -0.78 : 1);
				actor.pose(f, 1, rival);
				if (t >= 14 && moving) bob = Math.max(bob, head.distanceTo(prev));
				if (t >= 70) {
					let support = Infinity;
					for (const { part, previous } of feet) {
						if (part.position.y < 9.901)
							support = Math.min(support, part.position.distanceTo(previous));
					}
					drift = Math.max(drift, support);
				}
				prev.copy(head);
				for (const { part, previous } of feet) previous.copy(part.position);
			}
		}
		// Local centimetres. A single planted boot steadies each half of
		// the stop, even if the other foot still has a full step to take.
		expect(drift).toBeLessThan(0.001);
		expect(bob).toBeLessThan(2.5);
	} finally {
		actor.dispose();
	}
});

test.each(ids)('%s alternates planted feet at sprint speed without sliding', (id) => {
	const actor = createFighter(id, () => ({ sync() {}, dispose() {} }));
	const m = createMatch(id, 'zahak');
	m.phase = 'fight';
	const [runner, defender] = m.fighters;
	runner.x = -3.55;
	defender.x = 3.55;
	const feet = ['rear', 'lead'].map((side) => ({
		boot: actor.root.getObjectByName(side + ' boot')!,
		last: NaN,
		planted: 0
	}));
	try {
		for (let i = -6; i < 39; i++) {
			const c = neutral();
			c.right = i === 0 || i === 3;
			step(m, [c, neutral()]);
			actor.pose(runner, 1, defender);
			if (i < 11) continue;
			expect(runner.running).toBe(true);
			for (const foot of feet) {
				const p = foot.boot.position;
				const x = p.y <= 9.90001 ? runner.x + p.x * actor.root.scale.x : NaN;
				if (Number.isFinite(x + foot.last)) {
					expect(Math.abs(x - foot.last)).toBeLessThan(0.004);
					foot.planted++;
				}
				foot.last = x;
			}
		}
		for (const foot of feet) expect(foot.planted).toBeGreaterThan(3);
	} finally {
		actor.dispose();
	}
});
