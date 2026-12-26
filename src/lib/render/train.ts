import { CatmullRomCurve3, Color, DynamicDrawUsage, MathUtils, Vector3, type Mesh } from 'three';
import { Sculpt, alloys, sides, type V3 } from './sculpt';
import { quill, range, knot, sin, cos, mix } from './mythic-relief';
const { smoothstep } = MathUtils;
const teal = '#0a7172',
	ivory = '#ffe3a1',
	fire = '#bd3c17';
const colors = [
	teal,
	'#0b373d',
	ivory,
	'#1859aa',
	'#0c2459',
	fire,
	'#ffc457',
	'#30b6b1',
	'#db7617',
	'#006079'
].map((c) => new Color(c));

// Long curved coverts overlap two broad eye feathers on either side.
// The drawn spines are authored in profile. Mirror them across the body
// so the same gold and lapis markings read from either side of the arena.
const paths: V3[][] = [
	[
		[0, 1, 0],
		[-14, -22, 10],
		[-32, -54, 17],
		[-57, -76, 20],
		[-84, -81, 24],
		[-112, -78, 25],
		[-126, -61, 20],
		[-123, -46, 16],
		[-110, -40, 15],
		[-103, -48, 13]
	],
	[
		[0, 1, 0],
		[-21, -19, 9],
		[-41, -39, 18],
		[-66, -49, 26],
		[-93, -48, 31],
		[-110, -37, 31],
		[-114, -17, 30],
		[-104, 1, 25],
		[-85, 4, 24],
		[-78, -7, 24]
	],
	[
		[0, 0, 0],
		[-18, -35, 5],
		[-37, -57, 10],
		[-56, -65, 12],
		[-90, -67, 14],
		[-119, -55, 15],
		[-137, -30, 13],
		[-131, -5, 13],
		[-110, 11, 15],
		[-97, 4, 16]
	],
	[
		[0, 0, 0],
		[-24, -21, 9],
		[-45, -36, 12],
		[-76, -39, 18],
		[-95, -32, 19],
		[-98, -22, 21],
		[-92, -15, 22],
		[-84, -19, 23]
	],
	[
		[0, 0, 0],
		[-21, -39, 7],
		[-46, -60, 12],
		[-78, -72, 18],
		[-105, -63, 22],
		[-118, -49, 23],
		[-112, -31, 21],
		[-101, -31, 20]
	]
];
export function royalTrain() {
	const shape = new Sculpt();
	const layers: number[] = [];
	const tint = new Color();
	for (const s of sides)
		for (let i = 0; i < paths.length; i++) {
			const eye = i < 2;
			const path = new CatmullRomCurve3(paths[i].map(([x, y, z]) => new Vector3(x, y, z * s)));
			const at = (t: number, h = 0, offset = 0): V3 => {
				const p = path.getPoint(t);
				const dir = path.getTangent(t);
				const n = h / Math.hypot(dir.x, dir.y);
				return [p.x + n * dir.y, p.y - n * dir.x, p.z + offset * s];
			};
			const rows = eye ? 52 : 36,
				n = eye ? 16 : 10;
			const width = (t: number) =>
				(eye ? 6.7 + 8.7 * Math.exp(-(((t - 0.387) / 0.18) ** 2)) : 7.4) *
				(1 - 0.65 * smoothstep(t, 0.5, 0.72)) *
				(1 - 0.98 * smoothstep(t, 0.77, 1));
			shape.strip(teal, rows, n, (j, a, p) => {
				const t = j / (rows - 1),
					h = sin(a),
					face = cos(a);
				const texture = 0.5 + 0.5 * sin(5.7 * j + 5 * Math.abs(h) + i * 1.52);
				const fringe = smoothstep(Math.abs(h), 0.79, 1);
				const r = width(t) * (1 - 0.15 * fringe * texture);
				p.set(...at(t, r * h, s * face * (0.34 + 0.166 * r)));
				tint.copy(colors[0]).lerp(colors[1], 0.24 + 0.21 * texture + 0.3 * fringe);
				if (fringe > 0.51) tint.lerp(colors[7], 0.27);
				if (t > 0.62)
					tint.lerp(colors[i % 2 ? 6 : 2], smoothstep(t, 0.62, 0.91) * (0.57 + 0.42 * fringe));
				if (t < 0.3) tint.lerp(colors[i % 2 ? 2 : 5], 0.46 * (1 - smoothstep(t, 0.06, 0.3)));
				tint.multiplyScalar((0.91 + 0.21 * texture) * (0.76 + 0.24 * Math.abs(face)));
				layers.push(tint.r, tint.g, tint.b);
				return 1;
			});
			for (const j of [0, rows - 1]) {
				const start = layers.length / 3 - (j === 0 ? rows : 2) * n;
				for (let k = 0; k < 3 * n; k++) layers.push(layers[3 * start + k]);
			}
		}
	// Paint the lapis eye in concentric contours, pointing the pupil
	// towards the shaft. The contours follow the curved vane beneath.
	const rings = [
		[0.001, 4],
		[0.28, 4],
		[0.32, 3],
		[0.51, 3],
		[0.535, 7],
		[0.56, 9],
		[0.57, 8],
		[0.6, 6],
		[0.71, 2],
		[0.79, 6],
		[0.82, 8],
		[0.86, 6],
		[0.9, 0],
		[0.93, 7],
		[1, 0]
	];
	for (const s of sides)
		for (const p of paths.slice(0, 2)) {
			const path = new CatmullRomCurve3(p.map(([x, y, z]) => new Vector3(x, y, z * s)));
			shape.strip(
				teal,
				rings.length,
				36,
				(i, a, point) => {
					const [r, shade] = rings[i];
					const u = cos(a),
						v = sin(a);
					const t = (p === paths[0] ? 0.375 : 0.416) + 0.109 * (r * u - 0.24 * (1 - r));
					const transverse = s * v * r * (0.79 + 0.18 * u);
					const width = 6.7 + 8.7 * Math.exp(-(((t - 0.387) / 0.18) ** 2));
					const h = width * transverse;
					const center = path.getPoint(t),
						dir = path.getTangent(t);
					const n = h / Math.hypot(dir.x, dir.y);
					point.set(
						center.x + dir.y * n,
						center.y - dir.x * n,
						center.z +
							s *
								((0.34 + 0.166 * width) * Math.sqrt(1 - transverse * transverse) +
									0.82 -
									0.53 * r * r)
					);
					tint.copy(colors[shade]).multiplyScalar(1 + 0.13 * sin(a * 15) + 0.12 * cos(a * 3));
					layers.push(tint.r, tint.g, tint.b);
					return 1;
				},
				false
			);
		}
	for (const s of sides)
		for (let i = 0; i < paths.length; i++) {
			const path = new CatmullRomCurve3(paths[i].map(([x, y, z]) => new Vector3(x, y, z * s)));
			// Gold filaments along the outer curl. Each turns back on itself, not
			// just to a point, and sits proud of the dark teal vane.
			for (const edge of sides) {
				const filament = range(38).map((v) => {
					const t = 0.13 + 0.87 * v;
					const p = path.getPoint(t),
						d = path.getTangent(t);
					const radius = i < 2 ? 6.7 + 8.7 * Math.exp(-(((t - 0.387) / 0.18) ** 2)) : 7.4;
					const h =
						edge *
						radius *
						(1 - 0.61 * smoothstep(t, 0.5, 0.72)) *
						(1 - 0.94 * smoothstep(t, 0.77, 1));
					return knot(
						[p.x + h * d.y, p.y - h * d.x, p.z + 0.9 * s],
						(0.48 + 0.45 * t) * (1 - 0.96 * smoothstep(t, 0.82, 1))
					);
				});
				shape.sweep(edge === 1 ? alloys.courtLit : alloys.brass, filament, 5);
			}
			// Fine paired barbs fan from the shaft, stopping at the lip of
			// the eye. Stagger their lengths and break up the outer contour.
			if (i < 2)
				for (const edge of sides)
					for (let j = 0; j < 22; j++) {
						const seed = 0.13 + j * 0.028;
						const rays = range(5).map((v) => {
							const t = seed + (0.075 + 0.022 * sin(11 * j)) * v;
							const w = 6.7 + 8.7 * Math.exp(-(((t - 0.387) / 0.18) ** 2));
							const length =
								w * (1 - 0.65 * smoothstep(t, 0.5, 0.72)) * (1 - 0.98 * smoothstep(t, 0.77, 1));
							const iris = smoothstep(Math.abs(seed - 0.36), 0.1, 0.19);
							const h = edge * mix(0.89 * (1 - iris), 0.96 + 0.084 * sin(j * 5), v);
							const z = (0.34 + 0.166 * length) * Math.sqrt(Math.max(0, 1 - h * h));
							const p = path.getPoint(t),
								d = path.getTangent(t);
							return knot(
								[p.x + length * h * d.y, p.y - length * h * d.x, p.z + s * (z + 0.17)],
								(0.19 + 0.09 * iris) * (0.18 + 0.82 * sin(v * Math.PI))
							);
						});
						shape.sweep(j % 4 === 1 ? alloys.brass : i % 2 ? '#30a59f' : '#309c93', rays, 3);
					}
			// Split tips of the remaining barbs, swept away from the quill.
			for (let n = 0; n < 6; n++) {
				const t = 0.42 + 0.07 * n,
					p = path.getPoint(t),
					d = path.getTangent(t);
				const root: V3 = [p.x, p.y, p.z];
				const end: V3 = [p.x + d.x * 14 + d.y * 9, p.y + d.y * 14 - d.x * 9, p.z + 1.4 * s];
				quill(
					shape,
					n > 3 ? alloys.courtLit : teal,
					root,
					end,
					1.8,
					[0, 0, s],
					n > 2 ? alloys.brass : undefined,
					0.75,
					0.25,
					s * 2.4,
					6
				);
			}
		}
	// Graduated coverts tie the root into the orange and cream back feathers.
	for (let layer = 0; layer < 3; layer++)
		for (let i = -4; i <= 4; i++) {
			const u = i / 4,
				reach = 1 - 0.22 * layer;
			quill(
				shape,
				[teal, '#f5c183', fire][layer],
				[-3, 6 + 3 * layer, u * 7],
				[-(39 - 7 * u * u) * reach, -(48 - 8 * u * u) * reach, u * (24 - 2 * layer)],
				7.1,
				[-1, 0.31, u],
				layer === 0 ? alloys.gilt : ivory,
				3.6,
				0.22,
				u * 3,
				10
			);
		}
	return {
		shape,
		attach: (mesh: Mesh) => {
			const { position, normal, color } = mesh.geometry.attributes;
			for (let i = 0; i < layers.length; i += 3)
				color.setXYZ(i / 3, layers[i], layers[i + 1], layers[i + 2]);
			const base = position.array.slice(),
				direction = normal.array.slice();
			if ('setUsage' in position) position.setUsage(DynamicDrawUsage);
			if ('setUsage' in normal) normal.setUsage(DynamicDrawUsage);
			// A smooth bend from the pelvis to the outer curl. Eighty axial
			// samples keep trigonometry out of the per-vertex loop.
			const sections = 80;
			const section = new Float32Array(position.count);
			for (let i = 0; i < section.length; i++)
				section[i] = Math.min(
					sections - 1.01,
					Math.max(0, (-base[3 * i] - 0.26 * base[3 * i + 1]) * 0.48)
				);
			const curve = new Float32Array(sections * 5);
			mesh.frustumCulled = false;
			return (time: number, spread: number, rise: number, fall: number) => {
				for (let j = 0; j < sections; j++) {
					const t = j / (sections - 1),
						free = smoothstep(t, 0.04, 0.95) * (1 - fall);
					const wave = sin(2.82 * time - 5.15 * t);
					const pitch = (-0.04 * wave - 0.08 * rise - 0.19 * spread) * free;
					const yaw = 0.11 * cos(2.42 * time - 4 * t) * free;
					const k = j * 5;
					curve[k] = cos(pitch);
					curve[k + 1] = sin(pitch);
					curve[k + 2] = cos(yaw);
					curve[k + 3] = sin(yaw);
					curve[k + 4] = 1 + free * (0.65 * spread + 0.12 * wave);
				}
				for (let i = 0; i < section.length; i++) {
					const t = section[i],
						j = Math.floor(t) * 5,
						k = i * 3;
					const f = t - Math.floor(t);
					const c = mix(curve[j], curve[j + 5], f),
						s = mix(curve[j + 1], curve[j + 6], f),
						a = mix(curve[j + 2], curve[j + 7], f),
						b = mix(curve[j + 3], curve[j + 8], f),
						w = mix(curve[j + 4], curve[j + 9], f);
					const x = base[k] * c - base[k + 1] * s,
						z = base[k + 2] * w;
					position.setXYZ(i, x * a + z * b, base[k] * s + base[k + 1] * c, z * a - x * b);
					const nx = direction[k] * c - direction[k + 1] * s,
						nz = direction[k + 2] / w;
					normal.setXYZ(
						i,
						nx * a + nz * b,
						direction[k] * s + direction[k + 1] * c,
						nz * a - nx * b
					);
				}
				position.needsUpdate = normal.needsUpdate = true;
			};
		}
	};
}
