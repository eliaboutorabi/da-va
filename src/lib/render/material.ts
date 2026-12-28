import { fighterAsset } from './asset';
import {
	DataTexture,
	TextureLoader,
	type Texture,
	Vector3,
	LinearFilter,
	LinearMipmapLinearFilter,
	MeshPhongMaterial,
	RepeatWrapping
} from 'three';
import type { FighterId } from '../game/types';

// Fine tooling and a larger mottled grain. Sampling in the part's own space
// keeps both scales anchored through a kick and avoids allocating a UV atlas.
export function grainMap() {
	const w = 128;
	const pixels = new Uint8Array(w * w * 4);
	let seed = 121;
	for (let i = 0; i < pixels.length; i++) {
		seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
		pixels[i] = seed >>> 24;
	}
	const texture = new DataTexture(pixels, w, w);
	texture.wrapS = texture.wrapT = RepeatWrapping;
	texture.generateMipmaps = true;
	texture.magFilter = LinearFilter;
	texture.minFilter = LinearMipmapLinearFilter;
	texture.needsUpdate = true;
	return texture;
}

// The two character rigs can share a textile or the same metal map.
// Keep a neutral surface while images decode, including context restores.
type Finish = 'brocade' | 'pelt' | 'metal';
const samples = new Map<Finish, { map: Texture; users: number; ready: { value: number } }>();

function sample(name: Finish, material: MeshPhongMaterial) {
	const old = samples.get(name);
	const ready = old?.ready ?? { value: 0 };
	const map =
		old?.map ??
		new TextureLoader().load(fighterAsset('art/fabric/' + name + '.webp'), () => {
			ready.value = 1;
		});
	map.wrapS = map.wrapT = RepeatWrapping;
	const state = old ?? { map, users: 0, ready };
	samples.set(name, state);
	state.users++;
	material.addEventListener('dispose', () => {
		if (--state.users === 0) {
			samples.delete(name);
			map.dispose();
		}
	});
	return state;
}

function textiles(id: FighterId, material: MeshPhongMaterial) {
	const hide = id === 'rostam' || id === 'div-e-sepid' || id === 'manticore';
	const cloth = sample(hide ? 'pelt' : 'brocade', material);
	const steel = sample('metal', material);
	return { steel, cloth, hide };
}

