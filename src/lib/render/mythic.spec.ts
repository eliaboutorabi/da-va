import { Box3 } from 'three';
import { expect, test } from 'vitest';
import { moves } from '../game/moves';
import type { Pose } from '../game/types';
import { createFighter } from './fighter';

const rest: Pose = {
	action: 'idle',
	progress: 0,
	time: 0,
	facing: 1,
	moving: 0,
	airborne: false,
	crouching: false
};

test.each([
	['ezhdeha', 'forward', 'tail blade'],
	['manticore', 'down', 'sting']
] as const)(
	'%s brings the tail around at contact and withdraws it above the floor',
	(id, action, name) => {
		const actor = createFighter(id);
		const tip = actor.root.getObjectByName(name)!;
		const box = new Box3();
		const move = moves[id][action];
		const ticks = move.startup + move.active + move.recovery;
		try {
			for (const facing of [-1, 1] as const) {
				for (let i = 0; i <= ticks; i++) {
					actor.pose({ ...rest, facing, action, progress: i / ticks, time: i / 60 });
					actor.root.updateMatrixWorld();
					box.setFromObject(tip, true);
					expect(box.min.y).toBeGreaterThan(0);
					if (i === 0 || i === ticks) expect(facing > 0 ? box.max.x : -box.min.x).toBeLessThan(0);
					if (i >= move.startup && i < move.startup + move.active) {
						expect(facing > 0 ? box.max.x : -box.min.x).toBeGreaterThan(0.92);
						expect(box.min.y).toBeLessThan(0.35);
					}
				}
			}
		} finally {
			actor.dispose();
		}
	}
);

test('Simurgh raises both wings on release and folds them on recovery', () => {
	const actor = createFighter('simurgh');
	const wings = ['wing-1', 'wing1'].map((name) => actor.root.getObjectByName(name)!);
	const { startup, active, recovery } = moves.simurgh.special;
	const duration = startup + active + recovery;
	function height(frame: number) {
		actor.pose({ ...rest, action: 'special', time: frame / 60, progress: frame / duration });
		actor.root.updateMatrixWorld();
		return wings.map((wing) => new Box3().setFromObject(wing, true).max.y);
	}
	try {
		const start = height(0),
			release = height(startup),
			end = height(duration);
		for (let i = 0; i < 2; i++) {
			expect(release[i]).toBeGreaterThan(start[i] + 0.16);
			expect(release[i]).toBeGreaterThan(end[i] + 0.16);
		}
	} finally {
		actor.dispose();
	}
});

test.each(['ezhdeha', 'manticore', 'simurgh'] as const)(
	'%s lays the tail beside the body during a fall and rise',
	(id) => {
		const actor = createFighter(id);
		const pieces = (
			id === 'simurgh'
				? ['train']
				: ['tail', 'tail arc', id === 'manticore' ? 'sting' : 'tail blade']
		).map((name) => actor.root.getObjectByName(name)!);
		const box = new Box3();
		try {
			for (const action of ['ko', 'rise'] as const) {
				for (let frame = 0; frame <= 30; frame++) {
					actor.pose({ ...rest, action, time: frame / 60, progress: frame / 30 });
					actor.root.updateMatrixWorld();
					for (const piece of pieces) {
						box.setFromObject(piece, true);
						expect(box.min.y).toBeGreaterThan(-0.01);
						expect(box.max.distanceTo(box.min)).toBeGreaterThan(0.13);
					}
				}
			}
		} finally {
			actor.dispose();
		}
	}
);
