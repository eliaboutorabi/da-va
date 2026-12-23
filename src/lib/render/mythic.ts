import { Sculpt, sides, alloys, highlights, band, jewel, type V3 } from './sculpt';
import { mythicPalettes, type MythicId } from './mythic-palettes';
import {
	abs,
	arabesque,
	bell,
	bronze,
	cos,
	gilt,
	giltLit,
	hide,
	knot,
	max,
	medallion,
	mix,
	quill,
	range,
	sin,
	TAU,
	type Path,
	type Surface
} from './mythic-relief';
import { head as akvan } from './mythic-akvan';
import { head as ezhdeha } from './mythic-ezhdeha';
import { head as manticore } from './mythic-manticore';
import { head as simurgh } from './mythic-simurgh';
export { mythicPalettes, type MythicId };
export { mythicRig } from './mythic-mantles';

export function head(id: MythicId) {
	return { akvan, ezhdeha, manticore, simurgh }[id]();
}

const midnight = '#262031',
	ember = '#e4481c',
	violet = '#472057',
	indigo = '#152960';
const carmine = ['#892330', '#681628', '#9b2830', '#ac3530'];
const shale = ['#403644', '#312b38', '#4f4353', '#332942'];
const iris = ['#e85222', '#d02e1a', '#b92614', '#f77b35'];
const teal = ['#126d77', '#157f80', '#1b9497', '#13646d'];
const cream = ['#f5ddac', '#f7c78f', '#f5e6c4', '#ebbb83'];

/** Tapered rows overlap downwards and alternate at the half station. */
function plumage(
	b: Sculpt,
	s: Surface,
	colors: string[],
	y: number,
	arc: number,
	num: number,
	w: number,
	len: number,
	side = 0,
	quillColor?: string,
	layer = 0
) {
	const fur = colors === carmine;
	const count = fur ? Math.round(num * 1.34) : num;
	for (let i = 0; i < count; i++) {
		const u = (2 * (i + 0.5)) / count - 1;
		const a = u * arc + side,
			v = y + 1.35 * sin(i * 11 + y);
		const from = s(a, v, -0.65);
		const to = s(
			a + (fur ? 0.21 : 0.08) * sin(y + i),
			v - len * ((fur ? 1.21 : 1) + 0.135 * cos(i * 3.21 + v)),
			2.9 + layer
		);
		quill(
			b,
			colors[(i + Math.round(abs(y))) % colors.length],
			from,
			to,
			fur ? w * 0.67 : w,
			[sin(a), 0, cos(a)],
			quillColor,
			1.48 + layer,
			fur ? 0.44 : 0.32,
			(fur ? 1.86 : 0.61) * sin(2.1 * i),
			5
		);
	}
}

function muscles(angle: number, y: number) {
	const x = abs(sin(angle));
	const plates = 2.42 * bell(x - 0.41, 0.37) * bell(y - 41, 7.2);
	const taper = bell(x - 0.21, 0.18);
	const ribs = 0.8 * bell(x - 0.78, 0.22) * bell(y - 34, 8) * cos(0.79 * y - 4 * x);
	const core = taper * (bell(y - 29, 3.5) + bell(y - 21, 3.2) + bell(y - 13, 3.3));
	return (
		(plates + 1.6 * core + ribs - 1.02 * bell(x, 0.075) * bell(y - 34, 12)) * max(0, cos(angle)) +
		bell(x - 0.68, 0.34) * bell(y - 41, 10) * max(0, -cos(angle))
	);
}

