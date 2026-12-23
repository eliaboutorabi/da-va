import { Vector4 } from 'three';
import { FIRST_INTRO_FRAMES, FPS, SUPER_FREEZE } from '../game/combat';
import { openingLine } from '../game/dialogue';
import type { FighterId, Match } from '../game/types';
import type { Shot } from './direction';
import { fighterMaterial } from './material';

// Hand timing for muted play, device speech and unavailable recordings.
const beats = {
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

export function expression(id: FighterId) {
	const queen = id === 'anahita' || id === 'sudabeh';
	const features = new Vector4(
		0,
		0,
		queen ? 4.2 : id === 'kaveh' ? 0.48 : id === 'div-e-sepid' ? 1.65 : 1.05,
		queen ? -4.4 : id === 'kaveh' ? -8.96 : -8.52
	);
	const material = fighterMaterial();
	const surface = material.onBeforeCompile.bind(material);
	material.customProgramCacheKey = () => 'face';
	material.onBeforeCompile = (shader, renderer) => {
		surface(shader, renderer);
		shader.fragmentShader =
			'uniform vec4 face;\n' +
			shader.fragmentShader.replace(
				'#include <opaque_fragment>',
				`
			// Darken the exposed gap between the lips as the mandible rotates.
			float span = 1.-smoothstep(.2,face.w > -6. ? 2.3 : 2.8,abs(localPoint.x));
			float part = 1.-smoothstep(.07,.14 + .22 * face.x, abs(localPoint.y-face.w));
			outgoingLight *= 1.-.95*span*part*smoothstep(7.,10.,localPoint.z)*smoothstep(.02,.38,face.x);
			#include <opaque_fragment>
			`
			);
		shader.uniforms.face = { value: features };
		shader.vertexShader =
			'uniform vec4 face;\n' +
			shader.vertexShader.replace(
				'#include <begin_vertex>',
				`
   #include <begin_vertex>
   // Hinge around the back of the mandible. Blend out at the cheeks
   // and neck to keep hair, headdresses and earrings in place.
   float front=smoothstep(3.,10.,position.z);
   float jaw=front*(1.-smoothstep(4.,11.,abs(position.x)))*
     (1.-smoothstep(-.9,.37,position.y-face.w))*smoothstep(-32.,-14.,position.y);
   float angle=.119*face.x*jaw;
   transformed.y-=position.z*angle;
   transformed.z+=(position.y+2.)*angle;
   float eyeX=face.z>3. ? 3.85 : 4.7;
   float eyelid=front*(1.-smoothstep(1.8,3.5,abs(abs(position.x)-eyeX)))*
     (1.-smoothstep(1.08,2.8,abs(position.y-face.z)));
   transformed.y-=(position.y-face.z+.19)*face.y*eyelid;
   `
			);
	};
	const [intro, rival, superMove, victory] = beats[id];
	const phase = intro.length * 0.41 + id.length * 0.68;
	let winAt: number | undefined;
	function animate(match: Match, shot: Shot, side: number, recordedJaw?: number) {
		const f = match.fighters[side];
		const t = match.frame / FPS;
		const shotTime = ((shot.intro - side * 0.41) * FIRST_INTRO_FRAMES) / FPS;
		let mouth = 0;
		if (f.action === 'victory') winAt ??= f.time;
		else winAt = undefined;
		if (recordedJaw !== undefined) {
			mouth = recordedJaw;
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
			f.action === 'punch' ||
			f.action === 'kick' ||
			f.action === 'down'
		) {
			mouth = 0.48 * Math.sin(Math.PI * f.progress);
		}
		const blink = (t + phase) % (3.12 + phase * 0.285);
		features.x = mouth;
		features.y =
			f.action === 'ko'
				? f.progress
				: f.action === 'hit'
					? 0.66
					: blink < 0.14
						? 0.9 * Math.sin((blink * Math.PI) / 0.14)
						: 0;
	}
	return { material, animate };
}
