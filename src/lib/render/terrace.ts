import type { Arena } from '../game/arenas';
import {
	AdditiveBlending,
	BoxGeometry,
	Color,
	ConeGeometry,
	DodecahedronGeometry,
	InstancedMesh,
	Object3D,
	CylinderGeometry,
	Group,
	Mesh,
	MeshPhongMaterial,
	PlaneGeometry,
	RepeatWrapping,
	ShaderMaterial,
	SRGBColorSpace,
	TextureLoader,
	TorusGeometry,
	type BufferGeometry,
	type Material,
	type Texture
} from 'three';
import type { FighterState, Match } from '../game/types';

// Noise is advected vertically in local space so each translucent plume can
// grow from its own source, with no need for video textures or a post pass.
const vertex = `
varying vec2 vUv;
void main() {
 vUv=uv;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`;
const fragment = `
varying vec2 vUv;
uniform vec3 hue;
uniform float t;
uniform float energy;
uniform float seed;
float hash(vec2 a) {
 vec3 p=fract(vec3(a.xyx)*vec3(.1031,.1030,.0973));
 p += dot(p,p.yzx+33.33);
 return fract((p.x+p.y)*p.z);
}
float field(vec2 p) {
 vec2 i=floor(p), f=fract(p);
 f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y);
}
void main(){
 vec2 uv=vUv;
 float y=uv.y;
 float x=uv.x-.5;
 vec2 scroll=vec2(seed*32.,-3.5*t);
 float flow=field(vec2(x*5.,y*3.)+scroll);
 x+=y*(.33*(flow-.5)+.13*sin(t*3.+seed));
 float n=.5*field(vec2(x*9.,y*4.)+scroll+flow)+.25*field(vec2(x*19.,y*11.)+1.9*scroll)+.13*field(vec2(x*46.,y*27.)+scroll*2.85);
 float flame=(n*1.3+.35)*(1.-y)-abs(x)*2.95-.17;
 float core=smoothstep(.04,.55,flame);
 float glow=pow(max(0.,1.-length(vec2(x*1.8,y))),3.);
 float alpha=(smoothstep(-.05,.14,flame)*.84+glow*.58)*smoothstep(0.,.12,y)*smoothstep(0.,.13,.5-abs(uv.x-.5));
 vec3 col=mix(hue*.65,hue*1.6,core)+vec3(pow(core,3.))*.79;
 gl_FragColor=vec4(col,alpha*energy);
}`;

function plume() {
	return new ShaderMaterial({
		vertexShader: vertex,
		fragmentShader: fragment,
		transparent: true,
		depthWrite: false,
		blending: AdditiveBlending,
		uniforms: {
			t: { value: 0 },
			seed: { value: 0 },
			hue: { value: new Color() },
			energy: { value: 1 }
		}
	});
}