function trunk(b: Sculpt, id: MythicId) {
	const big = id === 'akvan',
		bird = id === 'simurgh',
		drake = id === 'ezhdeha';
	const { skin } = mythicPalettes[id];
	const w = bird ? 0.84 : big ? 1.07 : 1;
	const ink = bird ? '#822413' : drake ? '#722713' : skin;
	const s = hide(
		b,
		ink,
		[
			[-8, 12 * w, 10, 0, 0.6],
			[0, 18 * w, 13, 0, 0.82],
			[9, 17 * w, 12, 0, 0.74],
			[13, 15.9 * w, 11.7],
			[17, 16 * w, 11.9],
			[21, 16.8 * w, 12.4],
			[25, 17.5 * w, 12.9],
			[29, 18.8 * w, 13.6],
			[33, 20 * w, 14, 0, 0.8],
			[35, 21.5 * w, 14.5],
			[37, 22 * w, 15.3],
			[41, 23 * w, 15.8],
			[46, 24.5 * w, 15.4],
			[50, 25 * w, 14.8],
			[54, 24.5 * w, 13.5, 0, 1.05],
			[57, 20 * w, 12.7],
			[62, 13.2 * w, 10.4],
			[66, 10 * w, 9, 1],
			[71, 8.8 * w, 8.7, big ? 4 : 2],
			[77, 9 * w, 8.8, big ? 6 : 2, 0.78]
		],
		40,
		muscles
	);
	for (const side of sides) {
		b.sweep(
			ink,
			[
				[side * 4, 65, 0, 6.1],
				[side * 12, 58, -1, 8],
				[side * 20, 52, -1, 9],
				[side * 26, 49, 0, 7]
			],
			12
		);
		if (big)
			b.sweep(
				skin,
				range(8).map((u) =>
					knot(s(side * (0.04 + u * 1.02), 51 + u * 3, 0.03), 0.4 + sin(Math.PI * u) * 0.88)
				),
				7
			);
	}
	return s;
}

function akvanCloak(b: Sculpt, s: Surface) {
	// Layer the saffron silk directly on the chest to clear the arm sockets.
	const point = (u: number, v: number, lift = 0) => {
		const a = mix(-1.36, 1.26, u);
		const y = 15 + 41 * u + v * 9.6 + 1.4 * cos(3 * u);
		return s(a, y, 1.31 + 0.43 * sin(v * 11 + u * 3) + lift);
	};
	b.strip('#ffa622', 32, 26, (row, a, p) => {
		const u = row / 31,
			v = cos(a);
		p.set(...point(u, v, 0.7 * sin(a)));
		return 0.99 + 0.25 * sin(11 * v + 3 * u) + 0.13 * sin(a);
	});
	for (const side of sides) {
		const braid = (v: number, r: number, c: string, lift: number) =>
			b.sweep(
				c,
				range(24).map((u) => knot(point(u, side * v, lift), r)),
				5
			);
		braid(0.93, 0.4, giltLit, 0.25);
		braid(0.72, 1.31, violet, 0.66);
		braid(0.72, 0.31, alloys.gold, 1.76);
		// Interlocking cusps on the breast and shoulder tattoos.
		for (let i = 0; i < 6; i++) {
			const a = (i + 0.3) / 6.8;
			b.sweep(
				violet,
				range(8).map((u) =>
					knot(point(a + u * 0.084, side * (0.66 - 0.26 * sin(Math.PI * u)), 1.24), 0.45)
				),
				4
			);
		}
		arabesque(b, s, -0.55 * side, 39, 12, 0.35, '#be89c7', 0.05, 0.57);
	}
	for (let j = 1; j < 8; j++) {
		const u = j * 0.103;
		for (const edge of sides)
			b.sweep(
				violet,
				range(7).map((t) => knot(point(u + 0.059 * t, 0.235 * sin(t * 3.14) * edge, 1.28), 0.38)),
				5
			);
	}
	const [x, y, z] = point(0.848, 0, 1.98);
	medallion(b, [x, y, z], 5.55, '#9942af');
	for (const side of sides) {
		const path: Path = [
			[x + side * 2, y - 2, z, 0.37],
			[x + side * 2.7, y - 9, z + 1, 0.38],
			[x + side * 2.3, y - 12, z, 0.48]
		];
		b.sweep(giltLit, path, 6);
		for (let j = -2; j <= 2; j++) {
			b.sweep(
				'#e69a33',
				[
					[x + side * 2.3, y - 12, z, 0.52],
					[x + side * 2.3 + j * 0.5, y - 16, z - 0.45, 0.34]
				],
				5
			);
		}
	}
}

