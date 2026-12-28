import { MathUtils, Matrix4, Quaternion, Vector3, type Mesh } from 'three';
import { barbatScore } from '../barbat-score';
import type { Action } from '../game/types';

const { smoothstep, lerp } = MathUtils;

// Inhale before the accent, then let the shoulder settle after the hand.
// Overlapping strokes form one gesture during the fast final run.
export function barbatAccent(action: Action, tick: number) {
	const score = barbatScore[action];
	let accent = 0;
	if (score)
		for (const [beat] of score) {
			const d = tick - beat;
			accent = Math.max(accent, smoothstep(d, -5, 2) * (1 - smoothstep(d, 2, 13)));
		}
	return accent;
}

// The backpiece is built facing backwards. Read the axes of the actual
// strings after turning it round, including the anisotropic torso scale.
export function barbatRig(lute: Mesh) {
	const neck = new Vector3(),
		across = new Vector3(),
		normal = new Vector3();
	const center = new Vector3(),
		x = new Vector3(),
		y = new Vector3(),
		z = new Vector3();
	const basis = new Matrix4();
	const fret = { wrist: new Vector3(), turn: new Quaternion(), weight: 0 };
	const pick = { wrist: new Vector3(), turn: new Quaternion(), weight: 0 };
	function update(action: Action, tick: number, playing: number) {
		const score = barbatScore[action];
		fret.weight = smoothstep(playing, 0.55, 0.99);
		pick.weight = smoothstep(playing, 0.66, 0.995);
		if (!playing) return;
		let stroke = -1,
			position = 32;
		if (score)
			for (let i = 0; i < score.length; i++) {
				const [frame, pitch] = score[i];
				// Alternate the stroke. Cross the middle course on the sound
				// frame, then lift slightly clear of the strings between notes.
				stroke += (i % 2 ? -2 : 2) * smoothstep(tick - frame, -1.8, 1.8);
				position = lerp(position, 33 - (pitch - 1) * 9, smoothstep(tick - frame, -6, -1));
			}
		neck.set(-0.704, 0.71, 0.05).multiply(lute.scale).applyQuaternion(lute.quaternion);
		center
			.set(1, 29, -30.5)
			.multiply(lute.scale)
			.applyQuaternion(lute.quaternion)
			.add(lute.position);
		fret.wrist.copy(center).addScaledVector(neck, position);
		pick.wrist.copy(center).addScaledVector(neck, -5);
		neck.normalize();
		across.set(-0.71, -0.704, 0).multiply(lute.scale).applyQuaternion(lute.quaternion);
		normal.crossVectors(across, neck).normalize();
		across.crossVectors(neck, normal);
		// The heel sits under the neck. The thumb braces its back while
		// the fingers roll over the lower edge onto the courses.
		x.copy(neck);
		y.copy(normal).negate().addScaledVector(across, 0.42).normalize();
		z.crossVectors(x, y);
		fret.turn.setFromRotationMatrix(basis.makeBasis(x, y, z));
		fret.wrist.addScaledVector(y, 7.15).addScaledVector(z, -3.55);
		x.copy(neck)
			.negate()
			.addScaledVector(across, 0.26 + 0.14 * stroke)
			.normalize();
		z.copy(normal).negate();
		y.crossVectors(z, x);
		pick.turn.setFromRotationMatrix(basis.makeBasis(x, y, z));
		pick.wrist
			.addScaledVector(across, 3.4 * stroke)
			.addScaledVector(y, 9.6)
			.addScaledVector(normal, 8.5 + 1.3 * stroke * stroke);
	}
	return { fret, pick, update };
}
