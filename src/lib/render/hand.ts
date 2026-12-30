import {
	Bone,
	BufferAttribute,
	BufferGeometry,
	Color,
	DetachedBindMode,
	Float32BufferAttribute,
	Matrix4,
	Mesh,
	Skeleton,
	Uint8BufferAttribute,
	Vector3,
	type SkinnedMesh,
	type MeshPhongMaterial
} from 'three';
import type { FighterId } from '../game/types';
import { fits, gripAngle, handleRadius } from './hand-fit';
import { palettes } from './costume';
import { bakeOcclusion } from './occlusion';
import packed from './hand.bin?url&inline';

// One packed mesh shared by both fighters. See scripts/hands for the
// weighted CC0 source mesh and the baked finger articulations.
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

// The reconstructed bodies use the same topology as the procedural hands.
// Additional shapes keep the individual phalanges and signet on their arcs.
const [seal, silk, claw, loose, coil] = [4, 5, 6, 7, 8].map(target);
const jointCount = 15;
const knots = new Int16Array(bytes.buffer, start + vertices * 6 * 9, 9 * jointCount * 3);
const joints = knots.byteOffset + knots.byteLength;
// These offsets describe the moving centre of each joint in each of
// the existing shapes. Grip variants share the cylindrical grip pivots.
const jointOffsets = Float32Array.from(
	knots,
	(value, i) => (value - knots[i % (jointCount * 3)]) / 1024
);

export function articulatedHand(id: FighterId, tint: string, trim: string) {
	const talons = ['div-e-sepid', 'akvan', 'simurgh', 'ezhdeha', 'manticore'].includes(id);
	const ring = [
		'zahak',
		'sudabeh',
		'ibn-sina',
		'anahita',
		'jamshid',
		'rudabeh',
		'fatemeh-khanum',
		'barbad'
	].includes(id);
	const count = talons ? indices : ring ? signet : bare;
	const size = talons ? vertices : labels.indexOf(ring ? 3 : 4);
	const select = (attribute: typeof closed.position) =>
		new Float32BufferAttribute(attribute.array.subarray(0, size * 3), 3);
	const shape = new BufferGeometry();
	shape.setIndex(new BufferAttribute(triangles.subarray(0, count), 1));
	const tone = new Color(tint),
		jewel = new Color(trim),
		glove = id === 'kaveh';
	const nail = glove
		? tone
		: enamel[id]
			? new Color(enamel[id])
			: tone.clone().lerp(new Color('#ffcab2'), 0.2);
	const colors = [tone, nail, tone.clone().multiplyScalar(1.07), nail, jewel];
	const features = new Float32Array(size * 4);
	const pigment = new Float32Array(size * 3);
	const p = open.position;
	for (let i = 0; i < size; i++) {
		const label = labels[i];
		const x = p.getX(i),
			y = p.getY(i),
			z = p.getZ(i);
		features.set([x, y, z, label], i * 4);
		const groove =
			0.5 + 0.5 * Math.sin(x * 7 + y * 2 - 0.6 * z) * Math.sin(x * 4.7 - y * 1.2 + z * 8.1);
		const intensity = (0.87 + 0.13 * groove) * (1 - 0.28 * Math.max(0, 1 - Math.abs(y) / 3));
		colors[label].toArray(pigment, i * 3);
		for (let j = 0; j < 3; j++) pigment[i * 3 + j] *= intensity;
	}
	function paint(pose: typeof closed) {
		const c = select(pose.color);
		for (let i = 0; i < size; i++) {
			const ao = 0.12 + 0.88 * c.getX(i);
			c.setXYZ(i, ao * pigment[i * 3], ao * pigment[i * 3 + 1], ao * pigment[i * 3 + 2]);
		}
		return c;
	}
	shape.setAttribute('position', select(closed.position));
	shape.setAttribute('normal', select(closed.normal));
	shape.setAttribute('color', paint(closed));
	shape.setAttribute(
		'facing',
		new Float32BufferAttribute(
			Float32Array.from({ length: size }, (_, i) => open.normal.getZ(i)),
			1
		)
	);
	shape.setAttribute('anatomy', new Float32BufferAttribute(features, 4));
	shape.setAttribute(
		'skinIndex',
		new BufferAttribute(new Uint8Array(bytes.buffer, joints, size * 4), 4)
	);
	shape.setAttribute(
		'skinWeight',
		new BufferAttribute(new Uint8Array(bytes.buffer, joints + vertices * 4, size * 4), 4, true)
	);
	const gestures = [curl, open, grip, seal, silk, claw, loose, coil];
	shape.morphAttributes.position = gestures.map((g) => select(g.position));
	shape.morphAttributes.normal = gestures.map((g) => select(g.normal));
	shape.morphAttributes.color = gestures.map(paint);
	// A thrust lays the shaft diagonally across the hand. Bake the two
	// opposed grips once in the character's dimensions. Rotate about
	// the leather wrap, tapering to zero at the wrist seam.
	const [sx, sy, sz] = fits[id].size;
	const radius = handleRadius(id);
	for (const sign of [0, 1, -1]) {
		const a = sign * gripAngle;
		const points = select(grip.position);
		for (let i = 0; i < points.count; i++) {
			const x = points.getX(i) * sx,
				y = (points.getY(i) + 7) * sy,
				z = (points.getZ(i) - 3) * sz;
			const r = Math.max(0.01, Math.hypot(y, z));
			const scale = Math.min(1, Math.max(0, (6 - r / sy) / 3.55));
			const adjust =
				1 +
				(radius / Math.max(2.45 * Math.min(sy, sz), r) - 1) *
					Math.min(1, Math.max(0, (3.25 - r / Math.max(sy, sz)) / 0.8));
			const turn = a * Math.min(1, Math.max(0, (-points.getY(i) - 0.4) / 4.2));
			const c = Math.cos(turn),
				s = Math.sin(turn);
			const tight = 1 + (adjust - 1) * scale;
			points.setXYZ(
				i,
				(x * c - y * tight * s) / sx,
				(x * s + y * tight * c) / sy - 7,
				(z * tight) / sz + 3
			);
		}
		const pose = new BufferGeometry().setIndex(shape.index).setAttribute('position', points);
		pose.computeVertexNormals();
		const index = sign === 0 ? 2 : sign > 0 ? 8 : 9;
		shape.morphAttributes.position[index] = points;
		shape.morphAttributes.normal[index] = pose.attributes.normal;
		shape.morphAttributes.color[index] = shape.morphAttributes.color[2];
	}
	shape.computeBoundingSphere();
	return shape;
}

