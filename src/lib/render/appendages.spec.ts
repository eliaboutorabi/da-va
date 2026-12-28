import { Box3, Mesh, Vector3 } from 'three';
import { expect, test } from 'vitest';
import { moves } from '../game/moves';
import { createFighter, type Costume } from './fighter';

const driver: Costume = () => ({ sync() {}, dispose() {} });
const rest = { facing: 1, moving: 0, crouching: false, airborne: false } as const;

test.each([
	['ezhdeha', 'forward', 'tail blade', new Vector3(-123, -24, 8)],
	['manticore', 'down', 'sting', new Vector3(-35, 82, -7)]
] as const)(
	'%s follows a low strike from crouch to contact without crossing the floor',
	(id, action, tip, edge) => {
		const fighter = createFighter(id, driver);
		const pieces = ['tail', 'tail arc', tip].map((name) => fighter.root.getObjectByName(name)!);
		const move = moves[id][action];
		const duration = move.startup + move.active + move.recovery;
		const box = new Box3();
		try {
			for (let i = 0; i <= duration; i++) {
				fighter.pose({ ...rest, crouching: true, time: i / 60, action, progress: i / duration });
				fighter.root.updateMatrixWorld();
				for (const piece of pieces) expect(box.setFromObject(piece, true).min.y).toBeGreaterThan(0);
				if (i >= move.startup && i < move.startup + move.active) {
					const point = pieces[2].localToWorld(edge.clone());
					expect(point.x).toBeGreaterThan(1.42);
					expect(point.y).toBeLessThan(0.35);
					expect(Math.abs(point.z)).toBeLessThan(0.3);
				}
			}
		} finally {
			fighter.dispose();
		}
	}
);

test('Simurgh fans the individual primaries and holds them still in hit stop', () => {
	const fighter = createFighter('simurgh', driver);
	try {
		const wing = fighter.root.getObjectByName('wing1') as Mesh;
		const feather = wing.geometry.attributes.position;
		const pose = { ...rest, action: 'super', time: 0, progress: 0 } as const;
		fighter.pose(pose, 1, undefined, 0);
		const box = new Box3().setFromArray(feather.array);
		fighter.pose(pose, 1);
		const open = new Box3().setFromArray(feather.array);
		expect(open.max.y - open.min.y).toBeGreaterThan(box.max.y - box.min.y + 30);
		const held = feather.array.slice();
		fighter.pose(pose, 1);
		expect(feather.array).toStrictEqual(held);
	} finally {
		fighter.dispose();
	}
});
