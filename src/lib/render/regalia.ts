import { Vector3, Mesh, Color } from 'three';
import { Sculpt, ink, ivory, gold, bronze, sides } from './sculpt';

export function cape(color: string, length: number, width: number) {
	const b = new Sculpt();
	b.loft(
		color,
		[
			[-length, width, 7, 0, -21, 0.65],
			[-length * 0.73, width * 0.92, 8, 0, -18, 0.82],
			[-length * 0.42, width * 0.75, 8, 0, -16],
			[-length * 0.24, width * 0.68, 8, 0, -12],
			[0, width * 0.62, 6, 0, -2]
		],
		24
	);
	for (const s of sides) {
		for (let j = 0; j < 3; j++) {
			const r = (j + 1) * 0.29;
			b.sweep(
				color,
				[
					[s * r * width * 0.42, -3, -4, 3],
					[s * r * width * 0.76, -length * 0.43, -18, 5],
					[s * r * width, -length * 0.8, -21, 6],
					[s * r * width * 0.98, -length + 1, -21, 6]
				],
				10,
				0.25
			);
		}
		for (const i of [0, 4]) {
			b.sweep(i ? bronze : gold, [
				[s * (width * 0.54 - i), 0, -2, 1.2],
				[s * (width * 0.72 - i), -0.4 * length, -14, 1.2],
				[s * (width * 0.9 - i), -length * 0.73, -16, 1.4],
				[s * (width - i), -length, -21, 1.6]
			]);
		}
	}
	for (const y of [length, length - 7])
		b.loft(gold, [
			[-y - 1, width + 1, 8, 0, -21, 0.65],
			[-y, width + 1, 8, 0, -21, 1.2],
			[-y + 1, width, 8, 0, -21]
		]);
	return b;
}

export function turban() {
	const b = new Sculpt();
	b.sweep(
		ivory,
		[
			[0, 0, 0, 4],
			[-11, 3, -2, 4.5],
			[-19, 0, -4, 4],
			[-34, -14, -3, 4.2],
			[-49, -18, 0, 3.9],
			[-56, -16, 5, 0.1]
		],
		8,
		0.26
	);
	b.sweep(
		'#ffe3aa',
		[
			[0, 0, 0, 4],
			[-7, -4, -2, 4.7],
			[-13, -18, -4, 4],
			[-34, -31, -3, 4.4],
			[-39, -42, 0, 0.1]
		],
		8,
		0.34
	);
	return b;
}
export function braid() {
	const b = new Sculpt();
	b.sweep(ink, [
		[0, 0, 0, 7],
		[-15, 1, -2, 8],
		[-26, -10, -4, 7.7],
		[-33, -32, -5, 7],
		[-34, -57, -4, 4.8]
	]);
	for (let i = 0; i < 8; i++) {
		const k = i / 8,
			r = 1 - k * 0.29;
		const x = -13 - 21 * (1 - (1 - k) ** 2),
			y = -1 - 57 * k;
		for (const s of sides) {
			b.oval(
				i % 2 ? '#342039' : '#251d34',
				[x + s * 3 * r, y + s * 1.8, -2],
				r * 6.5,
				r * 11,
				r * 8,
				s * 0.51 - k * 0.6 + 0.5
			);
		}
	}
	b.sweep('#a30e2a', [
		[-34, -56, -2, 6.2],
		[-34, -61, -2, 6.5]
	]);
	b.sweep(
		ink,
		[
			[-34, -61, -2, 5.5],
			[-37, -68, -2, 6],
			[-46, -75, 0, 0.12]
		],
		8,
		0.35
	);
	b.sweep('#ca142e', [
		[-34, -56, 1, 2],
		[-45, -60, 3, 2],
		[-59, -57, 3, 0.3]
	]);
	return b;
}

