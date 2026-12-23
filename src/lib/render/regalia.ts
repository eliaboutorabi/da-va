import { Vector3, Mesh, Color } from 'three';
import { Sculpt, ink, ivory, gold, bronze, sides } from './sculpt';

export function cape(color: string, length: number, width: number) {
	const b = new Sculpt();
	// Each ring is a folded sheet with a narrow return around its outside.
	// The far hem curls higher than the weight-bearing fold at the shoulder.
	const levels = 40;
	const folds = 48;
	function sheet(row: number, angle: number, point: Vector3, raised = 0) {
		const v = 1 - row / levels,
			u = Math.sin(angle);
		const q = u * 8.7 + v * 2.2;
		const wave = Math.cos(q) + 0.32 * Math.sin(2.6 * q);
		const flare = 0.42 + 0.7 * v;
		const w = width * flare;
		const x = w * u;
		const y = -length * v * (1 - 0.25 * u * u) + v * v * (5 * wave + 9 * u);
		const z =
			-3 -
			12 * Math.sin(v * 1.8) -
			length * 0.4 * v * v +
			wave * (3 + 5 * v) +
			(raised + 1.3) * Math.cos(angle);
		point.set(x, y, z);
		return (0.91 - 0.23 * v) * (0.82 + 0.31 * wave);
	}
	b.strip(color, levels + 1, folds, sheet, false);
	for (const [start, end, ink] of [
		[0, 1, gold],
		[1, 4, '#521331'],
		[4, 4.4, bronze],
		[5, 5.6, gold]
	] as const) {
		b.strip(
			ink,
			2,
			folds,
			(row, a, p) => sheet(row ? end : start, a, p, 0.52) * (row ? 1.15 : 0.75),
			false
		);
	}
	const pt = new Vector3();
	for (const side of sides) {
		// Thin piping on the selvage and repeating small gilt lozenges on the hem.
		const seam: [number, number, number, number][] = [];
		for (let i = 0; i <= levels; i += 2) {
			sheet(i, (side * Math.PI) / 2, pt);
			seam.push([pt.x, pt.y, pt.z, 0.9]);
		}
		b.sweep(gold, seam, 6);
		for (let j = 0; j < 12; j++) {
			const stitch: [number, number, number, number][] = [];
			for (const [k, h] of [
				[0, 2.5],
				[1, 3.8],
				[2, 2.5],
				[1, 1.2],
				[0, 2.5]
			]) {
				sheet(h, ((side < 0 ? -12 : 12) * Math.PI) / 24 + ((j * 2 + k) * Math.PI) / 24, pt, 1.05);
				stitch.push([pt.x, pt.y, pt.z, 0.62]);
			}
			b.sweep(gold, stitch, 5);
		}
	}
	return b;
}

