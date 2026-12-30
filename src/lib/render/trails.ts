import {
	AdditiveBlending,
	BufferAttribute,
	BufferGeometry,
	Color,
	DynamicDrawUsage,
	Group,
	InstancedMesh,
	Mesh,
	MeshPhongMaterial,
	Object3D,
	OctahedronGeometry,
	DodecahedronGeometry,
	ShaderMaterial,
	Vector3
} from 'three';
import { unit } from './direction';

// A single dynamic surface for ribbons, particle wakes, fire and magic.
// Each curve is a swept round section, with its own depth at every vertex.
// Shading uses the view-facing thickness of the volume, not a camera-facing quad.
const sides = 8,
	rings = 4200;
const circle = Array.from({ length: sides }, (_, i) => [
	Math.cos((i * Math.PI * 2) / sides),
	Math.sin((i * Math.PI * 2) / sides)
]);
const vertex = `
attribute vec4 tint;
attribute vec2 channel;
attribute vec3 tangentAxis;
varying vec3 along;
varying vec2 stream;
varying vec4 dye;
varying vec3 radial;
varying vec3 spot;
void main(){
 stream=channel;
 along=tangentAxis;
 dye=tint;
 spot=position;
 radial=normal;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}
`;
const fragment = `
varying vec2 stream;
varying vec4 dye;
varying vec3 radial;
varying vec3 spot;
uniform float time;
varying vec3 along;
float hash(vec3 p) {
 p = fract(p*vec3(.1031,.1030,.0973));
 p += dot(p, p.yxz+33.33);
 return fract((p.x+p.y)*p.z);
}
float field(vec3 p){
 vec3 a=floor(p),f=fract(p);
 f=f*f*(3.-2.*f);
 vec2 q=vec2(0,1);
 return mix(mix(mix(hash(a),hash(a+q.yxx),f.x),mix(hash(a+q.xyx),hash(a+q.yyx),f.x),f.y),
 mix(mix(hash(a+q.xxy),hash(a+q.yxy),f.x),mix(hash(a+q.xyy),hash(a+q.yyy),f.x),f.y),f.z);
}
void main(){
 vec3 n=normalize(radial);
 vec3 view=normalize(cameraPosition-spot);
 vec3 axis=normalize(along);
 // Use the projected cross-section for the highlight. Without this step
 // a curve receding into the distance vanishes at glancing angles.
 float ortho=dot(view,axis);
 float thickness=clamp(abs(dot(n,view))*inversesqrt(max(.035,1.-ortho*ortho)),0.,1.);
 float density=thickness*thickness;
 float heat=density*density;
 float alpha;
 vec3 hue=dye.rgb;
 if(stream.y<.5){
  // A luminous central filament with a much softer envelope.
  alpha=mix(.25*density,1.,pow(heat,3.));
  hue=mix(hue,vec3(1.,.92,.77),.38*pow(heat,12.));
 } else if (stream.y<1.5) {
  float waist=4.*stream.x*(1.-stream.x);
  alpha=.53*heat*heat*waist*waist;
 } else {
  // Advect a turbulent field along the centreline. Using stage coordinates
  // for the breakup lets the camera orbit the same flame or water spout.
  vec3 p=spot*vec3(3.6,2.4,3.6);
  p.y+=stream.x*2.1-time*4.9;
  float coarse=field(p);
  float noise=.58*coarse+.29*field(p*2.6+coarse*2.)+.13*field(p*8.);
  float filaments=smoothstep(.28,.65,noise);
  float intensity=filaments*(.25+.75*density);
  if(stream.y<2.5){
   // Blackbody gradient at the base, thin tongues tearing off at the tip.
   float fuel=(1.-stream.x)*.62+noise*.92+density*.14-.51;
   alpha=smoothstep(.08,.55,fuel)*thickness;
   hue=mix(hue*.85,vec3(1.,.37,.03),smoothstep(.27,.65,fuel));
   hue+=vec3(.42,.54,.53)*smoothstep(.58,.88,fuel);
  } else if(stream.y<3.5){
   float edge=1.-thickness;
   float foam=smoothstep(.5,.74,noise+.085*edge);
   hue=mix(hue*.84,vec3(.92,.99,1.),foam);
   alpha=(.1+.49*foam+.48*pow(edge,2.))*(.35+filaments*.65);
  } else {
   alpha=.052*density+intensity*.74;
   hue+=vec3(.24)*pow(intensity,3.);
  }
 }
 gl_FragColor=vec4(hue,alpha*dye.a);
}
`;
function stream(size: number) {
	return new BufferAttribute(new Float32Array(sides * rings * size), size).setUsage(
		DynamicDrawUsage
	);
}
const cross = new Vector3();
const scratch = new Vector3();
export function rand(i: number) {
	const n = Math.sin(i * 732.31 + 327) * 9412.99;
	return n - Math.floor(n);
}

