import {
	DoubleSide,
	DynamicDrawUsage,
	Float32BufferAttribute,
	MathUtils,
	Mesh,
	MeshStandardMaterial,
	PlaneGeometry,
	Quaternion,
	SRGBColorSpace,
	Vector3,
	type Object3D,
	type Texture
} from 'three';
import type { Motion } from './fighter';

const columns = 80;
const rows = 28;
const { smoothstep, clamp, lerp } = MathUtils;

// Share the velvet construction between the two kings. The contrasting dye
// channel separates the gilded motifs without a second atlas.
function velvet(map: Texture, blue: boolean) {
	map.colorSpace = SRGBColorSpace;
	map.anisotropy = 4;
	const material = new MeshStandardMaterial({
		map,
		vertexColors: true,
		side: DoubleSide,
		roughness: 0.96
	});
	material.customProgramCacheKey = () => (blue ? 'lapis' : 'crimson');
	material.onBeforeCompile = (shader) => {
		shader.fragmentShader = shader.fragmentShader
			.replace(
				'#include <metalnessmap_fragment>',
				`
			#include <metalnessmap_fragment>
			float embroidery = smoothstep(.023, .145, diffuseColor.${blue ? 'r' : 'g'});
			roughnessFactor -= .54 * embroidery;
			metalnessFactor = .45 * embroidery;
			`
			)
			.replace(
				'#include <opaque_fragment>',
				`
			float nap = 1. - abs(dot(normal, normalize(vViewPosition)));
			outgoingLight += vec3(${blue ? '.014,.033,.102' : '.071,.007,.019'}) * nap * nap * nap * (1.-embroidery);
			#include <opaque_fragment>
			`
			);
	};
	return material;
}