export function serpentHead() {
	const b = new Sculpt();
	b.oval('#31324a', [0, 0, 0], 8, 6, 7);
	b.oval('#1c1c31', [6, 0.1, 0], 10, 4, 6.5);
	b.oval('#8b1439', [6, -1.7, 0], 9.9, 2.8, 5.75);
	b.sweep('#e8a64b', [
		[0, -2, 0, 4.8],
		[4, -6, 0, 4.2],
		[14, -10, 0, 1.4]
	]);
	b.sweep('#ea3050', [
		[2, -4, 0, 2],
		[7, -6, 0, 1.4],
		[16, -8, 0, 0.7],
		[21, -9, 0, 0.1]
	]);
	for (const s of sides) {
		b.oval(ink, [5, 1, s * 6], 3.5, 2.5, 1, 0.44);
		b.oval('#e5ff33', [5, 1, s * 6.6], 2.5, 1.55, 1, 0.44);
		b.oval(ink, [5, 1, s * 7.3], 0.5, 1.7, 0.6);
		b.sweep(ivory, [
			[12, -2, s * 4, 1.2],
			[11, -7, s * 4, 0.14]
		]);
	}
	return b;
}

// Animate a continuous tapered spine in place. The curve stays in its own
// depth plane so the head, teeth and body read clearly even in a lunge.
export function serpent(attach: (shape: Sculpt) => Mesh, side: number) {
	const tube = new Sculpt(),
		length = 22,
		samples = 10;
	const path: [number, number, number, number][] = [];
	for (let j = 0; j <= length; j++) path.push([j * 4, 0, 0, 5]);
	tube.sweep(ink, path, samples);
	const line = attach(tube),
		head = attach(serpentHead());
	const { position, normal, color } = line.geometry.attributes;
	const c = new Color();
	for (let i = 0; i < position.count; i++) {
		const k = i % samples;
		const shade =
			k === 5
				? gold
				: k === 6 || k === 4
					? bronze
					: Math.floor(i / samples) % 2
						? '#222437'
						: '#343349';
		c.set(shade);
		color.setXYZ(i, c.r, c.g, c.b);
	}
	line.geometry.setDrawRange(0, length * samples * 6);
	line.frustumCulled = false;
	return function move(
		start: Vector3,
		t: number,
		attack: number,
		low: number,
		lift: number,
		fall: number
	) {
		const near = side === -1;
		const extend = near ? 0 : attack;
		const idle = (near ? 1 : 0.55) * Math.sin(t * 3 + side);
		const depth = near ? 10 : -13;
		const dx = (near ? -37 : 36) + idle * 4 + 143 * extend + side * 14 * lift + low * 53;
		const dy = (near ? 33 : 38) + idle * 6 - 50 * extend - 84 * low + 19 * lift;
		const bow = near ? -69 : 34;
		const cx1 = bow * (1 - extend) + 37 * extend;
		const cx2 = dx - 26;
		const cy1 = -2 + 2 * idle;
		const cy2 = dy + 22 - 55 * low + 28 * extend;
		const p = start;
		for (let i = 0; i <= length; i++) {
			const f = i / length,
				g = 1 - f;
			const r = 6.4 + 1.3 * extend - 0.93 * Math.sin(f * Math.PI);
			const u = 3 * g * g * f * cx1 + 3 * g * f * f * cx2 + f * f * f * dx;
			const w = 3 * g * g * f * cy1 + 3 * g * f * f * cy2 + f * f * f * dy;
			const angle = Math.atan2(
				g * g * cy1 + 2 * f * g * (cy2 - cy1) + f * f * (dy - cy2),
				g * g * cx1 + 2 * f * g * (cx2 - cx1) + f * f * (dx - cx2)
			);
			const x = p.x + u * (1 - fall) + 12 * fall * f,
				y = p.y + w,
				z = depth + p.z * 0.6;
			for (let j = 0; j < samples; j++) {
				const v = (2 * Math.PI * j) / samples;
				const nx = -Math.sin(angle) * Math.cos(v),
					ny = Math.cos(angle) * Math.cos(v),
					nz = Math.sin(v);
				const k = i * samples + j;
				position.setXYZ(k, x + nx * r, y + ny * r, z + nz * r);
				normal.setXYZ(k, nx, ny, nz);
			}
			if (i === length) head.position.set(x, y, z);
		}
		// The strip helper also allocates end caps outside the draw range.
		// Collapse them onto the anchor for accurate CPU-side bounds.
		for (let i = (length + 1) * samples; i < position.count; i++) position.setXYZ(i, p.x, p.y, p.z);
		head.scale.setScalar(1.2 + 0.33 * extend);
		head.rotation.z = -0.32 + idle * 0.18 + 0.28 * extend;
		position.needsUpdate = normal.needsUpdate = true;
	};
}
