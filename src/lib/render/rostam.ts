import {
	type BufferGeometry,
	Bone,
	Group,
	Matrix4,
	MeshStandardMaterial,
	Quaternion,
	SkinnedMesh,
	SRGBColorSpace,
	Texture,
	TextureLoader,
	Vector3,
	type Vector4
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { fighterAsset } from './asset';

const yAxis = new Vector3(0, 1, 0);
const down = new Vector3(0, -1, 0);
const one = new Vector3(1, 1, 1);

// The atlas covers the entire warrior. A second, orthographically registered
// UV set preserves his eyes, scar and beard in close-ups. Bind-space
// coordinates keep the detail locked to the skin during deformation.
function portrait(
	material: MeshStandardMaterial,
	map: Texture,
	hands: Texture,
	expression: Vector4
) {
	map.colorSpace = hands.colorSpace = SRGBColorSpace;
	map.anisotropy = hands.anisotropy = 4;
	material.onBeforeCompile = (shader) => {
		shader.uniforms.fistDetail = { value: hands };
		shader.uniforms.rostamFace = { value: map };
		shader.uniforms.rostamAction = { value: expression };
		shader.vertexShader =
			'varying vec3 restPoint, restNormal;\n' +
			shader.vertexShader.replace(
				'#include <begin_vertex>',
				'#include <begin_vertex>\nrestPoint = position; restNormal = normal;'
			);
		shader.fragmentShader =
			`
			varying vec3 restPoint, restNormal;
			uniform sampler2D rostamFace, fistDetail;
			// Each quadrant was registered against an orthographic view of
			// the unposed hand. Exclude slate background texels at silhouettes.
			vec4 fistSample(vec2 xy, vec2 tile){
				vec2 st = tile + clamp(xy / 44., vec2(-.24), vec2(.24));
				vec3 pigment = texture2D(fistDetail,st).rgb;
				float coverage = smoothstep(.012,.07,pigment.r - pigment.b);
				return vec4(pigment * coverage,coverage);
			}
			uniform vec4 rostamAction;
		` +
			shader.fragmentShader.replace(
				'#include <map_fragment>',
				`
			#include <map_fragment>
			vec3 p = restPoint;
			float side = abs(p.x);
			if (side>44. && p.y>89. && p.y<115.){
				vec3 up = normalize(vec3(.12,1.,-.55));
				vec3 right = normalize(cross(up,vec3(1.,0.,1.)));
				mat3 frame = mat3(right,up,cross(right,up));
				vec3 q = vec3(side-56.,p.y-101.5,p.z-23.2)*frame;
				vec3 n = normalize((restNormal * vec3(sign(p.x),1.,1.))*frame);
				vec4 w = max(vec4(n.z,-n.z,-n.x,-n.y),vec4(0.));
				w *= w;
				vec4 tone = w.x*fistSample(q.xy,vec2(.25,.75))
					+ w.y*fistSample(vec2(-q.x,q.y),vec2(.75,.75))
					+ w.z*fistSample(q.zy,vec2(.25,.25))
					+ w.w*fistSample(q.xz,vec2(.75,.25));
				float weight = .9*smoothstep(.03,.7,tone.w)*(1.-smoothstep(6.,8.,q.y));
				diffuseColor.rgb = mix(diffuseColor.rgb,tone.rgb/max(.01,tone.w),weight);
			}
			if (side<17. && p.y>174. && p.y<212. && p.z>3.) {
			float front = smoothstep(3.,12.,p.z);
			float fade = (1. - smoothstep(9.,16.8, side)) * smoothstep(174.,181.,p.y)
				* (1. - smoothstep(206.,212.,p.y)) * front;
			vec2 uvFace = vec2(0.5+p.x/39.11, 0.5+(p.y-190.)/44.);
			vec3 tint = texture2D(rostamFace,uvFace).rgb;
			float eye = (1.-smoothstep(1.3,2.5,abs(side-3.78)))*(1.-smoothstep(.26,.84,abs(p.y-197.38)));
			tint *= 1.+.9*eye;
			float lip = (1.-smoothstep(1.45,3.6,side)) *
				(1.-smoothstep(.03,.18+.42*rostamAction.x, abs(p.y-189.36+.045*side*side)));
			tint *= 1.-.91*rostamAction.x*lip;
			diffuseColor.rgb = mix(diffuseColor.rgb,tint, fade);
			}
			`
			);
	};
}

export async function loadRostam() {
	const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
	const [file, face, hands] = await Promise.all([
		fetch(fighterAsset('models/rostam.glb'), { signal: AbortSignal.timeout(15000) }).then(
			async (response) => {
				if (!response.ok) throw new Error('Could not load Rostam: ' + response.status);
				return loader.parseAsync(await response.arrayBuffer(), '');
			}
		),
		new TextureLoader().loadAsync(fighterAsset('models/rostam-portrait.webp')),
		new TextureLoader().loadAsync(fighterAsset('models/rostam-fists.webp'))
	]);
	return rostamCostume(file.scene, face, hands);
}

export function rostamCostume(scene: Group, face: Texture, hands: Texture) {
	const source = scene.getObjectByName('Rostam');
	if (!(source instanceof SkinnedMesh) || !(source.material instanceof MeshStandardMaterial))
		throw new Error('Invalid Rostam skin');
	let users = 0;
	const geometry = source.geometry as BufferGeometry;
	const material = source.material;
	if (material.map) material.map.anisotropy = 4;
	return (root: Group) => {
		const instance = clone(scene);
		const mesh = instance.getObjectByName('Rostam') as SkinnedMesh;
		const body = root.children[0];
		const motion = (name: string) => body.getObjectByName(name)!;
		const weapon = motion('weapon');
		const torso = motion('torso'),
			head = motion('head');
		const expression = head.userData.expression as Vector4;
		const previous = body.children.filter((node) => node.name !== 'weapon' && node.visible);
		const surface = material.clone();
		portrait(surface, face, hands, expression);
		mesh.material = surface;
		mesh.castShadow = mesh.receiveShadow = true;
		mesh.frustumCulled = false;

		// Flatten the imported hierarchy once. The existing IK solver
		// produces absolute transforms in body-local centimetres.
		instance.updateMatrixWorld(true);
		const bones = new Map<string, Bone>();
		const restPose = new Map<Bone, Matrix4>();
		for (const bone of mesh.skeleton.bones) {
			bones.set(bone.name, bone);
			restPose.set(bone, bone.matrixWorld.clone());
		}
		for (const bone of bones.values()) {
			bone.matrixAutoUpdate = false;
			instance.add(bone);
		}
		const bone = (name: string) => bones.get(name)!;
		const pivot = (joint: Bone) => new Vector3().setFromMatrixPosition(restPose.get(joint)!);
		const spine = bone('Spine'),
			pelvis = bone('Pelvis'),
			hood = bone('Head'),
			drape = bone('Drape');
		const hipTurn = new Quaternion(),
			flapTurn = new Quaternion(),
			stance = new Vector3();
		const mask = mesh.morphTargetInfluences!;
		const frame = new Quaternion(),
			axis = new Vector3();
		function place(joint: Bone, p: Vector3, q: Quaternion, size = one) {
			joint.matrix.compose(p, q, size);
		}

		// Remove the original abduction and bend of each rest segment
		// independently. Only the longitudinal scale follows the IK length.
		function segment(start: Bone, end: Bone, length: number, roll = 0) {
			const delta = pivot(end).sub(pivot(start));
			const stretch = new Vector3(1, length / delta.length(), 1);
			const bind = new Quaternion()
				.setFromAxisAngle(yAxis, roll)
				.multiply(new Quaternion().setFromUnitVectors(delta.normalize(), down));
			const rotation = new Matrix4().makeRotationFromQuaternion(bind);
			const orient = new Quaternion();
			return {
				orient,
				apply(driver: typeof torso) {
					orient.copy(driver.quaternion).multiply(bind);
					start.matrix.compose(driver.position, driver.quaternion, stretch).multiply(rotation);
				}
			};
		}
		const limbs = ([-1, 1] as const).map((s) => {
			const side = s === -1 ? 'R' : 'L',
				prefix = s === -1 ? 'rear ' : 'lead ';
			const arm = motion(prefix + 'arm'),
				forearm = motion(prefix + 'forearm'),
				fist = motion(prefix + 'fist');
			const thigh = motion(prefix + 'thigh'),
				shin = motion(prefix + 'shin'),
				boot = motion(prefix + 'boot');
			const hand = bone('Hand' + side),
				foot = bone('Foot' + side);
			const elbow = bone('Elbow' + side),
				knee = bone('Knee' + side);
			const upper = segment(bone('Arm' + side), elbow, 35.5, Math.PI / 2);
			const lower = segment(bone('Forearm' + side), hand, 32.5, Math.PI / 2 - s * 0.53);
			const femur = segment(bone('Thigh' + side), knee, 52);
			const calf = segment(bone('Shin' + side), foot, 50);
			const grip = new Quaternion()
				.setFromAxisAngle(yAxis, s === -1 ? -1.78 : 1.22)
				.multiply(
					new Quaternion().setFromUnitVectors(new Vector3(-s * 1.2, -10, 5.5).normalize(), down)
				);
			// Turn the closed right palm around the haft as the mace is drawn.
			const held = new Quaternion().setFromAxisAngle(yAxis, -0.57).multiply(grip);
			const twist = new Quaternion();
			const apron = bone('Skirt' + side);
			const vertical = new Vector3(s * 0.155, -1, 0.07).normalize();
			const from = new Vector3(),
				to = new Vector3(),
				turn = new Quaternion();
			const toe = new Quaternion().setFromAxisAngle(yAxis, -s * 0.13);
			return {
				thigh,
				shin,
				apply() {
					upper.apply(arm);
					lower.apply(forearm);
					place(elbow, forearm.position, frame.slerpQuaternions(upper.orient, lower.orient, 0.5));
					const draw = s === -1 && weapon.visible ? weapon.scale.x : 0;
					twist.slerpQuaternions(grip, held, draw);
					place(hand, fist.position, frame.copy(fist.quaternion).multiply(twist));
					femur.apply(thigh);
					from.copy(vertical).applyQuaternion(hipTurn);
					to.subVectors(shin.position, thigh.position).normalize();
					turn.setFromUnitVectors(from, to).multiply(hipTurn).slerp(hipTurn, 0.24);
					place(apron, thigh.position, turn);
					calf.apply(shin);
					place(knee, shin.position, frame.slerpQuaternions(femur.orient, calf.orient, 0.5));
					place(foot, boot.position, frame.copy(boot.quaternion).multiply(toe));
				}
			};
		});

		function sync() {
			place(spine, torso.position, torso.quaternion);
			place(hood, head.position, frame.copy(head.quaternion).slerp(torso.quaternion, 0.06));
			stance.subVectors(limbs[1].thigh.position, limbs[0].thigh.position);
			hipTurn
				.setFromAxisAngle(yAxis, Math.atan2(-stance.z, stance.x))
				.slerp(torso.quaternion, 0.58);
			place(pelvis, torso.position, hipTurn);
			// The gold tabs hang between the knees rather than stretching
			// all the way to both boots on a high kick.
			axis
				.addVectors(limbs[0].shin.position, limbs[1].shin.position)
				.addScaledVector(torso.position, -2);
			axis.y = Math.min(-38, axis.y);
			flapTurn.setFromUnitVectors(down, axis.normalize()).multiply(hipTurn).slerp(hipTurn, 0.41);
			place(drape, torso.position, flapTurn);
			for (const limb of limbs) limb.apply();
			mask[0] = expression.x;
			mask[1] = expression.y;
			instance.matrixWorldNeedsUpdate = true;
		}
		function rest() {
			for (const [bone, mat] of restPose) bone.matrix.copy(mat);
			mask.fill(0);
			instance.matrixWorldNeedsUpdate = true;
		}
		sync();
		users++;
		for (const part of previous) part.visible = false;
		body.add(instance);
		let disposed = false;
		return {
			sync,
			rest,
			dispose() {
				if (disposed) return;
				disposed = true;
				instance.removeFromParent();
				for (const part of previous) part.visible = true;
				mesh.skeleton.dispose();
				surface.dispose();
				if (--users === 0) {
					geometry.dispose();
					for (const map of new Set([
						material.map,
						material.normalMap,
						material.roughnessMap,
						material.metalnessMap,
						hands,
						face
					]))
						map?.dispose();
				}
			}
		};
	};
}

export async function attachRostam(root: Group) {
	return (await loadRostam())(root);
}
