import { fighterAsset } from './asset';
import {
	SRGBColorSpace,
	TextureLoader,
	Uint16BufferAttribute,
	type BufferGeometry,
	type MeshPhongMaterial,
	type Texture
} from 'three';
import type { FighterId } from '../game/types';

interface Portrait {
	// Registration on a 512px colour map. X centre, interocular half-distance,
	// eye line, nostrils, lip seam and the last row of the jaw or beard.
	map: [number, number, number, number, number, number];
	// Lower extent on the model in cm, including the beard where present.
	jawline: number;
	// Offsets in cm. Jaw width per side, malar projection, tip of nose, chin,
	// brow ridge, upper lip volume, eye aperture and jaw length.
	bone: [number, number, number, number, number, number, number, number];
}

const likenesses: Partial<Record<FighterId, Portrait>> = {
	rostam: {
		map: [263, 89, 118, 228, 298, 511],
		jawline: -20.6,
		bone: [1.38, 0.21, -0.16, 0.62, 0.78, 0.12, 0.025, 0.16]
	},
	zahak: {
		map: [262, 89, 120, 235, 301, 511],
		jawline: -19,
		bone: [-0.56, 0.48, 0.42, 0.5, 0.49, -0.06, -0.055, 0.5]
	},
	gordafarid: {
		map: [267, 95, 158, 290, 366, 486],
		jawline: -15.3,
		bone: [0.43, 0.39, -0.37, 0.29, 0.18, 0.37, 0.14, -0.3]
	},
	'ibn-sina': {
		map: [264, 89, 129, 251, 321, 480],
		jawline: -17.4,
		bone: [-0.76, 0.16, 0.06, 0.33, 0.12, 0.1, 0.16, 0.82]
	},
	kaveh: {
		map: [274, 93, 149, 253, 333, 480],
		jawline: -16.9,
		bone: [1.01, 0.27, -0.27, 0.65, 0.76, 0.04, 0.08, 0.05]
	},
	anahita: {
		map: [264, 95, 158, 293, 367, 486],
		jawline: -10,
		bone: [-0.68, 0.25, -0.23, 0.11, -0.07, 0.19, 0.23, -0.13]
	},
	sudabeh: {
		map: [266, 96, 159, 284, 367, 494],
		jawline: -10,
		bone: [-0.08, 0.53, 0.17, 0.4, 0.25, 0.39, 0.08, 0.25]
	},
	jamshid: {
		map: [265, 88, 125, 224, 297, 511],
		jawline: -22,
		bone: [0.79, 0.18, -0.07, 0.71, 0.41, 0.13, 0.1, 0.06]
	},
	barbad: {
		map: [263, 86, 154, 254, 318, 447],
		jawline: -15.3,
		bone: [-0.43, 0.16, -0.1, 0.44, 0.25, 0.27, 0.13, -0.28]
	},
	'fatemeh-khanum': {
		map: [268, 82, 157, 246, 308, 489],
		jawline: -17.1,
		bone: [0.76, 0.55, -0.55, 0.24, 0.06, 0.3, 0.2, 0.52]
	},
	rudabeh: {
		map: [270, 96, 160, 290, 373, 496],
		jawline: -15.3,
		bone: [0.27, 0.39, -0.6, -0.13, 0.02, 0.27, 0.21, -0.8]
	},
	akvan: { map: [264, 89, 146, 237, 315, 511], jawline: -15.3, bone: [0, 0, 0, 0, 0, 0, 0, 0] }
};

const saturate = (x: number) => Math.max(0, Math.min(1, x));
function ramp(a: number, b: number, x: number) {
	const t = saturate((x - a) / (b - a));
	return t * t * (3 - 2 * t);
}
function bell(x: number, y: number) {
	return Math.exp(-x * x - y * y);
}

