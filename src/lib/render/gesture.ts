import {
	BufferGeometry,
	Color,
	Float32BufferAttribute,
	MathUtils,
	Mesh,
	MeshStandardMaterial,
	Quaternion,
	Vector3,
	SkinnedMesh,
	type Object3D,
	type Texture
} from 'three';
import type { FighterId } from '../game/types';
import { articulatedHand, fingerRig } from './hand';
import { barbatScore } from '../barbat-score';
import type { Motion } from './fighter';
import { fits, gripAngle, type Fit } from './hand-fit';

const { smoothstep, clamp, lerp } = MathUtils;
const { sin, cos, PI } = Math;
const axisY = new Vector3(0, 1, 0),
	axisZ = new Vector3(0, 0, 1),
	axisX = new Vector3(1, 0, 0);

// Trim the scan at the cuff just once. Using the indexed geometry also
// removes the sculpted fingers from the shadow pass. Taper the bottom of
// each sleeve into the armband to accommodate off-centre wrist scans.
export function fitWrists(model: SkinnedMesh, id: FighterId) {
	const { geometry: g, skeleton } = model;
	if (g.userData.fittedWrists) return;
	const { position: p, skinIndex: indices, skinWeight: weights } = g.attributes;
	const index = g.getIndex()!;
	const remove = new Uint8Array(p.count);
	const temp = new Vector3(),
		trans = new Vector3();
	const radius = fits[id].radius;
	for (const side of ['R', 'L']) {
		const slot = (name: string) => skeleton.bones.indexOf(skeleton.getBoneByName(name + side)!);
		const point = (i: number) =>
			new Vector3().setFromMatrixPosition(skeleton.boneInverses[i].clone().invert());
		const h = slot('Hand'),
			arm = slot('Forearm'),
			wrist = point(h);
		const axis = wrist.clone().sub(point(arm)).normalize();
		for (let v = 0; v < p.count; v++) {
			const primary = indices.getX(v);
			if (primary !== arm && primary !== h) continue;
			temp.fromBufferAttribute(p, v).sub(wrist);
			const dist = temp.dot(axis);
			if (dist > -0.6) {
				remove[v] = 1;
				continue;
			}
			if (dist < -13) continue;
			const taper = smoothstep(dist, -13, -1.5);
			temp.addScaledVector(axis, -dist);
			const size = temp.length();
			const scale = Math.min(1, (radius * 0.8) / Math.max(0.01, size));
			trans
				.copy(wrist)
				.addScaledVector(temp, lerp(1, scale, taper))
				.addScaledVector(axis, dist);
			p.setXYZ(v, trans.x, trans.y, trans.z);
			if (dist > -6) {
				indices.setXYZW(v, arm, 0, 0, 0);
				weights.setXYZW(v, 1, 0, 0, 0);
			}
		}
	}
	const faces = [];
	for (let i = 0; i < index.count; i += 3) {
		const a = index.getX(i),
			b = index.getX(i + 1),
			c = index.getX(i + 2);
		if (!remove[a] && !remove[b] && !remove[c]) faces.push(a, b, c);
	}
	g.setIndex(faces);
	g.userData.fittedWrists = true;
}

