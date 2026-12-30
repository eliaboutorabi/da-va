// Run with Node 24 and the original archive. See README.md for attribution.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { AnimationMixer, Euler, LoopOnce, Matrix4, Vector3 } from 'three';
import { BVHLoader } from 'three/examples/jsm/loaders/BVHLoader.js';
import { takes, channels } from '../../src/lib/render/takes.ts';

const archive = process.argv[2];
if (!archive) throw Error('Pass the path to Male2_bvh.zip');
const result: number[] = [];
for (const { source, start, end, mirror } of Object.values(takes)) {
	const file = execFileSync('unzip', ['-p', archive, 'Male2_' + source + '.bvh'], {
		encoding: 'utf8'
	});
	const { skeleton, clip } = new BVHLoader().parse(file);
	const root = skeleton.bones[0];
	const mixer = new AnimationMixer(root);
	const action = mixer.clipAction(clip);
	action.clampWhenFinished = true;
	action.setLoop(LoopOnce, 1).play();
	const points = (name: string, left: boolean) => {
		const p = skeleton.getBoneByName((left !== mirror ? 'Left' : 'Right') + name);
		if (!p) throw Error('Missing ' + name);
		const { x, y, z } = new Vector3().setFromMatrixPosition(p.matrixWorld);
		return new Vector3(z, y, mirror ? x : -x);
	};
	const center = (name: string) => points(name, true).lerp(points(name, false), 0.5);
	const frames: number[][] = [];
	for (let f = start; f <= end; f++) {
		const time = clip.tracks[0].times[f];
		if (!Number.isFinite(time)) throw Error('Missing frame in ' + source);
		mixer.setTime(time);
		root.updateMatrixWorld(true);
		const hip = center('UpLeg');
		const lateral = points('Arm', true).sub(points('Arm', false)).normalize();
		const front = lateral.clone().cross(center('Arm').sub(hip)).normalize();
		const up = front.clone().cross(lateral);
		const rotation = new Euler().setFromRotationMatrix(
			new Matrix4().makeBasis(lateral, up, front),
			'ZXY'
		);
		const row = [hip.y, rotation.x, rotation.y, -rotation.z];
		for (const left of [false, true]) {
			// Fit the two segment directions to the driver's bone lengths.
			// Store the elbow's outward projection in the plane normal to
			// the arm axis so IK can adjust it around the lion skin.
			const side = left ? -1 : 1;
			const shoulder = points('Arm', left);
			const elbow = points('ForeArm', left);
			const upper = elbow.clone().sub(shoulder).setLength(35.5);
			const forearm = points('Hand', left).sub(elbow).setLength(32.5);
			const wrist = upper.clone().add(forearm);
			const axis = wrist.clone().normalize();
			const bend = upper.addScaledVector(axis, -upper.dot(axis)).normalize();
			const outward = new Vector3(axis.y, -axis.x, 0).normalize().cross(axis);
			wrist.addScaledVector(lateral, -side * 28).addScaledVector(up, 49);
			row.push(...wrist.toArray(), side * bend.dot(outward));
		}
		frames.push(row);
	}
	// Translation along the floor comes from the game. Retain the
	// vertical displacement relative to this take's own neutral height.
	const reference = frames[0][0];
	for (const row of frames) {
		row[0] -= reference;
		if (row.length !== channels) throw Error('Invalid row length');
		row.forEach((v, i) => {
			const encoded = Math.round(v * ((i >= 1 && i <= 3) || i === 7 || i === 11 ? 10000 : 100));
			if (!Number.isFinite(encoded) || Math.abs(encoded) > 32767)
				throw Error('Bad frame in ' + source);
			result.push(encoded);
		});
	}
}
writeFileSync(
	new URL('../../src/lib/render/rostam-motion.bin', import.meta.url),
	new Int16Array(result)
);