export function fighterMaterial(id?: FighterId, head = false) {
	const grain = grainMap();
	const material = new MeshPhongMaterial({ vertexColors: true, specular: 0x1d191b, shininess: 18 });
	material.addEventListener('dispose', () => grain.dispose());
	const maps =
		id && typeof document !== 'undefined' && typeof document.createElementNS === 'function'
			? textiles(id, material)
			: null;
	material.customProgramCacheKey = () => (maps ? 'costume' : 'grain');
	material.onBeforeCompile = (shader) => {
		shader.uniforms.grain = { value: grain };
		shader.vertexShader =
			'attribute float finish; varying float finishId; varying vec3 localPoint;\n' +
			shader.vertexShader.replace(
				'#include <begin_vertex>',
				'#include <begin_vertex>\nlocalPoint = position; finishId = finish;'
			);
		shader.fragmentShader =
			'varying float finishId; varying vec3 localPoint; uniform sampler2D grain;\n' +
			shader.fragmentShader
				.replace(
					'#include <normal_fragment_maps>',
					`
				#include <normal_fragment_maps>
				vec3 base = diffuseColor.rgb;
				float silk = step(3.5,finishId);
				float glint = step(2.5,finishId)-silk;
				float metal = step(1.5,finishId)-step(2.5,finishId);
				float skin = step(.5,finishId)-step(1.5,finishId);
				vec2 uv = localPoint.xy + localPoint.z * vec2(.53,.72);
				vec4 fine = texture2D(grain,uv*.026) - .5;
				vec4 marks = texture2D(grain,(localPoint.zy+localPoint.x*vec2(-.56,.25))*.0038) - .5;
				float wear = fine.r*.52 + marks.g*.21 + marks.a*.08;
				diffuseColor.rgb *= 1.+wear*(1.-.70*skin-.48*metal);
				normal = normalize(normal + (fine.gba + marks.rba*.48) * (.073-.032*skin+.009*metal));
			`
				)
				.replace(
					'#include <lights_phong_fragment>',
					`
				#include <lights_phong_fragment>
				vec3 polish = sqrt(base/max(.012,max(base.r, max(base.g,base.b))));
				material.specularColor = mix(specular,polish*.36,metal);
				material.specularShininess = mix(shininess + skin*8.,64.,metal);
			`
				)
				.replace(
					'#include <opaque_fragment>',
					`
				vec3 viewDir = normalize(vViewPosition);
				float facing = clamp(dot(normal, viewDir),0.,1.);
				float edge = pow(1.-facing,3.);
				// Preserve dark hair and lashes under a warm rim light.
				edge *= mix(.22,1.,max(metal,smoothstep(.004,.11,dot(base,vec3(.30,.60,.10)))));
				float key = smoothstep(-.35,.49,normal.y+.21*normal.x);
				vec3 grade = mix(vec3(.45,.49,.66), vec3(1.14,1.12,1.09),key);
				outgoingLight *= mix(grade,vec3(.73+.27*key),skin);
				outgoingLight += edge*mix(vec3(.022,.034,.063),vec3(.53,.29,.135),key)*(1.-.77*skin);
				// Warm light wraps across the shadowed cheek. Keep the lids,
				// hair, and lips separate from the skin's broad highlight.
				outgoingLight += skin*base*vec3(.148,.108,.083)*(1.-.70*key);
				// A broad sky reflection over a much darker ground, with a
				// narrow glint along the horizon of convex armour and beaten gold.
				float horizon = reflect(-viewDir,normal).y;
				float sky = smoothstep(-.12,.48,horizon);
				float line = max(0.,1.-abs(horizon-.21)*7.);
				outgoingLight *= 1. + metal*(sky*.46-.48);
				outgoingLight += metal*polish*(.041*sky+.064*line*line+.036*edge);
				// Wet catchlights remain visible under helmets and deep brows.
				outgoingLight += glint * base * .85;
				float value = dot(outgoingLight, vec3(.2126,.7152,.0722));
				outgoingLight = mix(vec3(value),outgoingLight,.94-.09*skin);
				// Soften hot highlights and preserve detail in bright fur.
				vec3 lit=max(outgoingLight-.36,0.);
				outgoingLight=min(outgoingLight,vec3(.36))+lit/(1.+lit*1.24);
				outgoingLight=pow(outgoingLight,vec3(1.055,1.042,1.019));
				#include <opaque_fragment>
			`
				);
		if (maps) {
			shader.uniforms.weave = { value: maps.cloth.map };
			shader.uniforms.steelMap = { value: maps.steel.map };
			shader.uniforms.headdress = { value: head ? 1 : 0 };
			shader.uniforms.clothScale = {
				value: maps.hide ? new Vector3(0.042, 0.028, 0.482) : new Vector3(0.018, 0.016, 0.502)
			};
			shader.uniforms.clothReady = maps.cloth.ready;
			shader.uniforms.steelReady = maps.steel.ready;
			shader.fragmentShader =
				'uniform sampler2D weave, steelMap; uniform float clothReady, steelReady, headdress; uniform vec3 clothScale;\n' +
				shader.fragmentShader.replace(
					'#include <lights_phong_fragment>',
					`
				// Use the unposed part so the embroidery follows the sleeves and coat.
				vec2 st = vec2(localPoint.x + .68*localPoint.z,localPoint.y);
				float yarn = (texture2D(weave,st * clothScale.xy * (1.-.28*silk + .92*headdress)).r - clothScale.z)*clothReady;
				float pits = (texture2D(steelMap,uv*.035).r - .396)*steelReady;
				float pile = 1.-step(.5,finishId)+silk;
				// The shorter coat of hair on a pelt hood follows the grain.
				// Keep the lips and the whites of the eyes free of cloth detail.
				float hood = smoothstep(.025,.04,clothScale.x);
				pile *= mix(1.,max(silk,hood * smoothstep(6.,11.,length(localPoint.xy))),headdress);
				float detail = yarn * pile * (1.+.48*headdress*hood) + pits * metal;
				diffuseColor.rgb*=clamp(1. + 2.35*detail,.52,1.52);
				// Gilt threads pick up the light along the raised vines. The
				// mip chain naturally fades the pattern at combat distance.
				float goldThread = silk * smoothstep(.018,.135,yarn);
				diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.85,.45,.09),.74*goldThread);
				vec3 bevel = vec3(-dFdx(detail),-dFdy(detail),0.);
				normal = normalize(normal + bevel*min(1., abs(normal.z)*1.6));
				#include <lights_phong_fragment>
				`
				);
		}
	};
	return material;
}
