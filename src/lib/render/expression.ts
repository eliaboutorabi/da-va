import { Vector4, type BufferGeometry } from 'three';
import type { Articulation } from '../articulation';
import { visemes, syllables } from '../visemes';
import { FIRST_INTRO_FRAMES, FPS, SUPER_FREEZE } from '../game/combat';
import { openingLine } from '../game/dialogue';
import type { FighterId, Match } from '../game/types';
import type { Shot } from './direction';
import { stature } from './stature';
import { portrait } from './portrait';
import { fighterMaterial } from './material';

// When no waveform is available, keep the same sequence of lip
// shapes. Overlap adjacent vowels but allow a bilabial stop between them.
function rehearsal(script: string) {
	const cues = syllables(script);
	const closures = [...script.matchAll(/[bpm]/g)].map((m) => m.index + 0.5);
	return (time: number, length: number, pose: Vector4) => {
		const position = (time / length) * script.length;
		if (position <= 0 || position >= script.length) return 0;
		let energy = 0,
			open = 0,
			round = 0,
			spread = 0,
			dental = 0;
		for (const { at, shape } of cues) {
			const distance = Math.abs(position - at - 0.5);
			const w = Math.max(0, 1 - distance * 0.61) ** 2;
			energy += w;
			open += shape[0] * w;
			round += shape[1] * w;
			spread += shape[2] * w;
			dental += shape[3] * w;
		}
		let envelope = Math.min(1, position * 1.9, (script.length - position) * 1.9);
		for (const closure of closures) {
			const x = Math.min(1, Math.abs(closure - position) * 1.24);
			envelope *= x * x * (3 - 2 * x);
		}
		const volume = envelope / Math.max(0.55, energy);
		pose.set(round * volume, spread * volume, dental * volume, 0);
		return open * volume * 0.86;
	};
}

// Keep the legacy eye and lip landmarks in ZW for the procedural mesh.
// The fitted portrait shaders read the two extra vectors directly, so
// neither a second fighter nor another material can inherit a stale pose.
export class FacePose extends Vector4 {
	readonly intent = new Vector4(0, 0, 0, 0);
	readonly speech = new Vector4(0, 0, 0, 0);
}

