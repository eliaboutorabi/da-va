import type { Action } from '../game/types';
import { Mesh, Vector3 } from 'three';
import { alloys, highlights, Sculpt, sides, type V3 } from './sculpt';
import {
	abs,
	bronze,
	cos,
	gilt,
	giltLit,
	knot,
	mix,
	quill,
	range,
	sin,
	type Path
} from './mythic-relief';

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
	shell = '#403046';
const red = '#a93016',
	scarlet = '#ed5d1e',
	cream = '#f4d6a6',
	turquoise = '#177676';

/** Independent coverts, secondary vanes and primary flight feathers.
 * The stacked rows are convex shells so a wing also reads from behind. */
function wing(side: number) {
	const b = new Sculpt();
	for (const [row, count, w, ink, shaft] of [
		[0, 12, 5.5, turquoise, giltLit],
		[1, 10, 5.2, cream, '#a97434'],
		[2, 9, 4.83, red, '#f78a29'],
		[3, 8, 4.1, scarlet, giltLit]
	] as const) {
		for (let i = 0; i < count; i++) {
			const t = i / (count - 1);
			const length = 1 - 0.172 * row;
			const root: V3 = [-3 - 19 * t, 1 + 15 * t - (6 * row) / 4, side * (2 + 16 * t + row * 1.45)];
			const tip: V3 = [
				-(28 + 44 * t + 6 * sin(t * 3)) * length,
				(-36 + 70 * t) * length + 10 * t * t - 1.15 * row,
				side * (6 + 42 * t + 13 * sin(3.14 * t) + 2 * row)
			];
			const color = row === 0 && i % 3 === 1 ? '#208f91' : row === 2 && i % 2 ? '#85201a' : ink;
			quill(
				b,
				color,
				root,
				tip,
				w,
				[0, 0.21, side],
				shaft,
				2 + row * 0.28,
				0.21,
				side * (-7 + row * 1.28),
				9
			);
		}
	}
	for (let i = 0; i < 3; i++) {
		const path: Path = [
			[0, 0, 0, 5],
			[-12, 13 - i, 13 * side, 5.34 - i],
			[-30, 24 - i, 28 * side, 3.4 - i * 0.45],
			[-48, 32 - i * 2, 35 * side, 0.1]
		];
		b.sweep(
			[red, bronze, giltLit][i],
			path.map(([x, y, z, r]) => [x, y + i * 1.4, z + side * 1.55 * i, r / (1 + i * 0.7)]),
			7
		);
	}
	return b;
}

function train() {
	const b = new Sculpt();
	for (let i = -2; i <= 2; i++) {
		const u = i * 0.5;
		const length = 1 - 0.13 * abs(u);
		const place = (v: number, lift = 0): V3 => [
			-(30 * v + 63 * v * v) * length - 2,
			-208 * v * (1 - v) - 18 * v + 24 * u * v + lift,
			-5 + u * 34 * v
		];
		b.sweep(
			i % 2 ? red : turquoise,
			range(13).map((v) => knot(place(v * 0.87), 5.6 - 3.82 * v)),
			8,
			0.18
		);
		b.sweep(
			gilt,
			range(13).map((v) => knot(place(v * 0.9, 4 - 2 * v), 1.1 - 0.64 * v)),
			6
		);
		// Inlaid peacock eyes follow the curl, including its changing tangent.
		const plume = (ink: string, a: number, d: number, w: number, z: number) => {
			b.strip(ink, 11, 8, (j, r, p) => {
				const h = j / 10,
					v = mix(a, d, h);
				const [x, y, k] = place(v);
				const dx = -(30 + 126 * v) * length,
					dy = 416 * v - 226 + 24 * u;
				const n = Math.sqrt(dx * dx + dy * dy);
				const width = w * (0.014 + sin(h * Math.PI) ** 0.77 * (1.13 - 0.35 * h));
				const side = (width * sin(r)) / n;
				p.set(x + dy * side, y - dx * side, k + z + cos(r) * 0.27 * width);
				return 0.72 + 0.31 * cos(r) + 0.19 * h;
			});
		};
		plume(turquoise, 0.5, 1.09, 9, 1);
		plume(alloys.gold, 0.647, 1.04, 7, 3);
		plume('#183467', 0.68, 1, 5.6, 4.41);
		plume('#34a0ba', 0.692, 0.934, 4.58, 5.34);
		plume('#13244f', 0.71, 0.854, 3, 6.42);
	}
	return b;
}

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
				[0, 0, 0, 10],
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
				[0, 0, 0, 7.4],
				[-17, -3, -4, 7.3],
				[-34, -4, -6, 6.6],
				[-51, 2, -8, 6.4],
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
	for (let j = 1; j < spine.length; j++) {
		const b = links[j <= first ? 0 : j <= second ? 1 : 2];
		const p = spine[j - 1],
			q = spine[j],
			r = q[3];
		const at = (u: number, w: number): Path[number] => [
			mix(p[0], q[0], u),
			mix(p[1], q[1], u),
			mix(p[2], q[2], u),
			mix(p[3], r, u) * w
		];
		b.sweep(
			dragon ? '#4b3a4b' : shell,
			[at(0.04, 0.96), at(0.14, 1.25), at(0.52, 1.37), at(0.9, 1.19), at(0.98, 0.93)],
			12,
			0.14
		);
		b.sweep(dragon ? scarlet : gilt, [at(0.09, 1.23), at(0.15, 1.31), at(0.22, 1.33)], 12);
		const [x, y, z] = at(0.45, 0);
		const dx = q[0] - p[0],
			dy = q[1] - p[1];
		if (dragon) {
			quill(
				b,
				bronze,
				[x, y, z],
				[x + dy * 0.7 + dx * 0.86, y - dx * 0.7 + dy * 0.86, z],
				0.66 * r,
				[0, 0, 1],
				scarlet,
				0,
				0.49
			);
		} else {
			quill(
				b,
				gilt,
				[x - 0.37 * dx, y - 0.37 * dy, z + r * 1.02],
				[x + 0.42 * dx, y + 0.42 * dy, z + r * 1.03],
				0.57 * r,
				[0, 0, 1],
				giltLit,
				0.41 * r,
				0.25
			);
		}
	}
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
			highlights.venom,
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
	return { links, sockets };
}

