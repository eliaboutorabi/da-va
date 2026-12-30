import { Mesh, type Object3D, type PlaneGeometry, ShaderMaterial, Vector3, Vector4 } from 'three';

// One transparent plane, as before. Two short contact shadows follow the
// soles independently. A broader pool carries the body's weight on devices
// where the adaptive renderer has switched off the projected shadow map.
export class GroundShadow extends Mesh<PlaneGeometry, ShaderMaterial> {
	private readonly contact;
	private owner?: Object3D;
	private lead?: Object3D;
	private rear?: Object3D;

	constructor(plane: PlaneGeometry) {
		const uniforms = {
			left: { value: new Vector4() },
			right: { value: new Vector4() },
			weight: { value: new Vector3() }
		};
		super(
			plane,
			new ShaderMaterial({
				transparent: true,
				depthWrite: false,
				uniforms,
				vertexShader: `
				varying vec2 floorPoint;
				void main(){
					vec4 p=modelMatrix*vec4(position,1.);
					floorPoint=p.xz-modelMatrix[3].xz;
					gl_Position=projectionMatrix*viewMatrix*p;
				}
			`,
				fragmentShader: `
				varying vec2 floorPoint;
				uniform vec4 left,right;
				uniform vec3 weight;
				float sole(vec4 pose) {
					vec2 d=floorPoint-pose.xy;
					vec2 v=vec2(dot(d,pose.zw),dot(d,vec2(-pose.w,pose.z)));
					float q=dot(v*v,vec2(52.,143.));
					return .64*exp2(-q)+.25*exp2(-.27*q);
				}
				void main(){
					float local=weight.x*sole(left)+weight.y*sole(right);
					float pool=exp2(-dot(floorPoint*floorPoint,vec2(2.28,8.5)));
					float coverage=1.-(1.-.54*pool*weight.z)*(1.-min(.88,local));
					gl_FragColor=vec4(.031,.026,.041,coverage);
				}
			`
			})
		);
		this.contact = uniforms;
		this.position.y = 0.002;
		this.scale.set(3.36, 2.08, 1);
		this.rotation.x = -Math.PI / 2;
		this.renderOrder = 1;
	}
	track(root: Object3D, x: number, lift: number) {
		if (this.owner !== root) {
			this.owner = root;
			this.lead = root.getObjectByName('lead boot');
			this.rear = root.getObjectByName('rear boot');
		}
		this.position.x = x;
		this.position.z = root.position.z;
		const { left, right, weight } = this.contact;
		weight.value.set(
			plant(this.lead, x, this.position.z, left.value),
			plant(this.rear, x, this.position.z, right.value),
			1 / (1 + lift * 1.89)
		);
	}
}

function plant(boot: Object3D | undefined, x: number, z: number, pose: Vector4) {
	if (!boot) return 0;
	boot.updateWorldMatrix(true, false);
	const e = boot.matrixWorld.elements;
	const length = Math.hypot(e[8], e[10]) || 1;
	// A boot faces its own +Z. Place the centre between heel and toe.
	pose.set(e[12] - x + e[8] * 4.5, e[14] - z + e[10] * 4.5, e[8] / length, e[10] / length);
	const rise = Math.max(0, e[13] - 0.11);
	return 1 / (1 + rise * 8 + rise * rise * 63);
}
