import { armor, flexJoint } from './caudal';
import { flightFeathers } from './flight-feathers';
import { royalTrain } from './train';
import type { Action } from '../game/types';
import { Mesh, Vector3, Quaternion } from 'three';
import { alloys, highlights, Sculpt, sides, type V3 } from './sculpt';
import { bronze, cos, gilt, giltLit, knot, range, sin, type Path } from './mythic-relief';

type Part = (shape: Sculpt, name: string) => Mesh;
type Motion = (
	t: number,
	fall: number,
	low: number,
	dash: number,
	flight: number,
	strike: number,
	wind: number,
	action?: Action
) => void;

const black = '#211726',
	shell = '#3b2626';

/** Beaded scarf end at the back of Akvan's belt. */
function shawl() {
	const b = new Sculpt();
	for (const side of sides) {
		const at = (u: number, w: number, lift = 0): V3 => [
			-82 * u - 9 * sin(4 * u) + w * 4 * sin(4 * u),
			-32 * u + 7 * sin(u * 4) + w * 6 + u * side * 5 + lift,
			side * (7 + 15 * u + 4 * sin(u * 7)) + lift
		];
		b.strip('#ec9529', 18, 14, (row, a, p) => {
			const t = row / 17;
			p.set(...at(t, sin(a), 0.61 * cos(a)));
			return 0.84 + 0.2 * cos(a) + 0.1 * sin(t * 12);
		});
		for (const edge of sides)
			b.sweep(
				'#552055',
				range(12).map((t) => knot(at(t, edge * 0.93), 0.78)),
				6
			);
		b.sweep(
			giltLit,
			range(12).map((t) => knot(at(t, 0.0, 0.49), 0.47)),
			5
		);
	}
	return b;
}

/** Each armored link overlaps a dark flexible spine. The grip of a
 * contracting muscle remains visible through the gold-edged scales. */
