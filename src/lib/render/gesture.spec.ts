import { Group, Mesh, Vector3 } from 'three';
import { expect, test } from 'vitest';
import { createMatch, FPS, SUPER_FREEZE } from '../game/combat';
import { basics } from '../game/moves';
import { ids } from '../game/types';
import { createFighter } from './fighter';
import { makeHands } from './gesture';

test.each(ids)('%s articulates through contact, freezes during hitstop and recovers', (id) => {
	const actor = createFighter(id, () => ({ sync() {}, dispose() {} }));
	const hands = new Group();
	const rig = makeHands(id, hands);
	const [hero, rival] = createMatch(id, 'rostam').fighters;
	const weapon = actor.root.getObjectByName('weapon')!;
	const drink = actor.root.getObjectByName('cup');
	const sides = ([-1, 1] as const).map((s) => {
		const name = s === -1 ? 'rear ' : 'lead ';
		const wrist = actor.root.getObjectByName(name + 'fist')!;
		const arm = actor.root.getObjectByName(name + 'forearm')!;
		const fingers = rig.attach(s, arm, wrist);
		const mesh = hands.getObjectByName(name + 'fingers') as Mesh;
		const weights = mesh.morphTargetInfluences!;
		function sync() {
			const held = s === -1 && (weapon.visible || drink?.visible);
			fingers.pose(hero, held ? 1 : 0);
		}
		return { mesh, weights, sync };
	});
	const [rear, lead] = sides;
	const reach = new Vector3();
	const carriesCup = id === 'jamshid' || id === 'fatemeh-khanum';
	const palms = [
		'ibn-sina',
		'sudabeh',
		'rudabeh',
		'fatemeh-khanum',
		'anahita',
		'barbad',
		'jamshid'
	];
	const talons = ['akvan', 'div-e-sepid', 'ezhdeha', 'simurgh', 'manticore'];
	try {
		expect(rear.mesh.geometry).toBe(lead.mesh.geometry);
		expect(rear.mesh.scale.x).toBe(-lead.mesh.scale.x);
		expect(lead.weights).not.toBe(rear.weights);
		const contacts = new Set<string>();
		for (const action of ['punch', 'cross', 'uppercut'] as const) {
			const { startup, active, recovery } = basics[action];
			const duration = startup + active + recovery;
			const attacking = action === 'cross' || carriesCup ? lead : rear;
			for (let i = -15; i < duration; i++) {
				hero.action = i < 0 ? 'idle' : action;
				hero.time += 1 / FPS;
				hero.progress = Math.max(0, i / duration);
				actor.pose(hero, 1, rival);
				for (const h of sides) h.sync();
				if (i !== startup) continue;
				const { mesh, weights } = attacking;
				const frozen = [...weights];
				const before = mesh.quaternion.clone();
				attacking.sync();
				expect(weights).toEqual(frozen);
				expect(mesh.quaternion.angleTo(before)).toBeLessThan(1e-6);
				if (weights[2] === 1) contacts.add('grip');
				else if (weights[5] > 0.6) contacts.add('talons');
				else if (weights[1] > 0.55) {
					contacts.add('palm');
					reach.set(0, 0, 1).applyQuaternion(mesh.quaternion);
					expect(reach.x).toBeGreaterThan(0.57);
				} else {
					expect(weights.every((v) => v === 0)).toBe(true);
					contacts.add('knuckles');
				}
				if (carriesCup) expect(rear.weights[2]).toBe(1);
			}
		}
		if (palms.includes(id)) expect(contacts.has('palm')).toBe(true);
		if (talons.includes(id)) expect(contacts.has('talons')).toBe(true);
		if (id === 'kaveh') expect(contacts.has('grip')).toBe(true);
		expect(contacts.has('knuckles')).toBe(true);
		expect(lead.weights.some((v) => v > 0.05)).toBe(true);
	} finally {
		rig.dispose();
		actor.dispose();
	}
});

test.each(ids)('%s faces both relaxed palms inward in the standing gallery pose', (id) => {
	const root = new Group();
	const rig = makeHands(id, root);
	try {
		for (const side of [-1, 1] as const) {
			const hand = rig.attach(side, new Group(), new Group());
			const mesh = root.getObjectByName(side === -1 ? 'rear fingers' : 'lead fingers') as Mesh;
			const wrist = new Vector3(55 * side, 97, 6);
			const elbow = new Vector3(42 * side, 125, 2);
			hand.bind(wrist, elbow);
			const palm = new Vector3(0, 0, 1).applyQuaternion(mesh.quaternion);
			const thumb = new Vector3(-Math.sign(mesh.scale.x), 0, 0).applyQuaternion(mesh.quaternion);
			const distal = new Vector3(0, -1, 0).applyQuaternion(mesh.quaternion);
			expect(palm.x * side).toBeLessThan(-0.79);
			expect(thumb.z).toBeGreaterThan(0.92);
			expect(distal.angleTo(wrist.clone().sub(elbow))).toBeLessThan(0.12);
			expect(mesh.morphTargetInfluences![6]).toBeGreaterThan(0.7);
		}
	} finally {
		rig.dispose();
	}
});

test('Rostam chambers a closed rear fist and spreads his balancing hand on the frozen super clock', () => {
	const id = 'rostam';
	const actor = createFighter(id, () => ({ sync() {}, dispose() {} }));
	const hands = new Group();
	const rig = makeHands(id, hands);
	const [hero, rival] = createMatch(id, 'zahak').fighters;
	const sides = ([-1, 1] as const).map((s) => {
		const name = s < 0 ? 'rear ' : 'lead ';
		const wrist = actor.root.getObjectByName(name + 'fist')!;
		const fingers = rig.attach(s, actor.root.getObjectByName(name + 'forearm')!, wrist);
		const mesh = hands.getObjectByName(name + 'fingers') as Mesh;
		return { wrist, fingers, weights: mesh.morphTargetInfluences! };
	});
	try {
		hero.time = 1 / FPS;
		hero.action = 'super';
		for (let i = 0; i <= SUPER_FREEZE; i++) {
			actor.pose(hero, 1, rival, i / SUPER_FREEZE);
			for (const { fingers } of sides) fingers.pose(hero, 0);
		}
		const [rear, lead] = sides;
		expect(rear.wrist.position.y - lead.wrist.position.y).toBeGreaterThan(50);
		expect(lead.wrist.position.x - rear.wrist.position.x).toBeGreaterThan(80);
		expect(Math.max(...rear.weights)).toBeLessThan(0.05);
		expect(lead.weights[1]).toBeGreaterThan(0.75);
		const paused = lead.weights.slice();
		actor.pose(hero, 1, rival, 1);
		lead.fingers.pose(hero, 0);
		expect(lead.weights).toEqual(paused);
	} finally {
		rig.dispose();
		actor.dispose();
	}
});