/** Broad, nested plates. Offset the centerline of each row into a keel. */
function ventral(b: Sculpt, s: Surface) {
	for (let i = 0; i < 6; i++) {
		const y = i * 8 + 11;
		const rise = (u: number) => Math.pow(abs(u), 0.87) * 6.5;
		const span = 0.8 - 0.084 * cos(i * 1.12);
		function plate(u: number, v: number, lift = 0) {
			return s(u * span, y + rise(u) + v * 9, 1.05 + 1.3 * (1 - u * u) + 0.7 * sin(v * 3) + lift);
		}
		b.strip(
			['#772914', '#9c391d', '#b1411d', '#ac3d1d', '#ca5624', '#dd6128'][i],
			25,
			12,
			(j, a, p) => {
				p.set(...plate(1 - j / 12, 0.5 + 0.5 * sin(a), cos(a) * 0.9));
				return 0.72 + 0.25 * cos(a) + 0.14 * sin(a);
			}
		);
		for (const [v, c, r] of [
			[0.03, bronze, 0.6],
			[0.1, giltLit, 0.28]
		] as const) {
			b.sweep(
				c,
				range(20).map((t) => knot(plate(2 * t - 1, v, 0.82), r)),
				5
			);
		}
		if (i > 2) {
			for (const side of sides)
				b.sweep(
					gilt,
					range(9).map((t) =>
						knot(plate(t * 0.59 * side, 0.5 - 0.22 * sin(t * 3.14), 1.04), 0.38 * (1.18 - t))
					),
					5
				);
			b.oval(highlights.amber, plate(0, 0.52, 1), 0.74, 1.34, 0.45, 0, 6);
		}
	}
	for (let j = 0; j < 5; j++) {
		for (const side of sides) {
			plumage(b, s, shale, 23 + 8 * j, 1.13, 6, 4.6, 12.4, side * 1.89);
			// A fissure peeks through the shoulder's obsidian shell.
			b.sweep(
				j % 2 ? ember : highlights.amber,
				range(9).map((t) =>
					knot(
						s(side * (0.84 + 0.8 * t), 17 + 8 * j + 2.4 * Math.sin(7 * t), 2.39),
						0.42 * (1 - t * 0.8)
					)
				),
				5
			);
		}
	}
	plumage(b, s, shale, 63, 2.31, 12, 4.7, 11.8, Math.PI);
	band(b, 67, 10.6, 10.4, 3, bronze, 1);
}

function mantle(b: Sculpt, s: Surface, id: 'simurgh' | 'manticore') {
	const bird = id === 'simurgh';
	for (let j = 0; j < (bird ? 6 : 4); j++) {
		const y = (bird ? 19 : 24) + 8 * j;
		plumage(
			b,
			s,
			bird ? iris : carmine,
			y,
			3.13,
			bird ? 16 : 18,
			bird ? 4.84 : 4.2,
			bird ? 14 : 11,
			j % 2 ? 0.19 : 0
		);
	}
	for (const side of sides) {
		if (!bird)
			b.sweep(
				'#6b2920',
				range(9).map((u) => knot(s(side * (0.85 + u * 0.37), 5 + u * 36, 2), 1.58)),
				8
			);
		for (const [gap, color, r] of [
			[0, bronze, 3],
			[0, gilt, 2.33],
			[2, giltLit, 0.54],
			[-2, giltLit, 0.49]
		] as const) {
			b.sweep(
				color,
				range(14).map((t) =>
					knot(s(side * t * 1.35, 39 + t * t * 19 + gap, 4.55 + (r > 2.5 ? 0 : 1.14)), r)
				),
				7
			);
		}
		for (let j = 0; j < 7; j++) {
			const u = (j + 1) / 7;
			b.oval(
				j % 2 ? giltLit : indigo,
				s(side * u * 1.28, 39 + 18 * u * u, 7.62),
				0.79,
				0.94,
				0.68,
				side * u,
				7
			);
		}
	}
	if (bird) {
		for (let j = 0; j < 4; j++) {
			const n = j + 2;
			for (let i = 0; i < n; i++) {
				const u = (2 * i + 1 - n) / n;
				const a = u * (0.55 + 0.15 * j),
					y = 34 + j * 8 + 4 * abs(u);
				quill(
					b,
					(j === 0 ? teal : cream)[(i + j) % 4],
					s(a, y, 4),
					s(0.77 * a, y - 15.3 + 4 * abs(u), 5),
					5.08,
					[sin(a), 0.1, cos(a)],
					j > 0 ? '#bd8438' : giltLit,
					1.72
				);
			}
		}
	} else {
		for (let i = 0; i < 3; i++) {
			const y = 54 + 7 * i;
			plumage(b, s, carmine, y, 1.24, 8, 4.9, 14, 0.11 * (i % 2), undefined, 1 + i * 0.64);
		}
		medallion(b, [0, 39, 23], 6.4, '#fec04a');
		// Long lion ruff frames the harness.
		for (let i = 0; i < 3; i++)
			plumage(b, s, carmine, 57 + i * 5, 2.24, 16, 4.6, 14, Math.PI, undefined, i * 0.78);
	}
}

