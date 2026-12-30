import { Group, PlaneGeometry, Vector3 } from 'three';
import { expect, test } from 'vitest';
import { createMatch, step, stringPrompt } from '../game/combat';
import { neutral } from '../game/types';
import { Crossing, contactX } from './crossing';
import { createFighter } from './fighter';
import { GroundShadow } from './ground-shadow';

test.each(['gordafarid', 'anahita', 'akvan'] as const)(
	'%s passes the rival on a continuous arc during a side-switch finisher',
	(id) => {
		const m = createMatch(id, id);
		m.phase = 'fight';
		const [a, b] = m.fighters;
		a.x = -0.58;
		b.x = 0.58;
		const plane = new PlaneGeometry(1, 1);
		const players = m.fighters.map(() => ({
			model: createFighter(id, () => ({ sync() {}, dispose() {} })),
			shadow: new GroundShadow(plane),
			turn: new Crossing(),
			head: new Vector3()
		}));
		let crossing = false;
		let peak = 0;
		let depth = 0;
		try {
			for (let t = -12; t < 70; t++) {
				const q = neutral();
				if (t === 0) q.right = q.punch = true;
				if (m.freeze === 1 && a.confirm) {
					const prompt = stringPrompt(m, 0);
					if (prompt) q[prompt.next] = true;
				}
				step(m, [q, neutral()]);
				crossing = a.facing === -1;
				for (const [i, { turn, model, shadow, head }] of players.entries()) {
					const f = m.fighters[i];
					const root = model.root;
					root.position.set(f.x, f.y, 0);
					model.pose(f, 1, m.fighters[1 - i], 1, 0, m.freeze);
					turn.place(root, m, i);
					const point = root.getObjectByName('head')!.getWorldPosition(new Vector3());
					if (crossing) {
						peak = Math.max(peak, point.distanceTo(head));
						depth = Math.max(depth, Math.abs(root.position.z));
						expect(Math.sign(root.matrixWorld.determinant())).toBe(i === 0 ? 1 : -1);
						shadow.track(root, root.position.x, f.y);
						expect(shadow.position.z).toBe(root.position.z);
						const pos = root.position.clone();
						turn.place(root, m, i);
						expect(root.position).toEqual(pos);
						if (!m.freeze) {
							expect(pos.toArray()).toEqual([f.x, f.y, 0]);
							expect(Math.sign(root.matrixWorld.elements[0])).toBe(f.facing);
						}
					}
					head.copy(point);
				}
				if (crossing) {
					const [p, q] = players.map((p) => p.model.root.position);
					expect(p.distanceTo(q)).toBeGreaterThan(1.1);
					const flash = contactX(b.x + 0.24, m, players);
					expect(flash).toBeCloseTo(q.x + ((p.x - q.x) * 0.24) / (a.x - b.x));
					if (!m.freeze) break;
				}
			}
			expect(crossing).toBe(true);
			expect(depth).toBeGreaterThan(0.54);
			expect(peak).toBeLessThan(0.34);
		} finally {
			for (const { model, shadow } of players) {
				model.dispose();
				shadow.material.dispose();
			}
			plane.dispose();
		}
	}
);

test('a jumping cross-up turns in place, and resets cannot inherit a half-turn', () => {
	const m = createMatch('rostam', 'zahak');
	m.phase = 'fight';
	const actor = m.fighters[0];
	const root = new Group();
	const turn = new Crossing();
	turn.place(root, m, 0);
	actor.facing = -1;
	actor.y = 0.8;
	for (let tick = 0; tick < 5; tick++) {
		m.frame++;
		actor.x += 0.08;
		turn.place(root, m, 0);
		expect(root.position.toArray()).toEqual([actor.x, actor.y, 0]);
	}
	expect(root.rotation.y).toBeCloseTo(Math.PI / 2);
	turn.reset();
	turn.place(root, m, 0);
	expect(root.rotation.y).toBe(0);
	expect(root.scale.x).toBe(-1);
});

test('Sudabeh clears her opponent between the mirage and the active strike', () => {
	const m = createMatch('sudabeh', 'zahak');
	m.phase = 'fight';
	const [a, b] = m.fighters;
	a.x = -0.72;
	b.x = 0.72;
	const root = new Group();
	const turn = new Crossing();
	turn.place(root, m, 0);
	let depth = 0;
	for (let tick = 0; tick < 18; tick++) {
		const q = neutral();
		q.down = q.special = tick === 0;
		step(m, [q, neutral()]);
		turn.place(root, m, 0);
		if (a.age < 16) depth = Math.max(depth, Math.abs(root.position.z));
		if (a.age === 16) break;
	}
	expect(a.facing).toBe(-1);
	expect(depth).toBeGreaterThan(0.6);
	expect(root.position.x).toBeCloseTo(a.x);
	expect(root.position.z).toBe(0);
});
