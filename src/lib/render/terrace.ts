import {
	CanvasTexture,
	Mesh,
	MeshBasicMaterial,
	PlaneGeometry,
	SRGBColorSpace,
	RepeatWrapping,
	Group,
	BoxGeometry
} from 'three';

// Bake limestone, rosettes and mosaic inlays once, off the render loop.
function stone(wall: boolean) {
	const canvas = document.createElement('canvas');
	const w = (canvas.width = 1536),
		h = (canvas.height = wall ? 144 : 1024);
	const c = canvas.getContext('2d')!;
	let seed = 123;
	const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
	const rect = (color: string, x: number, y: number, w: number, h: number) => {
		c.fillStyle = color;
		c.fillRect(x, y, w, h);
	};
	const stripe = (color: string, y: number, height: number) => rect(color, 0, y, w, height);
	const medallion = (x: number, y: number, r: number) => {
		c.save();
		c.translate(x, y);
		c.scale(r, r);
		c.lineWidth = 0.018;
		c.fillStyle = '#1b4660';
		c.strokeStyle = '#d19345';
		c.beginPath();
		c.arc(0, 0, 0.99, 0, Math.PI * 2);
		c.fill();
		c.stroke();
		for (let j = 0; j < 12; j++) {
			c.rotate(Math.PI / 6);
			c.fillStyle = j % 2 ? '#3b8788' : '#295d78';
			c.beginPath();
			c.moveTo(0, 0.05);
			c.bezierCurveTo(-0.39, 0.58, -0.03, 0.75, 0, 0.96);
			c.bezierCurveTo(0.03, 0.75, 0.39, 0.58, 0, 0.05);
			c.fill();
			c.stroke();
			c.fillStyle = '#ffcf7b';
			c.beginPath();
			c.ellipse(0, 0.6, 0.052, 0.17, 0, 0, Math.PI * 2);
			c.fill();
		}
		c.fillStyle = '#c9813e';
		c.beginPath();
		c.arc(0, 0, 0.23, 0, Math.PI * 2);
		c.fill();
		c.stroke();
		c.restore();
	};
	stripe('#453041', 0, h);
	for (let row = 0; row < (wall ? 1 : 6); row++) {
		const height = wall ? h : h / 6;
		for (let col = -1; col < 6; col++) {
			const x = col * 256 + (row % 2) * 128,
				y = row * height;
			rect('#f7cc9e', x + 1, y + 1, 254, height - 2);
			rect('#725060', x + 4, y + 4, 251, height - 4);
			rect(
				'hsl(' + (23 + random() * 5) + ' 37% ' + (57 + random() * 10) + '%)',
				x + 3,
				y + 3,
				249,
				height - 7
			);
			for (let j = 0; j < 54; j++) {
				c.fillStyle = random() > 0.5 ? '#80554a0f' : '#f5d6a711';
				c.beginPath();
				c.ellipse(
					x + random() * 256,
					y + random() * height,
					random() * 40,
					random() * 8,
					random() - 0.5,
					0,
					Math.PI * 2
				);
				c.fill();
			}
		}
	}
	if (wall) {
		stripe('#614353', 20, 110);
		stripe('#364360', 29, 91);
		for (let i = 0; i < w; i += 96) {
			rect('#267075', i + 3, 32, 90, 84);
			medallion(i + 48, 74, 38);
		}
		for (const y of [0, 21, 120, 132]) {
			stripe('#ffe2ac', y, 3);
			stripe('#af7854', y + 3, 4);
		}
	} else {
		for (const y of [265, 710]) {
			stripe('#ab753d', y, 48);
			stripe('#28425d', y + 3, 42);
			for (let i = 0; i < w; i += 48) medallion(i + 24, y + 24, 20);
		}
		for (let j = 0; j < 2; j++) {
			c.globalAlpha = 0.29;
			medallion(384 + j * 768, 512, 188);
			c.globalAlpha = 1;
		}
	}
	const pixels = c.getImageData(0, 0, w, h),
		d = pixels.data;
	for (let y = 0; y < h; y++)
		for (let x = 0; x < w; x++) {
			const p = (y * w + x) * 4,
				f = 0.91 + random() * 0.16 + Math.sin(y * 0.46 + Math.cos(x * 0.05)) * 0.018;
			d[p] *= f;
			d[p + 1] *= f;
			d[p + 2] *= f;
		}
	c.putImageData(pixels, 0, 0);
	const shade = c.createLinearGradient(0, 0, 0, h);
	if (wall) {
		shade.addColorStop(0, '#55314411');
		shade.addColorStop(1, '#221738a5');
	} else {
		shade.addColorStop(0, '#32253bad');
		shade.addColorStop(0.31, '#ffc27770');
		shade.addColorStop(0.57, '#6447823a');
		shade.addColorStop(0.8, '#1e1c52af');
		shade.addColorStop(1, '#101832ee');
	}
	c.fillStyle = shade;
	c.fillRect(0, 0, w, h);
	const t = new CanvasTexture(canvas);
	t.wrapS = RepeatWrapping;
	t.repeat.x = wall ? 4 : 2;
	t.colorSpace = SRGBColorSpace;
	t.anisotropy = 4;
	return t;
}
export function terrace() {
	const root = new Group();
	const floor = stone(false),
		wall = stone(true);
	const tile = new Mesh(new PlaneGeometry(24, 8), new MeshBasicMaterial({ map: floor }));
	tile.rotation.x = -Math.PI / 2;
	root.add(tile);
	const rail = new Mesh(new BoxGeometry(24, 0.52, 0.22), new MeshBasicMaterial({ map: wall }));
	rail.position.set(0, 0.245, -3.72);
	root.add(rail);
	return {
		root,
		dispose() {
			for (const m of [tile, rail]) {
				m.geometry.dispose();
				m.material.dispose();
			}
			floor.dispose();
			wall.dispose();
		}
	};
}
