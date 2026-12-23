import { Vector3, Mesh, Color } from 'three';
import { curve } from './heads';
import { Sculpt, highlights, ink, ivory, gold, bronze, sides } from './sculpt';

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

type Knot = [number, number, number, number];

// Flat silk in a breeze. The bias cut at the tip and the two lines of
// embroidery follow the very same spine, even as the fabric twists.
function ribbon(b: Sculpt, color: string, path: Knot[], trim: string) {
	const line = curve(path, 6),
		last = line.length - 1;
	function point(i: number, u: number, h: number, p: Vector3) {
		const [x, y, z, width] = line[i],
			t = i / last;
		const a = line[Math.max(0, i - 1)],
			c = line[Math.min(last, i + 1)];
		const angle = Math.atan2(c[1] - a[1], c[0] - a[0]);
		const twist = 0.38 * Math.sin(t * 9 + 0.5),
			cross = u * width;
		const along = 0.65 * cross * t ** 5;
		const wave = 0.195 * width * Math.sin(5.3 * u + 5 * t);
		const across = Math.cos(twist) * cross - h * Math.sin(twist);
		p.set(
			x - Math.sin(angle) * across + Math.cos(angle) * along,
			y + Math.cos(angle) * across + Math.sin(angle) * along,
			z + wave + Math.sin(twist) * cross + h * Math.cos(twist)
		);
	}
	b.strip(color, line.length, 16, (i, q, p) => {
		const u = Math.sin(q);
		point(i, u, 0.34 * Math.cos(q), p);
		return 0.87 + 0.19 * Math.cos(5.3 * u + (5 * i) / last);
	});
	const pt = new Vector3();
	for (const s of sides) {
		const seam: Knot[] = line.map(([, , , w], i) => {
			point(i, 0.94 * s, 0.12, pt);
			return [pt.x, pt.y, pt.z, Math.min(0.22, w * 0.11)];
		});
		b.sweep(trim, seam, 4);
	}
}

export function turban() {
	const b = new Sculpt();
	ribbon(
		b,
		ivory,
		[
			[3, -1, 0, 1.2],
			[-10, 3, -2, 3.7],
			[-19, 1, -4, 4.15],
			[-34, -11, -3, 4.9],
			[-49, -17, 2, 4.6],
			[-59, -13, 4, 3.1]
		],
		gold
	);
	ribbon(
		b,
		'#ebd8af',
		[
			[2, 0, 0, 1.8],
			[-9, -5, -4, 3.8],
			[-15, -21, -6, 5.1],
			[-32, -30, -4, 4.7],
			[-44, -40, -1, 3.4]
		],
		gold
	);
	return b;
}

export function braid() {
	const b = new Sculpt();
	// Three continuous locks interlace around a curved centre line. Each
	// strand traces a figure eight in the cross section of the plait.
	const locks = ['#32202a', '#211828', '#261b22'];
	for (let j = 0; j < 3; j++) {
		const strand: Knot[] = [],
			glint: Knot[] = [];
		for (let i = 0; i <= 80; i++) {
			const t = i / 80,
				u = 1 - t;
			const x = -36 * t * (1 + u),
				y = 6 * t - 65 * t * t;
			const angle = Math.atan2(6 - 130 * t, -72 * u);
			const phase = Math.PI * (6 * t + (j * 2) / 3);
			const k = (1 - 0.39 * t) * (1 - 0.56 * t ** 16);
			const spread = 5.1 * k * Math.sin(phase);
			const a = x - spread * Math.sin(angle),
				c = y + spread * Math.cos(angle);
			const depth = -2 + 2.55 * k * Math.sin(2 * phase);
			const radius = 3.58 * (1 - 0.39 * t);
			strand.push([a, c, depth, radius]);
			glint.push([a, c, depth + 0.987 * radius, 0.34 * k]);
		}
		b.sweep(locks[j], strand, 10, 0.15);
		b.sweep(j === 1 ? '#664033' : '#4f3432', glint, 4);
	}
	// The end of the braid is wrapped in red silk and bound with gold.
	for (let i = -3; i <= 3; i++) {
		const q = Math.abs(i);
		b.sweep(
			locks[q % 3],
			curve(
				[
					[-36 + i * 0.69, -58, -1 - q * 0.3, 0.82],
					[-36 + i * 0.92, -64, -1 - q, 1.6],
					[-40 + i * 1.37, -71, -2 + Math.sin(i) * 2.3, 1.36],
					[-47 + i * 1.51, -81 + q * 1.25 + Math.sin(i) * 2, -1 - q, 0.08]
				],
				4
			),
			7,
			0.17
		);
	}
	b.sweep(
		'#ad0c28',
		[
			[-36, -55, -2, 4.7],
			[-36, -58, -2, 4.4],
			[-36, -62, -2, 4.76]
		],
		18
	);
	for (const y of [-55, -61.5])
		b.sweep(
			gold,
			[
				[-36, y, -2, 4.92],
				[-36, y - 0.66, -2, 4.95]
			],
			16
		);
	ribbon(
		b,
		'#bf0e2e',
		[
			[-35, -57, 1, 1.2],
			[-43, -59, 3, 2.4],
			[-53, -62, 3, 2.9],
			[-64, -58, 2, 2.7]
		],
		gold
	);
	return b;
}