export function torso(id: MythicId): Sculpt {
	const b = new Sculpt(),
		s = trunk(b, id);
	if (id === 'akvan') akvanCloak(b, s);
	else if (id === 'ezhdeha') ventral(b, s);
	else mantle(b, s, id);
	const cloth = id === 'akvan' ? violet : id === 'ezhdeha' ? midnight : indigo;
	const belt = hide(
		b,
		cloth,
		[
			[0.5, 17, 13],
			[2, 20, 15],
			[7, 19, 15.4],
			[11, 18.4, 14],
			[12, 17, 13]
		],
		24
	);
	band(b, 2.25, 20.6, 15.5, 1.4, bronze);
	band(b, 2.9, 20.45, 15.53, 1.05, giltLit);
	band(b, 10, 19.2, 15, 1.58, gilt);
	for (let i = 0; i < 16; i++) {
		const a = (i * TAU) / 16;
		arabesque(b, belt, a, 3.42, 5.9, 0.141, gilt, 0.44, 0.3);
	}
	medallion(b, [0, 6.3, 15.5], 5.75, mythicPalettes[id].gem);
	return b;
}

export function sash(id: MythicId): Sculpt {
	const b = new Sculpt();
	const big = id === 'akvan';
	const cloth = big ? violet : id === 'ezhdeha' ? midnight : indigo;
	const n = big ? 3 : 1;
	for (let j = 0; j < n; j++) {
		const side = j === 2 ? -1 : j;
		const length = j ? 27 : big ? 31 : id === 'manticore' ? 29 : 21;
		const surface = (x: number, u: number, lift = 0): V3 => [
			(0.9 + u * 0.16) * x * (j ? 5 : 8.7) + side * (5 + 10 * u) + sin(4 * u),
			1 - u * (length - (j ? 4 : 6.3) * abs(x)),
			(j ? -1.8 : 1.85) + u * (7.5 + 0.8 * sin(5 * x)) + 0.7 * cos(7 * x) * u + lift
		];
		b.strip(j ? '#fa9d18' : cloth, 14, 26, (i, a, p) => {
			p.set(...surface(-sin(a), i / 13, 0.52 * cos(a)));
			return 0.82 + 0.16 * cos(7 * sin(a)) + 0.13 * cos(a);
		});
		for (const edge of sides) {
			for (const [x, r, c] of [
				[0.96, 0.48, giltLit],
				[0.82, 0.28, j ? violet : gilt]
			] as const)
				b.sweep(
					c,
					range(10).map((u) => knot(surface(x * edge, u, 0.37), r)),
					5
				);
		}
		b.sweep(
			gilt,
			range(12).map((t) => knot(surface(t * 2 - 1, 0.97, 0.61), 0.49)),
			5
		);
		if (j) continue;
		for (let k = 0; k < 2; k++) {
			const scroll: Surface = (a, v, h = 0) => surface(a, 0.89 - v * 0.405, 0.64 + h);
			arabesque(b, scroll, 0, k, 0.99, 0.56, gilt, 0.05, 0.53);
		}
		if (big) {
			const [x, y, z] = surface(0, 1);
			b.oval(gilt, [x, y - 0.7, z], 1.9, 2.2, 1.8, 0, 8);
			for (let i = -3; i <= 3; i++)
				b.sweep(
					'#f1a02e',
					[
						[x, y - 1, z, 0.72],
						[x + i * 0.77, y - 5 + 0.4 * abs(i), z, 0.48]
					],
					5
				);
		}
	}
	return b;
}