// Bake the distance from each fold to the pinned edge. Animate a travelling
// ripple along both faces and the embroidery without rebuilding any geometry.
export function fabric(mesh: Mesh, length: number) {
	const pos = mesh.geometry.attributes.position;
	const back = new Float32Array(pos.count);
	const arc = new Float32Array(pos.count);
	const offsets = new Uint8Array(pos.count);
	const frames = new Float32Array(65);
	for (let i = 0; i < pos.count; i++) {
		back[i] = pos.getZ(i);
		arc[i] = pos.getY(i);
		offsets[i] = Math.round(Math.min(1, Math.max(0, -arc[i] / length)) * 64);
	}
	return (t: number, force: number) => {
		for (let k = 0; k < frames.length; k++) {
			const v = k / 64;
			frames[k] =
				v * force * length * 0.086 * (Math.sin(6 * t - 7 * v) + 0.44 * Math.sin(11 * t - 12 * v));
		}
		for (let i = 0; i < pos.count; i++) {
			const displacement = frames[offsets[i]];
			pos.setZ(i, back[i] + displacement);
			pos.setY(i, arc[i] - 0.38 * displacement);
		}
		pos.needsUpdate = true;
	};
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
	// Viper with a heavy brow, a deep split jaw, recurved fangs and a forked tongue.
	b.sweep(
		'#242039',
		[
			[-8, -1, 0, 4.4],
			[-2, 0, 0, 6.5],
			[4, 1, 0, 6.1],
			[11, 1.4, 0, 4.1],
			[16, 1.8, 0, 2.9]
		],
		14,
		0.1
	);
	b.oval('#571326', [6, -2.2, 0], 9.5, 3.2, 5.7);
	b.sweep('#ae2b36', [
		[0, -1, 0, 4.5],
		[3, -4, 0, 3.8],
		[9, -6, 0, 2.5],
		[14, -7, 0, 1.5]
	]);
	b.sweep('#b26c2a', [
		[-4, -2, 0, 4.5],
		[0, -4, 0, 4.4],
		[6, -7, 0, 3.6],
		[14, -8, 0, 1.5]
	]);
	b.sweep('#ed2855', [
		[4, -5, 0, 1.1],
		[13, -6, 0, 0.8],
		[18, -6, 0, 0.55]
	]);
	for (const s of sides) {
		b.sweep(
			'#e12f4c',
			[
				[17, -6, 0, 0.56],
				[20, -6.5, s, 0.36],
				[22, -8, 2 * s, 0.05]
			],
			5
		);
		b.sweep('#644138', [
			[-6, 1, s * 4, 2.3],
			[-2, 2, s * 5, 2.6],
			[5, 3, s * 4, 1.9],
			[14, 2, s * 2.5, 1.2]
		]);
		b.oval(ink, [5.2, 1.5, s * 5.4], 3.4, 2, 0.9, 0.3);
		b.oval('#f3c919', [5.4, 1.5, s * 6.1], 1.85, 1.12, 0.64, 0.24);
		b.oval(ink, [5.6, 1.5, s * 6.65], 0.38, 1.27, 0.39);
		b.sweep('#242035', [
			[-6, 7, s * 6, 0.16],
			[0, 5, s * 4.8, 2.5],
			[5, 3.4, s * 5.3, 1.5],
			[10, 2.5, s * 4, 0.44]
		]);
		b.oval(ink, [14.7, 2.6, s * 2.5], 1.18, 0.64, 0.66, 0.42);
		b.sweep(ivory, [
			[13, -0.5, s * 2.8, 1.28],
			[13, -3.1, s * 3, 0.88],
			[11.8, -6, s * 3.4, 0.11]
		]);
		for (let j = 0; j < 4; j++) {
			const x = 5.7 + j * 1.6;
			b.sweep(
				ivory,
				[
					[x, -1, s * (5.3 - j * 0.45), 0.65],
					[x - 0.5, -3.4, s * (5.3 - j * 0.45), 0.05]
				],
				5
			);
		}
	}
	return b;
}

