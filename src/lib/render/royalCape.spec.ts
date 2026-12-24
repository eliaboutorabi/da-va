import { Group, Mesh, Texture, Vector3 } from 'three';
import { expect, test } from 'vitest';
import { createMatch } from '../game/combat';
import { royalCape } from './royalCape';

function mount(elbow?: Group) {
	const body = new Group(),
		spine = new Group();
	if (elbow) body.add(elbow);
	spine.matrix.makeRotationY(0.75).setPosition(0, 99, 0);
	const cape = royalCape(body, body, spine, new Texture());
	const mesh = body.getObjectByName('Zahak cape') as Mesh;
	const position = mesh.geometry.attributes.position;
	const point = (i: number) => new Vector3().fromBufferAttribute(position, i);
	return { body, spine, cape, position, point };
}

test('The hem responds to a dash, freezes on hitstop and resets when Zahak turns', () => {
	const { body, cape, position, point } = mount();
	const [actor] = createMatch('zahak', 'rostam').fighters;
	cape.sync(actor);
	const pinned = point(0);
	const hem = position.count - 1;
	const start = point(hem);
	for (let tick = 0; tick < 8; tick++) {
		actor.time += 1 / 60;
		actor.x += 0.09;
		cape.sync(actor);
	}
	expect(point(0).distanceTo(pinned)).toBeLessThan(0.01);
	const extended = point(hem);
	expect(extended.distanceTo(start)).toBeGreaterThan(10);
	cape.sync(actor);
	expect(point(hem)).toEqual(extended);
	actor.facing = -1;
	cape.sync(actor);
	const fresh = mount();
	fresh.cape.sync(actor);
	expect(point(hem)).toEqual(fresh.point(hem));
	fresh.cape.dispose();
	cape.dispose();
	expect(body.children).toHaveLength(0);
});

test('The hem lands on the stage throughout the fall and the cloth stays still when down', () => {
	const { body, spine, cape, point, position } = mount();
	const [actor] = createMatch('zahak', 'rostam').fighters;
	spine.matrix.makeRotationY(1.49).setPosition(0, 99, 0);
	actor.action = 'ko';
	let lowest = Infinity;
	for (let tick = 0; tick <= 20; tick++) {
		const fall = tick / 20;
		body.rotation.z = 1.55 * fall;
		body.position.y = 26 * fall + 29 * Math.sin(Math.PI * fall);
		body.updateMatrix();
		actor.time += 1 / 60;
		cape.sync(actor);
		for (let i = 0; i < position.count; i += 3) {
			lowest = Math.min(lowest, point(i).applyMatrix4(body.matrix).y);
		}
	}
	expect(lowest).toBeGreaterThan(0);
	expect(lowest).toBeLessThan(5);
	const rest = point(position.count - 1);
	actor.time += 1 / 60;
	cape.sync(actor);
	expect(point(position.count - 1)).toEqual(rest);
	cape.dispose();
});

test('The lead elbow can draw back in the opening salute without piercing the cloth', () => {
	const elbow = new Group();
	elbow.name = 'lead forearm';
	elbow.position.set(0, 125, -35);
	const { cape, position, point } = mount(elbow);
	const [actor] = createMatch('zahak', 'rostam').fighters;
	cape.sync(actor);
	let nearest = Infinity;
	for (let i = 0; i < position.count; i++)
		nearest = Math.min(nearest, point(i).distanceTo(elbow.position));
	expect(nearest).toBeGreaterThan(11);
	cape.dispose();
});