const elbow = (id: MythicId) => (id === 'akvan' ? 39 : 35);
function armSize(id: MythicId) {
	return id === 'simurgh' ? 0.815 : id === 'akvan' ? 1.23 : 1;
}
/** A repoussé shoulder shell, scalloped over the outer deltoid. */
function pauldron(b: Sculpt, id: Exclude<MythicId, 'akvan'>) {
	const dragon = id === 'ezhdeha',
		bird = id === 'simurgh';
	const size = bird ? 0.84 : 1;
	// The divisions of the enamel field share the same surface as the welt.
	const cap: Surface = (a, h, lift = 0) => {
		const t = Math.min(1, Math.max(0, h / 18));
		const r = size * (14.74 - 0.52 * t) * Math.sqrt(1 - 0.99 * t ** 3) + lift;
		const cut = 3.78 * Math.pow(Math.max(0, cos(6 * a)), 2) * (1 - t) ** 3;
		return [sin(a) * r, -7.73 + h * 1.18 - cut, cos(a) * r];
	};
	b.strip(dragon ? '#433035' : indigo, 10, 36, (i, a, p) => {
		p.set(...cap(a, (i * 18) / 9));
		return 0.65 + (0.39 * i) / 9 + 0.085 * cos(6 * a);
	});
	for (const [h, ink, width] of [
		[0.4, bronze, 1.28],
		[0.9, alloys.gold, 0.81],
		[2.32, giltLit, 0.39],
		[14, gilt, 1.03]
	] as const) {
		b.sweep(
			ink,
			range(36).map((u) => knot(cap(TAU * u, h, 0.36), width)),
			6
		);
	}
	for (let j = 0; j < 6; j++) {
		const a = (j * TAU) / 6;
		arabesque(b, cap, a, 3, 10, 0.42, dragon ? alloys.copper : gilt, 0.23, 0.48);
		for (const side of sides)
			b.sweep(
				giltLit,
				range(5).map((u) =>
					knot(cap(a + side * 0.45 * (1 - u * 0.82), 5 + u * 8, 0.32), 0.42 * (1 - u * 0.61))
				),
				5
			);
		b.oval(dragon ? highlights.amber : alloys.shine, cap(a, 6, 0.75), 0.69, 1.14, 0.69, 0, 6);
	}
}
export function upperArm(id: MythicId): Sculpt {
	const b = new Sculpt(),
		r = armSize(id),
		length = elbow(id),
		big = id === 'akvan';
	const { skin } = mythicPalettes[id];
	const shade = id === 'simurgh' ? '#912714' : skin;
	const s = hide(
		b,
		shade,
		[
			[-length - 6, 3.8 * r, 4 * r, 0, 0.68],
			[-length - 3.3, 6.6 * r, 6.5 * r],
			[-length, 7 * r, 7 * r],
			[-length + 5, 7.55 * r, 7.38 * r],
			[-21, 8.32 * r, 8.44 * r],
			[-17, 8.9 * r, 9.34 * r],
			[-13, 8.55 * r, 8.7 * r],
			[-8, 9.6 * r, 9.62 * r],
			[-3, 10.8 * r, 10.9 * r],
			[1, 11.2 * r, 11.4 * r],
			[6, 10.1 * r, 10 * r],
			[9, 7.5 * r, 7.4 * r],
			[11, 3.3 * r, 3.2 * r]
		],
		20,
		(a, y) => bell(y, 9) * (0.5 + 0.5 * cos(3 * a)) + bell(y + 18, 7) * (1 + cos(2 * a - 0.84))
	);
	if (big) {
		for (const a of [0, Math.PI * 0.5, Math.PI, Math.PI * 1.5]) {
			arabesque(b, s, a, -12, 19, 0.71, '#b486bc', 0.15, 1.08);
			b.sweep(
				'#d1adba',
				range(12).map((u) => knot(s(a + 0.61 * sin(5.2 * u), -7.1 + u * 11, 0.13), 0.53)),
				6
			);
		}
	} else if (id === 'simurgh') {
		plumage(b, s, teal, -13, 3.14, 10, 3.5, 18);
		plumage(b, s, cream, -5, 3.14, 10, 4.2, 17, 0.24, gilt);
		pauldron(b, id);
	} else if (id === 'ezhdeha') {
		for (let i = 0; i < 3; i++)
			plumage(b, s, shale, -1 - i * 8, 3.14, 10, 4.85, 13.8, i % 2 ? 0.315 : 0);
		for (const side of sides) {
			const path: Path = [];
			for (let i = 0; i < 11; i++) {
				const u = i / 10;
				path.push(
					knot(
						s(
							side * (0.62 + 0.84 * u + 0.164 * cos(i * 2.3)),
							-6 - u * 18,
							2.8 + 0.24 * sin(11 * u)
						),
						0.28 + 0.25 * sin(Math.PI * u)
					)
				);
			}
			b.sweep(ember, path, 6);
			b.sweep(
				highlights.amber,
				path.map(([x, y, z, r]) => [x * 1.03, y, z * 1.03, r * 0.42]),
				5
			);
		}
		pauldron(b, id);
	} else {
		for (let j = 0; j < 3; j++)
			plumage(b, s, carmine, 1 - j * 6, 3.14, 10, 3.9, 11, 0.31 * (j % 2));
		pauldron(b, id);
	}
	return b;
}

