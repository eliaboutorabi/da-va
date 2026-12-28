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

test('counter silhouettes differ across the six guards and fold during recovery', () => {
	const fx = new Spells();
	const root = new Group();
	const director = new Director();
	const silhouettes = new Set<string>();
	const counters = ids.filter((id) => moves[id].special.counter);
	try {
		const mesh = streams(fx);
		for (const id of counters) {
			const match = createMatch(id, 'zahak');
			match.phase = 'fight';
			const [f, foe] = match.fighters;
			f.action = 'special';
			root.position.x = f.x;
			const shot = director.frame(match, false);
			const draw = (progress: number) => {
				f.progress = progress;
				fx.begin(0.09, false, false);
				fx.origin(f.x, f.facing);
				fx.cast(f, foe, shot, root, 0);
				fx.end();
			};
			draw(0.25);
			expect(mesh.visible, id).toBe(true);
			const attribute = mesh.geometry.getAttribute('position');
			const profile = new Vector3();
			const points = [];
			const count = 1 + mesh.geometry.getIndex()!.getX(mesh.geometry.drawRange.count - 1);
			for (let i = 0; i < count; i += 8) {
				profile.fromBufferAttribute(attribute, i);
				points.push(profile.toArray().map((v) => v.toFixed(2)));
			}
			silhouettes.add(JSON.stringify(points));
			draw(0.93);
			expect(mesh.visible, id).toBe(false);
		}
		expect(silhouettes.size).toBe(counters.length);
	} finally {
		fx.dispose();
	}
});

test('two simultaneous supers leave room in the shared trail buffer for contact effects', () => {
	const fx = new Spells();
	const root = new Group();
	const director = new Director();
	try {
		const mesh = streams(fx);
		for (const id of ids) {
			const match = createMatch(id, id);
			match.phase = 'fight';
			const [left, right] = match.fighters;
			const move = moves[id].super;
			const length = move.startup + move.active + move.recovery;
			const shot = director.frame(match, false);
			for (let frame = 0; frame < length; frame += 2) {
				fx.begin(frame / 60, false, true);
				shot.charging = frame === 0 ? 0.82 : 1 + frame / 30;
				for (const [side, f] of match.fighters.entries()) {
					f.action = 'super';
					f.progress = frame / length;
					root.position.x = f.x;
					fx.origin(f.x, f.facing);
					fx.cast(f, side ? left : right, shot, root, side);
				}
				fx.end();
				if (!mesh.visible) continue;
				const capacity = mesh.geometry.getIndex()!.count;
				expect(mesh.geometry.drawRange.count, id + ' frame ' + frame).toBeLessThan(capacity * 0.83);
			}
		}
	} finally {
		fx.dispose();
	}
});

test('Ezhdeha’s ignition follows the jaw through a mirrored head tilt', () => {
	const fx = new Spells();
	const match = createMatch('ezhdeha', 'rostam');
	const [f, foe] = match.fighters;
	const pose = new Group();
	const head = new Group();
	head.name = 'head';
	pose.add(head);
	pose.position.x = f.x;
	head.position.set(0, 165, 0);
	f.action = 'super';
	f.progress = 0;
	const shot = new Director().frame(match, false);
	shot.charging = 0.71;
	try {
		for (const facing of [1, -1] as const) {
			f.facing = facing;
			pose.scale.set(0.01 * facing, 0.01, 0.01);
			for (const tilt of [0.05, 0.54]) {
				head.rotation.set(0.015, 1.27, tilt, 'ZXY');
				const target = head.localToWorld(new Vector3(0, -7.8, 21.5));
				fx.begin(0.34, false, false);
				fx.origin(f.x, f.facing);
				fx.cast(f, foe, shot, pose, 0);
				fx.end();
				const first = new Vector3().fromBufferAttribute(
					streams(fx).geometry.getAttribute('position'),
					0
				);
				expect(first.distanceTo(target)).toBeLessThan(0.0001);
			}
		}
	} finally {
		fx.dispose();
	}
});

test('Fatemeh’s timed slipper crosses high first, skips off the floor and returns low', () => {
	const fx = new Spells();
	const match = createMatch('fatemeh-khanum', 'rostam');
	const [f, foe] = match.fighters;
	const pose = new Group();
	pose.position.x = f.x;
	const shot = new Director().frame(match, false);
	const base = moves['fatemeh-khanum'].forward;
	f.action = 'forward';
	f.perfect = true;
	f.move = { ...base, score: [[0], [11, 'low']] };
	const height = (age: number) => {
		f.progress = (base.startup + age) / (base.startup + base.active + base.recovery);
		fx.begin(age / 60, false, false);
		fx.props.hide();
		fx.origin(f.x, f.facing);
		fx.cast(f, foe, shot, pose, 0);
		fx.end();
		const item = fx.root.children.find(
			(child) => child.visible && child instanceof Mesh && child !== streams(fx)
		);
		if (!item) throw new Error('Slipper is missing');
		return item.position.y;
	};
	try {
		expect(height(0)).toBeGreaterThan(1.1);
		expect(height(8)).toBeLessThan(0.11);
		expect(height(11)).toBeGreaterThan(0.18);
		expect(height(11)).toBeLessThan(0.33);
	} finally {
		fx.dispose();
	}
});
