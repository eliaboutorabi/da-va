import { Vector3 } from 'three';
import { expect, test } from 'vitest';
import { createMatch, FPS, step } from '../game/combat';
import { basics } from '../game/moves';
import { ids, neutral } from '../game/types';
import { createFighter, type Costume } from './fighter';

const drivers: Costume = () => ({ sync() {}, dispose() {} });
const strikes = ['punch', 'cross', 'uppercut'] as const;

test.each(ids)(
	'%s drives the correct wrist through contact, holds in hitstop and withdraws',
	(id) => {
		const actor = createFighter(id, drivers);
		const [fighter, opponent] = createMatch(id, 'rostam').fighters;
		const cup = id === 'jamshid' || id === 'fatemeh-khanum';
		const rear = actor.root.getObjectByName('rear fist')!;
		const lead = actor.root.getObjectByName('lead fist')!;
		fighter.x = 0;
		opponent.x = 1.3;
		try {
			for (const action of strikes) {
				const { startup, active, recovery } = basics[action];
				const duration = startup + active + recovery;
				const [hand, cover] = cup || action === 'cross' ? [lead, rear] : [rear, lead];
				const impact = new Vector3();
				for (let tick = -6; tick <= duration; tick++) {
					fighter.action = tick < 0 ? 'idle' : action;
					fighter.progress = Math.max(0, tick / duration);
					fighter.time += 1 / FPS;
					actor.pose(fighter, 1, opponent);
					expect(cover.userData.strike).toBe(0);
					if (tick >= startup && tick < startup + active) {
						expect(hand.userData.strike).toBeCloseTo(1);
						if (tick === startup) {
							impact.copy(hand.position);
							expect(impact.x - cover.position.x).toBeGreaterThan(12);
							actor.pose(fighter, 1, opponent);
							expect(hand.position.distanceTo(impact)).toBeLessThan(0.001);
						}
					}
					if (action === 'uppercut' && tick === startup + active) {
						expect(hand.position.y - impact.y).toBeGreaterThan(27);
						expect(hand.position.x).toBeLessThan(impact.x);
					}
				}
				expect(hand.userData.strike).toBe(0);
			}
		} finally {
			actor.dispose();
		}
	}
);

test('Kaveh carries the hammer around his head on the way up and on the return', () => {
	const actor = createFighter('kaveh', drivers);
	const [fighter, opponent] = createMatch('kaveh', 'rostam').fighters;
	const head = actor.root.getObjectByName('head')!;
	const hammer = actor.root.getObjectByName('weapon')!;
	const knee = actor.root.getObjectByName('lead shin')!.position;
	let profile = Infinity,
		leg = Infinity;
	const center = new Vector3();
	fighter.x = 0;
	opponent.x = 1.2;
	let closest = Infinity;
	try {
		for (const action of strikes) {
			const { startup, active, recovery } = basics[action];
			const duration = startup + active + recovery;
			for (let tick = -6; tick <= duration; tick++) {
				fighter.action = tick < 0 ? 'idle' : action;
				fighter.progress = Math.max(0, tick / duration);
				fighter.time += 1 / FPS;
				actor.pose(fighter, 1, opponent);
				center.set(0, 39, 0).applyQuaternion(hammer.quaternion).add(hammer.position);
				closest = Math.min(closest, center.distanceTo(head.position));
				if (action === 'uppercut') {
					// A physically clear hammer can still hide the face
					// in the camera's side view during the rising blow.
					profile = Math.min(
						profile,
						Math.hypot(center.x - head.position.x, center.y - head.position.y)
					);
					leg = Math.min(leg, center.distanceTo(knee));
				}
			}
		}
		expect(closest).toBeGreaterThan(26);
		expect(profile).toBeGreaterThan(27);
		expect(leg).toBeGreaterThan(38);
	} finally {
		actor.dispose();
	}
});

