// Run with Node 24 and the original archive. See README.md for attribution.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { AnimationMixer, Euler, LoopOnce, Matrix4, Vector3 } from 'three';
import { BVHLoader } from 'three/examples/jsm/loaders/BVHLoader.js';
import {
	takes,
	original,
	women,
	bodyChannels,
	precision,
	stride,
	type Take
} from '../../src/lib/render/takes.ts';

const [, , archive, cmu] = process.argv;
if (!archive) throw Error('Pass Male2_bvh.zip or Female1_bvh.zip and the CMU 144 directory');
const library = cmu ? women : original;
const result: number[] = [];
for (const name of Object.keys(library) as Take[]) {
	const take = takes[name];
	const { source, start, end } = take;
	const mirror = 'mirror' in take && take.mirror;
	const carnegie = source.startsWith('144_');
	const yaw = 'yaw' in take ? (take.yaw * Math.PI) / 180 : 0;
	const vertical = new Vector3(0, 1, 0);
	const file = carnegie
		? readFileSync(cmu + '/' + source + '.bvh', 'utf8')
		: execFileSync('unzip', ['-p', archive, (cmu ? 'Female1_' : 'Male2_') + source + '.bvh'], {
				maxBuffer: 12 * 1024 * 1024,
				encoding: 'utf8'
			});
	const { skeleton, clip } = new BVHLoader().parse(file);
	if (!clip.validate() || Math.abs(clip.tracks[0].times[1] - 1 / (carnegie ? 120 : 30)) > 1e-6) {
		throw Error('Unexpected sample rate or invalid capture in ' + source);
	}
	const root = skeleton.bones[0];
	const mixer = new AnimationMixer(root);
	const action = mixer.clipAction(clip);
	action.clampWhenFinished = true;
	action.setLoop(LoopOnce, 1).play();
	const points = (name: string, left: boolean) => {
		const p = skeleton.getBoneByName((left !== mirror ? 'Left' : 'Right') + name);
		if (!p) throw Error('Missing ' + name);
		const { x, y, z } = new Vector3()
			.setFromMatrixPosition(p.matrixWorld)
			.applyAxisAngle(vertical, yaw);
		return new Vector3(z, y, mirror ? x : -x).multiplyScalar(carnegie ? 6.35 : 1);
	};
	const center = (name: string) => points(name, true).lerp(points(name, false), 0.5);
	const frames: number[][] = [];
	for (let f = start; f <= end; f++) {
		const time = clip.tracks[0].times[carnegie ? 1 + 4 * f : f];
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
		if (stride(name) === bodyChannels + 1) row.push(hip.z);
		if (name === 'kick' || name === 'roundhouse' || name === 'front' || name === 'highKick') {
			// Only the striking leg is sampled. The support foot uses the
			// physical displacement of the fighter for its contact patch.
			const knee = points('Leg', false);
			const thigh = knee.clone().sub(points('UpLeg', false)).setLength(52);
			const shin = points('Foot', false).sub(knee).setLength(50);
			const ankle = thigh.clone().add(shin);
			const axis = ankle.clone().normalize();
			const pole = thigh.addScaledVector(axis, -thigh.dot(axis)).normalize();
			row.push(...ankle.toArray(), ...pole.toArray());
		}
		frames.push(row);
	}
	// Translation along the floor comes from the game. Retain the
	// vertical displacement relative to this take's own neutral height.
	const reference = frames[0][0];
	const lateralStart = frames[0][bodyChannels];
	for (const row of frames) {
		row[0] -= reference;
		if (row.length === bodyChannels + 1) row[bodyChannels] -= lateralStart;
		if (row.length !== stride(name)) throw Error('Invalid row length');
		row.forEach((v, i) => {
			const encoded = Math.round(v * precision(i));
			if (!Number.isFinite(encoded) || Math.abs(encoded) > 32767)
				throw Error('Bad frame in ' + source);
			result.push(encoded);
		});
	}
}
writeFileSync(
	new URL('../../src/lib/render/' + (cmu ? 'women' : 'rostam') + '-motion.bin', import.meta.url),
	new Int16Array(result)
);
