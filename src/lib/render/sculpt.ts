import {
	BufferGeometry,
	Color,
	Float32BufferAttribute,
	Uint8BufferAttribute,
	Mesh,
	MeshPhongMaterial,
	Vector3
} from 'three';
import { courtPalettes } from './court-palette';
import { palettes } from './costume';

// Assign the finish before shading. Once baked, the same shade of ochre
// could be a patch of skin, a leopard spot, or the shadow under a gold rim.
export const alloys = {
	gold: '#f5b23e',
	shine: '#ffe193',
	bronze: '#a6541d',
	copper: '#b4622a',
	steelLit: '#736b85',
	brassOld: '#c4852a',
	dragon: '#4b4964',
	dragonMid: '#57546f',
	dragonLit: '#666280',
	silver: '#8f99a8',
	silverLit: '#dfe6ec',
	silverDeep: '#3b4353',
	court: '#b98434',
	courtLit: '#f4d083',
	courtDeep: '#543419',
	brass: '#a9762c',
	brassLit: '#d6a64c',
	iron: '#48434a',
	ironLit: '#77707a',
	ironDeep: '#2a262c',
	gilt: '#c09244',
	giltLit: '#ebca83',
	shackle: '#4e4342',
	shackleLit: '#8e8072'
};
export const highlights = {
	ice: '#2f9fd6',
	frost: '#a5ecff',
	amber: '#ecad26',
	venom: '#bad832',
	glint: '#fffbe1'
};
const radiant = new Set(Object.values(highlights));
const metal = new Set(Object.values(alloys));
// Tag only silks that carry a woven gold pattern. Trousers, hair and
// leather can be just as dark, so brightness cannot distinguish them.
const brocade = new Set([
	...Object.values(courtPalettes).flatMap(({ base, trim }) => [base, trim]),
	palettes.anahita.trim,
	palettes.sudabeh.base,
	palettes.sudabeh.trim,
	palettes['ibn-sina'].base,
	palettes['ibn-sina'].trim,
	palettes.gordafarid.trim,
	palettes.zahak.trim
]);
const skin = new Set(Object.values(palettes).map((p) => p.skin));

export type V3 = [number, number, number];
// Elevation, lateral radius, depth, x/z offsets and baked light.
type Ring = [number, number, number?, number?, number?, number?];
type Knot = [number, number, number, number];
const v = () => new Vector3();

/** A rigid part (cloth, jewellery, anatomy) in a single indexed draw.
 * Dimensions in centimetres. Front is +Z, up is +Y. */
