import { PerspectiveCamera, Vector3 } from 'three';
import { expect, test } from 'vitest';
import { createMatch, step } from '../game/combat';
import { practicePair } from '../game/training';
import { neutral } from '../game/types';
import { ARENA_FOV, Director, lensDistance, type Shot } from './direction';
import { createFighter } from './fighter';

function aim(camera: PerspectiveCamera, { size, yaw, elevation, x, y }: Shot['duel']) {
	const horizontal = Math.sqrt((size * lensDistance) ** 2 - elevation ** 2);
	camera.position.set(x + horizontal * Math.sin(yaw), y + elevation, horizontal * Math.cos(yaw));
	camera.lookAt(x, y, 0);
	camera.updateMatrixWorld();
}

test.each([0, 1] as const)(
	'player %s can launch, juggle and knock down without losing either fighter',
	(side) => {
		const game = practicePair('rostam', 'zahak');
		const models = game.fighters.map((f) =>
			createFighter(f.id, () => ({ sync() {}, dispose() {} }))
		);
		const point = new Vector3();
		const cameras = [0.49, 390 / 590, 1, 16 / 9, 19.5 / 9].map((aspect) => ({
			director: new Director(),
			camera: new PerspectiveCamera(ARENA_FOV, aspect),
			previous: null as Shot['duel'] | null,
			turn: 0,
			lowest: Infinity,
			farthest: 0
		}));
		try {
			const actor = game.fighters[side];
			const target = game.fighters[1 - side];
			const body = models[1 - side].root.getObjectByName('head')!.parent!;
			let catches = 0;
			for (let tick = 0; tick < 170; tick++) {
				const before = body.rotation.z;
				const count = target.juggles;
				const player = {
					...neutral(),
					punch: tick === 0 || (game.freeze === 2 && actor.combo < 5)
				};
				step(game, side ? [neutral(), player] : [player, neutral()]);
				for (const [i, model] of models.entries()) {
					const f = game.fighters[i];
					model.root.position.set(f.x, f.y, 0);
					model.pose(f, 1, game.fighters[1 - i]);
				}
				if (target.juggles > count) {
					// Re-contact resets hitstun but the opponent must keep rotating
					// toward the floor, including on the last airborne strike.
					expect(target.progress).toBe(0);
					expect(body.rotation.z).toBeGreaterThanOrEqual(before);
					expect(body.rotation.z).toBeGreaterThan(0.15);
					expect(body.rotation.z - before).toBeLessThan(0.18);
					// The cross and shovel hook follow the falling body. The
					// spark should land at the striking wrist, not above it.
					const hit = game.events.find((event) => event.type === 'hit' || event.type === 'heavy')!;
					const hand = actor.action === 'cross' ? 'lead fist' : 'rear fist';
					models[side].root.getObjectByName(hand)!.getWorldPosition(point);
					expect(Math.hypot(point.x - hit.x, point.y - hit.y)).toBeLessThan(0.18);
					catches++;
				}
				for (const view of cameras) {
					const { director, camera, previous } = view;
					for (const event of game.events) director.event(event, game);
					const shot = director.frame(game, false, camera.aspect, true).duel;
					if (tick % 19 === 0)
						expect(director.frame(game, false, camera.aspect, true).duel).toEqual(shot);
					view.turn = Math.max(view.turn, actor.facing * shot.yaw);
					view.lowest = Math.min(view.lowest, shot.elevation);
					if (previous) {
						// A new reaction during a fall must not snap the lens.
						expect(Math.abs(1 - shot.size / previous.size)).toBeLessThan(0.08);
						expect(Math.abs(shot.yaw - previous.yaw)).toBeLessThan(0.06);
					}
					aim(camera, shot);
					for (const model of models)
						for (const joint of ['head', 'lead boot', 'rear boot']) {
							model.root.getObjectByName(joint)!.getWorldPosition(point).project(camera);
							view.farthest = Math.max(view.farthest, Math.abs(point.x), Math.abs(point.y));
						}
					view.previous = shot;
				}
			}
			expect(catches).toBe(2);
			for (const view of cameras) {
				expect(view.turn).toBeGreaterThan(0.45);
				expect(view.lowest).toBeLessThan(0);
				expect(view.previous!.elevation).toBeCloseTo(0.68, 2);
				expect(view.farthest).toBeLessThan(0.89);
			}
		} finally {
			for (const model of models) model.dispose();
		}
	}
);

