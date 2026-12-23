import {
	DataTexture,
	LinearFilter,
	LinearMipmapLinearFilter,
	MeshPhongMaterial,
	RepeatWrapping
} from 'three';

// Fine tooling and a larger mottled grain. Sampling in the part's own space
// keeps both scales anchored through a kick and avoids allocating a UV atlas.
function grainMap() {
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

export function fighterMaterial() {
	const grain = grainMap();
	const material = new MeshPhongMaterial({ vertexColors: true, specular: 0x261f22, shininess: 18 });
	material.addEventListener('dispose', () => grain.dispose());
	material.onBeforeCompile = (shader) => {
		shader.uniforms.grain = { value: grain };
		shader.vertexShader =
			'varying vec3 localPoint;\n' +
			shader.vertexShader.replace(
				'#include <begin_vertex>',
				'#include <begin_vertex>\nlocalPoint = position;'
			);
		shader.fragmentShader =
			'varying vec3 localPoint;\nuniform sampler2D grain;\n' +
			shader.fragmentShader
				.replace(
					'#include <normal_fragment_maps>',
					`
				#include <normal_fragment_maps>
				vec3 base = diffuseColor.rgb;
				float metal = smoothstep(.23,.65,base.r) * smoothstep(.19,.45,base.g/max(.001,base.r)) *
					(1.-smoothstep(.34,.67,base.b/max(.001,base.g)));
				vec2 uv = localPoint.xy + localPoint.z * vec2(.53,.72);
				vec4 fine = texture2D(grain,uv*.014) - .5;
				vec4 marks = texture2D(grain,(localPoint.zy+localPoint.x*vec2(-.56,.25))*.0023) - .5;
				float wear = fine.r*.56 + marks.g*.23;
				diffuseColor.rgb *= 1.+wear;
				normal = normalize(normal + (fine.gba+marks.rba*.48) * (.087+.052*metal));
			`
				)
				.replace(
					'#include <lights_phong_fragment>',
					`
				#include <lights_phong_fragment>
				material.specularColor = mix(specular,vec3(.61,.40,.22),metal);
				material.specularShininess = mix(shininess,34.,metal);
			`
				)
				.replace(
					'#include <opaque_fragment>',
					`
				float facing = clamp(dot(normal, normalize(vViewPosition)),0.,1.);
				float edge = pow(1.-facing,3.);
				float key = smoothstep(-.35,.49,normal.y+.21*normal.x);
				outgoingLight *= mix(vec3(.47,.47,.70), vec3(1.15,1.12,1.05),key);
				outgoingLight += edge*mix(vec3(.075,.085,.15),vec3(1.14,.60,.27),key);
				#include <opaque_fragment>
			`
				);
	};
	return material;
}