// A rounded leather lining bridges the rotating hand and the edge of the
// sleeve. Two chased lips follow the forearm so the metal never bends.
function cuff(fit: Fit) {
	const shape = new BufferGeometry();
	const points: number[] = [],
		colors: number[] = [],
		indices: number[] = [];
	const { radius: r } = fit,
		tone = new Color(fit.band),
		rim = new Color(fit.rim),
		leather = new Color(fit.skin).multiplyScalar(0.53);
	const segments = 80;
	const breadth = fit.pose === 'silk' ? 0.76 : fit.radius > 6 ? 0.9 : 1;
	const rows: [number, number, Color, number][] = [
		[0, -0.39, leather, 0.89],
		[0.55, -0.36, leather, 0.86],
		[0.78, -0.25, tone, 0.83],
		[0.92, -0.2, rim, 0.62],
		[0.97, -0.16, rim, 1.12],
		[0.98, -0.1, rim, 0.82],
		[0.94, -0.06, tone, 0.5],
		[0.96, -0.025, tone, 0.6],
		[0.97, 0.024, tone, 0.88],
		[0.99, 0.12, tone, 1],
		[0.98, 0.22, tone, 0.78],
		[0.97, 0.27, tone, 0.54],
		[1.0, 0.29, rim, 0.73],
		[1.03, 0.35, rim, 1.07],
		[1.02, 0.4, rim, 0.74],
		[0.94, 0.43, tone, 0.9],
		[0.82, 0.62, tone, 0.84],
		[0, 0.63, tone, 0.45]
	];
	for (const [i, [rad, y, ink, light]] of rows.entries()) {
		for (let j = 0; j < segments; j++) {
			const a = (j * 2 * PI) / segments;
			const detail = i === 4 || i === 13 ? 0.982 + 0.018 * cos(40 * a) : 1;
			points.push(cos(a) * rad * r * detail, y * r * breadth, sin(a) * rad * r * detail);
			const c = ink.clone().multiplyScalar(light * detail);
			if (i >= 8 && i <= 10) {
				const line = Math.abs((j % 4) - 2) === i - 8;
				if (line) c.lerp(rim, fit.pose === 'silk' ? 0.74 : 0.54);
				if (i === 9 && j % 4 === 0) c.lerp(rim, 0.51);
			}
			colors.push(c.r, c.g, c.b);
			if (!i) continue;
			const a0 = (i - 1) * segments + j,
				a1 = (i - 1) * segments + ((j + 1) % segments);
			indices.push(a0, a0 + segments, a1, a1, a0 + segments, a1 + segments);
		}
	}
	shape.setAttribute('position', new Float32BufferAttribute(points, 3));
	shape.setAttribute('color', new Float32BufferAttribute(colors, 3));
	shape.setIndex(indices);
	shape.computeVertexNormals();
	return shape;
}

function skin(map?: Texture) {
	const material = new MeshStandardMaterial({
		vertexColors: true,
		roughness: 0.72,
		metalness: 0.02
	});
	material.customProgramCacheKey = () => (map ? 'palm-scan' : 'palm');
	material.onBeforeCompile = (shader) => {
		if (map) shader.uniforms.handPrint = { value: map };
		shader.vertexShader =
			'attribute vec4 anatomy; attribute float facing; varying float pad; varying vec4 palm;\n' +
			shader.vertexShader.replace(
				'#include <begin_vertex>',
				'#include <begin_vertex>\npalm=anatomy;pad=facing;'
			);
		shader.fragmentShader =
			`
   uniform sampler2D handPrint;
   varying vec4 palm;
   varying float pad;
   vec3 printPigment(vec2 uv){
     vec3 scan=texture2D(handPrint, uv).rgb;
     // Grey is the void around the hand. Normalise the pigment so
     // highlights follow the actual lighting in the arena.
     float weight=smoothstep(.04,.18,scan.r-scan.b);
     float intensity=dot(scan,vec3(.57,.33,.10));
     float value=clamp((intensity-.535)*2.4,-.62,.55);
     vec3 tint=vec3(value*1.2,value*1.44,value*1.5);
     return vec3(1.)+weight*tint;
   }
   float grain(vec3 p) {
     p=fract(p*.1031);
     p+=dot(p,p.zyx+31.32);
     return fract((p.x+p.y)*p.z);
   }
   float skinNoise(vec3 p){
     vec3 c=floor(p), f=smoothstep(vec3(0.),vec3(1.),fract(p));
     return mix(mix(mix(grain(c),grain(c+vec3(1.,0.,0.)),f.x),mix(grain(c+vec3(0.,1.,0.)),grain(c+vec3(1.,1.,0.)),f.x),f.y),
       mix(mix(grain(c+vec3(0.,0.,1.)),grain(c+vec3(1.,0.,1.)),f.x),mix(grain(c+vec3(0.,1.,1.)),grain(c+vec3(1.)),f.x),f.y),f.z);
   }
   ` +
			shader.fragmentShader
				.replace(
					'#include <color_fragment>',
					`
   #include <color_fragment>
   vec3 coord=palm.xyz;
   float cuticle=smoothstep(.35,.8,palm.w)*(1.-smoothstep(1.2,1.7,palm.w));
   float metal=step(3.5,palm.w);
   float mottling=skinNoise(coord*1.65);
   float pores=skinNoise(coord*12.);
   // Tendons on the back of the hand converge at the carpus.
   float finger=coord.x*9./max(6.,6.-coord.y*.52)+coord.y*.055;
   float back=(1.-smoothstep(-1.1,.1,coord.z))*smoothstep(.3,3.,-coord.y)*(1.-smoothstep(7.,10.,-coord.y));
   float tendon=back*pow(.5+.5*cos(2.76*finger-.33),4.);
   float crease=smoothstep(.6,2.,coord.z)*max(
      1.-smoothstep(.035,.18,abs(coord.y+7.6-.23*coord.x-.04*coord.x*coord.x)),
      1.-smoothstep(.035,.21,abs(coord.y+5.8+.19*coord.x+.07*coord.x*coord.x)));
   ${
			map
				? `
   vec2 atlas=vec2((coord.x+1.7)/46.4,.5+(-coord.y-9.5)/23.2);
   vec3 printTone=mix(printPigment(vec2(.25+atlas.x,atlas.y)),printPigment(vec2(.75-atlas.x,atlas.y)),smoothstep(-.4,.4,pad));
   diffuseColor.rgb*=mix(printTone,vec3(1.),smoothstep(2.1,2.8,palm.w));
   `
				: ''
		}
   diffuseColor.rgb*=1.+.19*(mottling-.5)+.20*(pores-.5)+.14*tendon-.27*crease;
   `
				)
				.replace(
					'#include <roughnessmap_fragment>',
					`
   #include <roughnessmap_fragment>
   roughnessFactor=clamp(.70+.18*(pores-.5)-.36*cuticle-.4*metal,.22,.85);`
				)
				.replace(
					'#include <metalnessmap_fragment>',
					`
   #include <metalnessmap_fragment>
   metalnessFactor+=.65*metal;`
				);
	};
	return material;
}

