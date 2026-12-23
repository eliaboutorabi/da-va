import {
	BufferAttribute,
	BufferGeometry,
	Color,
	Float32BufferAttribute,
	Mesh,
	Uint8BufferAttribute,
	type MeshPhongMaterial
} from 'three';
import type { FighterId } from '../game/types';
import { palettes } from './costume';
import { bakeOcclusion } from './occlusion';
import packed from './hand.bin?url&inline';

// One packed mesh shared by both fighters. See scripts/hands for the
// weighted CC0 source mesh and the four baked finger articulations.
const bytes = Uint8Array.from(atob(packed.slice(packed.indexOf(',') + 1)), (c) => c.charCodeAt(0));
const [vertices, indices, bare, signet] = new Uint16Array(bytes.buffer, 0, 4);
const triangles = new Uint16Array(bytes.buffer, 8, indices);
const labels = new Uint16Array(bytes.buffer, 8 + indices * 2, vertices);
const start = labels.byteOffset + labels.byteLength;
function target(index: number) {
	const points = new Int16Array(bytes.buffer, start + vertices * 6 * index, vertices * 3);
	const geometry = new BufferGeometry();
	geometry.setIndex(new BufferAttribute(triangles, 1));
	geometry.setAttribute(
		'position',
		new Float32BufferAttribute(
			Float32Array.from(points, (v) => v / 1024),
			3
		)
	);
	geometry.computeVertexNormals();
	// Bake dimples and creases per pose so light returns between the
	// fingers when a fist opens.
	geometry.setAttribute(
		'color',
		new Float32BufferAttribute(new Float32Array(vertices * 3).fill(1), 3)
	);
	bakeOcclusion(geometry);
	return geometry.attributes;
}
const [closed, curl, open, grip] = [0, 1, 2, 3].map(target);
const enamel: Partial<Record<FighterId, string>> = {
	zahak: '#351624',
	akvan: '#eed1b0',
	simurgh: '#b58e36',
	ezhdeha: '#c46a34',
	manticore: '#d9ac74',
	rudabeh: '#8f1536',
	'fatemeh-khanum': '#ba1849',
	sudabeh: '#771325',
	'div-e-sepid': '#b5d2e2'
};

export function handMesh(id: FighterId, hammer: boolean, material: MeshPhongMaterial) {
	const claws = ['div-e-sepid', 'zahak', 'akvan', 'simurgh', 'manticore', 'ezhdeha'].includes(id);
	const jeweled = [
		'sudabeh',
		'ibn-sina',
		'anahita',
		'jamshid',
		'rudabeh',
		'fatemeh-khanum'
	].includes(id);
	const count = claws ? indices : jeweled ? signet : bare;
	// Exclude unused ornaments from the vertex buffers and pose bounds.
	const size = claws ? vertices : labels.indexOf(jeweled ? 3 : 4);
	const select = (attribute: typeof closed.position) =>
		new Float32BufferAttribute(attribute.array.subarray(0, size * 3), 3);

	const glove = id === 'kaveh';
	const skin = new Color(glove ? '#59301e' : palettes[id].skin);
	const nail = glove
		? skin
		: enamel[id]
			? new Color(enamel[id])
			: skin.clone().lerp(new Color('#ffc8ac'), 0.32);
	const knuckle = glove ? new Color('#a17b51') : skin.clone().multiplyScalar(1.08);
	const metal = new Color(id === 'anahita' ? '#e0edf2' : '#f6bb55');
	const tones = [skin, nail, knuckle, nail, metal];
	const colors = new Float32Array(size * 3);
	const finish = new Uint8Array(size);
	for (let i = 0; i < size; i++) {
		const tag = labels[i];
		tones[tag].toArray(colors, i * 3);
		if (tag === 4 || (glove && tag === 2)) finish[i] = 2;
		else if (!glove && !(enamel[id] && (tag === 1 || tag === 3))) finish[i] = 1;
	}
	function shaded(target: typeof closed) {
		const color = select(target.color);
		for (let i = 0; i < size; i++) {
			const ao = 0.5 + 0.5 * color.getX(i);
			color.setXYZ(i, ao * colors[i * 3], ao * colors[i * 3 + 1], ao * colors[i * 3 + 2]);
		}
		return color;
	}
	const base = hammer ? grip : closed;
	const shape = new BufferGeometry();
	shape.setIndex(new BufferAttribute(triangles.subarray(0, count), 1));
	shape.setAttribute('position', select(base.position));
	shape.setAttribute('normal', select(base.normal));
	shape.setAttribute('color', shaded(base));
	shape.setAttribute('finish', new Uint8BufferAttribute(finish, 1));

	if (!hammer) {
		shape.morphAttributes.position = [select(curl.position), select(open.position)];
		shape.morphAttributes.normal = [select(curl.normal), select(open.normal)];
		shape.morphAttributes.color = [shaded(curl), shaded(open)];
	}
	const mesh = new Mesh(shape, material);
	mesh.castShadow = true;
	mesh.receiveShadow = true;
	return mesh;
}