// Skin after the morph targets. A bend rotates around the current
// knuckle, even halfway between two poses. The detached skeleton is
// local to the palm, so both the mirroring and the nonuniform width of
// each character's hand apply equally to the nails, rings and fingers.
export function fingerRig(hand: SkinnedMesh) {
	const bones = Array.from({ length: jointCount + 1 }, () => new Bone());
	const skeleton = new Skeleton(bones);
	hand.bindMode = DetachedBindMode;
	hand.bind(skeleton, new Matrix4());
	hand.boundingSphere = hand.geometry.boundingSphere!.clone();
	hand.boundingSphere.radius += 5;
	const center = new Vector3(),
		shift = new Vector3();
	const pivot = new Float32Array(jointCount * 3);
	const local = new Matrix4(),
		turn = new Matrix4();
	const weights = hand.morphTargetInfluences!;
	function reset() {
		for (const bone of bones) bone.matrixWorld.identity();
	}
	function flex(angles: Float32Array, fan: number) {
		for (let j = 0; j < pivot.length; j++) pivot[j] = knots[j] / 1024;
		for (let i = 0; i < weights.length; i++) {
			if (!weights[i]) continue;
			const offset = (i < 8 ? i + 1 : 3) * pivot.length;
			for (let j = 0; j < pivot.length; j++) pivot[j] += weights[i] * jointOffsets[offset + j];
		}
		for (let i = 0; i < jointCount; i++) {
			const finger = Math.floor(i / 3),
				link = i % 3;
			const parent = bones[link ? i : 0].matrixWorld;
			const bend = angles[i];
			// Flexion is toward the palm. The thumb opposes the
			// fingers, rotating inwards across the heel of the hand.
			if (!finger) local.makeRotationY(bend);
			else local.makeRotationX(-bend);
			if (!link) {
				const spread = finger ? (finger - 2.25) * fan : -fan;
				local.premultiply(turn.makeRotationZ(spread));
			}
			center.fromArray(pivot, i * 3);
			shift.copy(center).applyMatrix4(local).negate().add(center);
			local.setPosition(shift);
			bones[i + 1].matrixWorld.multiplyMatrices(parent, local);
		}
	}
	return { flex, reset, dispose: () => skeleton.dispose() };
}
