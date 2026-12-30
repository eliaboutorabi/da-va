import {
	Group,
	MeshPhongMaterial,
	Mesh,
	ShaderMaterial,
	Vector3,
	type BufferGeometry
} from 'three';
import { expect, test } from 'vitest';
import { createMatch } from '../game/combat';
import { weapons } from '../game/moves';
import { ids } from '../game/types';
import { holdFrame } from '../game/weapon-charge';
import { weapon } from './armory';
import { WeaponWake } from './weapon-wake';
import { Trails } from './trails';

const stream = (fx: Trails) =>
	fx.root.children.find((o) => o instanceof Mesh && o.material instanceof ShaderMaterial) as Mesh<
		BufferGeometry,
		ShaderMaterial
	>;

test('weapon tips trail the posed mesh and hitstop retains the swing for all fighters', () => {
	const fx = new Trails();
	const material = new MeshPhongMaterial();
	const wake = new WeaponWake();
	const root = new Group();
	const mesh = stream(fx);
	try {
		for (const id of ids) {
			const blade = weapon(id, material);
			root.add(blade);
			try {
				const f = createMatch(id, 'akvan').fighters[0];
				f.action = 'weapon';
				f.x = 2;
				f.facing = -1;
				const move = weapons[id];
				const stage = (delta: number) => {
					f.progress = (move.startup + delta) / (move.startup + move.active + move.recovery);
					root.scale.set(f.facing * 0.01, 0.01, 0.01);
					root.position.x = f.x;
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
				// Switch sides on impact. The old arc follows the weapon
				// without connecting its new tip to the opposite side.
				stage(-1);
				f.x = -2;
				f.facing = 1;
				expect(stage(0), id).toEqual(cut);
				const last = mesh.geometry.getIndex()!.getX(cut - 1);
				const data = points.array.subarray(0, (last + 1) * 3);
				expect(
					data.every((n, i) => i % 3 !== 0 || n < 0),
					id
				).toBe(true);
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

test('charge follows mirrored steel, cues full draw once and stays still in reduced motion', () => {
	const fx = new Trails();
	const mesh = stream(fx);
	const material = new MeshPhongMaterial();
	const wake = new WeaponWake();
	const root = new Group();
	root.scale.set(-0.01, 0.01, 0.01);
	root.position.set(2, 0.9, 1.5);
	try {
		for (const id of ids) {
			const blade = weapon(id, material);
			root.add(blade);
			blade.rotation.set(0.42, -0.75, -1.15);
			const f = createMatch(id, 'akvan').fighters[0];
			f.action = 'weapon';
			f.weaponHolding = true;
			const move = weapons[id];
			f.progress = holdFrame(id) / (move.startup + move.active + move.recovery);
			const draw = (charge: number, reduced = false) => {
				f.weaponCharge = charge;
				fx.begin(f.time, reduced, false);
				wake.draw(fx, f, root, '#f78830');
				fx.end();
				const points = mesh.geometry.getAttribute('position');
				const vertices = 1 + mesh.geometry.getIndex()!.getX(mesh.geometry.drawRange.count - 1);
				const data = points.array.slice(0, mesh.visible ? vertices * 3 : 0);
				expect(data.every(Number.isFinite), id).toBe(true);
				return data;
			};
			try {
				const loading = draw(0.99);
				const full = draw(1);
				expect(full.length, id).toBeGreaterThan(loading.length);
				const tip = blade.localToWorld(new Vector3().fromArray(blade.userData.tip as number[]));
				expect(full[0], id).toBeCloseTo(tip.x);
				expect(full[2], id).toBeCloseTo(tip.z);
				const steady = draw(1, true);
				expect(steady.length, id).toBeLessThan(loading.length);
				f.time += 1;
				expect(draw(1, true), id).toEqual(steady);
				f.weaponHolding = false;
				const timeout = draw(1);
				f.weaponPerfect = true;
				expect(draw(1).length, id).toBeGreaterThan(timeout.length);
				f.progress = 0.98;
				expect(draw(1), id).toHaveLength(0);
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

test('a frozen blade fades with elapsed combat ticks but a pause holds the same frame', () => {
	const fx = new Trails();
	const material = new MeshPhongMaterial();
	const wake = new WeaponWake();
	const root = new Group();
	const blade = weapon('kaveh', material);
	root.add(blade);
	const mesh = stream(fx);
	const f = createMatch('kaveh', 'zahak').fighters[0];
	f.action = 'weapon';
	const { startup, active, recovery } = weapons.kaveh;
	const draw = (frame: number, delta = 0) => {
		f.progress = (startup + delta) / (startup + active + recovery);
		blade.rotation.z = -1 - delta * 0.12;
		fx.begin(frame / 60, false, false);
		wake.draw(fx, f, root, '#f78830');
		fx.end();
		return mesh.visible ? mesh.geometry.getAttribute('tint').getW(0) : 0;
	};
	try {
		draw(7, -2);
		draw(8, -1);
		const first = draw(9);
		expect(first).toBeGreaterThan(0);
		expect(draw(9)).toBe(first);
		const middle = draw(13);
		expect(middle).toBeLessThan(first);
		expect(middle).toBeGreaterThan(0);
		expect(draw(18)).toBe(0);
	} finally {
		fx.dispose();
		blade.geometry.dispose();
		material.dispose();
	}
});