function carve(id: FighterId, profile: Portrait, geometry: BufferGeometry) {
	const { position, finish, detail } = geometry.attributes;
	const coords = new Uint16Array(position.count * 3);
	const [mid, gap, eyeLine, nares, seam, hem] = profile.map;
	const [jaw, cheek, tip, chin, ridge, pout, open, length] = profile.bone;
	const queen = id === 'anahita' || id === 'sudabeh',
		smith = id === 'kaveh',
		div = id === 'akvan';
	const heroine = queen || id === 'rudabeh' || id === 'gordafarid' || id === 'fatemeh-khanum';
	const scale = queen ? 0.88 : 1;
	const eye = queen ? 4.2 : smith ? 0.48 : div ? 1.65 : 1.05;
	const orbit = queen ? 3.88 : smith ? 4.61 : div ? 5.06 : 4.45;
	const nose = queen ? -1.06 : smith ? -5.6 : -4.98;
	const mouth = queen ? -4.4 : smith ? -8.96 : -8.52;
	const { jawline } = profile;
	const archY = id === 'fatemeh-khanum' ? 2.8 : id === 'zahak' || id === 'sudabeh' ? 3.3 : 2.65;
	const browOffset = id === 'fatemeh-khanum' ? 51 : heroine ? 42 : 24;
	const foreheadOffset = (archY * scale * (nares - eyeLine)) / (eye - nose) - browOffset;
	for (let i = 0; i < position.count; i++) {
		const x = position.getX(i),
			y = position.getY(i),
			z = position.getZ(i);
		if (z < -0.8 || y > eye + 10 || y < jawline - 3) continue;
		const abs = Math.abs(x),
			side = Math.sign(x);
		const front = ramp(-0.8, 8.4, z);
		const h = (y - eye) / scale,
			lateral = (abs - orbit) / scale;
		// Displace every layer in the same rest space (including the margins
		// of the eyes, the mouth and hair), keeping them seated during speech.
		if (!div) {
			const cheekbone = bell((abs / scale - 6.8) / 3, (h + 3.2) / 2.6);
			const angle = bell((abs / scale - 7.6) / 4.3, (h + 11) / 5.5);
			const lip = bell(x / (3.2 * scale), (y - mouth) / (1.47 * scale));
			const bridge = bell(x / (1.8 * scale), (y - nose - 1.7) / 2.5);
			const gaze = bell(lateral / 2.37, h / 1.69);
			const arch = bell(lateral / 3.2, (h - 2.31) / 1.27);
			const chinPad = bell(x / (4.7 * scale), (y - mouth + 4 * scale) / (2.7 * scale));
			let dx = side * (jaw * angle + 0.68 * cheek * cheekbone);
			let dy = open * h * gaze - length * ramp(-4, -15, h);
			let dz =
				cheek * cheekbone +
				tip * bridge +
				ridge * arch +
				pout * lip +
				chin * chinPad -
				0.39 * gaze -
				0.37 * bell(x / 1.38, (h - 0.1) / 1.5);
			// Set the alar wings apart from the tip and taper the columella.
			dz +=
				0.29 * bell((abs / scale - 1.66) / 0.66, (y - nose - 0.31) / 0.78) -
				0.22 * bell(x / 1.32, (y - nose + 0.25) / 0.63);
			if (id === 'rostam') {
				dx += (0.33 * x + 0.22) * bridge;
				dy += ramp(13.3, 16, z) * ramp(1, 5, h) * 0.74 - 0.2 * arch;
			}
			if (id === 'jamshid') {
				dy += 0.26 * arch + 0.21 * chinPad;
				dx += 0.22 * side * bell((abs - 8) / 4, (h - 4) / 3);
			}
			if (id === 'zahak') {
				dy += 0.68 * arch * side - 0.39 * bridge;
				dz -= 0.7 * bell((abs - 6.8) / 2.45, (h + 7.3) / 2.9);
			}
			if (heroine) {
				dy += 0.27 * arch * (1 - ramp(0.15, 2.8, lateral));
				dz -= 0.21 * arch;
				dx += side * (0.077 * lateral * gaze - 0.11 * bridge * abs);
				dy += 0.15 * bridge + 0.24 * ramp(3, 6.5, abs) * arch;
				dz += 0.21 * chinPad - 0.24 * bridge + 0.18 * lip;
			}
			if (id === 'anahita') {
				dx -= 0.24 * side * angle + 0.086 * x * lip;
				dy += 0.39 * bridge + 0.21 * arch;
				dz += 0.26 * bell((abs - 5.5) / 2.8, (h + 6.6) / 3.6);
			}
			if (id === 'sudabeh') {
				dz -= 0.33 * bell((abs - 6.1) / 2.6, (h + 6.6) / 3.3);
				dx += 0.22 * side * lip * Math.min(abs, 1);
			}
			if (id === 'rudabeh') {
				dx += 0.38 * side * cheekbone;
				dz += 0.47 * bell((abs - 6.2) / 2.7, (h + 4.9) / 2.1);
			}
			if (id === 'gordafarid') {
				dx += 0.26 * x * bridge;
				dz += 0.1 * bridge;
			}
			if (id === 'gordafarid' || id === 'rudabeh') {
				dy += 0.37 * (bridge + cheekbone) + 0.14 * lip;
				dz += 0.25 * bell(x / 3.2, (h + 7) / 2.65);
			}
			if (id === 'barbad') {
				dy += 0.34 * bell((abs - 3.4) / 1.6, (y - mouth) / 1.8) + 0.43 * arch * side;
				dx -= 0.21 * side * angle;
			}
			if (id === 'ibn-sina') {
				dx -= 0.11 * x * bridge;
				dy += 0.32 * arch;
			}
			if (id === 'fatemeh-khanum') {
				dx += side * 0.45 * bell((abs - 7.6) / 3.8, (y + 8.4) / 5.6);
				dy += 0.4 * arch * side;
				dz -= 0.24 * bell((abs - 3.6 + 0.45 * (y + 7)) / 0.53, (y + 7) / 1.93);
				dz += 0.78 * bell(x / 6, (y + 15.05) / 1.25) - 0.58 * bell(x / 5, (y + 13.9) / 0.74);
			}
			position.setXYZ(i, x + dx * front, y + dy * front, z + dz * front);
		}

		const hair = detail && (detail.getX(i) || detail.getY(i)) && h < -0.8 && abs < 12;
		if (finish.getX(i) !== 1 && !hair) continue;
		// Use continuous, piecewise linear latitude between anatomical
		// landmarks. Separate landmarks accommodate different beard lengths.
		let v =
			y >= nose
				? eyeLine + ((eye - y) * (nares - eyeLine)) / (eye - nose)
				: y >= mouth
					? nares + ((nose - y) * (seam - nares)) / (nose - mouth)
					: seam + ((mouth - y) * (hem - seam)) / (mouth - jawline);
		// The brow position is independent from nose length. Seat the painted
		// hair under the sculpted arch and taper off before the temples.
		v += ramp(0.4, 2, h) * foreheadOffset;
		const u = mid + ((x * gap) / orbit) * (1 - 0.095 * ramp(5, 11, abs / scale));
		const beard = hair && h < -6;
		const bounds =
			ramp(0, 38, v) *
			ramp(512, 477, v) *
			ramp(beard ? 224 : 199, beard ? 179 : 143, Math.abs(u - mid));
		const fringe = ramp(2, 8, z) * bounds;
		const eyeball = bell(lateral / 2.5, h / 0.9);
		const tusk = div ? ramp(4.4, 6.4, abs) * ramp(-3.8, -6.2, y) : 0;
		const fade = heroine ? ramp(0.9, 2.4, h) * 0.44 : 0;
		const opacity = fringe * (hair ? 0.47 : 0.9) * (1 - 0.98 * eyeball) * (1 - tusk) * (1 - fade);
		coords[3 * i] = Math.round(65535 * saturate(u / 512));
		coords[3 * i + 1] = Math.round(65535 * saturate(1 - v / 512));
		coords[3 * i + 2] = Math.round(65535 * opacity);
	}
	geometry.setAttribute('portraitUV', new Uint16BufferAttribute(coords, 3, true));
	if (!div) {
		geometry.computeVertexNormals();
		geometry.computeBoundingSphere();
	}
}