function cuff(
	b: Sculpt,
	y: number,
	top: number,
	r: number,
	w: number,
	ink: string,
	decoration: string
) {
	const s = hide(
		b,
		ink,
		[
			[y, r - 0.4, r - 0.4, 0, 0.53],
			[y + 1, r, r],
			[top - 1, w, w],
			[top, w - 0.4, w - 0.4]
		],
		18
	);
	band(b, y + 1, r + 0.45, r + 0.45, 1.84, gilt);
	band(b, top - 1, w + 0.6, w + 0.6, 2.18, giltLit);
	for (let j = 0; j < 6; j++)
		arabesque(b, s, (j * TAU) / 6, y + 2, top - y - 4, 0.41, decoration, 0.3, 0.39);
}

export function forearm(id: MythicId): Sculpt {
	const b = new Sculpt(),
		r = armSize(id),
		L = elbow(id);
	const { skin } = mythicPalettes[id];
	const s = hide(
		b,
		skin,
		[
			[-L - 1.7, 4.74 * r, 4.6 * r, 0, 0.7],
			[-L + 2.2, 5.6 * r, 5.6 * r],
			[-L + 7, 5.74 * r, 5.7 * r],
			[-18, 7 * r, 7.2 * r],
			[-12, 8.3 * r, 8.1 * r],
			[-8, 9.14 * r, 8.91 * r],
			[-4, 8.6 * r, 8.5 * r],
			[0, 7.05 * r, 7.15 * r],
			[4, 6.4 * r, 6.4 * r],
			[6.5, 3.2 * r, 3.12 * r]
		],
		20,
		(a, y) => bell(y + 14, 10) * (0.7 + 0.8 * sin(3 * a + 0.09 * y))
	);
	if (id === 'akvan') {
		cuff(b, -37, -22, 8.44, 10.62, bronze, giltLit);
		for (let i = 0; i < 4; i++)
			arabesque(b, s, (TAU * i) / 4, -18, 17, 0.64, '#b587bd', 0.04, 0.79);
		band(b, -21, 11.26, 11.3, 2.3, gilt);
		band(b, -33, 9.2, 9.21, 1.1, giltLit);
	} else if (id === 'manticore') {
		plumage(b, s, carmine, 3, 3.14, 10, 4.21, 16);
		plumage(b, s, carmine, -9, 3.14, 10, 3.71, 14, 0.34);
		band(b, -26, 7.7, 7.9, 5.4, '#52242a');
		band(b, -25, 7.9, 8, 2.8, gilt);
	} else {
		const bird = id === 'simurgh';
		plumage(b, s, bird ? teal : shale, 3, 3.14, 9, 4.2, 17);
		cuff(b, -34, -13, 6.74 * r, 10.3 * r, bird ? indigo : bronze, giltLit);
		for (const a of [0, Math.PI]) {
			const sign = cos(a);
			quill(
				b,
				bird ? '#d04720' : midnight,
				[0, -24, 8 * r * sign],
				[0, 6, 16 * r * sign],
				4.6,
				[0, 0.27, sign],
				giltLit,
				1.3,
				0.5
			);
			b.oval(
				bird ? highlights.frost : highlights.amber,
				[0, -17, 10.4 * r * sign],
				1.5,
				2.78,
				1.2,
				0,
				7
			);
		}
	}
	return b;
}

