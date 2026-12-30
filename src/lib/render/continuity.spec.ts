import { Vector3 } from 'three';
import { expect, test } from 'vitest';
import { createMatch, step } from '../game/combat';
import { ids, neutral } from '../game/types';
import { createFighter, type Costume } from './fighter';

const fitted: Costume = () => ({ sync() {}, dispose() {} });

test.each(ids)('%s carries contact through a second kick and an airborne string', (id) => {
	const model = createFighter(id, fitted);
	const joints = ['torso', 'head', 'rear fist', 'lead fist', 'rear boot', 'lead boot'].map((name) =>
		model.root.getObjectByName(name)!
	);
	const previous = joints.map(() => new Vector3());
	const rotations = joints.map((o) => o.quaternion.clone());
	const point = new Vector3();
	try {
		for (const string of ['kk', 'ppppp', 'ppk']) {
			const m = createMatch(id, 'zahak');
			m.phase = 'fight';
			const [a, b] = m.fighters;
			a.x = -0.52;
			b.x = 0.52;
			let sent = 0,
				links = 0;
			for (let tick = -16; tick < 110; tick++) {
				const input = neutral();
				if ((tick === 0 || (a.confirm && m.freeze === 2)) && sent < string.length) {
					if (string[sent++] === 'k') input.kick = true;
					else input.punch = true;
				}
				const from = a.action;
				step(m, [input, neutral()]);
				model.root.position.set(a.x, a.y, 0);
				model.pose(a, 1, b, 1, 0, m.freeze);
				const cancel = tick > 0 && from !== a.action && a.action !== 'idle' && !a.age;
				if (cancel) links++;
				for (const [i, joint] of joints.entries()) {
					joint.getWorldPosition(point);
					const shift = point.distanceTo(previous[i]);
					if (cancel) {
						expect(shift, joint.name).toBeLessThan(0.055);
						if (joint.name.endsWith('fist')) {
							expect(rotations[i].angleTo(joint.quaternion)).toBeLessThan(0.14);
						}
					}
					if (joint.name === 'rear boot' && a.action === 'kick' && a.age < 10) {
						expect(shift).toBeLessThan(0.34);
					}
					if (joint.name === 'rear boot' && a.action === 'roundhouse' && a.age < 9) {
						expect(shift).toBeLessThan(0.19);
						expect(point.y).toBeGreaterThan(0.49);
					}
					previous[i].copy(point);
					rotations[i].copy(joint.quaternion);
				}
				if (tick > 0 && a.action === 'idle') break;
			}
			expect(links, string).toBe(string.length - 1);
		}
	} finally {
		model.dispose();
	}
});

test.each(ids)('%s absorbs a follow-up during launch without snapping out of the fall', (id) => {
	const model = createFighter(id, fitted);
	const head = model.root.getObjectByName('head')!;
	const last = new Vector3(),
		point = new Vector3();
	const m = createMatch('rostam', id);
	m.phase = 'fight';
	const [a, b] = m.fighters;
	a.x = -0.52;
	b.x = 0.52;
	let sent = 0,
		contacts = 0;
	try {
		for (let tick = -16; tick < 110; tick++) {
			const input = neutral();
			if ((tick === 0 || (a.confirm && m.freeze === 2)) && sent < 5) {
				input.punch = true;
				sent++;
			}
			const held = m.freeze;
			step(m, [input, neutral()]);
			model.root.position.set(b.x, b.y, 0);
			model.pose(b, 1, a, 1, 0, m.freeze);
			head.getWorldPosition(point);
			if (b.action === 'hit' && b.age <= 1) {
				if (!held && m.freeze) contacts++;
				expect(point.distanceTo(last)).toBeLessThan(0.15);
			}
			last.copy(point);
		}
		expect(contacts).toBe(5);
	} finally {
		model.dispose();
	}
});

test.each(ids)('%s is drawn into the hold and rises in one continuous push', (id) => {
	const model = createFighter(id, fitted);
	const head = model.root.getObjectByName('head')!;
	const hands = ['rear fist', 'lead fist'].map((name) => model.root.getObjectByName(name)!);
	const position = new Vector3(),
		velocity = new Vector3(),
		next = new Vector3(),
		delta = new Vector3();
	const last = hands.map(() => new Vector3());
	const m = createMatch('rostam', id);
	m.phase = 'fight';
	const [a, b] = m.fighters;
	a.x = -0.52;
	b.x = 0.52;
	let catchFrames = 0,
		rose = false;
	try {
		for (let tick = -12; tick < 92; tick++) {
			const input = neutral();
			input.grab = tick === 0;
			step(m, [input, neutral()]);
			model.root.position.set(b.x, b.y, 0);
			model.pose(b, 1, a, 1, 0, m.freeze);
			const catching = b.action === 'thrown' && !b.age;
			if (catching) catchFrames++;
			for (const [i, hand] of hands.entries()) {
				hand.getWorldPosition(next);
				if (catching) expect(next.distanceTo(last[i])).toBeLessThan(0.22);
				last[i].copy(next);
			}
			head.getWorldPosition(next);
			delta.subVectors(next, position);
			if (b.action === 'rise' && b.age === 1) {
				rose = true;
				expect(delta.distanceTo(velocity)).toBeLessThan(0.035);
			}
			velocity.copy(delta);
			position.copy(next);
		}
		expect(catchFrames).toBeGreaterThan(1);
		expect(rose).toBe(true);
	} finally {
		model.dispose();
	}
});
