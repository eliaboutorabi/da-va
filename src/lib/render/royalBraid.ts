import {
	BufferGeometry,
	Color,
	DynamicDrawUsage,
	Float32BufferAttribute,
	MathUtils,
	Mesh,
	MeshStandardMaterial,
	Quaternion,
	Vector3,
	type Object3D
} from 'three';
import type { Motion } from './fighter';

const { sin, cos, PI } = Math;
const { clamp, damp, smoothstep } = MathUtils;
const steps = 192;
const spacing = 1.24;
const bands = [24, 60, 97, 134, 165];
const strands = ['#4b353a', '#382733', '#573d3f'];
const width = (at: number) =>
	0.77 - 0.32 * smoothstep(at, 42, 168) + 0.1 * smoothstep(at, 170, 182);

// Three locks cross alternately over and under each other. Compress them
// into a round bundle under each cuff, then release at the tassel.
function lock(at: number, index: number) {
	const band = Math.min(...bands.map((i) => Math.abs(i - at)));
	const free = smoothstep(band, 1, 14);
	const loose = smoothstep(at, bands[4], steps - 5);
	const scale = width(at) * (1 - smoothstep(at, steps - 15 - 3 * index, steps - 3 * index));
	const phase = (2 * PI * index) / 3;
	const twist = phase + Math.min(at, bands[4]) * ((2 * PI) / 58);
	const fullness = scale * (0.68 + 0.32 * free) * (0.31 + 0.69 * smoothstep(at, 3, 26));
	return {
		x: fullness * (6.8 * sin(twist) + loose * sin(phase + 5 * loose) * 6.8),
		z: fullness * (4.92 * sin(2 * twist) + loose * sin(phase + loose * 5) * 3.7),
		r: fullness * 7.7 * (1 - 0.26 * loose),
		light: 0.43 + 0.53 * free
	};
}

function weave() {
	const colors: number[] = [],
		indices: number[] = [];
	const radial: number[] = [],
		direction: number[] = [];
	const fiber: number[] = [];
	const sections = Array.from({ length: steps + 1 }, () => [] as number[]);
	const tint = new Color();
	function sweep(start: number, end: number, sides: number, path: typeof lock, index: number) {
		for (let i = start; i <= end; i++) {
			const { x, z, r, light } = path(i, index);
			const prev = path(Math.max(start, i - 1), index);
			const next = path(Math.min(end, i + 1), index);
			const stride = spacing * (i === start || i === end ? 1 : 2);
			const row = colors.length / 3;
			for (let j = 0; j <= sides; j++) {
				const a = (2 * PI * j) / sides;
				const cuff = index < 0;
				const comb = cuff ? 0 : 0.17 * sin(5 * a + i * 0.135) + 0.19 * sin(4 * a + i * 0.149);
				const u = cos(a + comb),
					v = sin(a + comb);
				const slope = (u * (next.x - prev.x) + v * (next.z - prev.z) + next.r - prev.r) / stride;
				const norm = 1 / Math.hypot(1, slope);
				const gain = cuff
					? light * (j % 2 ? 0.64 : 1.1)
					: light * (0.94 + 0.24 * cos(8 * a + index) + 0.26 * sin(5 * a + i * 0.15));
				tint.set(cuff ? '#d29853' : strands[index]).multiplyScalar(gain);
				colors.push(tint.r, tint.g, tint.b);
				fiber.push(j / sides, cuff ? -1 - (i - start) / 4 : i / steps);
				radial.push(x + r * cos(a), z + r * sin(a));
				direction.push(u * norm, slope * norm, v * norm);
				sections[i].push(row + j);
				if (i === end || j === sides) continue;
				const p = row + j,
					q = p + 1;
				indices.push(p, q, p + sides + 1, q, q + sides + 1, p + sides + 1);
			}
		}
	}
	for (let k = 0; k < 3; k++) {
		sweep(0, steps, 18, lock, k);
		// Loose filaments break up the silhouettes between the gold rings.
		for (const side of [-1, 1]) {
			sweep(
				4,
				steps,
				4,
				(i, index) => {
					const { x, z, r, light } = lock(i, index);
					const a = 1.5 * index + side * 1.5 + 0.05 * i + 0.33 * sin(0.2 * i + index);
					const edge =
						r *
						(0.94 + 0.24 * sin(i * 0.125 + index + side) * light + 0.2 * smoothstep(i, 165, 192));
					return { x: x + cos(a) * edge, z: z + sin(a) * edge, r: r * 0.058, light: 1.26 * light };
				},
				k
			);
		}
	}
	for (const at of bands) {
		sweep(
			at - 2,
			at + 2,
			36,
			(i) => {
				const edge = Math.abs(i - at);
				return {
					x: 0,
					z: 0,
					r: width(i) * [10.65, 11.1, 9.9][edge],
					light: [0.71, 1.4, 0.66][edge]
				};
			},
			-1
		);
	}
	const geometry = new BufferGeometry();
	const position = new Float32BufferAttribute(new Float32Array(colors.length), 3).setUsage(
		DynamicDrawUsage
	);
	const normal = new Float32BufferAttribute(new Float32Array(colors.length), 3).setUsage(
		DynamicDrawUsage
	);
	geometry.setAttribute('position', position);
	geometry.setAttribute('normal', normal);
	geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
	geometry.setAttribute('fiber', new Float32BufferAttribute(fiber, 2));
	geometry.setIndex(indices);
	return { geometry, position, normal, radial, direction, sections };
}

