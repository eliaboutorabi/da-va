import type { MeshStandardMaterial } from 'three';
import type { FighterId } from '../game/types';
import { grainMap } from './material';

// The scans are each a single skinned mesh. Keep one draw and distinguish
// cloth, bright trim and flesh inside the original PBR pass. XYZ stays in
// bind-pose centimetres. W follows the moving vertex above the arena floor.
const scanning = `
	varying vec4 scanPoint;
`;
const finish = `
	#include <normal_fragment_maps>
	vec3 albedo = diffuseColor.rgb;
	float value = dot(albedo, vec3(.2126,.7152,.0722));
	float faceZone = smoothstep(169.,181.,scanPoint.y)*(1.-smoothstep(197.,204.,scanPoint.y))
		*(1.-smoothstep(8.,14.,abs(scanPoint.x)))*smoothstep(-2.,5.,scanPoint.z);
	float skinHue = smoothstep(.33,.55,albedo.b/(albedo.g+.002))
		*smoothstep(.045,.2,albedo.r-albedo.b);
	float flesh = max(faceZone,skinHue);
	// The embedded B channel is narrow, with much of the brass or gold
	// below .1. Use its roughness and pigment to separate warm gilding
	// from black hair, bare arms and ochre on the leopard pelt.
	float yellow = smoothstep(.26,.57,albedo.g/(albedo.r+.006))
		*smoothstep(.018,.091,albedo.g-albedo.b);
	float polish = 1.-smoothstep(.41,.8,roughnessFactor);
	float castMetal = smoothstep(.019,.064,metalnessFactor);
	float metalMask = max(castMetal*.87,yellow*(.59+.36*polish))
		*(1.-flesh)*smoothstep(.009,.066,value);
	float velvet = (1.-metalMask)*(1.-flesh);
	// Fine relief is attached to the unposed surface. The mip chain
	// naturally removes the small-scale grain beyond portrait distance.
	vec2 st = (scanPoint.xy + scanPoint.z * vec2(.49,.33))*.066;
	vec4 pores = texture2D(scanGrain,st)-.5;
	diffuseColor.rgb *= 1.+pores.r*(.22-.12*flesh);
	normal = normalize(normal + pores.gba*(.064-.025*flesh));
	roughnessFactor = mix(max(.57+.14*flesh,roughnessFactor),.337+.11*pores.r,metalMask);
	metalnessFactor = max(metalnessFactor,.71*metalMask);
`;

const response = `
	// The arena is a painted backdrop, so metal lacks an environment
	// reflection. Approximate the bright sky and the thin band of light
	// just above the horizon in world space, including on reverse shots.
	vec3 look = normalize(vViewPosition);
	float nDotV = saturate(dot(normal, look));
	float edge = (1.-nDotV)*(1.-nDotV);
	float reflectedY = dot(viewMatrix[1].xyz, reflect(-look,normal));
	float skyBand = smoothstep(-.1,.62,reflectedY);
	float horizonLine = max(0.,1.-abs(reflectedY-.19)*7.);
	vec3 polishTint = sqrt(albedo/max(.01,max(albedo.r,max(albedo.g,albedo.b))));
	vec3 reflectedSky = vec3(.149,.16,.173)*skyBand + vec3(.53,.415,.27)*horizonLine*horizonLine;
	outgoingLight += metalMask*polishTint*reflectedSky;
	// A warm return from below the cheek and a narrow sheen on fabric.
	// Keep deep hollows dark and avoid a bright outline on dark hair.
	float keyRatio = dot(outgoingLight,vec3(.2126,.7152,.0722))/max(.039,value);
	float shade = 1.-smoothstep(.35,.88,keyRatio);
	outgoingLight += albedo*flesh*vec3(.097,.068,.05)*(1.+1.68*shade*faceZone);
	outgoingLight += sqrt(albedo)*velvet*edge*vec3(.077,.07,.056)
		*smoothstep(-.46,.38,normal.y);
	outgoingLight *= mix(.65,1.,smoothstep(.015,.32,scanPoint.w));
	// Compress bright sparks and fire spill before the game applies the
	// metered eye effect. Preserve the relative colour of bright fabrics.
	float luma = dot(outgoingLight,vec3(.2126,.7152,.0722));
	outgoingLight = mix(vec3(luma),outgoingLight,.987-.068*flesh);
	// Retain separation in dark leather, then ease up into mid-tones.
	outgoingLight *= .84 + .235*smoothstep(.004,.094,luma);
	vec3 hot = max(vec3(0.),outgoingLight-.45);
	outgoingLight = min(outgoingLight,vec3(.45))+hot/(1.+1.52*hot);
	#include <opaque_fragment>
`;

export function finishScan(material: MeshStandardMaterial, id: FighterId) {
	const grain = grainMap();
	material.addEventListener('dispose', () => grain.dispose());
	// Preserve the sign of the normal map's Y axis from the glTF loader.
	const hide = id === 'div-e-sepid' || id === 'rostam' || id === 'manticore';
	material.normalScale.multiplyScalar(hide ? 1.09 : 1.23);
	const original = material.onBeforeCompile.bind(material);
	const key = material.customProgramCacheKey();
	material.customProgramCacheKey = () => key + '-surface';
	material.onBeforeCompile = (shader, renderer) => {
		original(shader, renderer);
		shader.uniforms.scanGrain = { value: grain };
		shader.vertexShader =
			scanning +
			shader.vertexShader.replace(
				'#include <project_vertex>',
				'#include <project_vertex>\n scanPoint = vec4(position,(modelMatrix * vec4(transformed,1.)).y);'
			);
		shader.fragmentShader =
			scanning +
			'uniform sampler2D scanGrain;\n' +
			shader.fragmentShader
				.replace('#include <normal_fragment_maps>', finish)
				.replace('#include <opaque_fragment>', response);
	};
}
