import { Vector4, type BufferGeometry } from 'three';
import type { Articulation } from '../articulation';
import { FIRST_INTRO_FRAMES, FPS, SUPER_FREEZE } from '../game/combat';
import { openingLine } from '../game/dialogue';
import type { FighterId, Match } from '../game/types';
import type { Shot } from './direction';
import { stature } from './stature';
import { portrait } from './portrait';
import { fighterMaterial } from './material';

// Hand timing for muted play, device speech and unavailable recordings.
const beats = {
	jamshid: ['77744647', '578076879', '690578', '567069'],
	akvan: ['5857756', '905786775', '57789', '5470768'],
	barbad: ['45067856', '87055867', '776958', '64567685'],
	'fatemeh-khanum': ['750754456', '67506778', '905577', '69605975'],
	ezhdeha: ['546068', '560566686', '6906459', '74656'],
	rudabeh: ['566065576', '70578665', '756569', '546758'],
	simurgh: ['546856476', '76765587', '67909', '765067'],
	manticore: ['647455', '55646877', '65909', '5467567'],
	rostam: ['36479', '5673876', '696', '576388'],
	zahak: ['743538', '7560647', '479', '6453856'],
	gordafarid: ['58465759', '6736558', '869', '7856'],
	'ibn-sina': ['463578', '5450396', '4758', '546685'],
	kaveh: ['6695', '770464659', '590699', '5746768'],
	anahita: ['5845356', '560575745', '4668', '56458'],
	'div-e-sepid': ['6534679', '76057467', '958', '76356'],
	sudabeh: ['4553876', '46564758', '57869', '48476']
} as const satisfies Record<FighterId, readonly [string, string, string, string]>;

function articulate(shape: string, time: number, length: number) {
	const phase = (time / length) * shape.length;
	if (phase <= 0 || phase >= shape.length) return 0;
	const i = Math.floor(phase);
	return Number(shape[i]) * 0.11 * Math.sin(Math.PI * (phase - i)) ** 0.8;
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
	const [intro, rival, superMove, victory] = beats[id];
	const phase = intro.length * 0.41 + id.length * 0.68;
	let winAt: number | undefined;
	function animate(match: Match, shot: Shot, side: number, recorded?: number | Articulation) {
		const f = match.fighters[side];
		const t = match.frame / FPS;
		const shotTime = ((shot.intro - side * 0.41) * FIRST_INTRO_FRAMES) / FPS;
		let mouth = 0;
		if (f.action === 'victory') winAt ??= f.time;
		else winAt = undefined;
		const voice = typeof recorded === 'object' ? recorded : undefined;
		if (recorded !== undefined) {
			mouth = typeof recorded === 'number' ? recorded : recorded.open;
		} else if (shot.intro < 1 && shotTime >= 0 && shotTime < 2.12) {
			const challenge = openingLine(id, match.fighters[1 - side].id) === 'rival';
			const shape = challenge ? rival : intro;
			mouth = articulate(shape, shotTime - 0.12, 0.62 + shape.length * 0.135);
		} else if (f.action === 'super') {
			mouth = articulate(superMove, (shot.charging * SUPER_FREEZE) / FPS, 0.77);
		} else if (winAt !== undefined && f.wins === 2) {
			mouth = articulate(victory, f.time - winAt, 1.56);
		} else if (
			f.action === 'hit' ||
			f.action === 'throw' ||
			f.action === 'punch' ||
			f.action === 'cross' ||
			f.action === 'weapon' ||
			f.action === 'kick' ||
			f.action === 'roundhouse' ||
			f.action === 'uppercut' ||
			f.action === 'down' ||
			f.action === 'thrown'
		) {
			mouth = (f.action === 'hit' ? 0.64 : 0.39) * Math.sin(Math.PI * f.progress);
		}
		// Release the lids a little more slowly than they close. Handled
		// separately from a hit or a knockout, which hold the eyes shut.
		const blink = (t + phase) % (3.12 + phase * 0.285);
		const lid =
			blink < 0.07 ? 1 - (1 - blink / 0.07) ** 2 : Math.max(0, 1 - (blink - 0.07) / 0.119) ** 1.5;
		const effort = f.action === 'hit' ? 0.7 : f.action === 'super' ? 0.48 : 0;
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
			restingBrow + effort + 0.31 * mouth,
			lift * (id === 'sudabeh' || id === 'zahak' ? 0.57 : 0.22),
			target * 0.23 + glance,
			(f.action === 'victory' ? 0 : 0.34 * Math.tanh(height)) + 0.028 * Math.sin(4 * t + phase)
		);
		// A guarded gaze settles during combat and releases in victory.
		const squint =
			match.phase === 'fight' ? (f.action === 'block' || f.action === 'super' ? 0.21 : 0.11) : 0;
		features.speech.set(
			voice?.round ?? 0,
			voice?.spread ?? 0,
			voice?.dental ?? 0,
			f.action === 'victory' ? 0.72 : id === 'sudabeh' || id === 'zahak' ? 0.46 * lift : 0
		);
		features.x = mouth;
		features.y =
			f.action === 'ko'
				? Math.min(1, 1.75 * f.progress)
				: f.action === 'hit'
					? 0.66
					: squint + (1 - squint) * lid;
	}
	let carve: ReturnType<typeof portrait> | undefined;
	function sculpt(geometry: BufferGeometry) {
		carve ??= portrait(id, material);
		carve(geometry);
	}
	return { material, animate, sculpt, features };
}