/** The appendages originate in torso space and trail in the fighter's
 * direction of travel. A turned hip won't swing the tail through the legs. */
export function mythicRig(id: string, part: Part, torso: Mesh): Motion | undefined {
	if (id !== 'akvan' && id !== 'ezhdeha' && id !== 'simurgh' && id !== 'manticore') return;
	const bird = id === 'simurgh',
		dragon = id === 'ezhdeha',
		lion = id === 'manticore';
	const chain = lion || dragon ? tail(dragon) : undefined;
	const back = part(
		chain?.links[0] ?? (bird ? train() : shawl()),
		bird ? 'train' : lion || dragon ? 'tail' : 'scarf'
	);
	const mid = chain ? part(chain.links[1], 'tail arc') : undefined;
	const tip = chain ? part(chain.links[2], dragon ? 'tail blade' : 'sting') : undefined;
	const wings = bird ? sides.map((s) => part(wing(s), 'wing' + s)) : [];
	const hinge = new Vector3();
	function anchor(mesh: Mesh, x: number, y: number, z: number) {
		hinge.set(x, y, z).multiply(torso.scale).applyQuaternion(torso.quaternion);
		mesh.position.copy(torso.position).add(hinge);
	}
	// Transform both sides of each socket separately, then join them.
	function connect(parent: Mesh, child: Mesh, socket: Vector3, yaw: number, roll: number) {
		child.scale.copy(parent.scale);
		child.rotation.set(0, yaw, roll, 'YXZ');
		hinge.copy(socket).multiply(parent.scale).applyQuaternion(parent.quaternion);
		child.position.copy(parent.position).add(hinge);
		hinge.copy(socket).multiply(child.scale).applyQuaternion(child.quaternion);
		child.position.sub(hinge);
	}
	return (t, fall, low, dash, flight, strike, wind, action) => {
		const raised = 1 - fall,
			roll = sin(3 * t);
		anchor(back, 0, 7, -11);
		const burst = action === 'super' || action === 'down' || action === 'special';
		const open = Math.min(
			1.18,
			(burst ? 0.91 : 0.23) * strike + (action === 'super' ? 0.74 : 0.42) * wind + 0.74 * flight
		);
		for (let i = 0; i < wings.length; i++) {
			const wing = wings[i],
				side = sides[i];
			anchor(wing, side * 12, 48, -11);
			wing.rotation.set(
				side * (0.08 * roll - 0.12 * open) * raised,
				-side * (0.05 + 0.24 * open),
				0
			);
			wing.rotation.z = (0.83 + 0.076 * roll - open * (0.98 + side * 0.215)) * raised;
			wing.scale.set(
				(1 - 0.84 * fall) * (1 - 0.18 * low + 0.18 * open),
				1 - 0.76 * fall,
				(0.75 + 0.27 * open) * (1 - 0.41 * fall)
			);
		}
		const lift =
			bird || dragon
				? -0.12 * dash - 0.23 * flight - 0.13 * wind
				: lion
					? 0.071 * wind - 0.1 * strike
					: -0.29 * dash - 0.3 * flight;
		const lash =
			(dragon && action === 'forward') || (lion && action === 'down') ? strike * raised : 0;
		const high = lion && (action === 'special' || action === 'super') ? strike * raised : 0;
		const slack = lion ? 0.82 + 0.14 * lash : dragon ? 0.9 + 0.23 * lash : 0.76;
		const sweep = lash * (dragon ? 2.84 : 1.19) - high * 1.35;
		// Settle the secondary motion as contact approaches. A low strike
		// has to clear the floor regardless of the phase of the idle sway.
		const sway = raised * (1 - lash);
		const yaw = 0.1 * sin(2.7 * t) * sway + 0.17 * strike * raised + sweep;
		const pitch = 0.048 * roll * sway + lift * raised + (dragon ? 0.44 : 1.23) * lash - 0.61 * high;
		back.position.x += 7.8 * fall;
		back.rotation.set(0, yaw, pitch, 'YXZ');
		const clearance = lion
			? 1
			: Math.min(1, Math.max(0.3, (back.position.y - 6) / (dragon ? 68 : 78)));
		back.scale.set(
			slack * (1 - 0.84 * fall),
			clearance * (1 - 0.58 * fall - 0.15 * low + (lion ? 0.17 * lash + 0.12 * high : 0)),
			1 - 0.36 * fall
		);
		if (chain && mid && tip) {
			// The dragon's body spins before the blade reaches the shins.
			// The lion's sting unfolds beyond the elbow, point down.
			const midRoll = 0.07 * sin(3 * t - 1.2) * sway;
			const arc = dragon ? pitch - 0.03 * lash : pitch - 2.92 * lash - 0.21 * high;
			connect(
				back,
				mid,
				chain.sockets[0],
				yaw + (dragon ? 0.14 : -1.42) * lash + 1.04 * high,
				arc + midRoll
			);
			connect(
				mid,
				tip,
				chain.sockets[1],
				yaw + (dragon ? 0.13 : -1.45) * lash + 1.1 * high,
				(dragon ? arc + 0.44 * lash : pitch - 1.59 * lash + 0.17 * high) +
					0.11 * sin(3 * t - 2.3) * sway
			);
		}
	};
}