test.each(ids)('%s pivots on the ball of the support foot through kick contact', (id) => {
	const actor = createFighter(id, drivers);
	const boot = actor.root.getObjectByName('lead boot')!;
	const point = new Vector3(),
		planted = new Vector3();
	let drift = 0;
	try {
		for (const side of [0, 1] as const)
			for (const action of ['kick', 'roundhouse'] as const) {
				const match = createMatch(id, id);
				match.phase = 'fight';
				const fighter = match.fighters[side];
				const opponent = match.fighters[1 - side];
				const { startup, active } = basics[action];
				for (let tick = -6; tick < startup + active; tick++) {
					const input = neutral();
					if (tick === 0) {
						input.kick = true;
						if (action === 'roundhouse') input[side ? 'left' : 'right'] = true;
					}
					step(match, side ? [neutral(), input] : [input, neutral()]);
					actor.pose(fighter, 1, opponent);
					if (tick < Math.ceil(startup * 0.45)) continue;
					expect(fighter.action).toBe(action);
					boot.localToWorld(point.set(0, -9.9, 12));
					point.x += fighter.x;
					if (tick === Math.ceil(startup * 0.45)) planted.copy(point);
					drift = Math.max(drift, point.distanceTo(planted));
				}
			}
		expect(drift).toBeLessThan(0.045);
	} finally {
		actor.dispose();
	}
});

test.each(ids)('%s brings the kicking boot around the supporting knee on both sides', (id) => {
	const actor = createFighter(id, drivers);
	const [fighter, opponent] = createMatch(id, 'rostam').fighters;
	const boot = actor.root.getObjectByName('rear boot')!;
	const knee = actor.root.getObjectByName('lead shin')!.position;
	const sole = new Vector3();
	let clearance = Infinity;
	try {
		fighter.x = 0;
		for (const facing of [1, -1] as const) {
			fighter.facing = facing;
			for (const gap of [1.2, 2.46]) {
				opponent.x = facing * gap;
				for (const action of ['kick', 'roundhouse'] as const) {
					const { startup, active, recovery } = basics[action];
					const duration = startup + active + recovery;
					for (let tick = -12; tick < duration; tick++) {
						fighter.action = tick < 0 ? 'idle' : action;
						fighter.progress = Math.max(0, tick / duration);
						fighter.time += 1 / FPS;
						actor.pose(fighter, 1, opponent);
						if (tick < 0) continue;
						sole.set(0, -8, 12).applyQuaternion(boot.quaternion).add(boot.position);
						clearance = Math.min(clearance, sole.distanceTo(knee));
					}
				}
			}
		}
		// Local centimetres. The divs have wider shins and longer feet.
		expect(clearance).toBeGreaterThan(id === 'div-e-sepid' || id === 'akvan' ? 38 : 28);
	} finally {
		actor.dispose();
	}
});

test.each(ids)('%s keeps the checking wrist outside the head and moves it continuously', (id) => {
	const actor = createFighter(id, drivers);
	const [fighter, opponent] = createMatch(id, 'rostam').fighters;
	const cup = id === 'jamshid' || id === 'fatemeh-khanum';
	const rear = actor.root.getObjectByName('rear fist')!;
	const lead = actor.root.getObjectByName('lead fist')!;
	const head = actor.root.getObjectByName('head')!;
	fighter.x = 0;
	opponent.x = 1.3;
	try {
		for (const action of [...strikes, 'kick', 'roundhouse'] as const) {
			const { startup, active, recovery } = basics[action];
			const duration = startup + active + recovery;
			const kick = action === 'kick' || action === 'roundhouse';
			const cover = !kick && (cup || action === 'cross') ? rear : lead;
			const previous = new Vector3();
			let travel = 0,
				clearance = Infinity;
			for (let tick = -6; tick <= duration; tick++) {
				fighter.action = tick < 0 ? 'idle' : action;
				fighter.progress = Math.max(0, tick / duration);
				fighter.time += 1 / FPS;
				actor.pose(fighter, 1, opponent);
				if (tick >= 0) {
					travel = Math.max(travel, previous.distanceTo(cover.position));
					clearance = Math.min(clearance, cover.position.distanceTo(head.position));
				}
				previous.copy(cover.position);
			}
			// The fast punching hand can travel further. The checking hand
			// should never leap a forearm length in one simulation tick.
			expect(travel, action).toBeLessThan(24);
			expect(clearance, action).toBeGreaterThan(25);
		}
	} finally {
		actor.dispose();
	}
});