export class Sculpt {
	private points: number[] = [];
	private finishes: number[] = [];
	private index: number[] = [];
	private colors: number[] = [];
	strip(
		ink: string,
		count: number,
		n: number,
		sample: (row: number, a: number, p: Vector3) => number,
		capped = true
	) {
		const start = this.points.length / 3;
		const finish = skin.has(ink)
			? 1
			: metal.has(ink)
				? 2
				: radiant.has(ink)
					? 3
					: brocade.has(ink)
						? 4
						: 0;
		const vertices = (count + (capped ? 2 : 0)) * n;
		for (let i = 0; i < vertices; i++) this.finishes.push(finish);
		const c = new Color(ink),
			p = v();
		for (let row = 0; row < count; row++) {
			for (let i = 0; i < n; i++) {
				const shade = sample(row, (2 * Math.PI * i) / n, p);
				this.points.push(p.x, p.y, p.z);
				this.colors.push(c.r * shade, c.g * shade, c.b * shade);
				const a = start + row * n + i,
					b = start + row * n + ((i + 1) % n);
				if (row > 0) this.index.push(a - n, b - n, b, b, a, a - n);
			}
		}
		if (!capped) return this;
		// Duplicate cap vertices for sharp edges.
		for (const end of [false, true]) {
			const k = start + (end ? count - 1 : 0) * n;
			const off = this.points.length / 3;
			for (let i = 0; i < n; i++) {
				const o = (k + i) * 3;
				this.points.push(this.points[o], this.points[o + 1], this.points[o + 2]);
				this.colors.push(this.colors[o], this.colors[o + 1], this.colors[o + 2]);
				if (i >= 2) this.index.push(off, off + i - (end ? 1 : 0), off + i - (end ? 0 : 1));
			}
		}
		return this;
	}
	loft(ink: string, rings: Ring[], n = 14, phase = 0) {
		return this.strip(ink, rings.length, n, (row, a, p) => {
			const [y, w, d = w, x = 0, z = 0, shade = 1] = rings[row];
			p.set(x + w * Math.sin(a + phase), y, z + d * Math.cos(a + phase));
			return shade;
		});
	}
	oval(ink: string, [x, y, z]: V3, w: number, h = w, d = w, tilt = 0, n = 10) {
		const l = Math.max(4, Math.ceil(n * 0.6)),
			c = Math.cos(tilt),
			s = Math.sin(tilt);
		return this.strip(ink, l + 1, n, (j, a, p) => {
			const b = Math.PI * (j / l - 0.5),
				r = Math.cos(b),
				u = r * Math.sin(a) * w,
				t = Math.sin(b) * h;
			p.set(x + c * u - s * t, y + s * u + c * t, z + r * Math.cos(a) * d);
			return 0.87 + 0.15 * Math.sin(b);
		});
	}
	// Parallel transport avoids twists in a curl, a fold of silk, or a serpent.
	sweep(ink: string, path: Knot[], n = 8, ridges = 0) {
		const center = path.map(([x, y, z]) => v().set(x, y, z));
		const tangent = v(),
			right = v(),
			out = v();
		return this.strip(ink, path.length, n, (j, a, p) => {
			if (a === 0) {
				tangent
					.subVectors(center[Math.min(j + 1, center.length - 1)], center[Math.max(0, j - 1)])
					.normalize();
				if (!j) out.set(0, 0, 1);
				if (Math.abs(out.dot(tangent)) > 0.98) out.set(1, 0, 0);
				right.crossVectors(tangent, out).normalize();
				out.crossVectors(right, tangent).normalize();
			}
			const r = path[j][3];
			p.copy(center[j])
				.addScaledVector(right, r * Math.sin(a))
				.addScaledVector(out, r * Math.cos(a));
			return (0.82 + (0.18 * j) / (path.length - 1)) * (1 + ridges * Math.cos((a * n) / 2));
		});
	}
	mesh(material: MeshPhongMaterial) {
		const shape = new BufferGeometry();
		shape.setAttribute('position', new Float32BufferAttribute(this.points, 3));
		shape.setAttribute('color', new Float32BufferAttribute(this.colors, 3));
		shape.setAttribute('finish', new Uint8BufferAttribute(this.finishes, 1));
		shape.setIndex(this.index);
		shape.computeVertexNormals();
		shape.computeBoundingSphere();
		const mesh = new Mesh(shape, material);
		mesh.castShadow = true;
		mesh.receiveShadow = true;
		return mesh;
	}
}

export const { gold, shine, bronze } = alloys;
export const dark = '#2d1824',
	ivory = '#fff2d4',
	ink = '#130f20';
export const sides = [-1, 1] as const;
export function band(
	b: Sculpt,
	y: number,
	w: number,
	d: number,
	h = 2,
	color = gold,
	z = 0,
	x = 0
) {
	b.loft(color, [
		[y - h / 2, w - 0.7, d - 0.7, x, z, 0.46],
		[y - h * 0.27, w, d, x, z, 0.94],
		[y + h * 0.28, w, d, x, z, 1.26],
		[y + h / 2, w - 0.55, d - 0.55, x, z, 1.05]
	]);
}
export function jewel(b: Sculpt, [x, y, z]: V3, r: number, c: string) {
	b.oval(bronze, [x, y, z], r, r, 0.44 * r, 0, 12);
	b.oval(shine, [x, y, z + 0.18 * r], 0.89 * r, 0.89 * r, 0.4 * r, 0, 12);
	b.oval(c, [x, y, z + 0.36 * r], 0.65 * r, 0.65 * r, 0.46 * r, 0, 8);
	b.oval(ivory, [x - 0.22 * r, y + 0.28 * r, z + 0.74 * r], r * 0.12, r * 0.12, r * 0.08, 0, 6);
}
