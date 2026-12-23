import { BufferGeometry, Group, Mesh, ShaderMaterial, Vector3 } from 'three';
import { expect, test } from 'vitest';
import { createMatch } from '../game/combat';
import { moves } from '../game/moves';
import { ids } from '../game/types';
import { Director } from './direction';
import { Spells } from './spells';

function streams(fx: Spells) {
	const mesh = fx.root.children.find(
		(mesh) => mesh instanceof Mesh && mesh.material instanceof ShaderMaterial
	);
	if (!(mesh instanceof Mesh)) throw new Error('The attack batch is missing');
	return mesh as Mesh<BufferGeometry, ShaderMaterial>;
}
test('sweeps stay on the fighter’s side of the stage and reuse buffers after a pause', () => {
	const fx = new Spells();
	try {
		const mesh = streams(fx);
		const point = new Vector3();
		const position = mesh.geometry.getAttribute('position');
		for (const facing of [1, -1]) {
			fx.begin(0, false, false);
			fx.origin(3.5, facing);
			fx.arc('#ffeb9c', 1, 0.06, 0.2, 1.68, -0.31, 1.52, 1.03, 0.47);
			fx.end();
			expect(mesh.visible).toBe(true);
			expect(mesh.material.depthTest).toBe(true);
			expect(mesh.material.depthWrite).toBe(false);
			expect(mesh.geometry.getAttribute('position')).toBe(position);
			expect(
				point
					.fromBufferAttribute(position, 0)
					.distanceTo(new Vector3(3.5 + 0.2 * facing, 1.68, -0.31))
			).toBeLessThan(0.00001);
			const last = mesh.geometry.getIndex()!.getX(mesh.geometry.drawRange.count - 1);
			expect(
				point
					.fromBufferAttribute(position, last)
					.distanceTo(new Vector3(3.5 + 1.52 * facing, 1.03, 0.47))
			).toBeLessThan(0.00001);
		}
		fx.begin(0, false, false);
		fx.end();
		expect(mesh.visible).toBe(false);
	} finally {
		fx.dispose();
	}
});

test('every signature has finite stage geometry on the contact frame, including reduced motion', () => {
	const fx = new Spells();
	const pose = new Group();
	const director = new Director(false);
	try {
		const mesh = streams(fx);
		for (const id of ids) {
			const match = createMatch(id, 'akvan');
			match.phase = 'fight';
			const [f, foe] = match.fighters;
			pose.position.x = f.x;
			for (const action of ['forward', 'special', 'down', 'super'] as const) {
				const move = moves[id][action];
				f.action = action;
				f.progress = (move.startup + 1) / (move.startup + move.active + move.recovery);
				for (const reduced of [false, true]) {
					fx.begin(1, reduced, reduced);
					fx.props.hide();
					fx.origin(f.x, f.facing);
					fx.cast(f, foe, director.frame(match, reduced), pose, 0);
					fx.end();
					const label = id + ' ' + action;
					expect(mesh.visible, label).toBe(true);
					const vertices = 1 + mesh.geometry.getIndex()!.getX(mesh.geometry.drawRange.count - 1);
					const position = mesh.geometry.getAttribute('position');
					expect(position.array.subarray(0, vertices * 3).every(Number.isFinite), label).toBe(true);
				}
			}
		}
		fx.begin(2, false, false);
		fx.props.hide();
		fx.end();
		expect(fx.root.children.every((o) => !o.visible)).toBe(true);
	} finally {
		fx.dispose();
	}
});
