import { Box3 } from 'three';
import { expect, test } from 'vitest';
import { ids, type Action, type Pose } from '../game/types';
import { createFighter } from './fighter';

const rest: Pose = {
	action: 'idle',
	progress: 0,
	time: 0,
	facing: 1,
	airborne: false,
	crouching: false,
	moving: 0
};
test.each(ids)('%s holds floor contact and projects its strikes toward either opponent', (id) => {
	const model = createFighter(id);
	const bounds = new Box3();
	try {
		const checks: [Action, number, number][] = [
			['punch', 6 / 17, 1],
			['kick', 10 / 27, 1.14]
		];
		if (id === 'zahak') checks.push(['special', 13 / 36, 2.35]);
		if (id === 'gordafarid') checks.push(['special', 12 / 33, 1.33]);
		for (const facing of [-1, 1] as const) {
			for (const [action, progress, reach] of checks) {
				model.pose({ ...rest, action, progress, facing, time: progress });
				bounds.setFromObject(model.root, true);
				const extension = facing > 0 ? bounds.max.x : -bounds.min.x;
				expect(Math.abs(extension - reach)).toBeLessThan(0.095);
				expect(Math.abs(bounds.min.y)).toBeLessThan(0.02);
			}
			for (let i = 0; i <= 16; i++) {
				model.pose({ ...rest, action: 'walk', moving: 1, time: i / 16, facing });
				bounds.setFromObject(model.root, true);
				expect(Math.abs(bounds.min.y)).toBeLessThan(0.02);
			}
			model.pose({ ...rest, action: 'ko', facing, time: 2, progress: 1 });
			bounds.setFromObject(model.root, true);
			expect(bounds.max.y).toBeLessThan(1.1);
			expect(bounds.min.y).toBeGreaterThan(-0.085);
		}
	} finally {
		model.dispose();
	}
});
