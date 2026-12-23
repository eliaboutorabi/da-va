import { Box3, Vector3 } from 'three';
import { expect, test } from 'vitest';
import { ids, type Action, type Pose } from '../game/types';
import { createFighter } from './fighter';
import { basics, moves, type Move } from '../game/moves';

const contact = (move: Move) => move.startup / (move.startup + move.active + move.recovery);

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
			['punch', contact(basics.punch), 1],
			['kick', contact(basics.kick), 1.14]
		];
		if (id === 'zahak') checks.push(['special', contact(moves.zahak.special), 2.35]);
		if (id === 'gordafarid') checks.push(['special', contact(moves.gordafarid.special), 1.33]);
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

test('Zahak keeps elbows behind his guard and palms aligned to the bracers', () => {
	const model = createFighter('zahak');
	try {
		for (const facing of [-1, 1] as const) {
			for (const side of ['rear', 'lead']) {
				const forearm = model.root.getObjectByName(side + ' forearm')!;
				const palm = model.root.getObjectByName(side + ' palm')!;
				const fist = model.root.getObjectByName(side + ' fist')!;
				for (const action of [
					'idle',
					'walk',
					'punch',
					'cross',
					'special',
					'super',
					'block'
				] as const) {
					for (let i = 0; i <= 16; i++) {
						model.pose({ ...rest, action, progress: i / 16, facing, time: i / 8 });
						const wrist = palm.visible ? palm : fist;
						const axis = new Vector3(0, palm.visible ? 1 : -1, 0).applyQuaternion(wrist.quaternion);
						const shaft = wrist.position.clone().sub(forearm.position);
						expect(shaft.length()).toBeGreaterThan(15);
						expect(axis.dot(shaft.normalize())).toBeGreaterThan(0.96);
						expect(fist.visible).toBe(!palm.visible);
						if (action === 'idle') {
							expect(palm.visible).toBe(true);
							expect(palm.position.x - forearm.position.x).toBeGreaterThan(10);
						}
					}
				}
			}
		}
	} finally {
		model.dispose();
	}
});

test('a punch can chain from the contact pose into an opposite cross and an arcing uppercut', () => {
	const model = createFighter('rostam');
	const rear = model.root.getObjectByName('rear fist')!;
	const lead = model.root.getObjectByName('lead fist')!;
	try {
		model.pose({ ...rest, action: 'punch', progress: contact(basics.punch), time: 6 / 60 });
		const previous = rear.position.clone();
		model.pose({ ...rest, action: 'cross', progress: 0, time: 7 / 60 });
		expect(rear.position.distanceTo(previous)).toBeLessThan(20);
		model.pose({ ...rest, action: 'cross', progress: contact(basics.cross), time: 15 / 60 });
		expect(lead.position.x).toBeGreaterThan(previous.x);
		expect(rear.position.x).toBeLessThan(50);
		model.pose({ ...rest, action: 'uppercut', progress: contact(basics.uppercut), time: 27 / 60 });
		const chin = rear.position.clone();
		model.pose({ ...rest, action: 'uppercut', progress: 16 / 34, time: 31 / 60 });
		expect(rear.position.y - chin.y).toBeGreaterThan(20);
		expect(rear.position.x).toBeLessThan(chin.x);
	} finally {
		model.dispose();
	}
});

test('Kaveh keeps hold of his hammer and strikes the floor during the super', () => {
	const model = createFighter('kaveh');
	const weapon = model.root.getObjectByName('weapon')!;
	const fist = model.root.getObjectByName('rear fist')!;
	const bounds = new Box3();
	const slam = contact(moves.kaveh.super);
	try {
		for (const progress of [0, slam / 2, slam, 0.75, 1]) {
			model.pose({ ...rest, action: 'super', time: progress, progress });
			expect(weapon.position.distanceTo(fist.position)).toBeLessThan(10);
			weapon.updateWorldMatrix(true, false);
			bounds.setFromObject(weapon, true);
			if (progress === 0) expect(bounds.max.y).toBeGreaterThan(1.9);
			if (progress === slam) expect(Math.abs(bounds.min.y)).toBeLessThan(0.02);
		}
	} finally {
		model.dispose();
	}
});
