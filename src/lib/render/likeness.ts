import {
	type MeshStandardMaterial,
	SRGBColorSpace,
	type Texture,
	TextureLoader,
	Vector4
} from 'three';
import type { FighterId } from '../game/types';
import { fighterAsset } from './asset';

// Orthographic portraits, in bind-pose centimetres measured from +Z.
// Both texture and depth use these coordinates before skinning so they
// follow the jaw, eyelids and head. A zero lip seam means an open mouth
// or beak that does not need extra shading during speech.
type Registration = readonly [
	size: number,
	centerY: number,
	faceX: number,
	halfEyeSpacing: number,
	eyesY: number,
	depthAtEyes: number,
	lipSeam: number
];

const portraits: Partial<Record<FighterId, Registration>> = {
	gordafarid: [33.6, 189.73, 0.26, 3.41, 192.09, 15.07, 184.57],
	'ibn-sina': [34.01, 188.5, 0.85, 3.32, 192.04, 11.76, 185.31],
	kaveh: [34.17, 187.92, -0.2, 3.49, 191.88, 4.94, 185.56],
	anahita: [32.46, 188.85, -0.39, 3.15, 192.06, 10.82, 185.39],
	'div-e-sepid': [40.92, 188.22, 0, 4.1, 192.48, 25.68, 0],
	sudabeh: [31.68, 188.16, -0.4, 3.38, 192.24, 11.18, 185.11],
	jamshid: [35.43, 187.69, 0, 3.37, 191.7, 10.53, 184.6],
	akvan: [40.74, 188.44, -0.27, 3.9, 192.1, 9.83, 185.84],
	barbad: [35.04, 191.2, -0.36, 3.31, 191.52, 11.01, 185.09],
	'fatemeh-khanum': [37.71, 191.5, 0.45, 4.54, 191.95, 15.7, 185.56],
	ezhdeha: [41.12, 187.99, 0, 4.93, 192.32, 22.52, 0],
	rudabeh: [31.37, 188.2, -0.08, 3.23, 191.79, 7.62, 185.42],
	simurgh: [41.52, 188.84, -0.15, 3.97, 192.89, 10.88, 0],
	manticore: [44.38, 185.25, -0.55, 4.51, 192.07, 16.93, 0]
};

export async function loadLikeness(id: FighterId): Promise<Texture | undefined> {
	if (!portraits[id]) return;
	try {
		const texture = await new TextureLoader().loadAsync(fighterAsset(`models/${id}-portrait.webp`));
		texture.colorSpace = SRGBColorSpace;
		texture.anisotropy = 4;
		return texture;
	} catch {
		// The regular colour atlas already has the whole face.
		return;
	}
}

export function likeness(
	material: MeshStandardMaterial,
	face: Texture,
	expression: Vector4,
	id: FighterId
) {
	const plate = portraits[id];
	if (!plate) return;
	const [size, y, x, eye, eyesY, depth, mouth] = plate;
	material.customProgramCacheKey = () => 'fighter-portrait';
	material.onBeforeCompile = (shader) => {
		shader.uniforms.portraitMap = { value: face };
		shader.uniforms.registration = { value: new Vector4(size, y, x, mouth) };
		shader.uniforms.eyes = { value: new Vector4(eye, eyesY, depth, id === 'akvan' ? 0.62 : 0.44) };
		shader.uniforms.expression = { value: expression };
		shader.vertexShader =
			'varying vec4 bindFace;\n' +
			shader.vertexShader.replace(
				'#include <begin_vertex>',
				'#include <begin_vertex>\nbindFace = vec4(position,normal.z);'
			);
		shader.fragmentShader =
			`
			varying vec4 bindFace;
			uniform vec4 registration, eyes, expression;
			uniform sampler2D portraitMap;
			` +
			shader.fragmentShader
				.replace(
					'#include <roughnessmap_fragment>',
					'#include <roughnessmap_fragment>\nroughnessFactor = max(roughnessFactor, max(eyes.w*smoothstep(146.,175.,bindFace.y),.74*skin));'
				)
				.replace(
					'#include <map_fragment>',
					`
				#include <map_fragment>
				float skin = 0.;
				vec3 p = bindFace.xyz;
				vec2 plate = vec2(p.x,p.y-registration.y)/registration.x;
				if (max(abs(plate.x),abs(plate.y)) < .49 && p.z > eyes.z - 3.6 * eyes.x) {
					// Fade over the temples and jaw. The backstop is evaluated in the
					// same unposed frame so the artwork never projects onto the hair
					// at the back of the head or onto the shoulders.
					float depth = (p.z-eyes.z) / eyes.x;
					float blend = smoothstep(-3.5,-1.,depth)
						* (1.-smoothstep(.33,.49,length(plate)))
						* smoothstep(.12,.52,bindFace.w);
					// Alpha records front-most depth in the same orthographic view.
					// This keeps details such as Akvan's tusks off his cheeks.
					vec4 sampleFace = texture2D(portraitMap,.5+plate);
					float z = 52.*sampleFace.a - 16.;
					blend *= 1. - smoothstep(.58,1.8,abs(z-p.z));
					vec3 detail = sampleFace.rgb;
					float side = abs(p.x-registration.z)/eyes.x;
					vec2 d = vec2(side-1.,(p.y-eyes.y)/eyes.x);
					skin = blend * (1.-smoothstep(1.6,2.9,length(vec2(side,d.y+.65))));
					float eye = 1.-smoothstep(.35,1.,length(d*vec2(1.7,4.3)));
					skin *= 1. - .46*eye;
					detail *= 1.+.38*eye*(1.-expression.y);
					float lid = (1.-smoothstep(.28,.57,abs(d.x)))
						* (1.-smoothstep(.045,.22,abs(d.y+.045-.1*d.x)));
					detail *= 1.-.63*lid*smoothstep(.52,.92,expression.y);
					float seam = (p.y-registration.w)/eyes.x+.07*side*side;
					float lip = (1.-smoothstep(.36,.92,side))
						* (1.-smoothstep(.015,.04+.14*expression.x,abs(seam)));
					detail *= 1.-.9*expression.x*lip;
					diffuseColor.rgb = mix(diffuseColor.rgb,detail,blend);
				}
				`
				);
	};
}
