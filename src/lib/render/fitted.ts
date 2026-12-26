import {
	type BufferGeometry,
	type Object3D,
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

import type { FighterId } from '../game/types';
import { likeness, loadLikeness } from './likeness';
import type { Costume, Motion } from './fighter';

type Extensions = {
	vipers?: ReturnType<Costume>['vipers'];
	sync(state: Motion): void;
	rest(): void;
	dispose(): void;
};

type Profile = {
	name: 'Rostam' | 'Zahak' | FighterId;
	mount?(instance: Object3D, body: Object3D, spine: Bone): Extensions;
	textures?: Texture[];
};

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
	expression: Vector4,
	king: boolean
) {
	map.colorSpace = hands.colorSpace = SRGBColorSpace;
	map.anisotropy = hands.anisotropy = 4;
	material.customProgramCacheKey = () => (king ? 'king' : 'hero');
	material.onBeforeCompile = (shader) => {
		if (king) {
			// Tone down the lighting baked into the scan on bare skin and hair.
			// Keep the gilded sleeve trim, crown and earring highlights intact.
			shader.fragmentShader = shader.fragmentShader
				.replace(
					'#include <map_fragment>',
					`
					#include <map_fragment>
					float sleeve = restPoint.y + .47*(abs(restPoint.x)-41.);
					float arm = smoothstep(29.,34.,abs(restPoint.x)) *
						smoothstep(133.,138.,sleeve) * (1.-smoothstep(146.,150.,sleeve));
					vec3 tan = diffuseColor.r * vec3(.78,.33,.19);
					diffuseColor.rgb = mix(diffuseColor.rgb, tan, arm * .68);
					float back = 1.-smoothstep(-9.,3.,restPoint.z);
					float hair = max(back,smoothstep(9.,16.,abs(restPoint.x))) *
						smoothstep(162.,178.,restPoint.y+back*7.) * (1.-smoothstep(199.,203.,restPoint.y));
					hair *= 1. - smoothstep(.07,.26,diffuseColor.r-diffuseColor.b);
					diffuseColor.rgb *= 1.-hair*.59;
				`
				)
				.replace(
					'#include <roughnessmap_fragment>',
					`
					#include <roughnessmap_fragment>
					float skin = max(arm,step(44.,abs(restPoint.x)) * (1.-smoothstep(108.,113.,restPoint.y)));
					skin = max(skin,smoothstep(169.,180.,restPoint.y)*(1.-smoothstep(199.,202.,restPoint.y)));
					roughnessFactor = max(roughnessFactor,mix(.41,.8,skin));
				`
				);
		}
		shader.uniforms.fistScale = { value: king ? 1.085 : 1 };
		shader.uniforms.fistCenter = {
			value: king ? new Vector3(53, 102.32, 14.255) : new Vector3(56, 101.5, 23.2)
		};
		shader.uniforms.fistUp = {
			value: king ? new Vector3(-0.05, 1, -0.38) : new Vector3(0.12, 1, -0.55)
		};
		shader.uniforms.fistBack = { value: king ? new Vector3(0.89, 0, 0.45) : new Vector3(1, 0, 1) };
		shader.uniforms.features = {
			value: king ? new Vector3(3.57, 195.6, 188.0) : new Vector3(3.78, 197.38, 189.36)
		};
		shader.uniforms.fistDetail = { value: hands };
		shader.uniforms.portraitMap = { value: map };
		shader.uniforms.facialAction = { value: expression };
		shader.vertexShader =
			'varying vec3 restPoint, restNormal;\n' +
			shader.vertexShader.replace(
				'#include <begin_vertex>',
				'#include <begin_vertex>\nrestPoint = position; restNormal = normal;'
			);
		shader.fragmentShader =
			`
			varying vec3 restPoint, restNormal;
			uniform sampler2D portraitMap, fistDetail;
			// Each quadrant was registered against an orthographic view of
			// the unposed hand. Exclude slate background texels at silhouettes.
			vec4 fistSample(vec2 xy, vec2 tile){
				vec2 st = tile + clamp(xy / 44., vec2(-.24), vec2(.24));
				vec3 pigment = texture2D(fistDetail,st).rgb;
				float coverage = smoothstep(.012,.07,pigment.r - pigment.b);
				return vec4(pigment * coverage,coverage);
			}
			uniform vec4 facialAction;
			uniform float fistScale;
			uniform vec3 fistCenter, fistUp, fistBack, features;
		` +
			shader.fragmentShader.replace(
				'#include <map_fragment>',
				`
			#include <map_fragment>
			vec3 p = restPoint;
			float side = abs(p.x);
			if (side>44. && p.y>89. && p.y<115.){
				vec3 up = normalize(fistUp);
				vec3 right = normalize(cross(up,fistBack));
				mat3 frame = mat3(right,up,cross(right,up));
				vec3 q = (vec3(side,p.yz) - fistCenter)*frame/fistScale;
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
			vec3 tint = texture2D(portraitMap,uvFace).rgb;
			float eye = (1.-smoothstep(1.3,2.5,abs(side-features.x)))*(1.-smoothstep(.26,.84,abs(p.y-features.y)));
			tint *= 1.+.9*eye;
			float lip = (1.-smoothstep(1.45,3.6,side)) *
				(1.-smoothstep(.03,.18+.42*facialAction.x, abs(p.y-features.z+.045*side*side)));
			tint *= 1.-.91*facialAction.x*lip;
			diffuseColor.rgb = mix(diffuseColor.rgb,tint, fade);
			}
			`
			);
	};
}

