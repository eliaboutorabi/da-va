import { existsSync } from 'node:fs';
import { expect, test } from 'vitest';
import { ids } from '../game/types';
import { expression } from './expression';
import { head } from './models';

test.each(ids)('%s registers facial pigment independently of eyes and regalia', (id) => {
	const rig = expression(id);
	const { geometry } = head(id).mesh(rig.material);
	try {
		const { position, finish, detail } = geometry.attributes;
		const count = position.count;
		rig.sculpt(geometry);
		expect(position.count).toBe(count);
		expect(Number.isFinite(geometry.boundingSphere?.radius)).toBe(true);
		const uv = geometry.getAttribute('portraitUV');
		expect(Boolean(uv)).toBe(existsSync('static/art/faces/' + id + '.webp'));
		if (!uv) return;
		expect(uv.count).toBe(count);
		expect(uv.normalized).toBe(true);
		let painted = 0;
		let leaked = 0;
		for (let i = 0; i < count; i++) {
			if (uv.getZ(i) === 0) continue;
			painted++;
			if (finish.getX(i) >= 2 || detail?.getZ(i)) leaked++;
		}
		expect(painted).toBeGreaterThan(300);
		expect(leaked).toBe(0);
	} finally {
		rig.material.dispose();
		geometry.dispose();
	}
});
