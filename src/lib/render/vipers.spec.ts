import { readFileSync } from 'node:fs';
import { Box3, Mesh, Texture, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { expect, test } from 'vitest';
import { createMatch } from '../game/combat';
import { moves } from '../game/moves';
import { createFighter } from './fighter';
import { viperPair } from './vipers';

async function pair() {
	const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
	loader.register(() => ({
		name: 'EXT_texture_webp',
		loadTexture: () => Promise.resolve(new Texture())
	}));
	const file = readFileSync('static/models/zahak-viper.glb');
	const mount = viperPair((await loader.parseAsync(new Uint8Array(file).buffer, '')).scene);
	let snakes!: ReturnType<typeof mount>;
	const actor = createFighter('zahak', (root) => {
		const vipers = mount(root.children[0]);
		snakes = vipers;
		return { sync() {}, vipers, dispose: () => vipers.dispose() };
	});
	const [king, rival] = createMatch('zahak', 'rostam').fighters;
	const get = (name: string) => actor.root.getObjectByName(name) as Mesh;
	return { actor, snakes, king, rival, get };
}

test('Zahak anchors both vipers at rest and bites on the right beat, range and side', async () => {
	const { actor, snakes, king, rival, get } = await pair();
	const lead = get('lead viper'),
		rear = get('rear viper');
	const rest = new Vector3();
	try {
		snakes.rest();
		expect(lead.geometry).toBe(rear.geometry);
		expect(lead.morphTargetInfluences).not.toBe(rear.morphTargetInfluences);
		for (const head of [lead, rear]) {
			const { position } = get(head.name + ' neck').geometry.attributes;
			// The first ring is sewn inside the jaw and the last buried
			// under the mantle. Both must be present even before a tick.
			const anchor = new Vector3(head === lead ? 22 : -22, 165, -9);
			expect(rest.fromBufferAttribute(position, 0).distanceTo(head.position)).toBeLessThan(10);
			expect(rest.fromBufferAttribute(position, position.count - 1).distanceTo(anchor)).toBeCloseTo(
				8.45,
				1
			);
			expect(head.position.y).toBeGreaterThan(175);
		}
		for (const facing of [-1, 1] as const) {
			king.facing = facing;
			king.x = 0;
			for (const gap of [1.18, 2.46, 4.25]) {
				rival.x = gap * facing;
				for (const action of ['special', 'super'] as const) {
					const move = moves.zahak[action];
					king.action = action;
					const span = move.startup + move.active + move.recovery;
					const range = Math.min(move.reach, gap);
					king.time += 1;
					king.progress = move.startup / span;
					actor.pose(king, 1, rival);
					for (const head of action === 'super' ? [rear, lead] : [lead]) {
						if (action === 'super' && head === lead) {
							expect(lead.position.x).toBeLessThan(rear.position.x);
							king.progress = (move.startup + move.interval!) / span;
							king.time += move.interval! / 60;
							actor.pose(king, 1, rival);
						}
						actor.root.updateMatrixWorld(true);
						const bounds = new Box3().setFromObject(head, true);
						const reach = facing > 0 ? bounds.max.x : -bounds.min.x;
						expect(reach).toBeGreaterThan(range - 0.24);
						expect(reach).toBeLessThan(range - 0.05);
						expect(head.morphTargetInfluences?.[0]).toBeGreaterThan(0.7);
					}
				}
			}
		}
	} finally {
		actor.dispose();
	}
	expect(actor.root.getObjectByName('lead viper')).toBeUndefined();
	expect(actor.root.getObjectByName('rear viper neck')).toBeUndefined();
});

test('The serpent coils clear both bracers and the crown during attacks and recovery', async () => {
	const { actor, king, rival, get } = await pair();
	const skull = get('head');
	const point = new Vector3(),
		tip = new Vector3(),
		center = new Vector3();
	const coils = ['rear', 'lead'].map((prefix) => ({
		stem: get(prefix + ' viper neck').geometry.attributes.position,
		hand: get(prefix + ' fist')
	}));
	let closest = Infinity,
		brow = Infinity;
	try {
		for (const action of ['punch', 'weapon', 'forward', 'down', 'super'] as const) {
			king.action = action;
			rival.x = king.x + (action === 'super' ? 3.65 : 1.18);
			for (let i = 0; i <= 24; i++) {
				king.time += i ? 1 / 30 : 1;
				king.progress = i / 24;
				actor.pose(king, 1, rival);
				tip.set(0, 18, 0).applyQuaternion(skull.quaternion).add(skull.position);
				for (const { stem, hand } of coils) {
					center.set(0, -7, 0).applyQuaternion(hand.quaternion).add(hand.position);
					for (let j = 0; j < stem.count; j++) {
						point.fromBufferAttribute(stem, j);
						closest = Math.min(
							closest,
							point.distanceToSquared(center),
							point.distanceToSquared(hand.position)
						);
						brow = Math.min(brow, point.distanceToSquared(tip));
					}
				}
			}
		}
		expect(Math.sqrt(closest)).toBeGreaterThan(7.5);
		expect(Math.sqrt(brow)).toBeGreaterThan(17);
	} finally {
		actor.dispose();
	}
});