function tail(dragon: boolean) {
	const links = [new Sculpt(), new Sculpt(), new Sculpt()];
	const spine: Path = dragon
		? [
				[0, 0, 0, 10.5],
				[-16, -5, -4, 10],
				[-31, -13, -9, 9],
				[-43, -26, -12, 8.4],
				[-54, -38, -13, 7.6],
				[-66, -47, -12, 7],
				[-80, -52, -10, 6],
				[-93, -52, -6, 5],
				[-105, -48, -1, 4.2],
				[-114, -40, 4, 3.96],
				[-119, -31, 8, 3.23]
			]
		: [
				[0, 0, 0, 8.8],
				[-17, -3, -4, 8.1],
				[-34, -4, -6, 7.5],
				[-51, 2, -8, 6.96],
				[-65, 14, -9, 6],
				[-74, 31, -10, 5.66],
				[-78, 50, -11, 5.41],
				[-78, 70, -11, 5.14],
				[-74, 88, -11, 5],
				[-66, 103, -10, 4.66],
				[-53, 111, -9, 4.47],
				[-41, 109, -8, 4.35]
			];
	const first = 4,
		second = dragon ? 7 : 8;
	const sockets = [spine[first], spine[second]].map(([x, y, z]) => new Vector3(x, y, z));
	// Ball sockets between the three links hide the joint as it bends.
	for (const [i, j] of [first, second].entries()) {
		const [x, y, z, r] = spine[j];
		links[i].oval(black, [x, y, z], r * 1.14, r * 1.14, r * 1.14, 0, 10);
	}
	links[0].sweep(black, spine.slice(0, first + 1), 12);
	links[1].sweep(black, spine.slice(first, second + 1), 12);
	links[2].sweep(black, spine.slice(second), 12);
	armor(links, spine, first, second, dragon);
	const b = links[2];
	if (dragon) {
		// A recurved, fire-edged bronze spade over the final scute.
		b.sweep(
			bronze,
			[
				[-117, -35, 7, 4.2],
				[-120, -30, 7.6, 6.4],
				[-123, -24, 8, 8.45],
				[-123, -16, 8, 8.4],
				[-120, -9, 8, 6.8],
				[-114, -4, 8, 4.3],
				[-106, -1, 8, 2.2],
				[-99, -1, 8, 0.06]
			],
			12,
			0.15
		);
		for (const side of sides) {
			b.sweep(
				alloys.gold,
				[
					[-116, -34, 7.7, 1.06],
					[-120 + side * 6, -29, 8, 1.28],
					[-123 + side * 8.72, -23, 8, 0.92],
					[-123 + side * 8, -16, 8, 0.92],
					[-120 + side * 5.2, -9 + side * 3, 8, 0.89],
					[-114 + side * 1.9, -4 + side * 3, 8, 0.84],
					[-106, -1 + side * 1.8, 8, 0.72],
					[-99, -1, 8, 0.04]
				],
				7
			);
			b.sweep(
				alloys.shine,
				[
					[-116, -34, 10, 1.06],
					[-120 + side * 3, -29, 12.42, 1.18],
					[-123 + side * 4.6, -23, 15, 0.92],
					[-123 + side * 3.9, -16, 15, 0.92],
					[-120 + side * 2.6, -9 + side * 2, 14.22, 0.89],
					[-114, -4, 12.28, 0.84],
					[-106, -1, 10.2, 0.22]
				],
				7
			);
		}
		b.sweep(
			highlights.amber,
			[
				[-120, -29, 13, 0.1],
				[-123, -24, 16.5, 1.38],
				[-123, -19, 16.4, 2.34],
				[-123, -13, 16, 0.3]
			],
			7
		);
	} else {
		b.sweep(
			shell,
			[
				[-43, 110, -8, 5.78],
				[-38, 107, -8, 8.28],
				[-34, 102, -7, 8.36],
				[-32, 97, -7, 5]
			],
			12,
			0.18
		);
		b.sweep(
			gilt,
			[
				[-34, 101, -7, 8.22],
				[-33, 99, -7, 8.11],
				[-32, 96, -7, 6.32]
			],
			12
		);
		b.sweep(
			'#5acd56',
			[
				[-32, 97, -7, 5],
				[-31, 91, -7, 4.7],
				[-32, 86, -7, 3.45],
				[-35, 82, -7, 1.66],
				[-41, 79, -7, 0.18]
			],
			12,
			0.2
		);
		for (const side of sides) {
			b.sweep(
				'#15923d',
				[
					[-32 + side * 2, 97, -3, 1.76],
					[-31 + side * 2.3, 92, -3, 2.44],
					[-32 + side * 1.7, 86, -4.1, 1.6],
					[-35, 82, -5.9, 0.84],
					[-41, 79, -7, 0.12]
				],
				8
			);
		}
		for (const side of sides)
			b.sweep(
				giltLit,
				[
					[-38, 111, -7, 3.1],
					[-34, 106, -7 + side * 6, 2.13],
					[-33, 101, -7 + side * 8, 0.78]
				],
				8
			);
	}
	function connect(meshes: Mesh[]) {
		const point = (i: number) => new Vector3(spine[i][0], spine[i][1], spine[i][2]);
		const parts = [first, second].map((j, i) =>
			flexJoint(meshes[i], meshes[i + 1], sockets[i], point(j - 1), point(j + 1))
		);
		return () => {
			for (const bend of parts) bend();
		};
	}
	return { links, sockets, connect };
}

/** The appendages originate in torso space and trail in the fighter's
 * direction of travel. A turned hip won't swing the tail through the legs. */