// Seconds per check, strength of the flex and phase offset per finger.
// Negative offsets gather the outer fingers first.
const cadence: Record<FighterId, readonly [number, number, number]> = {
	rostam: [2.76, 0.88, -0.21],
	zahak: [2.96, 1.18, 0.31],
	gordafarid: [2.37, 0.9, -0.17],
	'ibn-sina': [3.38, 0.92, 0.24],
	kaveh: [3.12, 1.04, -0.18],
	anahita: [3.6, 1.08, -0.39],
	'div-e-sepid': [3.33, 1.04, 0.25],
	sudabeh: [3.09, 1.03, 0.34],
	jamshid: [3.8, 0.85, 0.21],
	akvan: [2.18, 1.15, -0.31],
	barbad: [2.28, 0.84, 0.18],
	'fatemeh-khanum': [2.53, 0.94, 0.26],
	ezhdeha: [3.46, 1.21, -0.34],
	rudabeh: [3.75, 1.02, 0.42],
	simurgh: [3.21, 0.92, -0.45],
	manticore: [2.48, 1.18, 0.32]
};

const digit = { open: 1, seal: 3, silk: 4, claw: 5, loose: 6 } as const;
const pluck = [0.14, 0.21, 0, 0, 0];
export function makeHands(id: FighterId, instance: Object3D, map?: Texture) {
	const fit = fits[id];
	const palm = articulatedHand(id, fit.skin, fit.rim);
	if (map) map.anisotropy = 4;
	const flesh = skin(map);
	const bracelet = cuff(fit);
	const bronze = new MeshStandardMaterial({ vertexColors: true, roughness: 0.54, metalness: 0.41 });
	const rigs: ReturnType<typeof fingerRig>[] = [];
	function attach(s: 1 | -1, forearm: Object3D, wrist: Object3D) {
		const rear = s === -1,
			side = rear ? 'rear ' : 'lead ';
		const hand = new SkinnedMesh(palm, flesh);
		const rig = fingerRig(hand);
		rigs.push(rig);
		const [seconds, strength, delay] = cadence[id];
		const angles = new Float32Array(15);
		let fan = 0,
			release = 0,
			castTime = 0;
		const band = new Mesh(bracelet, bronze);
		hand.name = side + 'fingers';
		band.name = side + 'cuff';
		hand.scale.fromArray(fit.size);
		hand.scale.x *= -s;
		hand.castShadow = hand.receiveShadow = band.castShadow = band.receiveShadow = true;
		instance.add(hand, band);
		const weights = hand.morphTargetInfluences!;
		const [rest, twist, flex] = rear ? fit.rear : fit.lead;
		const cup = id === 'jamshid' || id === 'fatemeh-khanum';
		const isClaw = fit.pose === 'claw';
		const offset = new Vector3(0.68 * hand.scale.x, 0, 0);
		const grip = new Vector3(0, -7, 3).multiply(hand.scale);
		const socket = new Vector3();
		const orientation = new Quaternion();
		const bend = new Quaternion();
		const atRest = new Vector3();
		const extension = new Float32Array(weights.length);
		let prevTime = -Infinity;
		let amount = rest,
			heel = 0,
			turn = 0,
			angle = 0;
		function pose(state: Motion, held: number) {
			const { action, time, progress: p } = state;
			// The combat clock stops for a super close-up. Advance just the
			// finger rig by the same camera delta as the driving forearm.
			const dt =
				action === 'super' && p === 0 ? Number(wrist.userData.castStep ?? 0) : time - prevTime;
			prevTime = time;
			const close = Number(wrist.userData.guard ?? 0);
			const pulse = Number(wrist.userData.gesture ?? 0.5);
			const openness = Number(wrist.userData.openness ?? rest);
			let goal = rest + (0.05 + 0.12 * rest) * (pulse - 0.5);
			goal *= 1 - close * (isClaw ? 0.14 : rear ? 0.63 : 0.43);
			const captured = Number(wrist.userData.capturedGuard ?? 0);
			// Protect the knuckles without making every gesture a fist.
			if (captured && id === 'gordafarid') {
				const relaxed = (rear ? 0.48 : 0.74) + 0.12 * (pulse - 0.5);
				goal = lerp(goal, relaxed * (1 - 0.76 * close), captured);
			}
			if (captured && id === 'rudabeh') goal *= 1 - captured * (rear ? 0.22 : 0.11);
			let shape = fit.pose;
			if (id === 'ibn-sina' && !rear) shape = 'open';
			if (id === 'barbad' && rear) shape = 'seal';
			let bendGoal = flex * (0.83 + 0.36 * pulse),
				twistGoal = twist;
			if (captured && (action === 'idle' || action === 'walk')) {
				// Relax the fingers as the wrist curves away from the body.
				const flexion = Math.sin(time * (id === 'gordafarid' ? 2.15 : 1.69) - (rear ? 1.3 : 0.72));
				const ripple = captured * (1 - close);
				bendGoal += ripple * (rear ? -0.11 : 0.13) * flexion;
				twistGoal += ripple * 0.21 * flexion;
				goal -= ripple * 0.068 * flexion;
			}
			const settled = action === 'idle' || action === 'walk' || action === 'crouch';
			// An open palm contracts to check distance. A fist does the
			// opposite, briefly relaxing before the knuckles tighten.
			const phase =
				time * ((2 * PI) / seconds) + (rear ? 2.35 : 0) + twist * 4 + 0.21 * sin(time * 1.27);
			const gather = smoothstep(cos(phase), -0.76, 0.94);
			if (settled) {
				const loose = 0.53 + 0.11 * strength;
				const squeeze = 0.26 + 0.16 * strength;
				const reach = lerp(loose, 0.99, rest);
				const curled = rest < 0.5 ? 0.21 : Math.max(0.44, rest - squeeze * 0.72);
				const effort = lerp(reach, curled, gather);
				goal = lerp(goal, effort, (rear ? 0.59 : 0.76) * (1 - 0.59 * close));
				twistGoal += 0.23 * (gather - 0.45) * strength;
			}
			const punch = action === 'punch' || action === 'uppercut';
			const impact =
				Number(wrist.userData.strike ?? 0) > 0.08 ||
				(p < 0.68 && ((punch && rear !== cup) || (action === 'cross' && !rear)));
			const palmStrike =
				impact && (state.technique ? state.technique === 'palm' : action === fit.openStrike);
			const contact = Number(wrist.userData.strike ?? 0);
			if (palmStrike) {
				// Uncoil in the windup. The forearm drives through the heel
				// of the palm with the fingers held clear of the target.
				goal = isClaw ? 0.98 : 0.92;
				shape = isClaw ? 'claw' : 'open';
				twistGoal = isClaw ? -0.39 : 0.02;
				bendGoal = isClaw ? 0.14 : 0;
			} else if (impact) {
				goal = 0;
				twistGoal = 0;
				bendGoal = 0;
			} else if (action === 'block') {
				goal = rear ? (isClaw ? 0.28 : 0.05) : isClaw ? 0.63 : rest > 0.78 ? 0.88 : 0.11;
				shape = isClaw ? 'claw' : 'loose';
				twistGoal = rear ? 0.12 : -0.33;
				bendGoal = 0;
				if (captured) {
					if (id === 'gordafarid') goal = rear ? 0.08 : 0.21;
					else if (fit.pose === 'silk') {
						// Let the fingers follow the wrist in a soft parry.
						shape = 'silk';
						goal = rear ? 0.72 : id === 'anahita' ? 0.92 : 0.83;
						bendGoal = rear ? -0.08 : 0.22;
						twistGoal = rear ? 0.14 : id === 'anahita' ? 0.55 : 0.48;
					}
				}
				// A maintained guard still tightens and releases across
				// the knuckle line, including on the closed defending hand.
				goal += (1 - gather) * (goal < 0.25 ? 0.095 : 0.044);
			} else if (action === 'kick' || action === 'roundhouse') {
				// The lead hand shields the cheek as the other arm
				// swings for balance. Release the fingers with the landing.
				const brace = Number(wrist.userData.kickGuard ?? 0);
				goal = lerp(rear ? 0.78 : 0.59, rear ? 0.39 : 0.11, brace);
				twistGoal += 0.26 * (1 - brace);
			} else if (action === 'throw' || action === 'thrown') {
				goal = openness;
				shape = isClaw ? 'claw' : 'open';
			} else if (action === 'hit' || action === 'ko' || action === 'downed' || action === 'rise') {
				goal = action === 'hit' ? 0.62 : 0.86;
				shape = 'loose';
				bendGoal = -0.18;
			} else if (action === 'victory') {
				goal = Math.max(openness, 0.35 * rest);
			} else if (
				action === 'special' ||
				action === 'super' ||
				action === 'down' ||
				action === 'forward'
			) {
				const cast = sin(PI * smoothstep(p, 0, 0.94));
				goal = lerp(goal, Math.max(openness, isClaw ? 0.98 : rest > 0.56 ? 0.99 : 0.07), cast);
				twistGoal += cast * 0.35;
				bendGoal += cast * 0.09;
				const poseWeight = Number(wrist.userData.poseWeight ?? 0);
				if (poseWeight) {
					goal = lerp(goal, openness, poseWeight);
					if (openness > 0.65 && !isClaw) shape = 'open';
					bendGoal *= 1 - poseWeight * 0.77;
				}
			} else if (action === 'jump' || action === 'dash') {
				goal = lerp(goal, 0.67, 0.54);
			}
			goal = clamp(goal, 0, 1);
			const snap = dt < 0 || dt > 0.14;
			const slew = (prev: number, next: number, speed: number) =>
				snap ? next : prev + clamp(next - prev, -dt * speed, dt * speed);
			// Leave a trail through the knuckles on withdrawal. Keep
			// contact immediate and never relax a hand while it is loaded.
			const before = amount;
			amount = slew(amount, goal, impact ? 9.5 : 4.8);
			turn = slew(turn, twistGoal, 9);
			angle = slew(angle, bendGoal, 5);
			heel = slew(
				heel,
				palmStrike ? (isClaw ? 0.45 : 1.21) * smoothstep(contact, 0.02, 0.8) : 0,
				18
			);
			if (impact && !palmStrike && (contact >= 0.94 || p > 0.35) && dt !== 0) amount = 0;
			held = Math.max(held, Number(wrist.userData.support ?? 0));
			const strings = Number(wrist.userData.strings ?? 0);
			const free = (1 - held) * (1 - strings);
			const extended = smoothstep(amount, 0.4, 1);
			const flexed = smoothstep(amount, 0.14, 0.56);
			const coil = smoothstep(amount, 0, 0.3);
			// Close through the partly flexed knuckles before making contact.
			weights.fill(0);
			weights[0] = free * flexed * (1 - extended);
			weights[7] = free * coil * (1 - flexed) * (1 - extended);
			const mix = snap ? 1 : 1 - Math.exp(-dt * 21);
			for (let i = 1; i <= digit.loose; i++) {
				const target = i === digit[shape] ? 1 : 0;
				extension[i] += mix * (target - extension[i]);
				weights[i] = extension[i] * free * extended;
			}
			const slope = clamp(Number(wrist.userData.gripAngle ?? 0) / gripAngle, -1, 1);
			const diagonal = held * Math.abs(slope);
			weights[2] = held - diagonal;
			weights[slope > 0 ? 8 : 9] = diagonal;
			if (strings) {
				weights[0] += strings * (rear ? 0.16 : 0.41);
				weights[2] += strings * (rear ? 0 : 0.59);
				if (rear) weights[7] += strings * 0.84;
			}
			// The base morph carries the load. Each digit rotates on
			// its own three joints after that blend. A wave travels across
			// the knuckles, then settles into the fingertips and thumb.
			const cast =
				action === 'super' || action === 'special' || action === 'forward' || action === 'down';
			castTime = cast && !snap ? castTime + dt : 0;
			const pace = snap ? 1 : 1 - Math.exp(-dt * (cast ? 29 : 23));
			const opening = dt > 0 ? clamp((amount - before) / (dt * 4), -1, 1) : 0;
			release += (opening - release) * pace;
			const recoil = action === 'hit' ? 0.5 * sin(PI * p) : 0;
			const extensionWeight = smoothstep(amount, 0.1, 0.59);
			const expression = (settled ? 1 : cast ? 0.95 : 0.59) * strength;
			const motion = cast ? castTime * 10 + (rear ? 0.44 : 0) : phase;
			let note = 0,
				pressed = 0;
			if (strings) {
				const tick = Number(wrist.userData.noteTick ?? -20);
				const score = barbatScore[action];
				if (score)
					for (let i = 0; i < score.length; i++) {
						const delta = tick - score[i][0];
						if (delta < -4) break;
						pressed = 1 + (i % 3);
						note = smoothstep(delta, -4, 0) * (1 - smoothstep(delta, 0, 5));
					}
			}
			const mobility = free * (1 - smoothstep(contact, 0, 0.9));
			const spread = extensionWeight * (0.025 * sin(motion - 0.6) + 0.047 * release);
			fan += (spread * mobility - fan) * pace;
			const rate = strings ? Math.min(1, pace * 1.9) : pace;
			for (let finger = 0; finger < 5; finger++) {
				const theta = motion - (finger - 2) * delay * (cast ? 3.3 : 2.4);
				const wave = 0.5 + 0.5 * cos(theta);
				// Outer fingers close more deeply than the pointing finger.
				// Preserve the folded pair of the physician's two-finger seal.
				const limit = shape === 'seal' && finger >= 3 ? 0.38 : 1;
				const curl =
					expression * (0.68 * wave - 0.25 * (1 - smoothstep(amount, 0.74, 1))) +
					release * (finger - 2) * 0.097 +
					recoil;
				const tap = rear ? pluck[finger] : finger === pressed ? 0.27 : 0;
				const bendTarget =
					mobility * extensionWeight * limit * curl * (finger ? 0.82 + 0.06 * finger : 0.59) +
					strings * note * tap;
				const first = finger * 3;
				angles[first] += (0.42 * bendTarget - angles[first]) * rate;
				angles[first + 1] += (0.4 * bendTarget - angles[first + 1]) * rate;
				angles[first + 2] += (0.18 * bendTarget - angles[first + 2]) * rate;
			}
			if (held >= 0.995 || (impact && amount === 0)) {
				angles.fill(0);
				fan = 0;
				rig.reset();
			} else rig.flex(angles, fan);
			orientation.copy(wrist.quaternion);
			orientation.multiply(bend.setFromAxisAngle(axisY, -s * turn * amount * free));
			orientation.multiply(bend.setFromAxisAngle(axisZ, s * angle * amount * free));
			orientation.multiply(bend.setFromAxisAngle(axisX, (heel - 0.084 * amount) * free));
			hand.quaternion.copy(orientation);
			hand.position.copy(offset).applyQuaternion(orientation).add(wrist.position);
			band.quaternion.copy(forearm.quaternion);
			band.position.copy(wrist.position);
			return socket.copy(grip).applyQuaternion(orientation).add(hand.position);
		}
		function bind(wrist: Vector3, elbow: Vector3) {
			prevTime = -Infinity;
			rig.reset();
			fan = release = castTime = 0;
			angles.fill(0);
			weights.fill(0);
			weights[digit.loose] = isClaw ? 0.73 : 1;
			if (isClaw) weights[digit.claw] = 0.27;
			// The scan faces +Z. Local +Z is the palm and the right
			// thumb is on -X. Turn both palms in toward the thighs,
			// keeping the thumbs forward along the forearm.
			hand.quaternion.setFromUnitVectors(axisY, atRest.subVectors(elbow, wrist).normalize());
			hand.rotateY(-s * (PI / 2 + 0.1));
			hand.rotateX(-0.05);
			hand.position.copy(offset).applyQuaternion(hand.quaternion).add(wrist);
			band.quaternion.copy(hand.quaternion);
			band.position.copy(wrist);
		}
		return { pose, bind, orientation };
	}
	return {
		attach,
		dispose() {
			for (const rig of rigs) rig.dispose();
			palm.dispose();
			bracelet.dispose();
			flesh.dispose();
			bronze.dispose();
		}
	};
}
