import { fighterAsset } from './asset';
import {
	DoubleSide,
	DynamicDrawUsage,
	Sphere,
	Vector3,
	Float32BufferAttribute,
	MeshPhongMaterial,
	RepeatWrapping,
	SRGBColorSpace,
	TextureLoader,
	type Mesh,
	type Texture
} from 'three';
import { Sculpt } from './sculpt';

const spokes = 168,
	rows = 18;

// One continuous, double-sided skirt. Duplicate the radial seam so the
// embroidered border wraps the hem without crossing the whole texture.
export function skirt() {
	const b = new Sculpt();
	return b.strip(
		'#fff9ed',
		rows + 1,
		spokes + 1,
		(row, angle, v) => {
			const a = (angle * (spokes + 1)) / spokes;
			const drop = 1 - row / rows;
			const ripple = Math.cos(21 * a + 0.38 * Math.sin(a * 4) * drop);
			const pleat = ripple * (1 + 1.8 * drop) + Math.sin(8 * a) * 1.4 * drop;
			const bell = Math.sin(drop * 1.19);
			const width = 24 + 37 * bell + pleat;
			const depth = 22 + 35 * bell + pleat;
			v.set(
				width * Math.sin(a) + 2 * drop,
				8 - 69 * drop + drop * drop * (1.25 * Math.sin(7 * a) + 0.6 * ripple),
				depth * Math.cos(a)
			);
			return 0.82 + 0.14 * ripple + 0.06 * drop;
		},
		false
	);
}

export function drapeSkirt(mesh: Mesh) {
	const geometry = mesh.geometry;
	const p = geometry.getAttribute('position');
	const uv = new Float32BufferAttribute(new Float32Array(p.count * 2), 2);
	for (let i = 0; i < p.count; i++) {
		const across = (i % (spokes + 1)) / spokes;
		const up = Math.floor(i / (spokes + 1)) / rows;
		uv.setXY(i, 9 * across + 0.25, up * 0.99 + 0.005);
	}
	geometry.setAttribute('uv', uv);
	const silk = new MeshPhongMaterial({
		vertexColors: true,
		shininess: 15,
		specular: 0x332218,
		side: DoubleSide
	});
	mesh.material = silk;
	const dye = { value: null as Texture | null };
	const loaded = { value: 0 };
	silk.customProgramCacheKey = () => 'qajar silk';
	silk.onBeforeCompile = (shader) => {
		shader.uniforms.roses = dye;
		shader.uniforms.ready = loaded;
		shader.vertexShader =
			'varying vec2 silkUV;\n' +
			shader.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\nsilkUV=uv;');
		shader.fragmentShader =
			'varying vec2 silkUV; uniform sampler2D roses; uniform float ready;\n' +
			shader.fragmentShader.replace(
				'#include <map_fragment>',
				'diffuseColor.rgb*=mix(vec3(.82,.033,.159),texture2D(roses,silkUV).rgb,ready);'
			);
	};
	if (typeof document !== 'undefined' && typeof document.createElementNS === 'function') {
		const map = new TextureLoader().load(fighterAsset('art/fabric/rose.webp'), (texture) => {
			dye.value = texture;
			loaded.value = 1;
		});
		map.colorSpace = SRGBColorSpace;
		map.wrapS = RepeatWrapping;
		map.anisotropy = 4;
		silk.addEventListener('dispose', () => map.dispose());
	}
	geometry.addEventListener('dispose', () => silk.dispose());
	return motion(mesh);
}

function motion(mesh: Mesh) {
	const geom = mesh.geometry;
	const pos = geom.attributes.position as Float32BufferAttribute;
	pos.setUsage(DynamicDrawUsage);
	const rest = pos.clone();
	geom.boundingSphere = new Sphere(new Vector3(), 116);
	const knees = [new Vector3(), new Vector3()];
	const unit = (x: number) => Math.min(1, Math.max(0, x));
	const radii = Array.from({ length: spokes + 1 }, (_, i) => {
		const a = (i / spokes) * Math.PI * 2;
		return { x: Math.sin(a), z: Math.cos(a) };
	});
	return (rear: Mesh, lead: Mesh, fall: number, drag: number) => {
		// Each radial gore rides up over whichever knee is beneath it.
		// The two halves share a continuous waistband and hem during a kick.
		knees[0].subVectors(rear.position, mesh.position);
		knees[1].subVectors(lead.position, mesh.position);
		for (let i = 0; i <= spokes; i++) {
			const { x, z } = radii[i];
			let lift = 0,
				spread = 0;
			for (const k of knees) {
				const reach = Math.hypot(k.x, k.z);
				const alignment = (k.x * x + k.z * z) / Math.max(1, reach);
				const influence = unit((alignment - 0.18) * 1.43);
				const arc = influence * influence * (3 - 2 * influence);
				const high = unit((k.y + 34) / 48);
				lift = Math.max(lift, (k.y + 45 + high * 13) * arc);
				spread = Math.max(spread, (reach - 31 + high * 8) * arc);
			}
			const swing = -drag * 5;
			for (let row = 0; row <= rows; row++) {
				const index = row * (spokes + 1) + i;
				const t = 1 - row / rows;
				const billow = Math.sin(t * Math.PI * 0.63);
				const flare = spread * billow;
				const cx = rest.getX(index) + x * flare + swing * t * t;
				const cy = rest.getY(index) + lift * billow;
				const cz = rest.getZ(index) + z * flare;
				pos.setXYZ(index, cx * (1 - fall * (cx < 0 ? 0.73 : 0.42)), cy, cz * (1 - 0.13 * fall));
			}
		}
		pos.needsUpdate = true;
	};
}
