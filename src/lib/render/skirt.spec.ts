import { Mesh, Vector3 } from 'three';
import { expect, test } from 'vitest';
import { createFighter } from './fighter';
import { basics } from '../game/moves';

test('the embroidered hem wraps once, rises with a kick and settles without a split', () => {
	const model = createFighter('fatemeh-khanum');
	try {
		const cloth = model.root.getObjectByName('sash') as Mesh;
		const { position, uv } = cloth.geometry.attributes;
		const perRing = Array.from(uv.array).findIndex((v, i) => i % 2 === 1 && v > uv.getY(0)) >> 1;
		expect(perRing).toBeGreaterThan(1);
		const pose = {
			time: 0,
			facing: 1,
			airborne: false,
			moving: 0,
			crouching: false,
			progress: 0,
			action: 'idle'
		} as const;
		const a = new Vector3(),
			b = new Vector3();
		const { startup, active, recovery } = basics.kick;
		const duration = startup + active + recovery;
		let lift = 0;
		for (let i = -1; i <= duration + 15; i++) {
			const striking = i >= 0 && i < duration;
			model.pose({
				...pose,
				time: i / 60,
				action: striking ? 'kick' : 'idle',
				progress: striking ? i / duration : 0
			});
			for (let j = 0; j < position.count; j += perRing) {
				a.fromBufferAttribute(position, j);
				b.fromBufferAttribute(position, j + perRing - 1);
				expect(a.distanceTo(b)).toBeLessThan(0.01);
			}
			if (i === startup) lift = position.getY((perRing - 1) / 4);
		}
		expect(lift).toBeGreaterThan(position.getY((perRing - 1) / 4) + 20);
		expect(cloth.position.distanceTo(model.root.getObjectByName('torso')!.position)).toBe(0);
	} finally {
		model.dispose();
	}
});