export function thigh(id: MythicId): Sculpt {
	const b = new Sculpt(),
		big = id === 'akvan',
		bird = id === 'simurgh';
	const { skin, pants } = mythicPalettes[id];
	const w = bird ? 0.87 : big ? 1.11 : 1;
	const s = hide(
		b,
		bird || big ? pants : skin,
		[
			[-51, 4.5 * w, 4.7 * w, 0, 0.6],
			[-46, 7.6 * w, 7.76 * w],
			[-41, 8.1 * w, 8.5 * w, 1],
			[-34, 9.3 * w, 10.4 * w, 1],
			[-27, 10.45 * w, 11.14 * w, 1.22],
			[-18, 11.49 * w, 11.81 * w, 1.16],
			[-10, 11.2 * w, 11.6 * w, 0, 0.87],
			[-4, 11 * w, 11 * w, 0, 0.83],
			[2, 9.6 * w, 9.52 * w, 0, 0.7],
			[6, 6.34 * w, 7.43 * w]
		],
		20,
		(a, y) => bell(y + 21, 12) * (1.33 + 0.72 * cos(3 * a - 0.04 * y))
	);
	if (big) {
		const trousers = hide(
			b,
			pants,
			[
				[-42, 9.8, 10.2],
				[-38, 13.6, 14.2, 0, 0.8],
				[-34, 14.3, 15.1],
				[-25, 14, 15.9],
				[-15, 14.7, 15.6],
				[-5, 13.9, 14.1],
				[4, 11.6, 11.8]
			],
			32,
			(a, y) => 1.3 * sin(8 * a + 0.064 * y) * bell(y + 25, 18)
		);
		for (const a of [0, 1.6, -1.6, 3.14]) {
			arabesque(b, trousers, a, -36, 14, 0.38, gilt, 0.68, 0.66);
			arabesque(b, trousers, a + 0.61, -30, 16, 0.29, bronze, 0.68, 0.48);
		}
		band(b, -41, 11.4, 11.9, 2.6, gilt);
	} else {
		for (let j = 0; j < (id === 'manticore' ? 2 : 4); j++) {
			const colors = bird ? (j < 2 ? iris : cream) : id === 'manticore' ? carmine : shale;
			plumage(b, s, colors, 1 - j * 9, 3.14, 10, 4.75, 14, j % 2 ? 0.32 : 0);
		}
		if (id === 'manticore') {
			band(b, -32, 11.1, 12.5, 4.2, indigo, 1);
			band(b, -31, 11.36, 12.85, 1.24, giltLit, 1);
		}
	}
	return b;
}