// Animate a continuous tapered spine in place. The curve stays in its own
// depth plane so the head, teeth and body read clearly even in a lunge.
export function serpent(attach: (shape: Sculpt) => Mesh, side: number) {
	const tube = new Sculpt(),
		length = 48,
		samples = 16;
	const path: [number, number, number, number][] = [];
	for (let j = 0; j <= length; j++) path.push([j * 4, 0, 0, 5]);
	tube.sweep(ink, path, samples);
	const line = attach(tube),
		head = attach(serpentHead());
	head.name = side < 0 ? 'rear viper' : 'lead viper';
	const { position, normal, color } = line.geometry.attributes;
	const c = new Color();
	for (let i = 0; i < position.count; i++) {
		const k = i % samples;
		const row = Math.floor(i / samples);
		const belly = Math.abs(k - samples / 2);
		const fleck = (row + (k % 2) * 2) % 4;
		const shade =
			belly <= 2
				? row % 2
					? '#cc782c'
					: '#8d4024'
				: belly === 3
					? '#462632'
					: fleck === 1
						? '#514658'
						: fleck === 0
							? '#27243a'
							: '#161429';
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
		fall: number,
		salute: number,
		rear: number,
		bloom: number,
		target?: Vector3
	) {
		const near = side === -1;
		const extend = (near ? 0 : attack) + lift * (near ? 0.98 : 0.85);
		const idle = (near ? 1 : 0.55) * Math.sin(t * 3 + side);
		const depth = near ? 10 : -13;
		let dx =
			(near ? -46 : 36) +
			idle * 4 +
			141 * extend +
			(near ? 199 : 120) * lift +
			low * 53 -
			13 * rear +
			side * 14 * salute +
			(near ? 164 : 78) * bloom;
		let dy =
			(near ? 51 : 47) +
			idle * 6 -
			64 * extend -
			84 * low +
			(near ? 5 : -15) * lift +
			15 * salute +
			11 * rear +
			(near ? 51 : 29) * bloom;
		// The throat ends behind the teeth. Bend the neck toward the actual
		// chest instead of extending the jaw through a point-blank opponent.
		if (target) {
			const bite = Math.max(near ? 0 : attack, lift);
			dx += (target.x - start.x - 38 - dx) * bite;
			dy += (target.y - start.y + (near ? 10 : -9) - dy) * bite;
		}
		const bow = near ? -86 : 34;
		const cx1 = bow * (1 - extend) + (near ? -68 : 37) * extend + (near ? 62 : 40) * bloom;
		const cx2 = dx - 26 + 34 * bloom;
		const cy1 = -2 + 2 * idle + (near ? 146 : 59) * lift;
		const cy2 = dy + 22 - 55 * low + 28 * extend + (near ? 13 : -63) * lift - 91 * bloom;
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
		head.rotation.z = -0.32 + idle * 0.18 + 0.28 * extend + 0.99 * bloom;
		position.needsUpdate = normal.needsUpdate = true;
	};
}

// Keep the root sewn to its attachment and bend progressively along the
// length of each lock or strip of silk. Vertices on the embroidery follow
// the same field as the cloth so it cannot peel away from the garment.
type Drapery = 'braid' | 'train' | 'locks' | 'streamers';
export function drape(mesh: Mesh, kind: Drapery) {
	const p = mesh.geometry.attributes.position;
	const base = new Float32Array(p.array);
	const segment = new Float32Array(p.count);
	const links = 12;
	const bend = new Float32Array(links + 1),
		velocity = new Float32Array(links + 1);
	const tail = kind === 'streamers',
		braid = kind === 'braid';
	for (let i = 0; i < p.count; i++) {
		const x = p.getX(i),
			y = p.getY(i);
		const length = tail
			? (-x - 53) / 42
			: braid
				? (Math.hypot(x, y) - 10) / 72
				: kind === 'locks'
					? (-y - 12) / 73
					: -y / 56;
		segment[i] = Math.max(0, Math.min(1, length)) * links;
	}
	const amplitude = tail ? 11 : braid ? 6 : kind === 'locks' ? 8 : 10;
	return (t: number, dt: number, force: number, weight: number) => {
		if (dt === 0) return;
		if (dt < 0 || dt > 0.11) {
			bend.fill(0);
			velocity.fill(0);
		} else {
			// Substeps keep the damped response stable at 30 and 60 Hz alike.
			const n = Math.ceil(dt * 120),
				h = dt / n;
			for (let j = 0; j < n; j++) {
				for (let k = 1; k <= links; k++) {
					const v = k / links;
					const wind = Math.sin(t * 5.9 - 4.8 * v) + 0.39 * Math.cos(t * 9 - 8 * v);
					const target = v * (v * force + 0.28 * wind);
					const omega = 28 - 16 * v;
					velocity[k] += (omega * omega * (target - bend[k]) - 1.25 * omega * velocity[k]) * h;
					bend[k] += velocity[k] * h;
				}
			}
		}
		for (let i = 0; i < p.count; i++) {
			const s = segment[i];
			if (!s) continue;
			const k = Math.min(links - 1, Math.floor(s));
			const d = (bend[k] + (bend[k + 1] - bend[k]) * (s - k)) * weight * amplitude;
			const j = i * 3;
			p.setXYZ(
				i,
				base[j] - (braid ? 0.62 : 0) * d,
				base[j + 1] + (tail ? 0.7 : 0.34) * d,
				base[j + 2] - (braid ? 0.31 : 1) * d
			);
		}
		p.needsUpdate = true;
	};
}