test('touch framing leaves both lower corners clear at the bell', () => {
	const game = createMatch('rostam', 'zahak');
	game.phase = 'fight';
	const camera = new PerspectiveCamera(ARENA_FOV, 640 / 360);
	const director = new Director();
	aim(camera, director.frame(game, false, camera.aspect, true).duel);
	for (const f of game.fighters) {
		const heel = new Vector3(f.x - 0.52 * f.facing, 0.08, 0.16).project(camera);
		expect(Math.abs(heel.x)).toBeLessThan(0.56);
	}
});

test('reduced motion keeps the combat angle fixed and suppresses the impact push', () => {
	const game = practicePair('kaveh', 'anahita');
	const director = new Director();
	const still = new Director();
	let contact = false;
	for (let frame = 0; frame < 54; frame++) {
		step(game, [{ ...neutral(), punch: frame === 0, down: frame === 0 }, neutral()]);
		for (const event of game.events) director.event(event, game);
		const shot = director.frame(game, true);
		if (shot.impact) contact = true;
		expect(shot.duel).toEqual(still.frame(game, true).duel);
		expect(shot.duel.yaw).toBe(0);
		expect(shot.duel.elevation).toBe(0.68);
	}
	expect(contact).toBe(true);
});

test('an impact has one small recoil and settles even when a frame is redrawn', () => {
	const game = practicePair('rostam', 'zahak');
	const director = new Director();
	const start = director.frame(game, false).duel;
	game.frame++;
	director.event({ type: 'heavy', side: 0, x: 0, y: 1 }, game);
	const height: number[] = [];
	for (let tick = 0; tick < 16; tick++, game.frame++) {
		const shot = director.frame(game, false).duel;
		expect(director.frame(game, false).duel).toEqual(shot);
		height.push(shot.y);
	}
	const peak = Math.max(...height);
	expect(peak).toBeGreaterThan(start.y);
	expect(peak - start.y).toBeLessThan(0.02);
	expect(height.at(-1)).toBeCloseTo(start.y, 5);
	for (let i = height.indexOf(peak) + 1; i < height.length; i++)
		expect(height[i]).toBeLessThanOrEqual(height[i - 1]);
});

test('the lens follows a sustained advance but ignores rapid changes of guard', () => {
	const game = practicePair('kaveh', 'barbad');
	const director = new Director();
	const start = director.frame(game, false).duel.yaw;
	const fighter = game.fighters[0];
	for (let tick = 0; tick < 60; tick++) {
		game.frame++;
		fighter.moving = tick % 8 < 4 ? 1 : -1;
		expect(Math.abs(director.frame(game, false).duel.yaw - start)).toBeLessThan(0.03);
	}
	fighter.moving = 1;
	for (let tick = 0; tick < 36; tick++) {
		game.frame++;
		director.frame(game, false);
	}
	expect(director.frame(game, false).duel.yaw - start).toBeGreaterThan(0.12);
});

test('a counterattack eases the orbit back across the duel', () => {
	const game = practicePair('kaveh', 'gordafarid');
	const director = new Director();
	let yaw = director.frame(game, false).duel.yaw;
	for (let tick = 0; tick < 37; tick++) {
		game.frame++;
		if (tick === 0 || tick === 15) {
			const side = tick === 0 ? 0 : 1;
			director.event({ type: 'heavy', side, x: 0, y: 1 }, game);
		}
		const next = director.frame(game, false).duel.yaw;
		expect(Math.abs(next - yaw)).toBeLessThan(0.06);
		yaw = next;
		if (tick === 14) expect(yaw).toBeGreaterThan(0.4);
	}
	expect(yaw).toBeLessThan(-0.15);
});

test.each([0, 1] as const)(
	'the throw cut arcs toward player %s without a reverse swing',
	(side) => {
		const game = practicePair('rostam', 'zahak');
		const director = new Director();
		const player = game.fighters[side];
		let previous = director.frame(game, false).duel.yaw * player.facing;
		const start = previous;
		game.frame++;
		director.event({ type: 'heavy', side, action: 'throw', x: 0, y: 1 }, game);
		for (let tick = 0; tick < 12; tick++, game.frame++) {
			const shot = director.frame(game, false);
			const yaw = (shot.duel.yaw + (shot.yaw - shot.duel.yaw) * shot.weight) * player.facing;
			expect(yaw).toBeGreaterThanOrEqual(previous);
			expect(yaw - previous).toBeLessThan(0.08);
			previous = yaw;
		}
		expect(previous - start).toBeGreaterThan(0.25);
	}
);