export function shin(id: MythicId): Sculpt {
	const b = new Sculpt(),
		big = id === 'akvan',
		bird = id === 'simurgh';
	const { skin } = mythicPalettes[id];
	const L = big ? 54 : 46;
	const w = big ? 1.19 : bird ? 0.78 : 1;
	const s = hide(
		b,
		skin,
		[
			[-L - 2, 5.4 * w, 6.1 * w, 0, 0.76],
			[-L + 6, 5.95 * w, 6.7 * w, -0.56],
			[-27, 6.9 * w, 7.31 * w, -0.6],
			[-18, 8.22 * w, 9.08 * w, -1],
			[-13, 8.86 * w, 9.67 * w, -0.6],
			[-7, 8.4 * w, 9.08 * w],
			[-1, 7.76 * w, 8.06 * w],
			[3, 6.88 * w, 7.1 * w],
			[6, 4 * w, 4 * w]
		],
		18,
		(a, y) => 0.72 * cos(2 * a) * bell(y + 17, 11)
	);
	if (big) {
		cuff(b, -33, -17, 9.86, 11.84, bronze, giltLit);
		band(b, -46, 7.9, 8.4, 2.6, gilt);
	} else if (bird) {
		for (let j = 0; j < 3; j++)
			plumage(b, s, j === 0 ? iris : cream, 2 - j * 6, 3.14, 9, 3.95, 11, j % 2 ? 0.28 : 0);
		for (let i = 0; i < 7; i++) {
			const r = 6.5 - 0.25 * i;
			band(b, -20 - i * 3.5, r, r + 0.68, 3.36, i % 2 ? alloys.brass : gilt);
		}
	} else if (id === 'ezhdeha') {
		for (let i = 0; i < 3; i++)
			plumage(b, s, shale, 1 - i * 8, 3.14, 9, 4.35, 12, i % 2 ? 0.33 : 0);
		cuff(b, -42, -23, 7.15, 9.56, bronze, gilt);
		quill(b, bronze, [0, -38, 6.8], [0, -1.7, 12.6], 6.2, [0, -0.2, 1], gilt, 1.5, 0.34);
		jewel(b, [0, -19, 12.24], 2.56, highlights.amber);
	} else {
		for (let i = 0; i < 3; i++)
			plumage(b, s, carmine, -6 - i * 9, 3.14, 10, 3.6, 13, i % 2 ? 0.31 : 0);
		band(b, -38, 7, 7.67, 3.47, gilt);
	}
	return b;
}

/** The middle phalanges bear weight. Hooked keratin curls over the pad,
 * ending just above the sole so the instep can turn freely in a kick. */
export function foot(id: MythicId): Sculpt {
	const b = new Sculpt(),
		bird = id === 'simurgh',
		big = id === 'akvan';
	const { skin } = mythicPalettes[id];
	const w = bird ? 0.71 : big ? 1.05 : 1;
	hide(
		b,
		skin,
		[
			[-9, 7.91 * w, 11.8, 3, 0.55],
			[-7.3, 8.71 * w, 13.1, 3, 0.74],
			[-4.8, 8.77 * w, 13.24, 3],
			[-2.4, 8.4 * w, 12.28, 2.5],
			[1, 7 * w, 9, 1.38],
			[5, 6 * w, 6.41],
			[10, 5.44 * w, 6.1, 0, 0.78]
		],
		18
	);
	const nail = big ? '#37243c' : bird ? '#6b391f' : id === 'ezhdeha' ? alloys.gold : '#f2cc83';
	const count = bird ? 3 : 4;
	for (let i = 0; i < count; i++) {
		const x = (i - (count - 1) * 0.5) * (bird ? 5.75 : 4.36);
		const z = 15.84 - 0.32 * abs(x);
		const toe = bird ? 2.55 : 2.85;
		b.sweep(
			skin,
			[
				[x * 0.65, -4.48, 7, toe * 1.31],
				[x * 0.86, -4.46, z - 2, toe * 1.34],
				[x, -4.78, z + 1, toe * 1.25],
				[x * 1.016, -5.65, z + 3.3, toe * 0.91]
			],
			10
		);
		b.sweep(
			nail,
			[
				[x, -4.5, z + 1.8, 1.85],
				[x * 1.023, -4.8, z + 4, 1.78],
				[x * 1.07, -5.75, z + 5.68, 1.22],
				[x * 1.12, -7.35, z + 6.4, 0.67],
				[x * 1.13, -8.85, z + 6.62, 0.05]
			],
			9,
			0.12
		);
	}
	if (bird)
		b.sweep(
			nail,
			[
				[0, -3, -5, 2.8],
				[0, -3.8, -11, 2.3],
				[0, -5.4, -14, 1.32],
				[0, -8.5, -15.8, 0.11]
			],
			8
		);
	return b;
}
