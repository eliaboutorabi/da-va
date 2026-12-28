import { Group, Mesh, Vector3 } from 'three';
import { expect, test } from 'vitest';
import { step } from '../game/combat';
import { practicePair } from '../game/training';
import { ids, neutral } from '../game/types';
import { holdFrame, windTicks } from '../game/weapon-charge';
import { createFighter } from './fighter';
import { makeHands } from './gesture';
import { handleRadius } from './hand-fit';

test.each(ids)(
	'%s keeps the shaft between the palm and fingers through draw, charge and strike',
	(id) => {
		const model = createFighter(id, () => ({ sync() {}, dispose() {} }));
		const grip = model.root.getObjectByName('rear fist')!;
		const forearm = model.root.getObjectByName('rear forearm')!;
		const weapon = model.root.getObjectByName('weapon') as Mesh;
		const hands = new Group(),
			rig = makeHands(id, hands);
		const hand = rig.attach(-1, forearm, grip);
		const fingers = hands.getObjectByName('rear fingers') as Mesh;
		const vertex = new Vector3(),
			axis = new Vector3(),
			point = new Vector3();
		const m = practicePair(id, 'rostam');
		const [me, other] = m.fighters;
		const release = holdFrame(id) + windTicks(id);
		const handle = weapon.geometry.attributes.position;
		let radius = 0;
		for (let i = 0; i < handle.count; i++)
			if (Math.abs(handle.getY(i)) <= 5)
				radius = Math.max(radius, Math.hypot(handle.getX(i), handle.getZ(i)));
		// In local centimetres, compare the posed skin with the real wrap,
		// including the shaft angle on both sides of the palm.
		let count = 0,
			loose = 0,
			depth = 0;
		try {
			for (let t = 0; t < release + 24; t++) {
				step(m, [{ ...neutral(), weapon: t < release }, neutral()]);
				model.pose(me, 1, other);
				const held = weapon.visible ? weapon.scale.x : 0;
				const center = hand.pose(me, held);
				if (held < 0.995) continue;
				count++;
				axis.set(0, 1, 0).applyQuaternion(weapon.quaternion);
				let near = Infinity,
					far = Infinity;
				for (let i = 0; i < fingers.geometry.attributes.position.count; i++) {
					fingers.getVertexPosition(i, vertex);
					point
						.copy(vertex)
						.multiply(fingers.scale)
						.applyQuaternion(fingers.quaternion)
						.add(fingers.position)
						.sub(center);
					const h = point.dot(axis);
					if (Math.abs(h) > 5) continue;
					const d = point.addScaledVector(axis, -h).length();
					if (h > 0) near = Math.min(near, d);
					else far = Math.min(far, d);
				}

				depth = Math.max(depth, radius - Math.min(near, far));
				loose = Math.max(loose, Math.max(near, far) - radius);
			}
			expect(Math.abs(radius - handleRadius(id))).toBeLessThan(0.1);
			expect(depth).toBeLessThan(0.4);
			expect(loose).toBeLessThan(0.2);
			expect(count).toBeGreaterThan(8);
		} finally {
			model.dispose();
			rig.dispose();
		}
	}
);

test.each(['gordafarid', 'ibn-sina', 'jamshid'] as const)(
	'%s supports the pole with the other hand while charging',
	(id) => {
		const model = createFighter(id, () => ({ sync() {}, dispose() {} }));
		const rig = makeHands(id, new Group());
		const grip = (name: string, s: 1 | -1) =>
			rig.attach(
				s,
				model.root.getObjectByName(name + ' forearm')!,
				model.root.getObjectByName(name + ' fist')!
			);
		const front = grip('lead', 1),
			rear = grip('rear', -1);
		const m = practicePair(id, 'rostam'),
			[me, other] = m.fighters;
		const blade = model.root.getObjectByName('weapon')!;
		const shaft = new Vector3(),
			center = new Vector3();
		const release = holdFrame(id) + windTicks(id);
		let contact = 0;
		try {
			for (let i = 0; i < release + 10; i++) {
				step(m, [{ ...neutral(), weapon: i < release }, neutral()]);
				model.pose(me, 1, other);
				center.copy(front.pose(me, 0)).sub(rear.pose(me, blade.scale.x));
				if (!me.weaponHolding) continue;
				shaft.set(0, 1, 0).applyQuaternion(blade.quaternion);
				const h = center.dot(shaft);
				expect(h).toBeGreaterThan(37);
				expect(h).toBeLessThan(55);
				expect(center.addScaledVector(shaft, -h).length()).toBeLessThan(0.5);
				contact++;
			}
			expect(contact).toBeGreaterThan(10);
		} finally {
			rig.dispose();
			model.dispose();
		}
	}
);
