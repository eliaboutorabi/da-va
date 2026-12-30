/**
 * Bake the CC0 Godot XR right hand into local-space targets.
 * Run with Node 24 from the project root using `node scripts/hands/bake.ts`.
 * Source, authorship and license are documented alongside this script.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { Quaternion, SkinnedMesh, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// Three dispatches download progress even for the embedded glTF data URI.
if (!globalThis.ProgressEvent) Object.defineProperty(globalThis, 'ProgressEvent', { value: Event });
const raw = readFileSync(new URL('./hand_r.gltf', import.meta.url), 'utf8');
const { scene } = await new GLTFLoader().parseAsync(raw, '');
const skinned = scene.getObjectByName('mesh_Hand_R');
if (!(skinned instanceof SkinnedMesh)) throw new Error('Expected the Godot XR Tools right hand.');
scene.updateMatrixWorld();
const hand = skinned as SkinnedMesh;
const geo = hand.geometry;
const { position, normal } = geo.attributes;
const joints = hand.skeleton.bones;
const bind = joints.map((bone) => bone.quaternion.clone());

// Map the XR wrist to centimetres in the fighter rig. Knuckles face -Y and
// the fingers curl toward +Z, with the thumb on the negative X edge.
const toHand = (p: Vector3) => p.set(-p.y * 100 - 0.86, p.z * 100 - 1.1, -p.x * 100);
const toXR = (v: Vector3) => v.set(-v.z, -v.x, v.y);
const point = (index: number) => toHand(joints[index].getWorldPosition(new Vector3()));
const vectors = (start: number) => point(start + 1).sub(point(start));
const intoPalm = new Vector3(0, 0, 1);
const digits = [6, 11, 16, 21];
const roots = [1, ...digits];
const fingertips = roots.map((i) => i + 2);
// Keep only the palm and the three articulating joints of each digit.
// Skin indices and weights fit in eight bytes per surviving vertex.
const nodes = roots.flatMap((i) => [i, i + 1, i + 2]);
const pivots: number[] = [];

// Weld UV seams before deriving normals. Keep the source index of each
// surviving point so the same skin weights drive every target.
const lookup = new Map<string, number>();
const kept: number[] = [];
const tags: number[] = [];
const remap = Array.from({ length: position.count }, (_, i) => {
	const p = new Vector3().fromBufferAttribute(position, i);
	const key = p
		.toArray()
		.map((v) => Math.round(v * 1e6))
		.join(',');
	const found = lookup.get(key);
	if (found !== undefined) return found;
	const index = kept.length;
	lookup.set(key, index);
	kept.push(i);
	toHand(p);
	const n = new Vector3().fromBufferAttribute(normal, i);
	n.set(-n.y, n.z, -n.x);
	const nail = fingertips.some((joint, j) => {
		const axis = vectors(joint).normalize();
		const dorsal = j === 0 ? new Vector3(-1, 0, 0) : intoPalm.clone().negate();
		dorsal.addScaledVector(axis, -dorsal.dot(axis)).normalize();
		const d = p.clone().sub(point(joint + 1));
		const along = d.dot(axis);
		const across = d.dot(axis.cross(dorsal));
		return n.dot(dorsal) > 0.49 && Math.abs(across) < 0.69 && along > -1.22 && along < 0.48;
	});
	const knuckle = digits.some((j) => p.distanceTo(point(j)) < 1.62 && n.z < -0.52);
	tags.push(nail ? 1 : knuckle ? 2 : 0);
	return index;
});
const indices = Array.from(geo.index!.array, (n) => remap[n]);
const bare = indices.length;
// Keep the optional signet and talons at the end of the index buffer.
// Characters select the features they wear with a single draw call.
function tube(layers: number, segments: number, label: number) {
	const base = tags.length;
	for (let layer = 0; layer < layers; layer++) {
		for (let i = 0; i < segments; i++) {
			tags.push(label);
			if (!layer) continue;
			const a = base + (layer - 1) * segments + i;
			const b = base + (layer - 1) * segments + ((i + 1) % segments);
			indices.push(a, b, a + segments, b, b + segments, a + segments);
		}
	}
}
const facets = 16,
	slices = 8,
	rings = 5;
const bevel = [0.92, 1.17, 1.21, 1.17, 0.92];
tube(bevel.length, facets, 4);
const signet = indices.length;
for (let finger = 0; finger < fingertips.length; finger++) tube(rings, slices, 3);

const skinIndex = new Uint8Array(tags.length * 4);
const skinWeight = new Uint8Array(tags.length * 4);
for (const [v, source] of kept.entries()) {
	let total = 0;
	for (let k = 0; k < 4; k++) {
		const bone = geo.attributes.skinIndex.getComponent(source, k);
		// Each terminal marker follows its distal joint. Palm, wrist
		// and the four fixed metacarpals remain on the rigid base.
		const slot = nodes.indexOf(fingertips.includes(bone - 1) ? bone - 1 : bone) + 1;
		skinIndex[4 * v + k] = slot;
		const before = Math.round(total * 255);
		total += geo.attributes.skinWeight.getComponent(source, k);
		skinWeight[4 * v + k] = Math.round(total * 255) - before;
	}
	if (Math.round(total * 255) !== 255) throw Error('Incomplete finger weights');
}
for (let v = kept.length; v < tags.length; v++) {
	const talon = Math.floor((v - kept.length - bevel.length * facets) / (rings * slices));
	skinIndex[4 * v] = nodes.indexOf(talon < 0 ? 16 : fingertips[talon]) + 1;
	skinWeight[4 * v] = 255;
}

function aim(index: number, direction: Vector3) {
	const bone = joints[index];
	const turn = new Quaternion().setFromUnitVectors(
		toXR(vectors(index)).normalize(),
		toXR(direction).normalize()
	);
	const parent = bone.parent!.getWorldQuaternion(new Quaternion());
	const world = bone.getWorldQuaternion(new Quaternion());
	bone.quaternion.copy(parent.invert()).multiply(turn).multiply(world);
	bone.updateMatrixWorld(true);
}

// Each finger follows three headings from the knuckle out to the tip.
// A digit's second and last angle are absolute (not added to its parent).
type Shape = {
	thumb: number[][];
	angles: number[] | number[][];
	splay: number[];
};
const poses = {
	fist: {
		thumb: [
			[-1.61, -3.72, 2.03],
			[2.18, -2.44, 1.76],
			[2.89, -0.37, -0.52]
		],
		angles: [82, 165, 224],
		splay: [0.05, 0, -0.042, -0.081]
	},
	curl: {
		thumb: [
			[-2.8, -2.3, 1.9],
			[-1.14, -3.29, 1.97],
			[0.72, -2.3, 1.95]
		],
		angles: [23, 61, 90],
		splay: [-0.1, -0.03, 0.05, 0.15]
	},
	open: {
		thumb: [
			[-3.33, -2.91, 0.95],
			[-2.28, -3.56, 0.54],
			[-0.8, -2.7, 0.7]
		],
		angles: [-5, 8, 21],
		splay: [-0.24, -0.04, 0.17, 0.36]
	},
	grip: {
		thumb: [
			[-1.5, -2.63, 3.06],
			[0.91, -3.53, 1.87],
			[2.77, -1.33, -0.6]
		],
		angles: [52, 117, 181],
		splay: [-0.02, 0, 0.01, 0.04]
	},
	// Track a second point along the closing arc. Blending straight to
	// the fist would shorten the fingertips as they wrap into the palm.
	coil: {
		thumb: [
			[-2.46, -3.2, 2.32],
			[0.69, -2.96, 2.64],
			[2.54, -1.29, 0.91]
		],
		angles: [54, 112, 158],
		splay: [-0.032, 0, 0.009, 0.053]
	},
	// A two-finger seal, a soft wrist, a hunting claw and a truly loose
	// hand. Curl increases toward the little finger of a relaxed hand.
	seal: {
		thumb: [
			[-2.7, -2.6, 1.7],
			[-0.9, -3, 2.5],
			[1.2, -1.95, 1.5]
		],
		angles: [
			[-3, 3, 9],
			[1, 8, 18],
			[42, 106, 152],
			[51, 126, 172]
		],
		splay: [-0.085, 0, 0.075, 0.17]
	},
	silk: {
		thumb: [
			[-3.1, -2.7, 1.2],
			[-1.9, -3.5, 1.32],
			[-0.55, -2.9, 0.75]
		],
		angles: [
			[-4, 7, 14],
			[5, 18, 24],
			[11, 33, 46],
			[1, 18, 26]
		],
		splay: [-0.15, -0.025, 0.084, 0.285]
	},
	claw: {
		thumb: [
			[-3.6, -1.7, 2.1],
			[-1.9, -2.5, 2.7],
			[1.2, -1.1, 2.68]
		],
		angles: [
			[-12, 31, 86],
			[-6, 34, 91],
			[0, 49, 98],
			[12, 61, 113]
		],
		splay: [-0.34, -0.07, 0.18, 0.46]
	},
	loose: {
		thumb: [
			[-2.83, -3, 1.67],
			[-1.6, -3.75, 1.84],
			[0.08, -2.3, 1.9]
		],
		angles: [
			[13, 31, 50],
			[19, 48, 66],
			[25, 58, 78],
			[31, 65, 89]
		],
		splay: [-0.09, 0, 0.064, 0.15]
	}
} satisfies Record<string, Shape>;
function pose(name: keyof typeof poses) {
	const { thumb, angles, splay }: Shape = poses[name];
	joints.forEach((b, i) => b.quaternion.copy(bind[i]));
	scene.updateMatrixWorld();
	for (const [i, dir] of thumb.entries()) aim(1 + i, new Vector3().fromArray(dir));
	for (const [i, start] of digits.entries()) {
		// Each digit curls independently at the knuckle and both finger joints.
		const straight = angles as number[];
		const arc = Array.isArray(angles[i]) ? angles[i] : straight;
		for (const [j, angle] of arc.entries()) {
			const extra = name === 'grip' ? -i * 4 : name === 'fist' ? i * 2 : i * 3.2;
			const pitch = ((angle + (arc === straight ? extra : 0)) * Math.PI) / 180;
			aim(start + j, new Vector3(splay[i], -Math.cos(pitch), Math.sin(pitch)));
		}
	}
	const out = new Int16Array(tags.length * 3);
	const size = new Vector3(1.23, 1.04, 1.23);
	for (const i of nodes)
		pivots.push(...point(i).multiply(size).multiplyScalar(1024).round().toArray());
	for (const [i, source] of kept.entries()) {
		const p = new Vector3().fromBufferAttribute(position, source);
		hand.applyBoneTransform(source, p);
		toHand(p);
		p.multiply(size);
		// Recess the flat XR wrist cap inside the lining, even when a palm
		// strike bends the whole hand back and exposes its underside.
		if (p.y > -1.6) {
			const t = Math.min(1, (p.y + 1.6) / 2.6);
			p.z *= 1 - 0.74 * t * t;
			p.x = (p.x + 0.68) * (1 - 0.32 * t * t) - 0.68;
			p.y *= 1 - 0.25 * t;
		}
		if (name === 'grip') {
			// Conform the glove to the wrapped cylindrical handle, including
			// the little finger at the end of its shorter metacarpal.
			const radius = Math.hypot(p.y + 7, p.z - 3);
			if (radius < 2.45) {
				p.y = ((p.y + 7) * 2.45) / radius - 7;
				p.z = ((p.z - 3) * 2.45) / radius + 3;
			}
		}
		out.set(p.multiplyScalar(1024).round().toArray(), i * 3);
	}
	let vertex = kept.length;
	// A gold ring seated around the proximal phalanx of the ring finger.
	const axis = vectors(16).normalize();
	const up = new Vector3(0, -axis.z, axis.y).normalize();
	const across = axis.clone().cross(up).normalize();
	const base = point(16);
	for (const [layer, radius] of bevel.entries()) {
		const center = base.clone().addScaledVector(axis, 1.22 + 0.22 * layer);
		for (let i = 0; i < facets; i++) {
			const angle = (2 * Math.PI * i) / facets;
			const p = center
				.clone()
				.addScaledVector(up, Math.cos(angle) * radius)
				.addScaledVector(across, Math.sin(angle) * radius * 0.9);
			out.set(p.multiply(size).multiplyScalar(1024).round().toArray(), 3 * vertex++);
		}
	}
	// Curl the claws with the distal joints and tuck them inside a fist.
	for (const end of fingertips) {
		const tip = point(end + 1);
		const forward = vectors(end).normalize();
		const dorsal = end === 3 ? new Vector3(-1, 0, 0) : new Vector3(0, -forward.z, forward.y);
		const width = forward.clone().cross(dorsal).normalize();
		dorsal.crossVectors(width, forward);
		const length = name === 'fist' || name === 'grip' ? 1.3 : name === 'coil' ? 1.95 : 3.52;
		for (let layer = 0; layer < rings; layer++) {
			const t = layer / (rings - 1);
			const radius = 0.7 * (1 - t ** 1.4) + 0.023;
			const center = tip
				.clone()
				.addScaledVector(forward, t * length - 0.89)
				.addScaledVector(dorsal, 0.4 - t * t * 0.19 * length);
			for (let i = 0; i < slices; i++) {
				const angle = (2 * Math.PI * i) / slices;
				const p = center
					.clone()
					.addScaledVector(dorsal, Math.cos(angle) * radius * 0.63)
					.addScaledVector(width, Math.sin(angle) * radius);
				out.set(p.multiply(size).multiplyScalar(1024).round().toArray(), 3 * vertex++);
			}
		}
	}
	return out;
}

// Four counts, shared indices, labels, positions and pivots (1/1024 cm),
// then the shared joint indices and weights.
const blocks = [
	new Uint16Array([tags.length, indices.length, bare, signet]),
	Uint16Array.from(indices),
	Uint16Array.from(tags),
	pose('fist'),
	pose('curl'),
	pose('open'),
	pose('grip'),
	pose('seal'),
	pose('silk'),
	pose('claw'),
	pose('loose'),
	pose('coil'),
	Int16Array.from(pivots),
	skinIndex,
	skinWeight
];
const data = Buffer.concat(blocks.map((block) => Buffer.from(block.buffer)));
writeFileSync(new URL('../../src/lib/render/hand.bin', import.meta.url), data);
console.log(
	`Baked ${tags.length} vertices, ${indices.length / 3} triangles, ${data.length} bytes.`
);
