import { DynamicDrawUsage, Quaternion, Vector3, type Mesh } from 'three';
import { Sculpt, alloys, type V3 } from './sculpt';
import { gilt, giltLit, sin, cos, mix, quill, TAU, type Path } from './mythic-relief';

// The row of scales follows the local tangent of the tail. A second
// staggered row overlaps the seam before the next joint bends.
export function armor(
	links: Sculpt[],
	spine: Path,
	first: number,
	second: number,
	dragon: boolean
) {
	const forward = new Vector3(),
		up = new Vector3(),
		near = new Vector3();
	const shell = dragon ? '#382b2b' : '#332333';
	for (let j = 1; j < spine.length; j++) {
		const b = links[j <= first ? 0 : j <= second ? 1 : 2];
		const p = spine[j - 1],
			q = spine[j],
			r = q[3];
		forward.set(q[0] - p[0], q[1] - p[1], q[2] - p[2]).normalize();
		up.set(forward.y, -forward.x, 0).normalize();
		near.crossVectors(up, forward).normalize();
		const point = (u: number, h: number, a: number): V3 => {
			const radius = mix(p[3], r, u) * h;
			return [
				mix(p[0], q[0], u) + radius * (up.x * cos(a) + near.x * sin(a)),
				mix(p[1], q[1], u) + radius * (up.y * cos(a) + near.y * sin(a)),
				mix(p[2], q[2], u) + radius * (up.z * cos(a) + near.z * sin(a))
			];
		};
		const at = (u: number, w: number): Path[number] => [...point(u, 0, 0), mix(p[3], r, u) * w];
		b.sweep(
			shell,
			[at(-0.06, 1.02), at(0.12, 1.21), at(0.45, 1.27), at(0.92, 1.14), at(1.07, 0.98)],
			16,
			0.18
		);
		if (j === 1) {
			// The wide, chased collar is partly buried under the belt.
			b.sweep(
				dragon ? alloys.brassOld : alloys.court,
				[at(0.04, 1.04), at(0.28, 1.31), at(0.49, 1.37), at(0.64, 1.31)],
				20,
				0.12
			);
			b.sweep(dragon ? '#3a2924' : '#23203e', [at(0.29, 1.32), at(0.41, 1.41), at(0.56, 1.37)], 20);
			for (let n = 0; n < 15; n++) {
				const a = (TAU * n) / 15;
				const root = point(-0.1, 0.88, a),
					tip = point(0.62, 1.37, a + 0.08);
				quill(
					b,
					dragon ? '#544343' : n % 2 ? '#972d1d' : '#6b211e',
					root,
					tip,
					r * 0.24,
					[0, cos(a), sin(a)],
					undefined,
					1.7,
					0.45,
					0.45,
					6
				);
				b.oval(giltLit, point(0.4, 1.42, a), 0.72, 0.69, 0.7, 0, 5);
			}
		}
		if (dragon) {
			const palette = ['#4c3833', '#523f40', '#3f3538', '#5b4541'];
			for (let row = 0; row < 2; row++)
				for (let n = 0; n < 8; n++) {
					const a = (TAU * (n + 0.48 * row)) / 8;
					const begin = 0.5 * row + (j === 1 ? 0.31 : 0);
					const span = j === 1 ? 0.46 : 0.72;
					const normal: V3 = [
						up.x * cos(a) + near.x * sin(a),
						up.y * cos(a) + near.y * sin(a),
						up.z * cos(a) + near.z * sin(a)
					];
					const root = point(begin - 0.06, 1.08, a),
						tip = point(begin + span, 1.36, a);
					quill(
						b,
						palette[(n + 2 * j + row) % 4],
						root,
						tip,
						0.49 * r,
						normal,
						undefined,
						0.15 * r,
						0.33,
						0.1,
						6
					);
					if (n % 2 === 0) {
						const vein: Path = [];
						for (let k = 0; k <= 4; k++)
							vein.push([
								...point(
									begin + span * (0.62 + 0.31 * sin((Math.PI * k) / 4)),
									1.44,
									a + (k - 2) * 0.129
								),
								r * (k === 0 || k === 4 ? 0.008 : 0.026)
							]);
						b.sweep('#ce6434', vein, 4);
					}
				}
			// Recurved dorsal spines, with a warm edge on the leading ridge.
			const ridge: Path = [];
			for (let k = 0; k <= 5; k++) {
				const t = k / 5;
				ridge.push([
					...point(0.18 + 0.92 * t, 1.04 + 1.08 * (1 - (1 - t) ** 1.65), 0),
					r * (0.4 * (1 - t) + 0.012)
				]);
			}
			b.sweep('#9e542d', ridge, 8, 0.15);
			b.sweep(
				alloys.copper,
				ridge.slice(1).map(([x, y, z, r]) => [x, y, z + r * 0.93, r * 0.19]),
				5
			);
		} else {
			// The lion's plates tuck into each other like the segments of
			// a scorpion. Fine gilt borders run around the joint.
			for (let n = 0; n < 6; n++) {
				const a = (TAU * n) / 6;
				const root = point(0.02, 1.01, a),
					tip = point(1.055, 1.13, a);
				const normal: V3 = [
					up.x * cos(a) + near.x * sin(a),
					up.y * cos(a) + near.y * sin(a),
					up.z * cos(a) + near.z * sin(a)
				];
				quill(
					b,
					n % 2 ? '#352838' : '#452e33',
					root,
					tip,
					r * 0.69,
					normal,
					undefined,
					0.33 * r,
					0.24,
					0.25,
					7
				);
				quill(
					b,
					n % 2 ? gilt : alloys.brassOld,
					point(0.13, 1.4, a),
					point(0.82, 1.37, a),
					r * 0.18,
					normal,
					undefined,
					0.16 * r,
					0.22,
					0,
					6
				);
			}
			const rim: Path = [];
			for (let k = 0; k <= 36; k++) {
				const a = (k * TAU) / 36;
				rim.push([...point(0.12 + 0.12 * (1 - cos(6 * a)), 1.52, a), Math.min(0.59, r * 0.083)]);
			}
			b.sweep(gilt, rim, 6);
			b.sweep(alloys.brass, [at(0.8, 1.29), at(0.87, 1.35), at(0.96, 1.22)], 18, 0.1);
			b.sweep(giltLit, [at(0.83, 1.34), at(0.86, 1.38), at(0.89, 1.33)], 18);
		}
	}
}

