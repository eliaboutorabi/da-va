import { Mesh, ShaderMaterial, Vector3, type BufferGeometry } from 'three';
import { expect, test } from 'vitest';
import { createMatch, FPS } from '../game/combat';
import { bearings, buttons, followStrike } from '../game/strings';
import { technique, type Motion } from '../game/techniques';
import { ids } from '../game/types';
import { createFighter, type Costume } from './fighter';
import { finishImpact } from './finish-impact';
import { Trails } from './trails';
import { strikingPoint, WeaponWake } from './weapon-wake';

const driver: Costume = () => ({ sync() {}, dispose() {} });

test.each(ids)(
	'%s places directional strikes on the active frame, including the faster links',
	(id) => {
		const actor = createFighter(id, driver);
		const [f, rival] = createMatch(id, 'rostam').fighters;
		const point = new Vector3(),
			held = new Vector3();
		const seen = new Set<string>();
		f.x = 0;
		try {
			for (const bearing of bearings)
				for (const key of buttons) {
					const first = technique(id, bearing, key);
					if (!first) continue;
					const steps = [first, followStrike(id, first, 1), followStrike(id, first, 2)];
					for (const [index, stroke] of steps.entries()) {
						const { motion, action, move } = stroke;
						const variant = [motion, action, index, move.startup, move.height].join('/');
						if (seen.has(variant)) continue;
						seen.add(variant);
						rival.x = move.reach;
						for (let tick = -5; tick <= move.startup; tick++) {
							f.time += 1 / FPS;
							f.action = tick < 0 ? 'idle' : action;
							f.technique = tick < 0 ? undefined : motion;
							f.chainStep = tick < 0 ? undefined : index === 0 ? 1 : index === 1 ? 2 : 3;
							f.move = tick < 0 ? undefined : move;
							f.crouching = tick >= 0 && move.height === 'low';
							f.progress = Math.max(0, tick / (move.startup + move.active + move.recovery));
							actor.pose(f, 1, rival);
						}
						expect(strikingPoint(f, actor.root, point), variant).toBe(true);
						expect(point.x, variant).toBeGreaterThan(move.reach - 0.68);
						expect(Math.abs(point.z), variant).toBeLessThan(0.52);
						if (move.height === 'low') {
							expect(point.y, variant).toBeGreaterThan(0);
							expect(point.y, variant).toBeLessThan(0.83);
						} else {
							expect(point.y, variant).toBeGreaterThan(0.64);
							expect(point.y, variant).toBeLessThan(1.85);
						}
						actor.pose(f, 1, rival);
						strikingPoint(f, actor.root, held);
						expect(held.distanceTo(point), variant).toBeLessThan(0.001);
					}
				}
		} finally {
			actor.dispose();
		}
	}
);

test('finisher ribbons track the foot, clear on a cancel and hold still during hitstop', () => {
	const f = createMatch('rostam', 'zahak').fighters[0];
	const { action, move, motion } = technique('rostam', 'in', 'kick')!;
	const rig = createFighter('rostam', driver);
	const fx = new Trails();
	const wake = new WeaponWake();
	const trail = fx.root.children.find(
		(o) => o instanceof Mesh && o.material instanceof ShaderMaterial
	) as Mesh<BufferGeometry, ShaderMaterial>;
	function draw(tick: number, step: 1 | 3) {
		Object.assign(f, { action, move, chainStep: step, technique: motion });
		f.progress = tick / (move.startup + move.active + move.recovery);
		f.time = tick / FPS;
		rig.pose(f);
		fx.begin(f.time, false, false);
		wake.draw(fx, f, rig.root, '#ff8e12');
		fx.end();
		return trail.geometry.drawRange.count;
	}
	try {
		const start = draw(move.startup - 6, 1);
		for (let tick = move.startup - 5; tick < move.startup; tick++) draw(tick, 1);
		const first = draw(move.startup, 1);
		expect(first).toBeGreaterThan(start);
		expect(draw(move.startup, 1)).toBe(first);
		expect(draw(move.startup - 6, 3)).toBe(start);
		for (let tick = move.startup - 5; tick < move.startup; tick++) draw(tick, 3);
		expect(draw(move.startup, 3)).toBeGreaterThan(first);
	} finally {
		fx.dispose();
		rig.dispose();
	}
});

test('each school emits finite, bounded finish geometry in both orientations', () => {
	const fx = new Trails();
	const trail = fx.root.children.find(
		(o) => o instanceof Mesh && o.material instanceof ShaderMaterial
	) as Mesh<BufferGeometry, ShaderMaterial>;
	const motions = new Set<Motion>();
	try {
		for (const id of ids) {
			for (const bearing of bearings)
				for (const key of buttons) {
					const strike = technique(id, bearing, key);
					if (strike) motions.add(strike.motion);
				}
			for (const side of [-1, 1]) {
				fx.begin(0.4, false, false);
				fx.origin(0.53, side);
				finishImpact(fx, id, '#79cbff', 1.35, 0.4);
				fx.end();
				expect(trail.visible).toBe(true);
				expect(trail.geometry.drawRange.count).toBeLessThan(24000);
				const pos = trail.geometry.getAttribute('position');
				for (let i = 0; i < trail.geometry.drawRange.count / 6; i += 19)
					expect(Math.hypot(pos.getX(i), pos.getY(i), pos.getZ(i))).toBeLessThan(5);
			}
		}
		expect(motions.size).toBe(12);
	} finally {
		fx.dispose();
	}
});