// Broad temples and narrowing snout. Preserve the jaw hinge at the
// origin so the fangs can close clear of the tongue.
export function serpentHead() {
	const b = new Sculpt();
	const skull = [
		[-7, 1, 1, 1],
		[-5, 1.2, 4.9, 4.95],
		[-2, 1.15, 6.4, 5.86],
		[1, 1.25, 6.9, 5.65],
		[4.4, 1.6, 6.1, 4.32],
		[7.4, 1.82, 5.2, 3.25],
		[11, 1.69, 4.45, 2.97],
		[14, 1.82, 3.85, 2.56],
		[15.8, 1.96, 3.1, 2.15],
		[16.85, 2.02, 1.7, 1.35],
		[17.22, 2, 0.18, 0.22]
	];
	b.strip('#2a2637', skull.length, 24, (i, a, p) => {
		const [x, y, w, h] = skull[i],
			c = Math.cos(a);
		p.set(x, y + h * Math.sign(c) * Math.abs(c) ** 0.78, w * Math.sin(a));
		return 0.78 + 0.24 * c + 0.23 * Math.cos(6 * a + (i % 2) * 2.7);
	});
	b.oval('#63172a', [7, -1.62, 0], 8.75, 1.47, 4.13, 0.13, 18);
	for (const s of sides) {
		b.sweep(
			'#ab7444',
			curve([
				[-2, -1.75, s * 5, 0.8],
				[3, -1.97, s * 5.57, 0.9],
				[8, -1.43, s * 4.47, 0.7],
				[13, -0.85, s * 3.16, 0.69],
				[16, 0.22, s * 1.55, 0.32]
			]),
			8
		);
		// Keeled scales fan over the temple. Two small horns sweep backwards.
		for (let j = 0; j < 3; j++) {
			b.sweep(
				j === 1 ? '#694137' : '#403041',
				curve([
					[-7.9 + j * 0.65, 3.7 - j * 1.76, s * (6 + j * 0.2), 0.045],
					[-3.9, 3.25 - j * 1.86, s * 5.93, 1.12],
					[-1.45, 2.97 - j * 1.72, s * 6.13, 1.29],
					[2.6, 2.34 - j * 1.28, s * 5.8, 0.12]
				]),
				7,
				0.13
			);
		}
		b.oval('#100f1c', [4.83, 1.48, s * 5.89], 2.9, 1.87, 0.94, -0.24, 14);
		b.oval(highlights.amber, [5.04, 1.55, s * 6.42], 1.57, 1.3, 0.76, -0.18, 14);
		b.oval('#130b14', [5.28, 1.53, s * 7.09], 0.29, 1.28, 0.32, -0.09, 9);
		b.oval(ivory, [5.8, 1.93, s * 7.09], 0.22, 0.24, 0.2, 0, 6);
		b.sweep(
			'#433344',
			curve(
				[
					[-4.6, 8.9, s * 7.02, 0.06],
					[-1.3, 6.47, s * 5.94, 1.21],
					[3, 4.25, s * 5.38, 1.77],
					[6.3, 3.47, s * 5.38, 1.23],
					[9, 2.09, s * 4.23, 0.36]
				],
				3
			),
			9,
			0.11
		);
		b.sweep(
			'#aa7142',
			curve([
				[-4.6, 8.89, s * 7.02, 0.05],
				[-2, 7.15, s * 6.6, 0.39],
				[1.4, 5.71, s * 6.11, 0.62],
				[4.22, 5.1, s * 5.12, 0.09]
			]),
			7
		);
		b.oval('#664034', [14.28, 2.3, s * 3.48], 1.82, 0.97, 0.59, 0.32, 10);
		b.oval(ink, [14.78, 2.3, s * 3.76], 1.14, 0.53, 0.4, 0.5, 10);
		b.sweep(
			ivory,
			curve(
				[
					[12.85, -0.73, s * 2.84, 1.25],
					[13.12, -2.5, s * 3.06, 0.96],
					[12.83, -4.42, s * 3.2, 0.63],
					[11.29, -6.92, s * 3.34, 0.06]
				],
				3
			),
			9
		);
		for (let j = 0; j < 4; j++) {
			const x = 5.7 + j * 1.56,
				z = s * (4.69 - j * 0.31),
				y = -1.6 + 0.15 * j;
			b.sweep(
				ivory,
				[
					[x, y, z, 0.65],
					[x - 0.26, y - 1.78, z, 0.36],
					[x - 0.88, y - 2.53, z, 0.035]
				],
				6
			);
		}
	}
	return b;
}
function serpentJaw() {
	const b = new Sculpt();
	const base = [
		[-3.6, -2.7, 2.7, 1.45],
		[0, -3.65, 5.74, 2.88],
		[4, -5.41, 5.35, 2.6],
		[9, -6.82, 4.15, 1.83],
		[13.39, -7.4, 3.05, 1.31],
		[15.52, -7.5, 1.62, 0.95],
		[15.95, -7.5, 0.16, 0.22]
	];
	b.strip('#a56639', base.length, 18, (i, a, p) => {
		const [x, y, w, h] = base[i];
		p.set(x, y + h * Math.cos(a), w * Math.sin(a));
		return 0.89 + 0.18 * Math.cos(a) - 0.27 * (i % 2);
	});
	b.oval('#8b2737', [7, -4.05, 0], 8, 1.28, 3.96, -0.27, 16);
	b.sweep(
		'#b01839',
		curve([
			[2, -2.85, 0, 0.74],
			[10, -3.9, 0, 0.72],
			[15, -5.26, 0, 0.55],
			[18, -5.7, 0, 0.41]
		]),
		8
	);
	for (const s of sides) {
		b.sweep(
			'#db314d',
			curve([
				[17.64, -5.65, 0, 0.43],
				[20, -6, s * 0.9, 0.34],
				[22, -7.62, 2 * s, 0.04]
			]),
			6
		);
		for (let j = 0; j < 3; j++) {
			const x = 6.3 + j * 1.66,
				y = -5.22 - j * 0.4,
				z = s * (4.46 - 0.28 * j);
			b.sweep(
				ivory,
				[
					[x, y, z, 0.49],
					[x - 0.44, y + 1.98, z, 0.04]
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
		length = 64,
		samples = 24;
	const path: [number, number, number, number][] = [];
	for (let j = 0; j <= length; j++) path.push([j * 4, 0, 0, 5]);
	tube.sweep(ink, path, samples);
	const line = attach(tube),
		head = attach(serpentHead()),
		jaw = attach(serpentJaw());
	head.add(jaw);
	head.name = side < 0 ? 'rear viper' : 'lead viper';
	jaw.name = head.name + ' jaw';
	const { position, normal, color } = line.geometry.attributes;
	const c = new Color();
	for (let i = 0; i < position.count; i++) {
		const k = i % samples;
		const row = Math.floor(i / samples);
		const belly = Math.abs(k - samples / 2);
		// V-shaped dorsal markings continue around both flanks. Light
		// scale tips catch on alternate rows, with broad belly scutes below.
		const chevron = (row + Math.abs(8 - belly)) % 9;
		const shade =
			belly < 4
				? row % 2
					? '#b56b31'
					: '#814128'
				: belly === 4
					? '#6c4033'
					: chevron === 0
						? '#97703e'
						: chevron < 4
							? '#161221'
							: (row + k) % 2
								? '#383349'
								: '#252235';
		c.set(shade);
		color.setXYZ(i, c.r, c.g, c.b);
	}
	line.geometry.setDrawRange(0, length * samples * 6);
	line.frustumCulled = false;
	const around = Array.from({ length: samples }, (_, i) => {
		const a = (i * 2 * Math.PI) / samples;
		return { cos: Math.cos(a), sin: Math.sin(a) };
	});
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
			137 * extend +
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
			const sx = -Math.sin(angle),
				sy = Math.cos(angle);
			for (let j = 0; j < samples; j++) {
				const { cos, sin } = around[j];
				const nx = sx * cos,
					ny = sy * cos;
				const glint = (i + j) % 2 === 0 ? 0.14 : -0.14;
				const k = i * samples + j,
					thick = r + glint;
				position.setXYZ(k, x + nx * thick, y + ny * thick, z + sin * thick);
				normal.setXYZ(k, nx - glint * sy, ny + glint * sx, sin);
			}
			if (i === length) head.position.set(x, y, z);
		}
		// The strip helper also allocates end caps outside the draw range.
		// Collapse them onto the anchor for accurate CPU-side bounds.
		for (let i = (length + 1) * samples; i < position.count; i++) position.setXYZ(i, p.x, p.y, p.z);
		head.scale.setScalar(1.2 + 0.33 * extend);
		// Open on approach and close at the peak of a bite.
		const bite = Math.min(1, extend);
		jaw.rotation.z =
			0.095 +
			0.067 * Math.sin(t * 4.6 + side) -
			0.31 * Math.sin(bite * Math.PI) +
			0.18 * bite -
			0.17 * bloom;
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
