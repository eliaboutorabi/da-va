import { Group, MeshPhongMaterial, Mesh, ShaderMaterial, type BufferGeometry } from 'three';
import { expect, test } from 'vitest';
import { createMatch } from '../game/combat';
import { weapons } from '../game/moves';
import { ids } from '../game/types';
import { weapon } from './armory';
import { WeaponWake } from './weapon-wake';
import { Trails } from './trails';

test('weapon tips trail the posed mesh and hitstop retains the swing for all fighters', () => {
	const fx = new Trails();
	const material = new MeshPhongMaterial();
	const wake = new WeaponWake();
	const root = new Group();
	const mesh = fx.root.children.find(
		(o) => o instanceof Mesh && o.material instanceof ShaderMaterial
	) as Mesh<BufferGeometry, ShaderMaterial>;
	try {
		for (const id of ids) {
			const blade = weapon(id, material);
			root.add(blade);
			try {
				const f = createMatch(id, 'akvan').fighters[0];
				f.action = 'weapon';
				const move = weapons[id];
				const stage = (delta: number) => {
					f.progress = (move.startup + delta) / (move.startup + move.active + move.recovery);
					root.scale.set(-0.01, 0.01, 0.01);
					root.position.x = 2;
					blade.rotation.z = -1.16 - delta * 0.12;
					fx.begin(0, false, false);
					wake.draw(fx, f, root, '#f78830');
					fx.end();
					expect(mesh.visible, id).toBe(true);
					return mesh.geometry.drawRange.count;
				};
				const start = stage(-2);
				stage(-1);
				const cut = stage(0);
				expect(cut, id).toBeGreaterThan(start);
				expect(stage(0), id).toEqual(cut);
				expect(stage(-2), id).toEqual(start);
				const points = mesh.geometry.getAttribute('position');
				expect(Math.abs(points.getX(0) - 2), id).toBeLessThan(1.1);
			} finally {
				root.remove(blade);
				blade.geometry.dispose();
			}
		}
	} finally {
		fx.dispose();
		material.dispose();
	}
});