export function terrace(venue: Arena) {
	const garden = venue.id === 'isfahan',
		forge = venue.id === 'forge',
		palace = venue.id === 'persepolis';

	const root = new Group();
	const materials = new Set<Material>(),
		solids = new Set<BufferGeometry>(),
		maps: Texture[] = [],
		batches: InstancedMesh[] = [];
	function place<G extends BufferGeometry, M extends Material>(
		g: G,
		m: M,
		x: number,
		y: number,
		z: number
	) {
		const mesh = new Mesh(g, m);
		mesh.position.set(x, y, z);
		root.add(mesh);
		materials.add(m);
		solids.add(g);
		return mesh;
	}
	function instances(geometry: BufferGeometry, material: MeshPhongMaterial, count: number) {
		const batch = new InstancedMesh(geometry, material, count);
		root.add(batch);
		solids.add(geometry);
		materials.add(material);
		batches.push(batch);
		return batch;
	}
	const texture = new TextureLoader().load('./art/basalt.webp');
	texture.wrapS = texture.wrapT = RepeatWrapping;
	texture.repeat.set(5, 2);
	texture.colorSpace = SRGBColorSpace;
	texture.anisotropy = 8;
	maps.push(texture);
	const slab = new MeshPhongMaterial({
		map: texture,
		color: venue.tile,
		bumpMap: texture,
		bumpScale: 0.064,
		shininess: garden ? 63 : 28,
		specular: garden ? 0x586683 : 0x535461
	});
	slab.onBeforeCompile = (shader) => {
		shader.fragmentShader = shader.fragmentShader.replace(
			'#include <opaque_fragment>',
			`
			float z=vMapUv.y*.5;
			float lightBand = smoothstep(.15,1.,z);
			outgoingLight*=mix(vec3(.28,.38,.57), vec3(1.05,1.,1.04),lightBand);
			vec2 at=(vMapUv-vec2(2.5,1.))*5.;
    float dist=abs(at.y-.22);
    float sun=pow(lightBand,3.)*(.53+.45*sin(vMapUv.x*5.9));
    ${
			garden
				? `
    vec2 cell=abs(fract(at*1.14)-.5);
    vec2 rot=vec2(abs(cell.x-cell.y),cell.x+cell.y)*.707;
    float ornament=min(max(rot.x,rot.y),max(cell.x,cell.y));
    float seam=1.-smoothstep(.004,.023,abs(ornament-.355));
    outgoingLight=mix(outgoingLight*vec3(.59,.76,1.03),vec3(.19,.18,.11),.58*seam);
    outgoingLight+=sun*vec3(.03,.077,.14);
    `
				: forge
					? `
    // Distance to the two nearest pockets of basalt gives the fracture lines.
    vec2 q=at*vec2(1.02,1.47)+.27*texture2D(map,vMapUv*3.2).rg;
    vec2 baseCell=floor(q);
    vec2 local=fract(q);
    float near1=10.,near2=11.;
    for(int iy=-1;iy<=1;iy++)for(int ix=-1;ix<=1;ix++){
      vec2 offset=vec2(float(ix),float(iy));
      vec2 seed=baseCell+offset;
      vec3 h=fract(seed.xyx*vec3(.1031,.103,.0973));
      h+=dot(h,h.yzx+33.33);
      vec2 center=.12+.76*fract((h.xx+h.yz)*h.zy);
      vec2 dv=offset+center-local;
      float d=dot(dv,dv);
      near2=min(near2,max(near1,d));
      near1=min(near1,d);
    }
    float vein=sqrt(near2)-sqrt(near1);
    float heat=smoothstep(.45,2.48,dist)*(.72+.28*sin(dot(at,vec2(2.13,1.19))));
    outgoingLight+=vec3(1.52,.198,.019)*heat*(1.-smoothstep(.0,.026,vein)+.24*exp(-vein*18.));
    outgoingLight+=vec3(.46,.047,.008)*sun;
    `
					: palace
						? `
    float border=abs(dist-1.22);
    float repeatX=abs(fract(at.x*1.7)-.5);
    float diamond=abs(repeatX*.48+border-.19);
    float trim=min(abs(border-.213),min(diamond,abs(border-.242)));
    outgoingLight*=1.24;
    outgoingLight+=vec3(.16,.08,.023)*sun;
    outgoingLight=mix(outgoingLight,vec3(.32,.156,.029),.74*(1.-smoothstep(.004,.017,trim)));
    `
						: 'outgoingLight+=vec3(.087,.035,.014)*sun;'
		}
			outgoingLight *= mix(.09,1.,smoothstep(-.74,.12,z));
			#include <opaque_fragment>`
		);
	};
	// A portrait camera can retreat more than 40 metres when players
	// separate. Continue the foreground under that lens without moving
	// the rear edge or stretching the original 25 × 10 metre tile layout.
	const floor = new PlaneGeometry(50, 50);
	const uv = floor.getAttribute('uv');
	for (let i = 0; i < uv.count; i++) uv.setXY(i, 2 * uv.getX(i) - 0.5, 5 * uv.getY(i) - 4);
	const stage = place(floor, slab, 0, 0, 20.22);
	stage.rotation.x = -Math.PI / 2;
	stage.receiveShadow = true;
	const black = new MeshPhongMaterial({
		color: 0x49484e,
		map: texture,
		bumpMap: texture,
		bumpScale: 0.04,
		specular: 0x4f4947,
		shininess: 9
	});
	const bronze = new MeshPhongMaterial({ color: 0x785032, specular: 0xd7934e, shininess: 14 });
	const sill = new BoxGeometry(25, 0.11, 0.5);
	for (let i = 0; i < 3; i++)
		place(sill, i === 1 ? bronze : black, 0, 0.027 + i * 0.061, -4.63 + i * 0.04);
	const metal = new CylinderGeometry(0.255, 0.104, 0.193, 20);
	const rim = new CylinderGeometry(0.273, 0.256, 0.037, 24);
	const base = new CylinderGeometry(0.09, 0.17, 0.53, 8);
	const plinth = new CylinderGeometry(0.24, 0.3, 0.13, 8);
	const collar = new CylinderGeometry(0.151, 0.143, 0.047, 16);
	const bead = new CylinderGeometry(0.022, 0.012, 0.17, 5);
	const face = new BoxGeometry(1.25, 0.118, 0.028);
	// Bake the repeated rigid trim once. Keep the animated flames and
	// translucent lantern glass separate for their per-light uniforms and sorting.
	const trim = instances(face, black, 17);
	const anchor = new Object3D();
	for (let i = 0; i < trim.count; i++) {
		anchor.position.set((i - 8) * 1.261, 0.064, -4.343);
		anchor.updateMatrix();
		trim.setMatrixAt(i, anchor.matrix);
	}
	const board = new PlaneGeometry(1, 1);
	const positions = garden
		? [-6, -3.64, 3.64, 6]
		: palace
			? [-6.4, -4.13, 4.13, 6.4]
			: [-6.15, -3.44, 3.44, 6.15];
	const prongs = instances(bead, black, positions.length * 16);
	const bars = garden ? instances(bead, bronze, positions.length * 7) : undefined;
	const poles = positions.map((x, i) => {
		place(plinth, black, x, 0.255, -4.5);
		place(plinth, bronze, x, 0.32, -4.5).scale.set(0.76, 0.16, 0.76);
		place(collar, bronze, x, 0.765, -4.5);
		place(collar, bronze, x, 0.69, -4.5).scale.set(0.87, 0.52, 0.87);
		place(rim, bronze, x, 0.99, -4.5).scale.y = 0.52;
		anchor.scale.setScalar(1);
		for (let j = 0; j < 16; j++) {
			const a = (j * Math.PI) / 8;
			anchor.position.set(x + 0.174 * Math.sin(a), 0.862, -4.5 + 0.174 * Math.cos(a));
			anchor.rotation.set(0.69, a, 0, 'YXZ');
			anchor.updateMatrix();
			prongs.setMatrixAt(i * 16 + j, anchor.matrix);
		}
		place(base, bronze, x, 0.57, -4.5);
		place(metal, bronze, x, 0.87, -4.5);
		place(rim, black, x, 0.963, -4.5);
		const fire = place(board, plume(), x, 1.38, -4.5);
		fire.scale.set(forge ? 1.38 : garden ? 0.53 : 0.95, forge ? 1.52 : garden ? 0.64 : 1.05, 1);
		fire.position.y = forge ? 1.62 : garden ? 1.22 : 1.38;
		if (bars) {
			place(new CylinderGeometry(0.045, 0.26, 0.24, 8), bronze, x, 1.54, -4.5);
			place(
				new CylinderGeometry(0.115, 0.148, 0.41, 8),
				new MeshPhongMaterial({
					color: 0xac6645,
					emissive: 0xef8932,
					transparent: true,
					opacity: 0.54
				}),
				x,
				1.2,
				-4.5
			);
			anchor.rotation.set(0, 0, 0);
			anchor.position.set(x, 1.71, -4.5);
			anchor.updateMatrix();
			bars.setMatrixAt(i * 7, anchor.matrix);
			place(collar, bronze, x, 1.42, -4.5).scale.set(1.73, 1, 1.73);
			anchor.scale.set(0.7, 2.87, 0.7);
			for (let j = 0; j < 6; j++) {
				const a = (j * Math.PI) / 3;
				anchor.position.set(x + 0.21 * Math.cos(a), 1.19, -4.5 + 0.21 * Math.sin(a));
				anchor.updateMatrix();
				bars.setMatrixAt(i * 7 + j + 1, anchor.matrix);
			}
		}

		fire.material.uniforms.seed.value = i + 1;
		fire.material.uniforms.hue.value = new Color(1, 0.29, 0.051);
		return fire;
	});
	// Cloth is pinned along the crossbar. Undulation is calculated on the GPU.
	const wind = { value: 0 };
	if (palace) {
		const staff = new CylinderGeometry(0.025, 0.038, 3.71, 12);
		const crosspiece = new CylinderGeometry(0.024, 0.024, 1.04, 12);
		const tip = new ConeGeometry(0.092, 0.34, 8);
		const silk = new PlaneGeometry(0.78, 1.98, 16, 30);
		for (const side of [-1, 1]) {
			const x = 3.67 * side;
			place(staff, bronze, x, 1.89, -4.91);
			place(tip, bronze, x, 3.91, -4.91);
			place(crosspiece, bronze, x, 3.47, -4.85).rotation.z = Math.PI / 2;
			const mat = new ShaderMaterial({
				uniforms: { wind, seed: { value: side * 1.72 } },
				vertexShader: `
     varying vec2 st;
     varying float fold;
     uniform float wind;
     uniform float seed;
     void main(){
      st=uv;
      vec3 v=position;
      float d=1.-uv.y;
      float phase=uv.x*11.+wind*2.9+seed-d*5.;
      fold=cos(phase)*.28+sin(phase*2.17)*.11;
      v.x+=d*d*(.26+.11*sin(wind*2.3+seed-d*3.));
      v.y+=d*(.035*sin(phase)+.21*abs(uv.x-.5));
      v.z+=d*(.09*sin(phase)+.18);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(v,1.);
     }`,
				fragmentShader: `
     varying vec2 st;
     varying float fold;
     void main(){
      vec2 p=vec2(st.x-.5,(st.y-.58)*2.54);
      float edge=min(abs(abs(p.x)-.415),abs(abs((st.y-.5)*2.54)-1.19));
      float a=atan(p.x,p.y);
      float r=length(p);
      float flower=abs(r-.172-.081*cos(8.*a));
      float decor=min(flower,min(abs(r-.071),min(abs(r-.304),abs(abs(p.x)+abs(p.y)-.52))));
      float line=min(decor,min(edge,abs(abs(p.x)-.452)));
      float weave=.93+.07*sin(490.*st.x);
      vec3 dye=mix(vec3(.41,.035,.058),vec3(.98,.64,.28),1.-smoothstep(.006,.017,line));
      gl_FragColor=vec4(dye*(.79+fold+st.y*.11)*weave,1.);
     }`
			});
			place(silk, mat, x, 2.47, -4.82);
		}
	}
	// Both chains share one draw call. The pitch keeps consecutive links interlocked.
	if (forge) {
		const link = new TorusGeometry(0.094, 0.022, 7, 14);
		const chains = instances(link, black, 64);
		for (let i = 0; i < 64; i++) {
			const j = i % 32;
			const side = i < 32 ? -1 : 1;
			anchor.position.set(side * (4.32 - 0.081 * j), 0.18 + j * 0.181, -4.97);
			anchor.rotation.set(0, 0.34 + (i % 2) * 1.57, side * 0.42, 'ZXY');
			anchor.scale.set(0.82, 1.38, 1);
			anchor.updateMatrix();
			chains.setMatrixAt(i, anchor.matrix);
		}
	}

	const shard: BufferGeometry = new ConeGeometry(0.15, 1, 5);
	const ice = new MeshPhongMaterial({
		color: 0x7fadc9,
		emissive: 0x193449,
		shininess: 58,
		specular: 0xc1e8ff
	});
	const ore = new MeshPhongMaterial({
		color: 0x241e23,
		emissive: 0x290f07,
		shininess: 27,
		specular: 0xec9a41
	});
	const spikes = instances(shard, ice, 17);
	spikes.frustumCulled = false;
	const rock = new DodecahedronGeometry(1);
	const scatter = instances(rock, ore, 44);
	scatter.frustumCulled = false;
	const chunk = new Object3D();
	const overhead = place(rock, ice, 0, 0, 0);
	// One instanced draw for the rubble. Each piece follows an independent
	// parabola and tumbles around its centre until it reaches the terrace.
	function fracture(f?: FighterState) {
		const frost = f?.id === 'div-e-sepid';
		scatter.visible = !!f && f.progress > 0.29 && f.progress < 0.98;
		overhead.visible = frost && f.action === 'super' && f.progress > 0.04 && f.progress < 0.42;
		if (!f) return;
		if (overhead.visible) {
			const fall = sat((f.progress - 0.13) / 0.235) ** 2;
			const r = sat((f.progress - 0.04) * 9) * sat((0.42 - f.progress) * 19);
			overhead.position.set(f.x + f.facing * (0.21 + 1.47 * fall), 2.27 - 2.09 * fall, -0.09);
			overhead.rotation.set(0.26, 2.63 * fall, 0.1 - f.facing * 0.47 * fall);
			overhead.scale.set(0.91 * r, 0.51 * r, 0.56 * r);
		}
		if (!scatter.visible) return;
		scatter.material = frost ? ice : ore;
		for (let i = 0; i < scatter.count; i++) {
			const phase = i * 2.39996,
				u = ((i * 7) % 19) / 19;
			const p = sat((f.progress - 0.295 - 0.107 * u) * 1.66);
			const x =
				0.42 + u * (f.action === 'down' ? 1.32 : 2.54) + p * (1.24 * Math.sin(phase) + 0.37);
			const h = p * (3.75 + 1.81 * Math.sin(i * 5.7) - 6.3 * p);
			const size = sat(h * 7) * (0.055 + 0.031 * Math.cos(i * 4.4));
			chunk.position.set(
				f.x + x * f.facing,
				h,
				0.49 * Math.cos(phase) + 0.69 * p * Math.cos(i * 7.39)
			);
			chunk.rotation.set(phase + 8.3 * p, i * 24 - 13 * p, 7 * p + u);
			chunk.scale.set(size, size * (frost ? 1.82 : 0.76), size * 0.61);
			chunk.updateMatrix();
			scatter.setMatrixAt(i, chunk.matrix);
		}
		scatter.instanceMatrix.needsUpdate = true;
	}

	const sat = (v: number) => Math.max(0, Math.min(1, v));
	function draw(match: Match) {
		const t = match.frame / 60;
		wind.value = t;
		for (const p of poles) p.material.uniforms.t.value = t;
		const f = match.fighters.find(
			(f) =>
				(f.action === 'super' && ['div-e-sepid', 'rostam', 'kaveh'].includes(f.id)) ||
				(f.action === 'down' && ['div-e-sepid', 'rostam'].includes(f.id))
		);
		fracture(f);
		spikes.visible = !!f;
		if (!f) return;
		spikes.geometry = f.id === 'div-e-sepid' ? shard : rock;
		spikes.material = f.id === 'div-e-sepid' ? ice : ore;
		for (let i = 0; i < spikes.count; i++) {
			const part = chunk;
			const p = f.progress;
			const a = sat((p - 0.235 - 0.007 * i) * 10) * sat((0.89 + 0.005 * i - p) * 3.6);
			const h =
				(f.action === 'down' ? 0.51 : 1) *
				(0.71 + 0.43 * Math.sin(i * 15.43)) *
				a *
				(f.id === 'div-e-sepid' ? 1.55 : 1);
			if (f.id === 'div-e-sepid') part.scale.set(a * 1.55, h, a);
			else part.scale.set(0.199 * a, h * (f.id === 'rostam' ? 0.47 : 0.25), a * 0.139);
			part.position.set(
				f.x + f.facing * (0.5 + (f.action === 'down' ? 0.084 : 0.153) * i),
				h * 0.32,
				-0.2 + 0.53 * Math.sin(i * 5.4)
			);
			part.rotation.set(
				0.24 * Math.sin(i),
				2.47 * i,
				-f.facing * (0.31 + 0.43 * Math.cos(5 * i)),
				'ZXY'
			);
			part.updateMatrix();
			spikes.setMatrixAt(i, part.matrix);
		}
		spikes.instanceMatrix.needsUpdate = true;
	}
	return {
		root,
		draw,
		dispose() {
			for (const batch of batches) batch.dispose();
			for (const m of materials) m.dispose();
			for (const s of solids) s.dispose();
			for (const t of maps) t.dispose();
		}
	};
}
