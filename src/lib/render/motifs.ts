import { type Group, type Mesh, MeshPhongMaterial } from 'three';
import { Sculpt } from './sculpt';

// A footed copper samovar with two handles, a teapot on the chimney,
// fluted brass bands, enamel inlays and a tap pointing at the opponent.
const gold = '#f7bb59',
	copper = '#b75721',
	bright = '#ffe498',
	dark = '#402433',
	jade = '#22d5bb';
function samovar() {
	const s = new Sculpt();
	s.loft(
		copper,
		[
			[0, 18],
			[3, 19],
			[5, 16],
			[10, 10],
			[17, 9],
			[22, 17],
			[33, 20],
			[42, 19],
			[48, 15],
			[50, 10],
			[52, 7],
			[58, 7]
		],
		24
	);
	for (const [y, r] of [
		[3, 19],
		[16, 12],
		[23, 18],
		[44, 19],
		[49, 14],
		[57, 9]
	]) {
		s.loft(
			gold,
			[
				[y - 1, r - 0.5],
				[y, r + 1],
				[y + 1, r - 0.5]
			],
			24
		);
	}
	for (let i = 0; i < 20; i++) {
		const x = Math.cos(i * 0.31416),
			z = Math.sin(i * 0.31416);
		s.sweep(
			i % 2 ? gold : bright,
			[
				[x * 17, 22, z * 17, 0.55],
				[x * 20, 33, z * 20, 0.86],
				[x * 19, 42, z * 19, 0.5]
			],
			6
		);
		if (i % 2) s.oval(jade, [x * 20, 33, z * 20], 1.25, 3, 1.25);
	}
	for (const side of [-1, 1]) {
		s.sweep(gold, [
			[side * 18, 29, 0, 1],
			[side * 25, 34, 0, 2],
			[side * 26, 42, 0, 1],
			[side * 17, 40, 0, 1.6]
		]);
		s.oval(dark, [side * 26, 39, 0], 2, 5, 2);
	}
	s.sweep(gold, [
		[11, 21, 8, 3],
		[24, 21, 9, 2],
		[25, 18, 9, 2]
	]);
	s.sweep(copper, [
		[24, 21, 9, 1],
		[24, 26, 9, 1]
	]);
	s.oval(bright, [24, 26, 9], 3, 1, 1);
	s.loft(
		'#39a9ac',
		[
			[58, 6],
			[63, 10],
			[70, 8],
			[71, 7],
			[73, 4],
			[74, 2]
		],
		18
	);
	s.loft(bright, [
		[70, 8],
		[71, 9],
		[72, 7]
	]);
	s.oval(gold, [0, 75, 0], 2);
	s.sweep(bright, [
		[6, 62, 0, 3],
		[12, 64, 0, 2],
		[14, 70, 0, 1],
		[18, 71, 0, 1.7]
	]);
	s.sweep(gold, [
		[-7, 62, 0, 1],
		[-13, 63, 0, 1],
		[-14, 69, 0, 1],
		[-7, 69, 0, 1]
	]);
	return s;
}
function slipper() {
	const s = new Sculpt();
	s.oval(dark, [-1, -2, 0], 17, 2.3, 6);
	s.oval(gold, [0, -1, 0], 18, 1.7, 6.4);
	s.oval('#c22d57', [6, 1, 0], 10, 5, 6.5);
	s.sweep('#e94863', [
		[9, 1, 0, 5],
		[16, 1, 0, 3.8],
		[20, 3, 0, 2],
		[22, 8, 0, 0.4]
	]);
	s.oval(bright, [22, 8, 0], 1.4);
	s.oval('#6b2030', [-10, -5, 0], 5, 4, 5);
	for (const side of [-1, 1]) {
		s.sweep(gold, [
			[2, 1, 6 * side, 1],
			[2, 5, 4 * side, 1.1],
			[2, 6, 0, 1]
		]);
		s.oval(jade, [7, 2, 5.9 * side], 2.2);
	}
	return s;
}
const make = { samovar, slipper };
export class Props {
	private material = new MeshPhongMaterial({
		vertexColors: true,
		shininess: 45,
		specular: 0xffdbab
	});
	private cache = new Map<string, Mesh>();
	constructor(private parent: Group) {}
	hide() {
		for (const m of this.cache.values()) m.visible = false;
	}
	place(
		name: keyof typeof make,
		side: number,
		x: number,
		y: number,
		z: number,
		scale: number,
		facing: number,
		angle: number
	) {
		const key = name + side;
		let m = this.cache.get(key);
		if (!m) {
			m = make[name]().mesh(this.material);
			this.cache.set(key, m);
			this.parent.add(m);
		}
		m.visible = scale > 0.001;
		m.position.set(x, y, z);
		m.scale.set(scale * 0.01 * facing, scale * 0.01, scale * 0.01);
		m.rotation.set(0, -0.26 * facing, angle * facing, 'ZXY');
	}
	dispose() {
		for (const m of this.cache.values()) m.geometry.dispose();
		this.material.dispose();
	}
}
