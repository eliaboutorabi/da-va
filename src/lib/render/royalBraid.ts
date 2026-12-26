import {
	BufferGeometry,
	Color,
	DynamicDrawUsage,
	Float32BufferAttribute,
	MathUtils,
	Mesh,
	MeshStandardMaterial,
	Vector3,
	type Object3D
} from 'three';
import type { Motion } from './fighter';

const { sin, cos, PI } = Math;
const { clamp, damp, smoothstep } = MathUtils;
const steps = 192;
const spacing = 1.2;
const bands = [24, 60, 97, 134, 165];
const strands = ['#45313b', '#2a1d24', '#48343e'];
const width = (at: number) => 1.04 - 0.24 * (at / steps) ** 2;

// Three locks cross alternately over and under each other. Compress them
// into a round bundle under each cuff, then release at the tassel.
function lock(at: number, index: number) {
	const band = Math.min(...bands.map((i) => Math.abs(i - at)));
	const free = smoothstep(band, 1, 14);
	const loose = smoothstep(at, bands[4], steps - 5);
	const scale = width(at) * (1 - smoothstep(at, steps - 15 - 3 * index, steps - 3 * index));
	const phase = (2 * PI * index) / 3;
	const twist = phase + Math.min(at, bands[4]) * ((2 * PI) / 62);
	const fullness = scale * (0.68 + 0.32 * free) * (0.59 + 0.41 * smoothstep(at, 0, 15));
	return {
		x: fullness * (6.6 * sin(twist) + loose * sin(phase + 6 * loose) * 2.7),
		z: fullness * (4.92 * sin(2 * twist) + loose * sin(phase)),
		r: fullness * 8.1 * (1 - 0.45 * loose),
		light: 0.43 + 0.57 * free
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
				const comb = cuff ? 0 : 0.125 * sin(6 * a + i * 0.23) + 0.16 * sin(4 * a + i * 0.149);
				const u = cos(a + comb),
					v = sin(a + comb);
				const slope = (u * (next.x - prev.x) + v * (next.z - prev.z) + next.r - prev.r) / stride;
				const norm = 1 / Math.hypot(1, slope);
				const gain = cuff
					? light * (j % 2 ? 0.64 : 1.1)
					: light * (0.94 + 0.24 * cos(8 * a + index) + 0.26 * sin(5 * a + i * 0.15));
				tint.set(cuff ? '#da923e' : strands[index]).multiplyScalar(gain);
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
	for (let k = 0; k < 3; k++) sweep(0, steps, 18, lock, k);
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
		roughness: 0.53,
		metalness: 0.09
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
				diffuseColor.rgb *= .38+1.73*grain;
				roughnessFactor = .58-.21*grain;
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
	const center = new Vector3();
	let facing = 0,
		load = 0,
		trail = 0;
	function sync(state: Motion, dt: number, drag: number, fall: number, lift: number) {
		const { time } = state;
		if (dt < 0 || dt > 0.1 || facing !== state.facing) {
			load = trail = 0;
		} else if (dt) {
			load = damp(load, drag + lift, 17, dt);
			trail = damp(trail, load, 8, dt);
		}
		facing = state.facing;
		// Work in a gravity-aligned frame even while the body rolls onto the floor.
		braid.quaternion.copy(body.quaternion).invert();
		center
			.set(2, -17, -9)
			.applyQuaternion(head.quaternion)
			.add(head.position)
			.applyQuaternion(body.quaternion);
		// A bowed back sweeps out a larger arc. Clear the shoulders and the
		// flared coat before letting gravity turn the remaining links down.
		const lean = clamp((head.position.x - torso.position.x - 5) / 78, 0, 0.62);
		const floor = -body.position.y - 100 * (state.y ?? 0);
		for (let i = 0; i <= steps; i++) {
			const t = i / steps;

			const wave = 2.9 * time - 7 * t;
			const swing = MathUtils.lerp(load, trail, t);
			const flow = (0.12 * sin(wave) + 0.56 * swing + 0.31 * lift) * smoothstep(t, 0.1, 0.69);
			const shoulder = 0.66 * (1 - smoothstep(t, 0, 0.32));
			const curve =
				0.29 +
				0.22 * cos(2 * PI * t) +
				shoulder +
				flow +
				lean * 1.18 * (1 - smoothstep(t, 0.18, 0.68));
			const drape = smoothstep(center.y - floor, 9, 33);
			const pitch =
				MathUtils.lerp(PI / 2, MathUtils.lerp(clamp(curve, -0.16, 1.82), 1.03, fall), drape) +
				0.98 * smoothstep(t, 0.89, 1);
			const side = MathUtils.lerp(
				-0.43 * (1 - smoothstep(t, 0.05, 0.24)) - 0.1 * sin(t * 6) + 0.14 * cos(wave * 0.65) * t,
				0.29 * cos(t * 5),
				fall
			);
			const scale = Math.sqrt(1 - side * side);
			const u = cos(pitch),
				v = sin(pitch);
			if (i) {
				center.x -= spacing * v * scale;
				center.y -= spacing * u * scale;
				center.z += spacing * side;
			}
			for (const k of sections[i]) {
				const x = radial[2 * k],
					z = radial[2 * k + 1];
				position.setXYZ(
					k,
					center.x + u * x + v * side * z,
					Math.max(floor + 0.5, center.y - v * x + u * side * z),
					center.z + scale * z
				);
				const nx = direction[3 * k],
					ny = direction[3 * k + 1],
					nz = direction[3 * k + 2];
				const axial = scale * ny + side * nz;
				normal.setXYZ(k, u * nx + v * axial, -v * nx + u * axial, scale * nz - side * ny);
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
