import {
	AdditiveBlending,
	BufferGeometry,
	Color,
	DoubleSide,
	Float32BufferAttribute,
	Mesh,
	ShaderMaterial,
	Vector3,
	Vector4,
	type Material,
	type Object3D,
	type SkinnedMesh
} from 'three';
import { roster } from '../game/roster';
import type { FighterId } from '../game/types';

// Paint the heat on the actual moving skin. The hands keep their knuckle
// and palm detail. The eyes use the portrait's unposed coordinates, so
// strands of hair, the brow, a raised fist, etc. occlude them normally.
const eyes = `
	vec3 d = vec3(abs(sourcePoint.x - pupils.x)-pupils.y,
		sourcePoint.y-pupils.z, sourcePoint.z-pupils.w) / pupils.y;
	if (chargeSignal.z > .0 && abs(d.x) < 1.3 && abs(d.y) < .9 && d.z > -1.1) {
		vec2 slit = vec2(d.x*1.95, (d.y - d.x*.105)*5.65);
		float r = dot(slit,slit);
		float glint = 1. - smoothstep(.02,.87,r);
		float gleam = 1.35*glint + .22*exp(-.32*r) + .027*exp(-.075*r);
		outgoingLight += chargeSignal.z * smoothstep(-1.1,-.38,d.z)
			* (auraColor*gleam + vec3(.68*glint*glint));
	}
`;
const hands = `
	if (chargeSignal.x > .0) {
		float rim = 1.-abs(dot(normal,normalize(vViewPosition)));
		float along = -sourcePoint.y;
		float fingers = smoothstep(.6,12.,along);
		float pulse = .5+.5*cos(.52*along+.23*sourcePoint.x-chargeSignal.y*3.6);
		float light = .019 + .068*fingers + .92*rim*rim + .117*pulse*pulse;
		outgoingLight += chargeSignal.x*smoothstep(-2.,3.,along) *
			(auraColor * light + vec3(.14*rim*rim));
	}
`;

// Four translucent halos and ten ember pinpoints share one draw call.
// Project at the scale of the model, just above the lit surfaces.
// The depth test lets the glow fall behind either fighter.
function bloom() {
	const geometry = new BufferGeometry();
	const positions: number[] = [];
	const indices: number[] = [];
	for (let i = 0; i < 14; i++) {
		for (const [x, y] of [
			[-1, -1],
			[1, -1],
			[1, 1],
			[-1, 1]
		])
			positions.push(x, y, i);
		const j = i * 4;
		indices.push(j, j + 1, j + 2, j, j + 2, j + 3);
	}
	geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
	geometry.setIndex(indices);
	return geometry;
}
const vertexShader = `
	uniform vec3 centers[4];
	uniform vec3 gaze;
	uniform vec3 chargeSignal;
	uniform float stature;
	varying vec2 point;
	varying float alpha;
	varying float slot;
	void main() {
		point=position.xy;
		slot=position.z;
		bool eye = slot < 2.;
		bool spark = slot >= 4.;
		int index = spark ? 2+int(mod(slot,2.)) : int(slot);
		vec4 center = modelViewMatrix*vec4(centers[index],1.);
		float unit=length(modelViewMatrix[0].xyz);
		float size = eye ? 7.9 : 25.*stature;
		alpha = eye ? chargeSignal.z : chargeSignal.x;
		if (eye) {
			vec3 across = normalize(centers[1]-centers[0]);
			vec3 facing = normalize(mat3(modelViewMatrix) * (gaze + across*(slot-.5)*.82));
			vec3 view = isOrthographic ? vec3(0.,0.,1.) : normalize(-center.xyz);
			alpha *= smoothstep(-.08,.45,dot(facing,view));
		}
		if (spark) {
			float seed = slot*2.4;
			float life = fract(slot*.313 + chargeSignal.y*(.48+.18*cos(seed)));
			float angle = seed + (life-.5)*1.15;
			center.xyz += unit*stature*vec3(cos(angle)*10., 25.*life-8.,sin(angle)*9.);
			float live = 4.*life*(1.-life);
			size=(1.13+.46*sin(seed))*live*stature;
			alpha*=live;
			point.y*=.69;
		}
		center.xy+=unit*size*position.xy;
		center.z+=unit*(eye?2.4:8.);
		gl_Position=projectionMatrix*center;
	}
`;
const fragmentShader = `
	uniform vec3 haloColor;
	varying vec2 point;
	varying float alpha;
	varying float slot;
	void main() {
		float r=dot(point,point);
		vec3 light=haloColor;
		float brightness;
		if (slot<2.) {
			float blade=point.x*point.x+19.*point.y*point.y;
			brightness=.28*exp(-6.*r)+.14*exp(-3.*blade);
		} else if (slot<4.) {
			brightness=.19*exp(-3.15*r)+.042*exp(-12.*r);
		} else {
			float ember=exp(-8.*r);
			light+=vec3(.65*ember);
			brightness=.94*ember+.26*exp(-3.*r);
		}
		gl_FragColor=vec4(light,alpha*brightness*(1.-smoothstep(.65,1.,r)));
	}
`;

