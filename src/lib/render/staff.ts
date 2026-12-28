import { Matrix4, Quaternion, Vector3, type Mesh, type Object3D } from 'three';
import type { FighterId } from '../game/types';
import { fits, gripSpacing } from './hand-fit';

// Compute the guide hand after the rear hand has placed the staff.
// Its thumb faces the head of the pole and the fingers close from below.
export function staffGuide(id: FighterId, blade: Mesh, rear: Object3D) {
	const [sx, sy, sz] = fits[id].size;
	const spear = id === 'gordafarid';
	const along = gripSpacing(id);
	const wrist = new Vector3(),
		grip = new Vector3(),
		offset = new Vector3(-0.68 * sx, -7 * sy, 3 * sz);
	const axis = new Vector3(),
		normal = new Vector3(),
		up = new Vector3(),
		basis = new Matrix4();
	const turn = new Quaternion();
	function aim() {
		axis.set(0, 1, 0).applyQuaternion(blade.quaternion);
		grip
			.set(0.68 * sx, -7 * sy, 3 * sz)
			.applyQuaternion(rear.quaternion)
			.add(rear.position)
			.addScaledVector(axis, along);
		// Keep the elbow back on the far side of the ribs.
		if (spear) up.set(-0.56, -0.31, -1);
		else up.set(-0.02, -0.13, -1);
		normal.crossVectors(axis, up).normalize();
		up.crossVectors(normal, axis);
		turn.setFromRotationMatrix(basis.makeBasis(axis, up, normal));
		return wrist.copy(offset).applyQuaternion(turn).negate().add(grip);
	}
	return { aim, turn };
}