// Local centimetres, as on the fitted skeleton. Keep fixed-length links so the
// tip can trail a jump and spill along the floor on a crouch or knockdown.
export function royalBraid(body: Object3D, head: Object3D, torso: Object3D) {
	const { geometry, position, normal, radial, direction, sections } = weave();
	const material = new MeshStandardMaterial({
		vertexColors: true,
		roughness: 0.63,
		metalness: 0.03
	});
	// Longitudinal highlights on the locks share a shader with the chased cuffs.
	material.onBeforeCompile = (program) => {
		program.vertexShader =
			'attribute vec2 fiber; varying vec2 strand;\n' +
			program.vertexShader.replace(
				'#include <begin_vertex>',
				'#include <begin_vertex>\nstrand = fiber;'
			);
		program.fragmentShader =
			'varying vec2 strand;\n' +
			program.fragmentShader.replace(
				'#include <metalnessmap_fragment>',
				`
			#include <metalnessmap_fragment>
			if(strand.y < 0.) {
				vec2 cell = fract(vec2(strand.x*23., strand.y*2.))-0.5;
				float cut = abs(cell.x)+abs(cell.y);
				diffuseColor.rgb *= mix(0.38, 1.28, smoothstep(.05,.13,abs(cut-.31)));
				roughnessFactor=.36;
				metalnessFactor=.5;
			} else {
				float across = 6.283185*strand.x + .23*sin(23.*strand.y)+.07*sin(43.*strand.y + 6.283185*strand.x);
				float grain = .51 + .16*sin(16.*across) + .18*cos(34.*across) + .09*sin(59.*across);
				grain += .17*cos(8.*across);
				grain += .13*sin(111.*across)*(1.-smoothstep(.008,.031,fwidth(across)));
				grain = mix(grain, .5, smoothstep(.063,.29,fwidth(across)));
				diffuseColor.rgb *= .14+1.82*grain;
				roughnessFactor = .69-.39*grain;
			}
		`
			);
	};
	const braid = new Mesh(geometry, material);
	braid.name = 'Rudabeh braid';
	braid.castShadow = braid.receiveShadow = true;
	braid.frustumCulled = false;
	braid.userData.keepWithCostume = true;
	body.add(braid);
	// The simulation uses one joint for every six woven rings. Shape the
	// first links around the actual nape, then let the lower plait lag behind
	// the moving head. All points remain in a gravity-aligned frame.
	const stride = 6,
		count = steps / stride,
		length = spacing * stride;
	const points = () => Array.from({ length: count + 1 }, () => new Vector3());
	const rest = points(),
		nodes = points(),
		previous = points();
	const nape = new Quaternion(),
		rootAxis = new Vector3(),
		shoulder = new Vector3();
	const center = new Vector3(),
		tangent = new Vector3(),
		normalAxis = new Vector3(),
		across = new Vector3();
	const delta = new Vector3(),
		velocity = new Vector3();
	let facing = 0,
		load = 0,
		trail = 0,
		lastX = 0,
		lastFloor = 0,
		lastStep = 1 / 60;
	function sync(state: Motion, dt: number, drag: number, fall: number, lift: number, cast = 0) {
		const { time } = state;
		const reset = dt < 0 || dt > 0.1 || facing !== state.facing;
		if (!reset && dt === 0) return;
		if (reset) load = trail = 0;
		else {
			load = damp(load, drag + lift, 15, dt);
			trail = damp(trail, load, 5.6, dt);
		}
		facing = state.facing;
		braid.quaternion.copy(body.quaternion).invert();
		const scale = body.parent?.scale.y || 0.01;
		const floor = -body.position.y - (state.y ?? 0) / scale;
		const origin = ((state.x ?? 0) * facing) / scale + body.position.x;
		// Match the fitted Head joint. The scan's own locks extend down
		// the shoulder blades, so the braid starts underneath those locks.
		nape.copy(head.quaternion).slerp(torso.quaternion, 0.06);
		rest[0]
			.set(0, -9, -5.1)
			.applyQuaternion(nape)
			.add(head.position)
			.applyQuaternion(body.quaternion);
		rootAxis.set(0, -0.85, -0.52).applyQuaternion(nape).applyQuaternion(body.quaternion);
		shoulder
			.set(0, 48, -21.5)
			.applyQuaternion(torso.quaternion)
			.add(torso.position)
			.applyQuaternion(body.quaternion);
		const lean = clamp((head.position.x - torso.position.x - 5) / 78, 0, 0.67);
		for (let i = 1; i <= count; i++) {
			const t = (i - 0.5) / count;
			const wave = time * 2.45 - 7.5 * t;
			const flow =
				(0.13 * sin(wave) + 0.41 * MathUtils.lerp(load, trail, t) + 0.17 * lift) *
				smoothstep(t, 0.11, 0.66);
			const arc =
				0.37 +
				0.16 * cos(2 * PI * t) +
				0.5 * (1 - smoothstep(t, 0.04, 0.36)) +
				lean * 1.06 * (1 - smoothstep(t, 0.2, 0.7)) +
				flow;
			const drape = smoothstep(rest[i - 1].y - floor, 8, 36);
			const pitch =
				MathUtils.lerp(PI / 2, MathUtils.lerp(clamp(arc, -0.04, 1.76), 1.28, fall), drape) +
				1.28 * smoothstep(t, 0.84, 1);
			tangent
				.set(-sin(pitch), -cos(pitch), 0.1 * cos(time * 2.15 - 5 * t) * t + 0.18 * sin(5 * t - 0.6))
				.normalize();
			if (i <= 6) {
				delta.subVectors(shoulder, rest[i - 1]).normalize();
				tangent
					.lerp(delta, 1 - smoothstep(i, 2, 6))
					.lerp(rootAxis, 1 - smoothstep(i, 1, 4))
					.normalize();
			}
			// During the rose bind the loose end travels up from behind the
			// shoulder, over the crown, then out towards the lead hand.
			// Bend the guide, keeping the same length and inertia constraints.
			if (cast && i > 3) {
				if (i <= 12) {
					delta
						.set(-66, torso.position.y + 89, 35)
						.sub(rest[i - 1])
						.normalize();
				} else {
					const angle = MathUtils.lerp(1.32, -0.85, smoothstep(i, 12, 31));
					delta.set(cos(angle), sin(angle), -0.27 - 0.29 * sin(i * 0.42)).normalize();
				}
				tangent.lerp(delta, cast).normalize();
			}
			rest[i].copy(rest[i - 1]).addScaledVector(tangent, length);
			rest[i].y = Math.max(floor + 8, rest[i].y);
		}
		if (reset) {
			for (let i = 0; i <= count; i++) {
				nodes[i].copy(rest[i]);
				previous[i].copy(rest[i]);
			}
		}
		// Damped Verlet with distance constraints. Shift both the current
		// and prior point when the fighter moves, preserving its momentum.
		const substeps = reset ? 1 : Math.max(1, Math.ceil(dt * 60 - 1e-6)),
			h = reset ? 0 : dt / substeps;
		const dx = reset ? 0 : clamp(lastX - origin, -24, 24) / substeps;
		const dy = reset ? 0 : clamp(floor - lastFloor, -31, 31) / substeps;
		for (let step = 0; step < substeps; step++) {
			const drag = h ? Math.min(2, h / lastStep) * Math.exp(-6.8 * h) : 0;
			for (let i = 0; i <= count; i++) {
				const point = nodes[i],
					old = previous[i],
					t = i / count;
				if (i <= 3) {
					point.copy(rest[i]);
					old.copy(point);
					continue;
				}
				const free = smoothstep(i, 3, 13);
				velocity.subVectors(point, old).multiplyScalar(drag);
				if (point.y <= floor + 9.3) velocity.multiplyScalar(0.68);
				point.x += dx * free;
				point.y += dy * free;
				old.copy(point);
				point
					.add(velocity)
					.lerp(rest[i], Math.min(1, (32 + cast * 700 + 570 * (1 - free) + 64 * (1 - t)) * h * h));
				point.y -= 515 * h * h * free;
			}
			// Restoring curvature keeps the heavy locks from kinking on
			// a reversal. Walk down the chain once more to fix link length.
			for (let k = 0; k < 6; k++) {
				for (let i = 4; i <= count; i++) {
					const point = nodes[i],
						before = nodes[i - 1];
					delta.subVectors(point, before);
					const d = delta.length();
					if (d < 1e-5) delta.set(-1, 0, 0);
					if (k === 5) {
						point.copy(before).addScaledVector(delta.normalize(), length);
					} else {
						const pull = (d - length) / Math.max(1, d);
						if (i > 4) before.addScaledVector(delta, 0.45 * pull);
						point.addScaledVector(delta, -(i === 4 ? 1 : 0.55) * pull);
						if (i < count) point.lerp(center.lerpVectors(before, nodes[i + 1], 0.5), 0.055);
					}
					// Keep the loose links behind the shoulder, sash and rear
					// leg. An airborne tip is free to lift above its rest arc.
					const spacing = fall > 0.6 ? 35 : 9 + Math.max(0, i - 6) * 1.8;
					point.x = Math.min(point.x, rest[i].x + spacing);
					point.y = Math.max(point.y, floor + 8.6 * width(stride * i) + 2.2);
				}
			}
			if (h > 0) lastStep = h;
		}
		lastX = origin;
		lastFloor = floor;
		// Interpolate the simulated knots and carry the transverse axis
		// around bends without twisting the pattern at vertical tangents.
		normalAxis.set(0, 0, 1);
		for (let i = 0; i <= steps; i++) {
			const j = Math.min(count - 1, Math.floor(i / stride)),
				t = i / stride - j;
			const a = nodes[Math.max(0, j - 1)],
				b = nodes[j],
				c = nodes[j + 1],
				d = nodes[Math.min(count, j + 2)];
			const h = t * t * (3 - 2 * t);
			const m0 = 0.5 * t * (1 - t) * (1 - t),
				m1 = -0.5 * t * t * (1 - t);
			center
				.lerpVectors(b, c, h)
				.addScaledVector(c, m0)
				.addScaledVector(a, -m0)
				.addScaledVector(d, m1)
				.addScaledVector(b, -m1);
			tangent
				.subVectors(c, b)
				.multiplyScalar(6 * t * (1 - t))
				.addScaledVector(delta.subVectors(c, a), 0.5 - 2 * t + 1.5 * t * t)
				.addScaledVector(velocity.subVectors(d, b), 1.5 * t * t - t)
				.normalize();
			across.crossVectors(normalAxis, tangent).normalize();
			normalAxis.crossVectors(tangent, across);
			for (const k of sections[i]) {
				const x = radial[2 * k],
					z = radial[2 * k + 1];
				position.setXYZ(
					k,
					center.x + across.x * x + normalAxis.x * z,
					Math.max(floor + 0.5, center.y + across.y * x + normalAxis.y * z),
					center.z + across.z * x + normalAxis.z * z
				);
				const nx = direction[3 * k],
					ny = direction[3 * k + 1],
					nz = direction[3 * k + 2];
				normal.setXYZ(
					k,
					across.x * nx - tangent.x * ny + normalAxis.x * nz,
					across.y * nx - tangent.y * ny + normalAxis.y * nz,
					across.z * nx - tangent.z * ny + normalAxis.z * nz
				);
			}
		}
		position.needsUpdate = normal.needsUpdate = true;
	}
	return {
		sync,
		dispose() {
			body.remove(braid);
			geometry.dispose();
			material.dispose();
		}
	};
}