export function expression(id: FighterId) {
	const queen = id === 'anahita' || id === 'sudabeh';
	const features = new FacePose(
		0,
		0,
		queen ? 4.2 : id === 'kaveh' ? 0.48 : id === 'div-e-sepid' || id === 'akvan' ? 1.65 : 1.05,
		queen ? -4.4 : id === 'kaveh' ? -8.96 : -8.52
	);
	// XY control the brows. ZW displace the iris and reflection together.
	const tension = features.intent;
	const restingBrow =
		id === 'kaveh'
			? 0.47
			: id === 'rostam' || id === 'zahak'
				? 0.36
				: id === 'ibn-sina' || queen || id === 'rudabeh'
					? 0.12
					: 0.24;
	// Reuse the fighter's cloth and metal maps across the collar, headdress
	// and crown. Skin and eyes retain their independent portrait pigment.
	const material = fighterMaterial(id, true);
	const surface = material.onBeforeCompile.bind(material);
	material.customProgramCacheKey = () => 'face';
	material.onBeforeCompile = (shader, renderer) => {
		surface(shader, renderer);
		shader.fragmentShader =
			'uniform vec4 face; varying vec3 portraitPoint; varying vec2 fibre;\n' +
			shader.fragmentShader.replace(
				'#include <opaque_fragment>',
				`
			// Measure the mouth opening in the posed mesh. Shade the inside
			// edge separately so the lower lip does not stretch over the gap.
			float x = abs(portraitPoint.x);
			float radius = face.w > -6. ? 2.34 : 2.87;
			float span = 1.-smoothstep(.15,radius,x);
			float gape = face.x * (.37+.63*span) * (face.w > -6. ? .99 : 1.24);
			float lip = portraitPoint.y-face.w+gape*.49;
			float part = 1.-smoothstep(.43*gape,.51*gape+.10,abs(lip));
			float opening = (1.-smoothstep(.67*radius,radius,x))*part*
				smoothstep(7.,10.,portraitPoint.z)*smoothstep(.01,.28,face.x);
			// A glint of the upper teeth on open vowels, in shadow under the lip.
			float incisor = smoothstep(.11,.22,lip)*(1.-smoothstep(.29,.51,lip))*
				smoothstep(.44,.90,face.x)*(1.-smoothstep(1.0,2.35,x));
			float enamel = .84-.2*pow(max(0.,cos(x*6.92)),8.);
			vec3 innerLip = vec3(.013,.003,.005) + incisor*enamel*vec3(.28,.21,.16);
			outgoingLight = mix(outgoingLight,innerLip,opening*.96);
			// Grain sampled across the width of a lock, with a slow drift along
			// its length. The existing mip chain fades it out at fight distance.
			vec2 comb = fibre * .62 + localPoint.yz * .0021;
			vec3 striation = texture2D(grain,comb).rgb - .5;
			float hair = smoothstep(.0002,.002,dot(fibre,fibre));
			float strands = dot(striation,vec3(.99,.67,.62));
			outgoingLight *= 1.+hair*(strands*.83-.12);
			outgoingLight += hair*vec3(.036,.029,.018)*max(0.,strands-.14)*(.24+.76*key);
			float offset = x - (face.z>3. ? 3.88 : face.z > 1.4 ? 4.95 : 4.49);
			// A soft shadow under the orbital arch and along the wings of
			// the nose keeps the forms readable under rotating stage lights.
			float front = smoothstep(6.,9.5,portraitPoint.z);
			float bridge = face.z - portraitPoint.y;
			vec2 socket = vec2(offset*.34, (bridge+.54)*.52);
			float arch = exp(-dot(socket,socket)) * front * (1.-glint);
			outgoingLight *= 1.-vec3(.43,.53,.56)*arch;
			// The brow casts a narrow second shadow just above the lashes.
			vec2 lidFold=vec2(offset*.4,(bridge+1.14-.12*offset*offset)*1.20);
			float socketShade=exp(-dot(lidFold,lidFold)) * front * skin;
			outgoingLight *= 1.-vec3(.42,.53,.57)*socketShade;
			float scale = face.w > -6. ? .88 : 1.;
			vec2 nose = vec2((x/scale-1.45)*1.32,(bridge/scale-5.65)*1.04);
			float wing = exp(-dot(nose,nose)) * front;
			float ala = (1.-smoothstep(1.45,2.38,x/scale)) *
				(1.-smoothstep(.06,.61,abs(bridge/scale-6.04))) * front;
			outgoingLight *= 1.-vec3(.26,.33,.39)*(wing+ala);
			// Shade the nose from the inner canthus down to the nasolabial fold.
			vec2 flank = vec2((x/scale-1.78)*1.05,(bridge/scale-2.1)*.35);
			vec2 plane = vec2((x/scale-6.75+.51*(bridge/scale-6.3))*.42,(bridge/scale-6.32)*.46);
			float hollow = exp(-dot(plane,plane))*.41 + exp(-dot(flank,flank))*.34;
			outgoingLight *= 1.-skin*front*hollow*vec3(.76,.92,1.);
			// Fine grain follows the skin through speech and camera moves.
			vec3 pores = texture2D(grain,localPoint.xy*.088+localPoint.z*.013).rgb-.5;
			float cheek = exp(-.17*pow(abs(bridge-3.6),2.))*smoothstep(2.,4.7,x)*front;
			outgoingLight *= 1.+skin*(pores.r*.23+pores.g*.115+cheek*vec3(.095,-.021,-.014));
			// Keep a bowed lash line visible at full closure.
			float closed = face.z-.23+.105*offset+.037*offset*offset;
			float lash = (1.-smoothstep(.04,.15,abs(portraitPoint.y-closed)))*
				(1.-smoothstep(1.25,2.21,abs(offset)))*smoothstep(7.,10.,portraitPoint.z);
			outgoingLight *= 1.-.88*lash*smoothstep(.48,.83,face.y);
			#include <opaque_fragment>
			`
			);
		shader.uniforms.face = { value: features };
		shader.uniforms.tension = { value: tension };
		shader.vertexShader =
			'uniform vec4 face; uniform vec4 tension; attribute vec3 detail; varying vec3 portraitPoint; varying vec2 fibre;\n' +
			shader.vertexShader.replace(
				'#include <begin_vertex>',
				`
			#include <begin_vertex>
			float front = smoothstep(3.,10.,position.z);
			float x = abs(position.x);
			// Hinge around the mandible, easing out at the cheeks and neck.
			float jaw = front*(1.-smoothstep(3.1,10.5,x))*
				(1.-smoothstep(-.30,.22,position.y-face.w))*smoothstep(-30.,-12.,position.y);
			float corner = smoothstep(1.2,3.3,x)*(1.-smoothstep(3.3,6.,x));
			float angle = .095*face.x*jaw*(1.-.52*corner*(1.-smoothstep(.1,2.4,abs(position.y-face.w))));
			transformed.y -= position.z*angle;
			transformed.z += (position.y+2.)*angle;
			float eyeX = face.z>3. ? 3.88 : face.z > 1.4 ? 4.95 : 4.49;
			float lateral = x-eyeX;
			float vertical = position.y - face.z;
			// Follow the globe's curvature so the iris never slides behind its
			// white when the fighter glances across or looks up at a jump.
			vec2 shift = tension.zw * detail.z * (1.-face.y);
			transformed.xy += shift;
			transformed.z -= shift.x*sign(position.x)*(.1+.27*lateral) + shift.y*vertical*.35;
			float eyelid = smoothstep(5.,9.,position.z)*(1.-smoothstep(1.64,2.78,abs(lateral)))*
				(1.-smoothstep(1.05,2.11,abs(vertical)));
			float closed = -.23+.105*lateral+.037*lateral*lateral;
			transformed.y -= (vertical - closed)*face.y*eyelid;
			// Draw the brow inward on effort. A slight asymmetric lift at
			// the end of a challenge leaves the other brow holding the gaze.
			float brow = front*smoothstep(.93,2.10,vertical)*(1.-smoothstep(3.4,5.6,vertical))*
				(1.-smoothstep(1.,3.95,abs(lateral)));
			float inner = 1.-smoothstep(-1.7,2.2,lateral);
			transformed.y += brow*(tension.y*smoothstep(-5.,3.,position.x)-tension.x*(.63*inner+.25));
			transformed.x -= sign(position.x)*brow*tension.x*.38;
			portraitPoint = transformed;
			fibre = detail.xy;
			`
			);
	};
	const script = visemes[id];
	const intro = rehearsal(script.intro),
		rival = rehearsal(script.rival),
		superMove = rehearsal(script.super),
		victory = rehearsal(script.win);
	const phase = script.intro.length * 0.22 + id.length * 0.68;
	const feral = id === 'ezhdeha' || id === 'manticore' || id === 'div-e-sepid' || id === 'akvan';
	const reserved = queen || id === 'ibn-sina' || id === 'jamshid' || id === 'rudabeh';
	const lips = features.speech;
	let winAt: number | undefined;
	function animate(match: Match, shot: Shot, side: number, recorded?: number | Articulation) {
		const f = match.fighters[side];
		const t = f.time;
		const shotTime = ((shot.intro - side * 0.41) * FIRST_INTRO_FRAMES) / FPS;
		let mouth = 0;
		if (f.action === 'victory') winAt ??= f.time;
		else winAt = undefined;
		const voice = typeof recorded === 'object' ? recorded : undefined;
		lips.set(voice?.round ?? 0, voice?.spread ?? 0, voice?.dental ?? 0, 0);
		const struck = f.action === 'hit' || f.action === 'thrown';
		const pulse = Math.sin(Math.PI * f.progress);
		const pain = struck ? 0.3 * (1 - f.progress) + 0.7 * pulse : 0;
		if (recorded !== undefined) {
			mouth = typeof recorded === 'number' ? recorded : recorded.open;
		} else if (shot.intro < 1 && shotTime >= 0 && shotTime < 2.12) {
			const challenge = openingLine(id, match.fighters[1 - side].id) === 'rival';
			const shape = challenge ? rival : intro;
			const length = challenge ? script.rival.length : script.intro.length;
			mouth = shape(shotTime - 0.12, Math.min(1.95, 0.51 + length * 0.082), lips);
		} else if (f.action === 'super') {
			// The director counts from the shout through the freeze and the attack.
			mouth = superMove((shot.charging * SUPER_FREEZE) / FPS, 0.85, lips);
		} else if (winAt !== undefined && f.wins === 2) {
			mouth = victory(f.time - winAt, 1.56, lips);
		} else if (
			struck ||
			f.action === 'throw' ||
			f.action === 'punch' ||
			f.action === 'cross' ||
			f.action === 'weapon' ||
			f.action === 'kick' ||
			f.action === 'roundhouse' ||
			f.action === 'uppercut' ||
			f.action === 'special' ||
			f.action === 'forward' ||
			f.action === 'down'
		) {
			if (struck) {
				// A body blow releases the breath. An impact at the head
				// pulls one corner back in a grimace, then unsets the jaw.
				const body = f.reaction === 'body';
				mouth = (body ? 0.86 : 0.64) * pain;
				lips.set(body ? 0.68 * pain : 0, body ? 0 : 0.51 * pain, 0.56 * pain, 0);
			} else {
				// Exhale at contact, then finish the breath in recovery.
				const move = f.move;
				const beat = move ? move.startup / (move.startup + move.active + move.recovery) : 0.41;
				const p = f.progress;
				const exhale = p < beat ? p / beat : (1 - p) / (1 - beat);
				const force = exhale * exhale * (3 - 2 * exhale);
				mouth = force * (feral ? 0.61 : reserved ? 0.26 : 0.39);
				lips.set(
					(reserved ? 0.59 : 0.18) * force,
					0.12 * force,
					(reserved ? 0.15 : 0.54) * force,
					0
				);
			}
		} else if (f.action === 'idle' || f.action === 'walk') {
			// A quiet inhale between exchanges. Keep the lips together
			// through most of the cycle and let the cheeks soften.
			const breath = Math.max(0, Math.sin(t * (reserved ? 1.67 : 2.18) + phase)) ** 3;
			mouth = (feral ? 0.18 : reserved ? 0.074 : 0.107) * breath;
			lips.x = breath * 0.13;
		}
		// Release the lids a little more slowly than they close. Handled
		// separately from a hit or a knockout, which hold the eyes shut.
		const blink = (t + phase) % (3.12 + phase * 0.285);
		const lid =
			blink < 0.07 ? 1 - (1 - blink / 0.07) ** 2 : Math.max(0, 1 - (blink - 0.07) / 0.119) ** 1.5;
		const effort = struck
			? 0.85 * pain
			: f.action === 'super'
				? 0.48
				: f.action === 'block'
					? 0.32
					: 0;
		const challenging = shot.intro < 1 && shotTime > 0 && shotTime < 2.12;
		const lift = challenging ? Math.sin((Math.PI * shotTime) / 2.12) ** 2 : 0;
		// Root mirroring keeps the opponent on local +X for either player.
		const opponent = match.fighters[1 - side];
		const height =
			(opponent.y - f.y || 0) +
			(f.crouching ? 0.47 : 0) -
			(opponent.crouching ? 0.47 : 0) +
			1.64 * (stature(opponent.id) - stature(id));
		const glance = 0.065 * Math.tanh(6 * Math.sin(2.85 * t + phase));
		const target = f.action === 'victory' ? 0 : 1;
		tension.set(
			restingBrow + effort + 0.23 * mouth + 0.15 * lips.z,
			lift * (id === 'sudabeh' || id === 'zahak' ? 0.57 : 0.22) + 0.19 * mouth - 0.27 * pain,
			target * 0.23 + glance,
			(f.action === 'victory' ? 0 : 0.34 * Math.tanh(height)) + 0.028 * Math.sin(4 * t + phase)
		);
		// A guarded gaze settles during combat and releases in victory.
		const squint =
			match.phase === 'fight' ? (f.action === 'block' || f.action === 'super' ? 0.21 : 0.11) : 0;
		lips.w =
			f.action === 'victory'
				? 0.72
				: struck
					? -0.62 * pain
					: id === 'sudabeh' || id === 'zahak'
						? 0.46 * lift
						: 0;
		features.x = mouth;
		features.y =
			f.action === 'ko'
				? Math.min(1, 1.75 * f.progress)
				: struck
					? 0.15 + 0.71 * pain
					: squint + (1 - squint) * lid;
	}
	let carve: ReturnType<typeof portrait> | undefined;
	function sculpt(geometry: BufferGeometry) {
		carve ??= portrait(id, material);
		carve(geometry);
	}
	return { material, animate, sculpt, features };
}
