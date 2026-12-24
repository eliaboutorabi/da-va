import {
	BufferAttribute,
	BufferGeometry,
	CubicBezierCurve3,
	DataTexture,
	DynamicDrawUsage,
	LinearFilter,
	LinearMipmapLinearFilter,
	MathUtils,
	Mesh,
	MeshStandardMaterial,
	type Object3D,
	Quaternion,
	RepeatWrapping,
	SRGBColorSpace,
	Vector3
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { fighterAsset } from './asset';

const { lerp, smoothstep } = MathUtils;

// A small periodic relief map gives each scale a catching edge as the
// spine flexes. The wider shields on the belly continue the gold throat.
function scales() {
	const width = 384,
		height = 256,
		n = width * height;
	const pigment = new Uint8Array(n * 4),
		normal = new Uint8Array(n * 4);
	const relief = new Float32Array(n);
	for (let i = 0; i < n; i++) {
		const u = ((i % width) + 0.5) / width,
			v = (Math.floor(i / width) + 0.5) / height;
		const column = Math.floor(u * 14),
			side = 2 * Math.abs(((u * 14) % 1) - 0.5);
		const ventral = column >= 5 && column < 9;
		const curve = ventral ? (u - 0.5) ** 2 * 36 : side * side * 0.58 + (column % 2) * 0.5;
		const row = v * 8 - curve;
		const f = row - Math.floor(row);
		const noise = 0.5 + 0.5 * Math.sin(i * 67.9111 + Math.sin(i * 0.315) * 753);
		const sheen =
			(0.75 + 0.4 * noise) *
			(0.56 + 0.44 * smoothstep(f, 0.02, 0.48)) *
			(1 - 0.68 * smoothstep(f, 0.81, 1)) *
			(ventral ? 1 : 1 - 0.34 * side ** 3);
		const edge = Math.exp(-((f - 0.11) ** 2) * 380) * (0.26 + 0.87 * noise);
		const mottle = 0.82 + 0.18 * Math.cos(2 * Math.PI * (u * 39 + v * 8 + noise * 0.35));
		const k = 4 * i;
		pigment[k] = (ventral ? 137 : 62) * sheen * mottle + 103 * edge;
		pigment[k + 1] = (ventral ? 71 : 51) * sheen * mottle + 58 * edge;
		pigment[k + 2] = (ventral ? 32 : 57) * sheen * mottle + 23 * edge;
		pigment[k + 3] = normal[k + 3] = 255;
		relief[i] =
			(0.78 + 0.22 * f) *
				smoothstep(f, 0, 0.15) *
				(1 - 0.56 * smoothstep(f, 0.45, 0.995)) *
				(ventral ? 1 : 0.99 - 0.68 * side * side) +
			noise * 0.087;
	}
	for (let i = 0; i < n; ++i) {
		const a = (relief[(i + n - 1) % n] - relief[(i + 1) % n]) * 2.2;
		const b = (relief[(i + n - width) % n] - relief[(i + width) % n]) * 2.2;
		const l = 127 / Math.hypot(a, b, 1);
		normal[4 * i] = 128 + a * l;
		normal[4 * i + 1] = 128 + b * l;
		normal[4 * i + 2] = 128 + l;
	}
	function tile(data: Uint8Array<ArrayBuffer>) {
		const texture = new DataTexture(data, width, height);
		texture.wrapS = texture.wrapT = RepeatWrapping;
		texture.magFilter = LinearFilter;
		texture.minFilter = LinearMipmapLinearFilter;
		texture.generateMipmaps = true;
		texture.needsUpdate = true;
		return texture;
	}
	const map = tile(pigment);
	map.colorSpace = SRGBColorSpace;
	return new MeshStandardMaterial({
		map,
		normalMap: tile(normal),
		roughness: 0.46,
		metalness: 0.23
	});
}

const rows = 48,
	sides = 20,
	stride = sides + 1;
const circle = Array.from({ length: stride }, (_, i) => {
	const angle = (i / sides) * 2 * Math.PI;
	return { sin: Math.sin(angle), cos: Math.cos(angle) };
});

// Work from the jaw back toward the shoulder. Parallel transport keeps
// the gold underbelly facing the same side through an S bend or a lunge.
function neck() {
	const geometry = new BufferGeometry();
	function buffer(name: string, size: number) {
		const attribute = new BufferAttribute(new Float32Array((rows + 1) * stride * size), size);
		attribute.setUsage(DynamicDrawUsage);
		geometry.setAttribute(name, attribute);
		return attribute;
	}
	const position = buffer('position', 3),
		normal = buffer('normal', 3),
		uv = buffer('uv', 2);
	const triangles: number[] = [];
	for (let i = 0; i < rows; i++)
		for (let j = 0; j < sides; j++) {
			const k = i * stride + j;
			triangles.push(k, k + stride, k + 1, k + 1, k + stride, k + stride + 1);
		}
	geometry.setIndex(triangles);
	const curve = new CubicBezierCurve3();
	const tangent = new Vector3(),
		previousTangent = new Vector3(),
		up = new Vector3(),
		across = new Vector3();
	const point = new Vector3(),
		last = new Vector3(),
		rotation = new Quaternion();
	function sweep(head: Mesh, coil: number) {
		up.set(0, 1, 0).applyQuaternion(head.quaternion);
		previousTangent.set(1, 0, 0).applyQuaternion(head.quaternion);
		let length = 0;
		for (let i = 0; i <= rows; i++) {
			const t = 1 - i / rows,
				u = 1 - t;
			curve.getPoint(t, point);
			// Ease the coil off at the shoulder and the throat. Its
			// derivative vanishes at both ends so the seam stays closed.
			const wave = 2 * t - 1;
			point.x += coil * 16 * t * t * u * u * wave;
			if (i > 0) length += last.distanceTo(point);
			last.copy(point);
			tangent
				.set(0, 0, 0)
				.addScaledVector(curve.v0, -u * u)
				.addScaledVector(curve.v1, u * u - 2 * t * u)
				.addScaledVector(curve.v2, 2 * t * u - t * t)
				.addScaledVector(curve.v3, t * t);
			tangent.x += coil * (32 / 3) * t * u * (t * u - wave * wave);
			tangent.normalize();
			up.applyQuaternion(rotation.setFromUnitVectors(previousTangent, tangent));
			across.crossVectors(tangent, up);
			previousTangent.copy(tangent);
			const r = 6.95 + 1.5 * u * u - 0.8 * Math.sin(t * Math.PI);
			for (let j = 0; j <= sides; j++) {
				const { sin, cos } = circle[j];
				const x = up.x * cos + across.x * sin,
					y = up.y * cos + across.y * sin,
					z = up.z * cos + across.z * sin;
				const k = i * stride + j;
				position.setXYZ(k, point.x + x * r, point.y + y * r, point.z + z * r);
				normal.setXYZ(k, x, y, z);
				uv.setXY(k, j / sides, -length / 27);
			}
		}
		position.needsUpdate = normal.needsUpdate = uv.needsUpdate = true;
	}
	return { geometry, curve, sweep };
}

function serpent(source: Mesh, material: MeshStandardMaterial, side: number, body: Object3D) {
	const { geometry, curve, sweep } = neck();
	const head = source.clone(),
		stem = new Mesh(geometry, material);
	const near = side < 0;
	const torso = body.getObjectByName('torso')!;
	const skull = body.getObjectByName('head')!;
	const hand = body.getObjectByName(near ? 'rear fist' : 'lead fist')!;
	const probe = new Vector3(),
		knuckles = new Vector3();
	head.name = near ? 'rear viper' : 'lead viper';
	stem.name = head.name + ' neck';
	stem.castShadow = stem.receiveShadow = head.castShadow = head.receiveShadow = true;
	stem.frustumCulled = false;
	body.add(stem, head);
	const { v0: root, v1: bow, v2: bend, v3: end } = curve;
	// Keep the tongue and the coil on the outside of the solved
	// gauntlet. Feather the edge to avoid a jump as the wrist passes.
	function clearance(point: Vector3, centre: Vector3, radius: number) {
		const r = radius * radius - (point.x - centre.x) ** 2 - (point.y - centre.y) ** 2;
		if (r <= 0) return 0;
		return Math.max(0, Math.sqrt(r) + side * (point.z - centre.z)) * smoothstep(r, 0, 144);
	}
	function place(pitch: number, yaw: number, closure: number, coil: number, guard = true) {
		head.rotation.set(0, yaw, pitch, 'YZX');
		head.morphTargetInfluences![0] = closure;
		if (guard) {
			knuckles.set(0, -7, 0).applyQuaternion(hand.quaternion).add(hand.position);
			// Sample both the snout and the first ring of the throat.
			probe.set(9, -3, 0).applyQuaternion(head.quaternion).add(head.position);
			const snout = Math.max(clearance(probe, knuckles, 24), clearance(probe, hand.position, 22));
			probe.set(-8, 0, 0).applyQuaternion(head.quaternion).add(head.position);
			const throat = Math.max(clearance(probe, knuckles, 22), clearance(probe, hand.position, 19));
			head.position.z -= side * Math.min(29, Math.max(snout, throat));
		}
		end.set(-5, 0, 0).applyQuaternion(head.quaternion).add(head.position);
		bend
			.set(-Math.min(47, root.distanceTo(end) * 0.59), 0, 0)
			.applyQuaternion(head.quaternion)
			.add(end);
		if (guard) {
			// Cubic basis of the first control point. Move only the bow,
			// leaving the shoulder attachment and strike point intact.
			let offset = 0;
			for (let i = 2; i <= 20; i++) {
				const t = i / 24,
					u = 1 - t;
				curve.getPoint(t, probe);
				probe.x += coil * 16 * t * t * u * u * (2 * t - 1);
				offset = Math.max(
					offset,
					Math.max(clearance(probe, knuckles, 21), clearance(probe, hand.position, 19)) /
						(3 * t * u * u)
				);
			}
			bow.z -= side * Math.min(offset, 44);
		}
		sweep(head, coil);
	}
	function rest() {
		root.set(side * 22, 165, -9);
		bow.set(side * 55, 164, -21);
		head.position.set(side * 54, 198, -1);
		place(-0.15, side === -1 ? -2.39 : -0.75, 0.16, -side * 4, false);
	}
	function move(
		start: Vector3,
		t: number,
		attack: number,
		low: number,
		lift: number,
		fall: number,
		salute: number,
		wind: number,
		bloom: number,
		target?: Vector3
	) {
		const bite = Math.max(near ? 0 : attack, lift);
		const phase = side * 2.5 + t * 2.6;
		const sway = 3 * Math.sin(phase),
			rise = 3.8 * Math.sin(phase * 0.85);
		root
			.set(side * 3, 1, -6)
			.applyQuaternion(torso.quaternion)
			.add(start);
		const aim = head.position;
		// Keep the leading coil clear of the king's brow in profile
		// as the torso twists away from the opponent.
		const extension = near ? -24 : Math.max(40, skull.position.x + 57 - root.x);
		aim.set(
			root.x + extension + sway - 5 * wind + side * 6 * salute,
			root.y + (near ? 43 : 46) + rise + 8 * salute + 9 * wind,
			root.z - side * (22 + sway)
		);
		const reach = target?.x ?? (lift ? 365 : 267);
		const closeRange = near ? 0 : 1 - smoothstep(reach, 118, 172);
		aim.x -= 6 * closeRange;
		aim.y += 10 * closeRange;
		aim.x = lerp(aim.x, reach - 36, bite);
		aim.y = lerp(aim.y, (target?.y ?? 146) + (near ? 10 : -9), bite);
		// Swing around raised wrists on wind-up and recovery.
		aim.z = lerp(aim.z, -side * 14, bite) - side * (24 * Math.sin(Math.PI * bite) + 18 * bloom);
		aim.x = lerp(aim.x, Math.min(reach, 155) - (near ? 48 : 34), low);
		aim.y = lerp(aim.y, near ? 50 : 33, low);
		aim.x = lerp(aim.x, Math.min(reach, 152) - (near ? 41 : 32), bloom);
		aim.y = lerp(aim.y, near ? 214 : 190, bloom);
		aim.x = lerp(aim.x, root.x + 10, fall);
		aim.y = lerp(aim.y, root.y + 68, fall);
		aim.z = lerp(aim.z, -side * 35, fall);
		// The rear viper clears the crown on the first bite of a
		// super. The second one passes under its arch.
		bow.set(
			root.x + (near ? -47 : extension * 0.93) * (1 - fall),
			root.y + rise + (near ? 154 : 49) * bite - 80 * bloom - 48 * low + 35 * fall,
			root.z - side * ((near ? 27 : 53) + (near ? 21 : 0) * bite + 17 * (low + bloom))
		);
		const pitch =
			lerp(-0.17 + rise * 0.018, near ? -0.27 : -0.12, bite) -
			0.24 * low +
			0.92 * bloom +
			0.2 * fall;
		const yaw =
			lerp(near ? -0.12 : -0.16, -side * 0.18, bite) + sway * 0.036 - side * 0.35 * salute;
		const close = 0.26 + 0.19 * Math.sin(t * 3.8 + side);
		place(
			pitch,
			yaw,
			lerp(close * (1 - wind), 0.88 * bite ** 3, Math.max(bite, bloom, low)) + 0.42 * fall,
			(near ? 16 : 2) * (1 - Math.max(bite, low, bloom, fall))
		);
	}
	function dispose() {
		stem.removeFromParent();
		head.removeFromParent();
		geometry.dispose();
	}
	return { move, rest, dispose };
}

export function viperPair(scene: Object3D) {
	const subject = scene.getObjectByName('Viper');
	if (
		!(subject instanceof Mesh) ||
		!(subject.material instanceof MeshStandardMaterial) ||
		!subject.morphTargetInfluences
	)
		throw new Error('Invalid viper mesh');
	const source = subject as Mesh<BufferGeometry, MeshStandardMaterial>;
	const material = source.material;
	const skin = scales();
	let users = 0;
	return (body: Object3D) => {
		const rear = serpent(source, skin, -1, body),
			lead = serpent(source, skin, 1, body);
		users++;
		return {
			move(side: number, ...args: Parameters<typeof rear.move>) {
				(side < 0 ? rear : lead).move(...args);
			},
			rest() {
				rear.rest();
				lead.rest();
			},
			dispose() {
				rear.dispose();
				lead.dispose();
				if (--users !== 0) return;
				source.geometry.dispose();
				material.dispose();
				skin.dispose();
				for (const texture of new Set([
					skin.map,
					skin.normalMap,
					material.map,
					material.normalMap,
					material.roughnessMap,
					material.metalnessMap
				]))
					texture?.dispose();
			}
		};
	};
}

export async function loadVipers() {
	const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
	const response = await fetch(fighterAsset('models/zahak-viper.glb'), {
		signal: AbortSignal.timeout(15000)
	});
	if (!response.ok) throw new Error('Could not load viper: ' + response.status);
	return viperPair((await loader.parseAsync(await response.arrayBuffer(), '')).scene);
}
