import { Line3, Vector3 } from 'three';
import { expect, test } from 'vitest';
import { createMatch, FPS, step } from '../game/combat';
import { neutral } from '../game/types';
import { basics } from '../game/moves';
import { createFighter, type Costume } from './fighter';
import { movementFits, templates } from './movement';

const fitted: Costume = () => ({ sync() {}, dispose() {} });
const women = ['gordafarid', 'rudabeh', 'anahita', 'sudabeh', 'fatemeh-khanum'] as const;

test('shared motion templates keep the prop hands free for their own constraints', () => {
	expect(new Set(Object.values(movementFits).map((f) => f.template))).toEqual(
		new Set(Object.keys(templates))
	);
	for (const id of ['jamshid', 'fatemeh-khanum', 'kaveh', 'barbad'] as const)
		expect(movementFits[id]?.rear).toBe(0);
	expect(movementFits.barbad?.lead).toBe(0);
});

test.each(women)('%s keeps the hands fluid through steps, a reversal and a guard change', (id) => {
	const model = createFighter(id, fitted);
	const match = createMatch(id, 'zahak');
	match.phase = 'fight';
	const [f, other] = match.fighters;
	f.x = -1.35;
	other.x = 1.23;
	const hands = ['lead fist', 'rear fist'].map((name) => {
		const hand = model.root.getObjectByName(name)!;
		return {
			hand,
			last: hand.position.clone(),
			rotation: hand.quaternion.clone(),
			speed: new Vector3()
		};
	});
	const velocity = new Vector3();
	let turn = 0,
		blockTurn = 0,
		acceleration = 0,
		maxStep = 0;
	try {
		for (let t = 0; t < 330; t++) {
			const input = neutral();
			input.right = (t >= 30 && t < 51) || (t >= 151 && t < 166);
			input.left = (t >= 73 && t < 100) || (t >= 166 && t < 193);
			input.block = t >= 225 && t < 311;
			input.down = t >= 265 && t < 298;
			step(match, [input, neutral()]);
			model.pose(f, 1, other);
			for (const { hand, last, rotation, speed } of hands) {
				velocity.subVectors(hand.position, last);
				if (t >= 10 && t < 215) {
					turn = Math.max(turn, hand.quaternion.angleTo(rotation));
					maxStep = Math.max(maxStep, velocity.length());
					acceleration = Math.max(acceleration, velocity.distanceTo(speed));
				}
				if (t >= 215) blockTurn = Math.max(blockTurn, hand.quaternion.angleTo(rotation));
				speed.copy(velocity);
				last.copy(hand.position);
				rotation.copy(hand.quaternion);
			}
			if (t % 13 === 0) {
				model.pose(f, 1, other);
				for (const { hand, last, rotation } of hands) {
					expect(hand.position.distanceTo(last)).toBeLessThan(0.0001);
					expect(hand.quaternion.angleTo(rotation)).toBeLessThan(0.0001);
				}
			}
		}
		// Local centimetres per tick at 60 Hz, angles in radians.
		expect(turn).toBeLessThan(0.11);
		expect(maxStep).toBeGreaterThan(1);
		expect(maxStep).toBeLessThan(2.8);
		expect(acceleration).toBeLessThan(2.8);
		expect(blockTurn).toBeLessThan(0.29);
	} finally {
		model.dispose();
	}
});

test.each(women)('%s keeps her lead wrist outside the rising shin', (id) => {
	const model = createFighter(id, fitted);
	const [f, rival] = createMatch(id, 'rostam').fighters;
	const joint = (name: string) => model.root.getObjectByName(name)!.position;
	const shin = new Line3(joint('rear shin'), joint('rear boot'));
	const hand = joint('lead fist');
	const closest = new Vector3();
	const { startup, active, recovery } = basics.roundhouse;
	const duration = startup + active + recovery;
	let clearance = Infinity;
	try {
		f.x = 0;
		for (const facing of [1, -1] as const)
			for (const gap of [1.1, 1.6, 2.4]) {
				f.facing = facing;
				rival.x = gap * facing;
				for (let tick = -16; tick < duration; tick++) {
					f.action = tick < 0 ? 'idle' : 'roundhouse';
					f.time += 1 / FPS;
					f.progress = Math.max(0, tick / duration);
					model.pose(f, 1, rival);
					if (tick >= 0)
						clearance = Math.min(
							clearance,
							shin.closestPointToPoint(hand, true, closest).distanceTo(hand)
						);
				}
			}
		expect(clearance).toBeGreaterThan(21);
	} finally {
		model.dispose();
	}
});
