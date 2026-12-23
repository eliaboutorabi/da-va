// Draw in fighter space (one unit is roughly half a fighter's height).
// Solid enamel and metal insets keep these silhouettes legible in bright arenas.
type Paint = CanvasRenderingContext2D;
const turn = Math.PI * 2;
const ivory = '#fff3c3';

// A tapering cut with a bright leading edge and a transparent tail.
export function ribbon(
	c: Paint,
	tint: string,
	x: number,
	y: number,
	ex: number,
	ey: number,
	bow: number,
	width: number
) {
	const length = Math.hypot(ex - x, ey - y);
	if (length < 0.02) return;
	c.save();
	c.translate(x, y);
	c.rotate(Math.atan2(ey - y, ex - x));
	const g = c.createLinearGradient(0, 0, length, 0);
	g.addColorStop(0, tint + '00');
	g.addColorStop(0.45, tint + '66');
	g.addColorStop(0.91, tint + 'cb');
	g.addColorStop(1, ivory);
	c.fillStyle = c.strokeStyle = g;
	c.lineWidth = 0.009;
	c.beginPath();
	c.moveTo(0, 0);
	c.quadraticCurveTo(length * 0.58, bow * 2, length, 0);
	c.stroke();
	c.quadraticCurveTo(length * 0.48, bow * 2 - width * 2, 0, 0);
	c.fill();
	c.restore();
}

export function rosette(
	c: Paint,
	x: number,
	y: number,
	size: number,
	angle: number,
	tint: string,
	spokes = 8,
	inner = 0
) {
	c.save();
	c.translate(x, y);
	c.rotate(angle);
	c.scale(size, size);
	c.strokeStyle = tint;
	c.fillStyle = tint + '34';
	c.lineWidth = inner ? 0.008 : 0.026;
	c.beginPath();
	for (let i = 0; i < spokes; i++) {
		const w = inner ? 0.146 : 0.24;
		const h = 0.52 + inner * 0.43;
		c.moveTo(0, inner);
		c.quadraticCurveTo(w, h, 0, 1);
		c.quadraticCurveTo(-w, h, 0, inner);
		c.rotate(turn / spokes);
	}
	c.fill();
	c.stroke();
	c.strokeStyle = ivory;
	c.lineWidth = inner ? 0.004 : 0.011;
	c.beginPath();
	c.arc(0, 0, 0.72, 0, turn);
	c.moveTo(0.78, 0);
	c.arc(0, 0, 0.78, 0, turn);
	c.stroke();
	c.restore();
}

export function quill(c: Paint, x: number, y: number, angle: number, length: number, barb = false) {
	c.save();
	c.translate(x, y);
	c.rotate(angle);
	c.scale(length, length);
	c.globalCompositeOperation = 'source-over';
	const g = c.createLinearGradient(-1, 0, 0, 0);
	g.addColorStop(0, barb ? '#264616' : '#0c308f');
	g.addColorStop(0.61, barb ? '#74c52d' : '#16c4e4');
	g.addColorStop(1, ivory);
	c.fillStyle = g;
	c.strokeStyle = barb ? '#d6fe8b' : '#bfffee';
	c.lineWidth = 0.012;
	c.beginPath();
	c.moveTo(0, 0);
	if (barb) {
		c.lineTo(-0.85, 0.082);
		c.lineTo(-0.62, 0);
		c.lineTo(-0.94, -0.085);
	} else {
		c.bezierCurveTo(-0.3, 0.22, -0.71, 0.18, -1, -0.07);
		c.bezierCurveTo(-0.73, -0.01, -0.42, -0.18, 0, 0);
	}
	c.closePath();
	c.fill();
	c.stroke();
	c.strokeStyle = ivory;
	c.beginPath();
	c.moveTo(-0.97, barb ? 0 : -0.07);
	c.quadraticCurveTo(-0.57, barb ? 0 : 0.09, 0.06, 0);
	c.stroke();
	if (!barb) {
		c.strokeStyle = '#fff6b8aa';
		c.lineWidth = 0.007;
		c.beginPath();
		for (let i = 0; i < 11; i++) {
			const u = i / 10;
			c.moveTo(-0.72 + u * 0.52, 0.02);
			c.lineTo(-0.86 + u * 0.57, 0.057 + 0.08 * Math.sin(u * Math.PI));
		}
		c.stroke();
	}
	c.restore();
}