/** Keep the untextured material live while the selected fighter downloads.
 * UVs are computed once per head and travel with the animated mesh. */
export function portrait(id: FighterId, material: MeshPhongMaterial) {
	const profile = likenesses[id];
	function sculpt(geometry: BufferGeometry) {
		if (profile) carve(id, profile, geometry);
	}
	if (!profile) return sculpt;
	const paint = { value: null as Texture | null };
	const ready = { value: 0 };
	const surface = material.onBeforeCompile.bind(material);
	material.customProgramCacheKey = () => 'portrait';
	material.onBeforeCompile = (shader, renderer) => {
		surface(shader, renderer);
		shader.uniforms.facePaint = paint;
		shader.uniforms.paintReady = ready;
		shader.vertexShader =
			'attribute vec3 portraitUV; varying vec3 portraitMap;\n' +
			shader.vertexShader.replace(
				'#include <begin_vertex>',
				'#include <begin_vertex>\nportraitMap=portraitUV;'
			);
		shader.fragmentShader =
			'uniform sampler2D facePaint; uniform float paintReady; varying vec3 portraitMap;\n' +
			shader.fragmentShader.replace(
				'#include <normal_fragment_maps>',
				`
			#include <normal_fragment_maps>
			vec3 dye=texture2D(facePaint,portraitMap.xy).rgb;
			float weight=portraitMap.z*paintReady;
			diffuseColor.rgb=mix(diffuseColor.rgb,dye*(.75+.56*sqrt(max(vec3(0.),diffuseColor.rgb))),weight);
			`
			);
	};
	if (typeof document !== 'undefined' && typeof document.createElementNS === 'function') {
		const map = new TextureLoader().load(fighterAsset('art/faces/' + id + '.webp'), (texture) => {
			paint.value = texture;
			ready.value = 1;
		});
		map.colorSpace = SRGBColorSpace;
		material.addEventListener('dispose', () => map.dispose());
	}
	return sculpt;
}