export const light = 0,
	haze = 1,
	fire = 2,
	water = 3,
	mist = 4;
export type Curve = (u: number, v: Vector3) => number;
const maxSteps = 64;
const path = Array.from({ length: maxSteps + 1 }, () => new Vector3());
const widths = new Float32Array(maxSteps + 1);
const axis = new Vector3(),
	x = new Vector3(),
	y = new Vector3(),
	tint = new Color();

// Reuse static topology and upload just the occupied ranges. Nothing in
// this batch casts shadows or contributes to the fighters' depth prepass.
class Streams {
	private positions = stream(3);
	private normals = stream(3);
	private rgba = stream(4);
	private channels = stream(2);
	private tangents = stream(3);
	private attributes = [this.positions, this.normals, this.rgba, this.channels, this.tangents];
	private geometry = new BufferGeometry();
	private material = new ShaderMaterial({
		vertexShader: vertex,
		fragmentShader: fragment,
		transparent: true,
		blending: AdditiveBlending,
		depthWrite: false,
		uniforms: { time: { value: 0 } }
	});
	mesh = new Mesh(this.geometry, this.material);
	private next = 0;
	constructor() {
		this.geometry
			.setAttribute('position', this.positions)
			.setAttribute('normal', this.normals)
			.setAttribute('tint', this.rgba)
			.setAttribute('channel', this.channels)
			.setAttribute('tangentAxis', this.tangents);
		const index = new Uint16Array((rings - 1) * sides * 6);
		for (let i = 0; i < rings - 1; i++)
			for (let j = 0; j < sides; j++) {
				const a = i * sides + j,
					b = i * sides + ((j + 1) % sides);
				index.set([a, b, b + sides, a, b + sides, a + sides], a * 6);
			}
		this.geometry.setIndex(new BufferAttribute(index, 1));
		this.mesh.frustumCulled = false;
		this.mesh.renderOrder = 3;
	}
	begin(time: number) {
		this.next = 0;
		this.material.uniforms.time.value = time;
	}
	end() {
		this.mesh.visible = this.next > 0;
		if (!this.mesh.visible) return;
		this.geometry.setDrawRange(0, (this.next - 1) * sides * 6);
		for (const attr of this.attributes) {
			attr.clearUpdateRanges();
			attr.addUpdateRange(0, this.next * sides * attr.itemSize);
			attr.needsUpdate = true;
		}
	}
	curve(color: string, alpha: number, kind: number, steps: number, fn: Curve) {
		if (alpha <= 0.004 || steps > maxSteps || this.next + steps + 1 > rings) return;
		for (let i = 0; i <= steps; i++) widths[i] = fn(i / steps, path[i]);
		tint.set(color).convertLinearToSRGB();
		for (let i = 0; i <= steps; i++) {
			const center = path[i];
			axis.subVectors(path[Math.min(steps, i + 1)], path[Math.max(0, i - 1)]).normalize();
			if (!i || Math.abs(axis.dot(y)) > 0.985) {
				if (Math.abs(axis.z) < 0.93) y.set(0, 0, 1);
				else y.set(0, 1, 0);
			}
			x.crossVectors(y, axis).normalize();
			y.crossVectors(axis, x).normalize();
			// Each stroke starts and ends in a point. Connecting consecutive tip
			// rings costs no extra draw calls, as all linking triangles collapse.
			const radius = i === 0 || i === steps ? 0 : widths[i];
			for (let j = 0; j < sides; j++) {
				const k = this.next * sides + j;
				cross.copy(x).multiplyScalar(circle[j][0]).addScaledVector(y, circle[j][1]);
				scratch.copy(center).addScaledVector(cross, radius);
				this.positions.setXYZ(k, scratch.x, scratch.y, scratch.z);
				this.normals.setXYZ(k, cross.x, cross.y, cross.z);
				this.rgba.setXYZW(k, tint.r, tint.g, tint.b, alpha);
				this.channels.setXY(k, i / steps, kind);
				this.tangents.setXYZ(k, axis.x, axis.y, axis.z);
			}
			this.next++;
		}
	}
	dispose() {
		this.geometry.dispose();
		this.material.dispose();
	}
}