export function royalCape(
	instance: Object3D,
	body: Object3D,
	spine: Object3D,
	map: Texture,
	king: 'Zahak' | 'Jamshid' = 'Zahak'
) {
	const geometry = new PlaneGeometry(1, 1, columns, rows);
	const position = geometry.attributes.position as Float32BufferAttribute;
	position.setUsage(DynamicDrawUsage);
	(geometry.attributes.normal as Float32BufferAttribute).setUsage(DynamicDrawUsage);
	const tint = new Float32BufferAttribute(new Float32Array(position.count * 3), 3);
	geometry.setAttribute('color', tint);
	const material = velvet(map, king === 'Jamshid');
	const cape = new Mesh(geometry, material);
	cape.name = king + ' cape';
	cape.castShadow = cape.receiveShadow = true;
	cape.frustumCulled = false;
	instance.add(cape);

	// Pin five broad folds across the shoulders. Narrow secondary folds
	// emerge below the mantle and spread out towards the weighted trim.
	const panels = Array.from({ length: columns + 1 }, (_, column) => {
		const u = (2 * column) / columns - 1;
		const phase = 5 * Math.PI * u + 0.46 * Math.sin(5 * u);
		const fold = Math.cos(phase);
		const crease = 0.48 * Math.sin(2 * phase + 2 * u);
		for (let row = 0; row <= rows; row++) {
			const light = (1 + 0.39 * fold) * (0.57 + 0.43 * smoothstep(row, 0, 10));
			tint.setXYZ(row * (columns + 1) + column, light * 1.25, light, light * 1.3);
		}
		return { u, fold, crease, curl: smoothstep(Math.abs(u), 0.875, 1) };
	});
	const hip = new Vector3(),
		normal = new Vector3(),
		point = new Vector3();
	const up = new Vector3(),
		across = new Vector3(),
		forward = new Vector3();
	const orientation = new Quaternion(),
		hang = new Quaternion();
	const yAxis = new Vector3(0, 1, 0);
	const elbows = ['rear forearm', 'lead forearm'].map(
		(name) => body.getObjectByName(name)?.position
	);
	const elbow = new Vector3();
	let last = -Infinity,
		x = 0,
		y = 0,
		side = 0,
		drag = 0,
		trail = 0,
		yaw = 0;

	// In his salute, the bracers sweep back into the cloth. Let each elbow
	// push its own panel back. The displacement trails farther below the
	// elbow where the fabric hangs freely than above it near the shoulder.
	function drapeOverElbow(joint: Vector3 | undefined, v: number) {
		if (!joint) return;
		elbow.subVectors(joint, point);
		const gap = elbow.dot(forward);
		if (gap >= 18) return;
		const vertical = elbow.dot(up);
		const radius2 = elbow.dot(across) ** 2 + vertical ** 2 * (vertical > 0 ? 0.12 : 1);
		const press = 14 - gap - 0.014 * radius2;
		if (press <= -4) return;
		// Round over the 8 cm transition into the undisturbed folds.
		const bend = press < 4 ? (press + 4) ** 2 / 16 : press;
		point.addScaledVector(forward, -bend * smoothstep(v, 0.04, 0.17));
	}

	function shape(state?: Motion) {
		hip.setFromMatrixPosition(spine.matrix);
		orientation.setFromRotationMatrix(spine.matrix);
		forward.set(0, 0, 1).applyQuaternion(orientation);
		const t = state?.time ?? 0;
		const dt = t - last;
		const currentX = (state?.x ?? 0) * 100 + (state?.facing ?? 1) * (body.position.x + hip.x);
		const currentY = (state?.y ?? 0) * 100 + body.position.y + hip.y;
		const facing = state?.facing ?? 0;
		const twist = Math.atan2(forward.x, forward.z);
		// Two successive dampers carry a change in momentum from shoulder
		// to hem. Don't carry a dash through a side swap or a replay.
		if (dt < 0 || dt > 0.11 || side !== facing) {
			drag = trail = 0;
			yaw = twist;
		} else if (dt > 0) {
			const speed = ((currentX - x) * facing + 0.4 * (y - currentY)) / dt;
			// A pressure wave from the serpents travels through the same
			// dampers so the train can settle even if the cast is interrupted.
			const cast = state?.action === 'super' ? 1.45 : state?.action === 'special' ? 0.6 : 0;
			const gust = cast * Math.sin(Math.PI * clamp((state?.progress ?? 0) * 1.4, 0, 1));
			drag = MathUtils.damp(drag, clamp(speed / 425 + gust, -0.4, 1.6), 19, dt);
			trail = MathUtils.damp(trail, drag, 10, dt);
			yaw = MathUtils.damp(yaw, twist, 9, dt);
		}
		last = t;
		side = facing;
		x = currentX;
		y = currentY;
		const fallen = smoothstep(body.rotation.z, 0.6, 1.5);
		const trailAngle = lerp(yaw, state ? 1.11 : 0, 0.75 * (1 - fallen));
		const tuck = state ? 1 - smoothstep(hip.y, 51, 95) : 0;
		const floor = 1.3 - body.position.y - 100 * (state?.y ?? 0);

		normal.set(0, 1, 0).applyQuaternion(hang.copy(body.quaternion).invert());
		for (let row = 0; row <= rows; row++) {
			const v = row / rows,
				tip = v * v;
			const free = smoothstep(v, 0.08, 0.64);
			const wind = lerp(drag, trail, v) * (1 - fallen);
			const ripple = Math.sin(3.1 * t - 7 * v) * (1 - fallen);
			const lift = 39 * tuck + 18 * Math.max(wind, 0) + 4.8 * ripple;
			const width =
				(king === 'Jamshid' ? 23 : 28) +
				52 * smoothstep(v, 0.06, 1.0) +
				tip * (5 * ripple + 4 * wind);
			const height = (king === 'Jamshid' ? 49 : 55) - 135 * v + tip * (state ? lift : -10);
			// Driver coordinates are in cm. The first 26 cm ride under the
			// sculpted shoulder folds before releasing into five separate pleats.
			const spread = smoothstep(v, 0, 0.19);
			const roll = (2 + v * 7.6) * smoothstep(v, 0.081, 0.22);
			const flutter = tip * (state ? 5 + wind * 3 : 2) * (1 - fallen);
			const depth =
				11 +
				13 * spread +
				(state ? 56 : 27) * v * Math.sqrt(v) +
				v * (7 * tuck + 3 * ripple) +
				tip * (22 * tuck + 24 * wind);
			hang.setFromAxisAngle(yAxis, lerp(twist, trailAngle, v)).slerp(orientation, 1 - free);
			across.set(1, 0, 0).applyQuaternion(hang);
			up.set(0, 1, 0).applyQuaternion(hang);
			forward.set(0, 0, 1).applyQuaternion(hang);
			for (let column = 0; column <= columns; column++) {
				const { u, fold, crease, curl } = panels[column];
				const edge = u * u;
				const pleat = (fold + crease * (1 - tip)) * roll;
				const billow = flutter * Math.sin(3.4 * t - 5 * v + 5 * u);
				const back =
					depth + pleat - edge * (4 + 10 * tip) - edge * edge * tip * 5 + 4 * curl * tip + billow;
				const sway = 2.7 * (1 - fallen) * Math.sin(3 * t - 7 * v + u * 3);
				const drop = height + edge * (22 * tip - 3) + tip * (1.9 * fold + billow - curl * 4);
				point
					.copy(hip)
					.addScaledVector(across, width * u + v * (sway - curl * 4 * u))
					.addScaledVector(up, drop)
					.addScaledVector(forward, -back);
				if (state && v > 0.04 && v < 0.71) drapeOverElbow(elbows[u < 0 ? 0 : 1], v);
				// The body rolls onto its back in a knockdown. Resolve the
				// cloth against the stage in that rotated coordinate frame.
				const clearance = floor + fallen * (2 + 1.4 * fold) - normal.dot(point);
				if (clearance > 0) point.addScaledVector(normal, clearance);
				position.setXYZ(row * (columns + 1) + column, point.x, point.y, point.z);
			}
		}
		position.needsUpdate = true;
		geometry.computeVertexNormals();
	}
	return {
		sync: shape,
		rest: () => shape(),
		dispose() {
			cape.removeFromParent();
			geometry.dispose();
			material.dispose();
		}
	};
}
