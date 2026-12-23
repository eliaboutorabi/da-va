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
	const material = new MeshPhongMaterial({ vertexColors: true, specular: 0x1d191b, shininess: 18 });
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
				// Keep skin and hair softer than embossed metal and woven cloth.
    float skin = 0.;
    #ifdef PORTRAIT
      skin = smoothstep(3.,9.,localPoint.z) * (1.-smoothstep(5.5,9.,localPoint.y)) *
        smoothstep(-22.,-14.,localPoint.y) * (1.-smoothstep(9.,13.,abs(localPoint.x)));
      metal *= 1.-.94*skin;
    #endif
    vec2 uv = localPoint.xy + localPoint.z * vec2(.53,.72);
				vec4 fine = texture2D(grain,uv*.014) - .5;
				vec4 marks = texture2D(grain,(localPoint.zy+localPoint.x*vec2(-.56,.25))*.0023) - .5;
				float wear = fine.r*.54 + marks.g*.36 + marks.a*.16;
				diffuseColor.rgb *= 1.+wear*(1.-.53*skin);
				normal = normalize(normal + (fine.gba+marks.rba*.48) * (.075+.073*metal));
			`
				)
				.replace(
					'#include <lights_phong_fragment>',
					`
				#include <lights_phong_fragment>
				material.specularColor = mix(specular,vec3(.51,.36,.25),metal);
				material.specularShininess = mix(shininess,48.,metal);
			`
				)
				.replace(
					'#include <opaque_fragment>',
					`
				float facing = clamp(dot(normal, normalize(vViewPosition)),0.,1.);
				float edge = pow(1.-facing,3.);
				float key = smoothstep(-.35,.49,normal.y+.21*normal.x);
				outgoingLight *= mix(vec3(.45,.49,.66), vec3(1.14,1.12,1.09),key);
				outgoingLight += edge*mix(vec3(.022,.034,.063),vec3(.53,.29,.135),key);
                outgoingLight += skin*base*vec3(.084,.054,.038)*(1.-.55*key);
                float value = dot(outgoingLight, vec3(.2126,.7152,.0722));
                outgoingLight = mix(vec3(value),outgoingLight,.91+.014*skin);
                // Soften hot highlights and preserve detail in bright fur.
                vec3 lit=max(outgoingLight-.36,0.);
                outgoingLight=min(outgoingLight,vec3(.36))+lit/(1.+lit*1.24);
                outgoingLight=pow(outgoingLight,vec3(1.055,1.042,1.019));
				#include <opaque_fragment>
			`
				);
	};
	return material;
}