// Skin the shared collar of adjacent links around the same hinge. Rotate
// about the socket instead of averaging positions, preserving volume
// through the tight bend of the scorpion's strike.
export function flexJoint(parent: Mesh, child: Mesh, socket: Vector3, from: Vector3, to: Vector3) {
	const tangent = new Vector3().subVectors(to, from).normalize();
	const delta = new Quaternion(),
		turn = new Quaternion(),
		point = new Vector3();
	const steps = 18;
	function bind(mesh: Mesh, adjacent: Mesh, sign: number) {
		const { position, normal } = mesh.geometry.attributes;
		const reference = position.array.slice(),
			axes = normal.array.slice();
		const batches = Array.from({ length: steps + 1 }, () => [] as number[]);
		for (let i = 0; i < position.count; i++) {
			point.fromBufferAttribute(position, i).sub(socket);
			if (point.lengthSq() > 23 * 23) continue;
			const t = Math.min(1, Math.max(0, 0.5 + (sign * point.dot(tangent)) / 33));
			const weight = Math.round(t * t * (3 - 2 * t) * steps);
			if (weight) batches[weight].push(i);
		}
		if ('setUsage' in position) position.setUsage(DynamicDrawUsage);
		if ('setUsage' in normal) normal.setUsage(DynamicDrawUsage);
		return () => {
			delta.copy(mesh.quaternion).invert().multiply(adjacent.quaternion);
			for (let j = 1; j <= steps; j++) {
				const batch = batches[j];
				if (!batch.length) continue;
				turn.identity().slerp(delta, j / steps);
				for (let k = 0; k < batch.length; k++) {
					const i = batch[k];
					point
						.fromArray(reference, 3 * i)
						.sub(socket)
						.multiply(mesh.scale)
						.applyQuaternion(turn)
						.divide(mesh.scale)
						.add(socket);
					position.setXYZ(i, point.x, point.y, point.z);
					point.fromArray(axes, 3 * i).applyQuaternion(turn);
					normal.setXYZ(i, point.x, point.y, point.z);
				}
			}
			position.needsUpdate = normal.needsUpdate = true;
		};
	}
	const before = bind(parent, child, 1),
		after = bind(child, parent, -1);
	return () => {
		before();
		after();
	};
}