export type Scan = { scene: Group; face?: Texture; hands?: Texture };
export async function loadScan(id: FighterId) {
	const detailed = id === 'rostam' || id === 'zahak';
	const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
	const [file, face, hands] = await Promise.all([
		fetch(fighterAsset(`models/${id}.glb`), { signal: AbortSignal.timeout(15000) }).then(
			async (response) => {
				if (!response.ok) throw new Error(`Could not load ${id}: ` + response.status);
				return loader.parseAsync(await response.arrayBuffer(), '');
			}
		),
		detailed
			? new TextureLoader().loadAsync(fighterAsset(`models/${id}-portrait.webp`))
			: loadLikeness(id),
		detailed ? new TextureLoader().loadAsync(fighterAsset(`models/${id}-fists.webp`)) : undefined
	]);
	return { scene: file.scene, face, hands };
}

export function fittedCostume({ scene, face, hands }: Scan, profile: Profile) {
	const { name } = profile;
	const king = name === 'Zahak';
	const calibrated = !king && name !== 'Rostam';
	const div = name === 'div-e-sepid' || name === 'akvan';
	const source = scene.getObjectByName(name);
	if (!(source instanceof SkinnedMesh) || !(source.material instanceof MeshStandardMaterial))
		throw new Error(`Invalid ${name} skin`);
	let users = 0;
	const geometry = source.geometry as BufferGeometry;
	const material = source.material;
	if (material.map) material.map.anisotropy = 4;
	return (root: Group) => {
		const instance = clone(scene);
		const mesh = instance.getObjectByName(name) as SkinnedMesh;
		const body = root.children[0];
		const motion = (name: string) => body.getObjectByName(name)!;
		const weapon = motion('weapon');
		const torso = motion('torso'),
			head = motion('head');
		const expression = head.userData.expression as Vector4;
		const previous = body.children.filter(
			(node) => node.name !== 'weapon' && !node.userData.keepWithCostume && node.visible
		);
		const cup = body.getObjectByName('cup');
		let binding = false;
		const props = body.children.filter((node) => node.userData.keepWithCostume);
		const surface = material.clone();
		if (face && hands) portrait(surface, face, hands, expression, king);
		else if (face && calibrated) likeness(surface, face, expression, name);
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
			const upper = segment(bone('Arm' + side), elbow, div ? 39 : 35.5, Math.PI / 2);
			const lower = segment(
				bone('Forearm' + side),
				hand,
				div ? 35 : 32.5,
				Math.PI / 2 - s * (king ? 0.84 : 0.53)
			);
			const femur = segment(bone('Thigh' + side), knee, 52);
			const calf = segment(bone('Shin' + side), foot, 50);
			// Individual cuffs end at different angles, especially on the divs.
			const socket = hand.userData.grip as number[] | undefined;
			const fistAxis = socket ? new Vector3().fromArray(socket) : pivot(hand).sub(pivot(elbow));
			const gripDepth = fistAxis.length();
			const grip = new Quaternion()
				.setFromAxisAngle(yAxis, (s === -1 ? -1.78 : 1.22) - (king ? s * 0.33 : 0))
				.multiply(
					new Quaternion().setFromUnitVectors(
						(calibrated
							? fistAxis
							: king
								? new Vector3(s * 0.5, -10, 3.8)
								: new Vector3(-s * 1.2, -10, 5.5)
						).normalize(),
						down
					)
				);
			// Turn the closed right palm around the grip as the weapon is drawn.
			const held = new Quaternion().setFromAxisAngle(yAxis, -0.57).multiply(grip);
			const twist = new Quaternion();
			const apron = bone('Skirt' + side);
			const vertical = new Vector3(s * 0.155, -1, 0.07).normalize();
			const from = new Vector3(),
				to = new Vector3(),
				turn = new Quaternion();
			const toe = new Quaternion().setFromAxisAngle(yAxis, -s * (king ? 0.23 : 0.13));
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
					// Seat the blade between the thumb and curled fingers throughout
					// the draw, including while the wrist rolls into its grip.
					if (socket && s === -1) {
						const heldItem = draw ? weapon : cup;
						if (heldItem?.visible)
							heldItem.position
								.set(0, -gripDepth, 0)
								.applyQuaternion(fist.quaternion)
								.add(fist.position);
					}
					if (king && draw)
						weapon.position.set(0, -9.1, 0.16).applyQuaternion(fist.quaternion).add(fist.position);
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

		// Fatemeh's flared skirt rests on the thighs. Rotate only the folds
		// over a raised knee, with a continuous falloff around the waist.
		const pleats =
			name === 'fatemeh-khanum'
				? Array.from({ length: 16 }, (_, i) => {
						const joint = bone('Pleat' + i);
						const dir = new Vector3(Math.sin((i * Math.PI) / 8), 0, Math.cos((i * Math.PI) / 8));
						return {
							joint,
							offset: pivot(joint).sub(pivot(pelvis)),
							dir,
							axis: new Vector3(-dir.z, 0, dir.x)
						};
					})
				: [];
		const knees = [new Vector3(), new Vector3()];
		const undo = new Quaternion();
		function dress() {
			if (!pleats.length) return;
			undo.copy(hipTurn).invert();
			for (let i = 0; i < 2; i++)
				knees[i].subVectors(limbs[i].shin.position, torso.position).applyQuaternion(undo);
			const low = Math.max(0, Math.min(1, (88 - torso.position.y) / 35));
			for (const { joint, offset, dir, axis: hinge } of pleats) {
				let angle = 0.34 * low;
				for (const knee of knees) {
					const toward = knee.dot(dir) / Math.max(10, Math.hypot(knee.x, knee.z));
					const raised = Math.min(
						1.68 - low * 0.3,
						Math.max(0, (knee.y + 60) * 0.0195 + Math.max(0, knee.y + 40) * (0.005 - 0.004 * low))
					);
					angle = Math.max(
						angle,
						raised * Math.min(1, Math.max(0, (toward + 0.05 + 0.085 * low) * 1.12))
					);
				}
				axis.copy(offset).applyQuaternion(hipTurn).add(torso.position);
				frame.setFromAxisAngle(hinge, angle).premultiply(hipTurn);
				place(joint, axis, frame);
			}
		}
		const extra = profile.mount?.(instance, body, spine);
		function sync(state: Motion) {
			if (binding) {
				// Pose already controls cups, drawn weapons and Barbad's lute.
				for (const part of props) {
					if (part !== cup && !(name === 'barbad' && part.name === 'mantle')) part.visible = true;
				}
				binding = false;
			}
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
			place(drape, torso.position, pleats.length ? hipTurn : flapTurn);
			dress();
			for (const limb of limbs) limb.apply();
			mask[0] = expression.x;
			mask[1] = expression.y;
			extra?.sync(state);
			instance.matrixWorldNeedsUpdate = true;
		}
		function rest() {
			binding = true;
			weapon.visible = false;
			for (const part of props) part.visible = false;
			for (const [bone, mat] of restPose) bone.matrix.copy(mat);
			mask.fill(0);
			extra?.rest();
			instance.matrixWorldNeedsUpdate = true;
		}
		rest();
		users++;
		for (const part of previous) part.visible = false;
		body.add(instance);
		let disposed = false;
		return {
			sync,
			vipers: extra?.vipers,
			rest,
			dispose() {
				if (disposed) return;
				disposed = true;
				extra?.dispose();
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
						...(profile.textures ?? []),
						hands,
						face
					]))
						map?.dispose();
				}
			}
		};
	};
}
