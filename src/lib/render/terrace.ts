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
	Vector3,
	type BufferGeometry,
	type Material,
	type Texture
} from 'three';
import type { FighterState, Match } from '../game/types';
import { roster } from '../game/roster';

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
uniform float vapour;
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
 gl_FragColor=vec4(col,alpha*energy*(1.-vapour*.24));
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
			energy: { value: 1 },
			vapour: { value: 0 }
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
		maps: Texture[] = [];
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
			#include <opaque_fragment>`
		);
	};
	const stage = place(new PlaneGeometry(25, 10), slab, 0, 0, 0.22);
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
	for (let i = -8; i <= 8; i++) {
		place(face, black, i * 1.261, 0.064, -4.343);
	}
	const board = new PlaneGeometry(1, 1);
	const poles = (
		garden ? [-6, -3.64, 3.64, 6] : palace ? [-6.4, -4.13, 4.13, 6.4] : [-6.15, -3.44, 3.44, 6.15]
	).map((x, i) => {
		place(plinth, black, x, 0.255, -4.5);
		place(plinth, bronze, x, 0.32, -4.5).scale.set(0.76, 0.16, 0.76);
		place(collar, bronze, x, 0.765, -4.5);
		place(collar, bronze, x, 0.69, -4.5).scale.set(0.87, 0.52, 0.87);
		place(rim, bronze, x, 0.99, -4.5).scale.y = 0.52;
		for (let j = 0; j < 16; j++) {
			const a = (j * Math.PI) / 8;
			place(bead, black, x + 0.174 * Math.sin(a), 0.862, -4.5 + 0.174 * Math.cos(a)).rotation.set(
				0.69,
				a,
				0,
				'YXZ'
			);
		}
		place(base, bronze, x, 0.57, -4.5);
		place(metal, bronze, x, 0.87, -4.5);
		place(rim, black, x, 0.963, -4.5);
		const fire = place(board, plume(), x, 1.38, -4.5);
		fire.scale.set(forge ? 1.38 : garden ? 0.53 : 0.95, forge ? 1.52 : garden ? 0.64 : 1.05, 1);
		fire.position.y = forge ? 1.62 : garden ? 1.22 : 1.38;
		if (garden) {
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
			place(bead, bronze, x, 1.71, -4.5);
			place(collar, bronze, x, 1.42, -4.5).scale.set(1.73, 1, 1.73);
			for (let j = 0; j < 6; j++) {
				const a = (j * Math.PI) / 3;
				place(bead, bronze, x + 0.21 * Math.cos(a), 1.19, -4.5 + 0.21 * Math.sin(a)).scale.set(
					0.7,
					2.87,
					0.7
				);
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
	let chains: InstancedMesh | undefined;
	if (forge) {
		const link = new TorusGeometry(0.094, 0.022, 7, 14);
		solids.add(link);
		chains = new InstancedMesh(link, black, 64);
		const anchor = new Object3D();
		for (let i = 0; i < 64; i++) {
			const j = i % 32;
			const side = i < 32 ? -1 : 1;
			anchor.position.set(side * (4.32 - 0.081 * j), 0.18 + j * 0.181, -4.97);
			anchor.rotation.set(0, 0.34 + (i % 2) * 1.57, side * 0.42, 'ZXY');
			anchor.scale.set(0.82, 1.38, 1);
			anchor.updateMatrix();
			chains.setMatrixAt(i, anchor.matrix);
		}
		root.add(chains);
	}

	const streams = Array.from({ length: 8 }, (_, i) => {
		const mesh = place(board, plume(), 0, 0, 0);
		mesh.material.uniforms.seed.value = 2.3 + i;
		return mesh;
	});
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
	materials.add(ore);
	const spikes = Array.from({ length: 17 }, () => place(shard, ice, 0, 0, 0));
	const rock = new DodecahedronGeometry(1);
	const scatter = new InstancedMesh(rock, ore, 44);
	scatter.frustumCulled = false;
	root.add(scatter);
	solids.add(rock);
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
	const zero = new Vector3(0, 0, 0);
	const sat = (v: number) => Math.max(0, Math.min(1, v));
	function show(f: FighterState, at: number) {
		const p = f.progress;
		const down = f.action === 'down';
		const alive = down || f.action === 'super' || f.action === 'forward' || f.action === 'special';
		const big = f.action === 'super';
		const blast =
			(down && ['kaveh', 'anahita'].includes(f.id)) ||
			(big && f.id !== 'zahak' && f.id !== 'ibn-sina' && f.id !== 'gordafarid') ||
			(f.action === 'forward' && ['kaveh', 'anahita', 'div-e-sepid', 'sudabeh'].includes(f.id));
		const scale = big ? 1 : down && f.id === 'anahita' ? 0.76 : 0.48;
		const fire = f.id === 'sudabeh',
			water = f.id === 'anahita';
		for (let i = 0; i < 4; i++) {
			const m = streams[at + i],
				u = i / 3;
			const life = sat((p - 0.15 - i * 0.032) * 9) * sat((0.96 - p - i * 0.035) * 3);
			m.visible = alive && blast && life > 0;
			if (!m.visible) continue;
			const h =
				(water || fire ? 3.7 : f.id === 'kaveh' ? 2.74 : 1.73) *
				scale *
				life *
				(0.84 + 0.27 * Math.sin(12 * p + i * 3));
			m.scale.set((1.3 + life * 0.58) * scale, h, 1);
			const x = down
				? water
					? 0.06 + 0.86 * u
					: 0.91 + 0.54 * u
				: fire && big
					? 1.12 + (i < 2 ? -1 : 1) * (1.6 - 1.25 * sat(p * 1.55) + (i % 2) * 0.21)
					: (0.54 + u * (big ? 2.37 : 1.53)) * sat(p * 3.2);
			m.position.set(f.x + f.facing * x, h * 0.46, -0.48 + 0.28 * (i % 2));
			m.rotation.z = -f.facing * (fire || water ? 0.08 : 0.38);
			const shader = m.material.uniforms;
			shader.t.value = f.time * 1.36;
			(shader.hue.value as Color).set(fire ? '#ff5017' : roster[f.id].color);
			shader.vapour.value = water ? 1 : 0;
			shader.energy.value = life * (big ? 1.2 : 0.77);
		}
	}
	function draw(match: Match) {
		const t = match.frame / 60;
		wind.value = t;
		for (const p of poles) p.material.uniforms.t.value = t;
		show(match.fighters[0], 0);
		show(match.fighters[1], 4);
		const f = match.fighters.find(
			(f) =>
				(f.action === 'super' && ['div-e-sepid', 'rostam', 'kaveh'].includes(f.id)) ||
				(f.action === 'down' && ['div-e-sepid', 'rostam'].includes(f.id))
		);
		fracture(f);
		for (let i = 0; i < spikes.length; i++) {
			const part = spikes[i];
			part.visible = !!f;
			if (!f) continue;
			const p = f.progress;
			const a = sat((p - 0.235 - 0.007 * i) * 10) * sat((0.89 + 0.005 * i - p) * 3.6);
			part.geometry = f.id === 'div-e-sepid' ? shard : rock;
			part.material = f.id === 'div-e-sepid' ? ice : ore;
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
			if (!a) part.scale.copy(zero);
		}
	}
	return {
		root,
		draw,
		dispose() {
			chains?.dispose();
			scatter.dispose();
			for (const m of materials) m.dispose();
			for (const s of solids) s.dispose();
			for (const t of maps) t.dispose();
		}
	};
}
