import { Mesh, Vector3 } from 'three';
import { expect, test } from 'vitest';
import { createMatch, FPS, SUPER_FREEZE } from '../game/combat';
import { createFighter } from './fighter';

test('Rudabeh’s fitted plait stays rooted through a cast, a crouch and a fall', () => {
	const actor = createFighter('rudabeh', () => ({ sync() {}, dispose() {} }));
	const [fighter, opponent] = createMatch('rudabeh', 'zahak').fighters;
	const braid = actor.root.getObjectByName('Rudabeh braid') as Mesh;
	const head = actor.root.getObjectByName('head')!;
	const positions = braid.geometry.attributes.position;
	const point = new Vector3(),
		socket = new Vector3();
	let floor = Infinity,
		offset = 0,
		reach = 0;
	try {
		for (const action of ['idle', 'special', 'crouch', 'thrown', 'downed', 'rise'] as const) {
			fighter.action = action;
			fighter.crouching = action === 'crouch';
			for (let i = 0; i < 24; i++) {
				fighter.time += 1 / FPS;
				fighter.progress = i / 24;
				actor.pose(fighter, 1, opponent);
				head.getWorldPosition(socket);
				braid.updateWorldMatrix(true, false);
				point.fromBufferAttribute(positions, 0).applyMatrix4(braid.matrixWorld);
				offset = Math.max(offset, point.distanceTo(socket));
				for (let k = 0; k < positions.count; k++) {
					point.fromBufferAttribute(positions, k).applyMatrix4(braid.matrixWorld);
					floor = Math.min(floor, point.y);
					if (action === 'idle') reach = Math.max(reach, socket.x - point.x);
				}
			}
		}
		expect(floor).toBeGreaterThanOrEqual(0);
		expect(floor).toBeLessThan(0.03);
		expect(offset).toBeLessThan(0.27);
		expect(reach).toBeGreaterThan(0.9);
		const held = positions.array.slice();
		actor.pose(fighter, 1, opponent);
		expect(positions.array.every((n, i) => Math.abs(held[i] - n) < 1e-4)).toBe(true);
	} finally {
		actor.dispose();
	}
	expect(braid.parent).toBeNull();
});

test('the rose bind swings the braid above the crown during the close-up and holds on pause', () => {
	const actor = createFighter('rudabeh', () => ({ sync() {}, dispose() {} }));
	const [fighter, rival] = createMatch('rudabeh', 'zahak').fighters;
	const braid = actor.root.getObjectByName('Rudabeh braid') as Mesh;
	try {
		fighter.action = 'super';
		fighter.time = 1 / FPS;
		for (let tick = 0; tick <= SUPER_FREEZE; tick++)
			actor.pose(fighter, 1, rival, tick / SUPER_FREEZE);
		braid.geometry.computeBoundingBox();
		expect(braid.geometry.boundingBox!.max.y).toBeGreaterThan(
			actor.root.getObjectByName('head')!.position.y + 25
		);
		const points = braid.geometry.attributes.position.array;
		const frozen = points.slice();
		actor.pose(fighter, 1, rival, 1);
		expect(points.every((n, i) => n === frozen[i])).toBe(true);
	} finally {
		actor.dispose();
	}
});