export function slipper(c: Paint, x: number, y: number, angle: number) {
	c.save();
	c.translate(x, y);
	c.rotate(angle);
	c.globalCompositeOperation = 'source-over';
	c.fillStyle = '#731432';
	c.strokeStyle = '#ffd470';
	c.lineWidth = 0.014;
	c.beginPath();
	c.moveTo(-0.24, -0.04);
	c.bezierCurveTo(-0.04, 0, -0.07, 0.18, 0.14, 0.09);
	c.quadraticCurveTo(0.22, 0.06, 0.25, 0.14);
	c.bezierCurveTo(0.28, -0.1, 0.16, -0.09, -0.24, -0.08);
	c.closePath();
	c.fill();
	c.stroke();
	rosette(c, 0.057, 0.03, 0.087, 0, ivory);
	c.restore();
}

export function samovar(c: Paint, x: number, y: number, height: number) {
	c.save();
	c.translate(x, y);
	c.scale(height, height);
	c.globalCompositeOperation = 'source-over';
	const metal = c.createLinearGradient(-0.245, 0, 0.245, 0);
	const bands = [
		'#ffc960',
		'#480f27',
		'#b27036',
		'#fff1a6',
		'#d58242',
		'#65223a',
		'#43132c',
		'#c77c30',
		'#fff398'
	];
	for (const [i, color] of bands.entries()) metal.addColorStop(i / (bands.length - 1), color);
	c.fillStyle = metal;
	c.strokeStyle = '#ffea9f';
	c.lineWidth = 0.004;
	c.beginPath();
	for (let i = 0; i < 2; i++) {
		c.scale(-1, 1);
		c.moveTo(0, 0);
		c.lineTo(0.19, 0);
		c.lineTo(0.17, 0.06);
		c.lineTo(0.11, 0.08);
		c.lineTo(0.11, 0.19);
		c.bezierCurveTo(0.27, 0.29, 0.27, 0.57, 0.18, 0.66);
		c.lineTo(0.24, 0.69);
		c.quadraticCurveTo(0.24, 0.75, 0.08, 0.76);
		c.lineTo(0.08, 0.9);
		c.lineTo(0.11, 0.93);
		c.lineTo(0.11, 0.95);
		c.lineTo(0, 0.95);
	}
	c.fill();
	c.stroke();
	for (let i = 0; i < 2; i++) {
		c.scale(-1, 1);
		c.beginPath();
		c.moveTo(0.21, 0.57);
		c.bezierCurveTo(0.41, 0.66, 0.42, 0.5, 0.22, 0.42);
		c.lineWidth = 0.024;
		c.strokeStyle = metal;
		c.stroke();
		c.lineWidth = 0.004;
		c.strokeStyle = ivory;
		c.stroke();
	}
	for (const v of [0.05, 0.18, 0.64, 0.69, 0.74]) {
		const w = v < 0.2 ? 0.16 : v === 0.74 ? 0.17 : 0.22;
		c.fillStyle = metal;
		c.fillRect(-w, v - 0.012, 2 * w, 0.024);
		c.fillStyle = ivory;
		c.fillRect(-w, v, 2 * w, 0.004);
	}
	c.fillStyle = '#54192e';
	c.beginPath();
	c.arc(0, 0.421, 0.151, 0, turn);
	c.fill();
	rosette(c, 0, 0.421, 0.189, 0, ivory, 12);
	c.fillStyle = metal;
	c.fillRect(0.16, 0.28, 0.16, 0.032);
	c.fillRect(0.284, 0.23, 0.042, 0.128);
	c.fillStyle = ivory;
	c.fillRect(0.25, 0.35, 0.105, 0.016);
	c.fillRect(0.284, 0.26, 0.042, 0.01);
	c.restore();
}