export function chargeRadiance(id: FighterId, root: Object3D) {
	const skin = root.getObjectByProperty('isSkinnedMesh', true) as SkinnedMesh | undefined;
	const face = root.getObjectByName('head') as Mesh;
	const blink = face.userData.expression as Vector4;
	const bone = skin?.skeleton.getBoneByName('Head');
	const head = bone ?? face;
	const inverse =
		skin && bone ? skin.skeleton.boneInverses[skin.skeleton.bones.indexOf(bone)] : undefined;
	const palms = ['rear ', 'lead '].map(
		(side) => root.getObjectByName(side + (skin ? 'fingers' : 'fist')) as Mesh
	);
	const color = new Color(roster[id].color);
	// Brightness, animation time and blink-adjusted eye intensity.
	const chargeSignal = new Vector3();
	const pupils = skin
		? new Vector4(0, 3.7, 192, 12)
		: new Vector4(0, blink.z > 3 ? 3.88 : blink.z > 1.4 ? 4.95 : 4.49, blink.z, 11);

	function illuminate(material: Material, detail: string) {
		const prepare = material.onBeforeCompile.bind(material);
		const key = material.customProgramCacheKey();
		material.customProgramCacheKey = () => key + (detail === eyes ? '-eyes' : '-fingers');
		material.onBeforeCompile = (shader, renderer) => {
			prepare(shader, renderer);
			if (detail === eyes && shader.uniforms.orbit)
				pupils.copy(shader.uniforms.orbit.value as Vector4);
			shader.uniforms.pupils = { value: pupils };
			shader.uniforms.chargeSignal = { value: chargeSignal };
			shader.uniforms.auraColor = { value: color };
			shader.vertexShader =
				'varying vec3 sourcePoint;\n' +
				shader.vertexShader.replace(
					'#include <begin_vertex>',
					`#include <begin_vertex>\nsourcePoint=${skin && detail === hands ? 'anatomy.xyz' : 'position'};`
				);
			shader.fragmentShader =
				'uniform vec3 auraColor, chargeSignal; uniform vec4 pupils; varying vec3 sourcePoint;\n' +
				shader.fragmentShader.replace(
					'#include <opaque_fragment>',
					'{' + detail + '}\n#include <opaque_fragment>'
				);
		};
	}
	illuminate((skin ?? face).material as Material, eyes);
	// The fitted hands have their own shared skin material. Procedural
	// fists use the body material so isolate them before adding a rim.
	const original = palms[0].material as Material;
	const palm = skin ? original : original.clone();
	if (!skin) {
		palm.onBeforeCompile = original.onBeforeCompile.bind(original);
		palm.customProgramCacheKey = original.customProgramCacheKey.bind(original);
		for (const hand of palms) hand.material = palm;
	}
	illuminate(palm, hands);
	const gaze = new Vector3();
	const centers = Array.from({ length: 4 }, () => new Vector3());
	const material = new ShaderMaterial({
		uniforms: {
			haloColor: { value: color.clone().convertLinearToSRGB() },
			chargeSignal: { value: chargeSignal },
			centers: { value: centers },
			gaze: { value: gaze },
			stature: { value: palms[0].scale.y }
		},
		vertexShader,
		fragmentShader,
		blending: AdditiveBlending,
		transparent: true,
		side: DoubleSide,
		depthWrite: false,
		forceSinglePass: true
	});
	const halo = new Mesh(bloom(), material);
	halo.name = 'full meter';
	halo.visible = false;
	halo.frustumCulled = false;
	halo.renderOrder = 2;
	head.parent!.add(halo);

	let level = 0;
	function draw(full: boolean, ms: number, reduced: boolean) {
		if (reduced) level = full ? 1 : 0;
		else level = full ? Math.min(1, level + ms / 180) : Math.max(0, level - ms / 245);
		halo.visible = level > 0;
		chargeSignal.x = chargeSignal.z = 0;
		if (!level) return;
		// Reduced motion keeps only the four steady pools of light.
		halo.geometry.setDrawRange(0, reduced ? 24 : Infinity);
		chargeSignal.y = reduced ? 0 : chargeSignal.y + ms * 0.001;
		const intensity =
			level * level * (3 - 2 * level) * (reduced ? 0.93 : 1 + 0.09 * Math.sin(4 * chargeSignal.y));
		chargeSignal.x = intensity;
		chargeSignal.z = intensity * (1 - Math.min(1, 1.28 * blink.y));
		// Bring the portrait anchors into the same parent space as the
		// articulated hands, using the actual head bone after IK and speech.
		if (head.matrixAutoUpdate) head.updateMatrix();
		gaze.set(0, 0, 1).transformDirection(head.matrix);
		for (let i = 0; i < 2; i++) {
			const point = centers[i].set(pupils.x + (i ? 1 : -1) * pupils.y, pupils.z, pupils.w);
			if (inverse) point.applyMatrix4(inverse);
			point.applyMatrix4(head.matrix);
			const hand = palms[i];
			centers[i + 2]
				.set(0, -8.8, 1.5)
				.multiply(hand.scale)
				.applyQuaternion(hand.quaternion)
				.add(hand.position);
		}
	}
	function reset() {
		chargeSignal.set(0, 0, 0);
		level = 0;
		halo.visible = false;
	}
	function dispose() {
		halo.removeFromParent();
		halo.geometry.dispose();
		material.dispose();
		if (!skin) palm.dispose();
	}
	return { draw, reset, dispose };
}