export function mythicRig(id: string, part: Part, torso: Mesh): Motion | undefined {
	if (id !== 'akvan' && id !== 'ezhdeha' && id !== 'simurgh' && id !== 'manticore') return;
	const bird = id === 'simurgh',
		dragon = id === 'ezhdeha',
		lion = id === 'manticore';
	const chain = lion || dragon ? tail(dragon) : undefined;
	const train = bird ? royalTrain() : null;
	const back = part(
		chain?.links[0] ?? train?.shape ?? shawl(),
		bird ? 'train' : lion || dragon ? 'tail' : 'scarf'
	);
	const flutter = train?.attach(back);
	const mid = chain ? part(chain.links[1], 'tail arc') : undefined;
	const tip = chain ? part(chain.links[2], dragon ? 'tail blade' : 'sting') : undefined;
	const flex = mid && tip && chain?.connect([back, mid, tip]);
	const wings = bird ? sides.map((s) => flightFeathers(s, part)) : [];
	let last = -Infinity,
		fan = 0,
		vane = 0,
		rootResponse = 0,
		middleResponse = 0,
		tipResponse = 0,
		previousWind = 0,
		lastLash = 0,
		lastHigh = 0;
	const hinge = new Vector3();
	const earth = new Quaternion(),
		xAxis = new Vector3(1, 0, 0),
		yAxis = new Vector3(0, 1, 0),
		zAxis = new Vector3(0, 0, 1),
		unroll = new Quaternion();
	function settle(mesh: Mesh) {
		mesh.quaternion.premultiply(earth);
	}
	function anchor(mesh: Mesh, x: number, y: number, z: number) {
		hinge.set(x, y, z).multiply(torso.scale).applyQuaternion(torso.quaternion);
		mesh.position.copy(torso.position).add(hinge);
	}
	// Transform both sides of each socket separately, then join them.
	function connect(parent: Mesh, child: Mesh, socket: Vector3, yaw: number, roll: number) {
		child.scale.copy(parent.scale);
		child.rotation.set(0, yaw, roll, 'YXZ');
		settle(child);
		hinge.copy(socket).multiply(parent.scale).applyQuaternion(parent.quaternion);
		child.position.copy(parent.position).add(hinge);
		hinge.copy(socket).multiply(child.scale).applyQuaternion(child.quaternion);
		child.position.sub(hinge);
	}
	return (t, fall, low, dash, flight, strike, wind, action) => {
		const raised = 1 - fall,
			roll = sin(3 * t);
		anchor(back, 0, bird ? 2 : 7, -11);
		const dt = t - last;
		last = t;
		// Hit stop repeats the same instant. Only the super close-up can
		// advance an attack while the main game clock is suspended.
		const reset = dt < 0 || dt > 0.15 || (dt === 0 && action === 'super' && wind !== previousWind);
		previousWind = wind;
		if (bird) {
			const crown = action === 'super' ? wind : 0;
			const cast = action === 'super' || action === 'down' || action === 'special';
			const open = Math.min(
				1,
				(cast ? 1 : 0.23) * strike + (0.32 * wind + 0.68 * crown) + 0.75 * flight
			);
			const follow = reset ? 1 : 1 - Math.exp(-dt * 26);
			fan += (open - fan) * follow;
			vane += (fan - vane) * follow;
			flutter?.(t, vane, flight + dash + 0.6 * vane, fall);
			for (let i = 0; i < wings.length; i++) {
				const { mesh: wing, spread } = wings[i],
					side = sides[i];
				anchor(wing, -side * 12, 48, -11);
				const breath = 0.068 * sin(1.94 * t - side * 0.43);
				const lift = side === 1 ? 0.46 : 0.29;
				const sweep = side === 1 ? 0.04 : 0.18;
				wing.rotation.set(
					-side * (0.08 + 0.18 * fan) * raised,
					side * (sweep + (side === -1 ? 1.15 : 0.02) * crown - 0.08 * fan),
					(lift + breath - fan * (lift + 0.12) - 0.046 * crown + 0.16 * dash + 0.16 * low) * raised,
					'YXZ'
				);
				wing.scale.set(
					(1 - 0.84 * fall) * (0.93 - 0.13 * low + 0.13 * fan + 0.28 * crown),
					1 - 0.76 * fall + 0.22 * crown,
					(0.8 + 0.25 * fan + 0.15 * crown) * (1 - 0.41 * fall)
				);
				spread(t, vane, 0.62 * (fan - vane));
			}
		}
		const lift =
			bird || dragon
				? -0.12 * dash - 0.23 * flight - 0.13 * wind
				: lion
					? 0.071 * wind - 0.1 * strike
					: -0.29 * dash - 0.3 * flight;
		const sweepAttack = (dragon && action === 'forward') || (lion && action === 'down');
		// Limit the return speed if a hit or a combo cancels the low strike.
		// Natural recovery is slightly slower than this bound.
		const release = reset ? 1 : 5.9 * dt;
		const lash =
			raised *
			Math.max(
				lastLash - release,
				sweepAttack ? strike + (lion ? 0.23 : 0.1) * wind * (1 - strike) : 0
			);
		const high =
			raised *
			Math.max(
				lastHigh - release,
				lion && (action === 'special' || action === 'super') ? strike : 0
			);
		lastLash = lash;
		lastHigh = high;
		// Acceleration travels from the haunch through the spine. The final
		// scute keeps moving after the root has settled, even on a cancel.
		const response = strike + 0.9 * dash + 0.53 * flight - 0.8 * wind;
		const track = reset ? 1 : 1 - Math.exp(-dt * (dragon ? 13 : 17));
		rootResponse += track * (response - rootResponse);
		middleResponse += track * (rootResponse - middleResponse);
		tipResponse += track * (middleResponse - tipResponse);
		const slack = lion ? 0.91 + 0.08 * lash : dragon ? 1.01 + 0.28 * lash : bird ? 0.94 : 0.76;
		const spin = dragon && sweepAttack ? -(torso.parent?.rotation.y ?? 0) / (2 * Math.PI) : 0;
		const sweep = dragon
			? 1.82 * (sweepAttack && spin < 1 ? spin : lash) + 0.62 * lash
			: -2.51 * lash - high * 0.78;
		// Settle the secondary motion as contact approaches. A low strike
		// has to clear the floor regardless of the phase of the idle sway.
		const sway = raised * (1 - Math.max(lash, high));
		const yaw =
			(0.1 * sin(2.7 * t) + (dragon || lion ? 0.13 * rootResponse : 0)) * sway +
			0.17 * strike * raised +
			sweep +
			(lion && action === 'roundhouse' ? -0.86 * strike : 0);
		// When the fighter is already crouched, transfer more of the
		// sweep to the horizontal plane to clear the floor.
		const shallow = lash * Math.max(0, (dragon ? 106 : 87) - back.position.y);
		const pitch =
			0.048 * roll * sway +
			lift * raised +
			(dragon ? 0.329 : 0.94) * lash -
			shallow * (dragon ? 0.0085 : 0.0069) -
			0.61 * high +
			(dragon ? 0.18 * (1 - low) - 0.095 * rootResponse : lion ? -0.12 * rootResponse : 0) * sway;
		back.position.x += 7.8 * fall;
		back.rotation.set(0, yaw - (bird ? 0.17 : 0), pitch - (bird ? 0.08 : 0), 'YXZ');
		// Follow the floor instead of shrinking the full train into the
		// fighter's back. Let the two armored tails roll onto their sides.
		const tilt = torso.parent?.rotation.z ?? 0;
		earth
			.setFromAxisAngle(zAxis, id === 'akvan' ? 0 : -tilt)
			.multiply(unroll.setFromAxisAngle(yAxis, (lion || dragon ? -1 : bird ? -0.72 : 0) * fall))
			.multiply(unroll.setFromAxisAngle(xAxis, (lion ? -1.36 : dragon ? 1.29 : 0) * fall));
		settle(back);
		const clearance = lion
			? 1
			: Math.min(1, Math.max(0.3, (back.position.y - 6) / (dragon ? 68 : bird ? 108 : 78)));
		back.scale.set(
			slack * (1 - (id === 'akvan' ? 0.84 : 0.21) * fall),
			clearance *
				(1 - (bird ? 0.84 : 0.52) * fall - 0.15 * low + (lion ? 0.17 * lash + 0.12 * high : 0)),
			1 - 0.36 * fall
		);
		if (chain && mid && tip) {
			// The dragon's body spins before the blade reaches the shins.
			// The lion's sting unfolds beyond the elbow, point down.
			const wave = (dragon ? 2.13 : 2.84) * t;
			const midRoll = (0.097 * sin(wave - 1.2) - 0.22 * middleResponse) * sway;
			const arc = dragon
				? pitch - 0.075 * lash
				: pitch + 0.0139 * shallow - 2.742 * lash - 0.21 * high;
			const raisedSting = lion ? 0.14 * cos(1.43 * t) + 0.05 * sin(5.27 * t) : 0;
			connect(
				back,
				mid,
				chain.sockets[0],
				yaw +
					(0.15 * sin(2.05 * t - 1.1) + 0.21 * middleResponse) * sway +
					(dragon ? 0.78 : 2.2) * lash +
					(lion ? 2.26 : 0) * lash * (1 - lash) +
					0.3 * high,
				arc + midRoll
			);
			connect(
				mid,
				tip,
				chain.sockets[1],
				yaw +
					(0.23 * sin(2.05 * t - 2.6) + 0.3 * tipResponse) * sway +
					(dragon ? 0.5 : 2.06) * lash +
					(lion ? 2.1 : 0) * lash * (1 - lash) +
					0.34 * high,
				(dragon ? arc + 0.54 * lash : pitch + 0.0139 * shallow - 1.12 * lash + 0.17 * high) +
					(0.23 * sin(wave - 2.3) + raisedSting - 0.31 * tipResponse) * sway
			);
			flex?.();
		}
	};
}