const object = new Object3D();
export class Fragments {
	private mesh: InstancedMesh<BufferGeometry, MeshPhongMaterial>;
	constructor(root: Group, rock: boolean, count: number) {
		this.mesh = new InstancedMesh(
			rock ? new DodecahedronGeometry(1) : new OctahedronGeometry(1),
			new MeshPhongMaterial({
				flatShading: true,
				specular: rock ? 0x745365 : 0xffe8cc,
				shininess: rock ? 19 : 46
			}),
			count
		);
		this.mesh.setColorAt(0, tint);
		this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
		this.mesh.instanceColor!.setUsage(DynamicDrawUsage);
		this.mesh.frustumCulled = false;
		root.add(this.mesh);
	}
	begin() {
		this.mesh.count = 0;
	}
	add(
		color: string,
		x: number,
		y: number,
		z: number,
		w: number,
		h: number,
		d: number,
		angle: number,
		turn = 0,
		spin = 0
	) {
		const mesh = this.mesh,
			i = mesh.count;
		if (i >= mesh.instanceMatrix.count || Math.min(w, h, d) < 0.0001) return;
		object.position.set(x, y, z);
		object.rotation.set(turn, spin, angle, 'ZYX');
		object.scale.set(w, h, d);
		object.updateMatrix();
		mesh.setMatrixAt(i, object.matrix);
		mesh.setColorAt(i, tint.set(color));
		mesh.count++;
	}
	end() {
		const mesh = this.mesh;
		mesh.visible = mesh.count > 0;
		if (mesh.visible) {
			mesh.instanceMatrix.needsUpdate = true;
			mesh.instanceColor!.needsUpdate = true;
		}
	}
	dispose() {
		this.mesh.geometry.dispose();
		this.mesh.material.dispose();
		this.mesh.dispose();
	}
}

export class Trails {
	readonly root = new Group();
	readonly rocks = new Fragments(this.root, true, 136);
	readonly shards = new Fragments(this.root, false, 224);
	private streams = new Streams();
	private facing = 1;
	private start = 0;
	private intensity = 1;
	private density = 1;
	frame = 0;
	constructor() {
		this.root.add(this.streams.mesh);
	}
	get reducedMotion() {
		return this.intensity < 1;
	}
	begin(time: number, reduced: boolean, compact: boolean) {
		this.frame = Math.round(time * 60);
		this.intensity = reduced ? 0.47 : 1;
		this.density = reduced ? 0.35 : compact ? 0.61 : 1;
		this.streams.begin(time);
		this.rocks.begin();
		this.shards.begin();
	}
	origin(x: number, direction: number) {
		this.facing = direction;
		this.start = x;
	}
	world(x: number) {
		return this.start + x * this.facing;
	}
	curve(color: string, alpha: number, kind: number, steps: number, fn: Curve) {
		this.streams.curve(color, alpha * this.intensity, kind, steps, (u, p) => {
			const w = fn(u, p);
			p.x = this.world(p.x);
			return w;
		});
	}
	// The same primitive supports small sparks and long, tilted sweeps.
	arc(
		color: string,
		a: number,
		w: number,
		x: number,
		y: number,
		z: number,
		ex: number,
		ey: number,
		ez: number,
		bow = 0,
		depth = 0,
		kind = light
	) {
		this.curve(color, a, kind, bow || depth || kind >= fire ? 18 : 5, (u, p) => {
			const s = 4 * u * (1 - u);
			p.set(x + (ex - x) * u, y + (ey - y) * u + bow * s, z + (ez - z) * u + depth * s);
			return w * Math.sqrt(s) * (kind === fire ? 1.5 - u : 1);
		});
	}
	glow(color: string, a: number, x: number, y: number, z: number, r: number, h = r) {
		if (r <= 0 || h <= 0) return;
		this.curve(color, a, haze, 9, (u, p) => {
			const v = 2 * u - 1;
			p.set(x, y + v * h, z);
			return r * Math.sqrt(1 - v * v);
		});
	}
	spray(
		color: string,
		age: number,
		count: number,
		x: number,
		y: number,
		z: number,
		spread: number,
		rise: number,
		drift = 0,
		gravity = 1.35,
		alpha = 1
	) {
		if (age <= 0 || age >= 1 || alpha <= 0) return;
		const n = Math.ceil(count * this.density);
		for (let i = 0; i < n; i++) {
			const t = unit(age * (1 + 0.57 * rand(i + 81)));
			if (t >= 1) continue;
			const a = i * 2.4,
				r = spread * Math.sqrt(rand(i + 18)),
				vx = Math.cos(a) * r + drift,
				vz = Math.sin(a) * r;
			const vy = rise * (0.23 + rand(i + 140)) + 0.25 * spread * Math.cos(a * 1.7);
			const h = y + t * (vy - t * gravity);
			if (h <= 0.01) continue;
			const prev = Math.max(0, t - 0.109 * (0.34 + rand(i + 55)));
			this.arc(
				i % 4 ? color : '#fff2bf',
				(1 - t * t) * alpha,
				0.008 + 0.011 * rand(i + 3),
				x + vx * prev,
				y + prev * (vy - prev * gravity),
				z + vz * prev,
				x + vx * t,
				h,
				z + vz * t
			);
		}
	}
	end() {
		this.rocks.end();
		this.shards.end();
		this.streams.end();
	}
	dispose() {
		this.rocks.dispose();
		this.shards.dispose();
		this.streams.dispose();
	}
}
