import { Vector4, type MeshStandardMaterial } from 'three';
import type { FighterId } from '../game/types';
import { FacePose } from './expression';

type Shader = Parameters<MeshStandardMaterial['onBeforeCompile']>[0];

// Measurements on the unposed scans in centimetres. Lip width is the
// half-width of the opening, arch is the fall at each corner. The White
// Div bares his own teeth, the two predators have separate lower jaws,
// and Simurgh has a curved beak seam rather than human lips.
const lips = {
	rostam: [189.41, 2.84, 0.4, 0],
	zahak: [188.08, 2.62, 0.3, 0],
	gordafarid: [184.75, 2.48, 0.25, 0],
	'ibn-sina': [185.37, 2.54, 0.44, 0],
	kaveh: [185.72, 2.67, 0.59, 0],
	anahita: [185.48, 2.48, 0.2, 0],
	'div-e-sepid': [185.68, 3.36, 0.26, 1],
	sudabeh: [185.18, 2.57, 0.16, 0],
	jamshid: [184.7, 2.58, 0.31, 0],
	akvan: [185.78, 2.79, 0.34, 0],
	barbad: [185.06, 2.51, 0.14, 0],
	'fatemeh-khanum': [185.7, 3.37, 0.24, 0],
	ezhdeha: [182.4, 4.5, 15.8, 2],
	rudabeh: [185.51, 2.48, 0.34, 0],
	simurgh: [189.5, 2.31, 0, 3],
	manticore: [181.4, 4.27, 6.6, 2]
} as const satisfies Record<FighterId, readonly [number, number, number, number]>;

const uniforms = `
uniform vec4 actionFace, actionBrow, actionLip;
uniform vec4 aperture, orbit;
varying vec2 movedFace;
`;

// Apply the corrective shapes between the artist's morphs and the head
// skinning. The fragment pass receives the deformed aperture alongside
// the neutral texture registration. All coordinates are model-local.
const motion = `
#include <morphtarget_vertex>
if(position.y>158. && position.y<206. && abs(position.x)<18.) {
	vec3 p = position - vec3(orbit.x,orbit.z,orbit.w);
	float side = abs(p.x) / orbit.y;
	vec2 eye = vec2(side - 1., p.y / orbit.y);
	float front = smoothstep(-2.4,-.46,p.z/orbit.y);
	float blink = actionFace.y;
	float say = actionFace.x;
    float stretch = actionLip.y;
    float purse = actionLip.x;
	float relative = position.y - aperture.x;
	float mode = aperture.w;
	// The original eyelid morph collapses the whole orbital area to a
	// line. Retain the eyeball volume and lower only the mobile lid.
	float socket = (1.-smoothstep(.52,1.,abs(eye.x))) * (1.-smoothstep(.45,.97,abs(eye.y)));
	transformed.y = mix(transformed.y,position.y,.95*socket);
	float lid = front*(1.-smoothstep(.17,.69,length(eye*vec2(.88,1.4))));
	transformed.z += .11*lid*blink;
	float inner = 1.-smoothstep(-.42,.46,eye.x);
	float brow = front*smoothstep(.06,.39,eye.y)*(1.-smoothstep(.76,1.28,eye.y))
		*(1.-smoothstep(.32,.83,abs(eye.x)));
	float pressure = actionBrow.x * (.36+.64*inner);
	float arch = actionBrow.y * smoothstep(-2.,2.,p.x);
	transformed.y += brow*(arch-.53*pressure);
	transformed.x -= sign(p.x)*brow*pressure*.26;
	if(mode < 1.5) {
		float jaw = front*(1.-smoothstep(1.24,2.81,side)) * smoothstep(-14.,-6.,relative);
		float lip = jaw * (1.-smoothstep(.36,2.32,abs(relative)));
		float drop = 1.-smoothstep(-1.18,.18,relative);
		float corner = smoothstep(.22,.83,side);
		// Pivot below the ear. The scan already contains the first
		// centimetre of jaw travel. Add the rest as a rotation so the
		// chin and beard recede together, keeping both lip corners pinned.
		float angle=.108*say*jaw*drop*(1.-.65*corner*lip);
		vec2 lever=vec2(relative-3., position.z-orbit.w+8.6);
		transformed.yz += mat2(cos(angle)-1., sin(angle), -sin(angle),cos(angle)-1.)*lever;
		// Smile and vowel tension reach the cheek and nostril. Keep the
		// resulting lateral change away from the outer beard and headdress.
		float cheek=jaw*smoothstep(-1.8,.8,relative)*(1.-smoothstep(2.,5.2,relative));
		float lift=actionLip.w*smoothstep(-3.,2.,p.x);
		transformed.y += cheek*corner*(.26*stretch+.32*lift+.12*actionBrow.x);
		transformed.x += p.x*lip*(stretch*.19-purse*.34);
		transformed.z += lip*(purse*.74-.12*stretch);
		transformed.y += lip*(.27*actionLip.z + .23*say)*(1.-drop);
		transformed.y += lip*corner*(.13*stretch + .41*lift);
		transformed.z += .14*cheek*say;
		// The Div's two long tusks move with the lower jaw. The short
		// teeth between them stay fixed under the upper lip.
		if(mode>.5) {
			float tusk = smoothstep(2.85,4.,abs(p.x))*(1.-smoothstep(5.3,6.25,abs(p.x)));
			float mandible = max(tusk*(1.-smoothstep(2.8,4.,relative)),drop);
			transformed.y = mix(transformed.y,position.y-2.50*say*mandible,jaw);
		}
	} else if (mode < 2.5) {
		// The lion and dragon were sculpted roaring. Pivot the lower
		// teeth and tongue from the cheek hinge into a resting snarl.
		float cheek = smoothstep(-2.,6.,position.z-aperture.z)*(1.-smoothstep(1.32,2.34,side));
		float lower = (1.-smoothstep(-1.24,1.24,relative))*cheek*smoothstep(-15.,-9.,relative);
		float turn = (.27-.37*say)*lower;
		vec2 v = vec2(relative-.93,position.z-aperture.z);
		transformed.yz = position.yz + mat2(cos(turn)-1.,-sin(turn),sin(turn),cos(turn)-1.)*v;
	} else {
		// Follow the hooked upper bill, widening the separation only at
		// its tip. Feather roots on the throat follow the hinge gently.
		float tip = max(position.z-12.,0.);
		float seam = 189.75 - .18*tip - .089*tip*tip*tip;
		float lower = (1.-smoothstep(-.39,.17,position.y-seam)) * smoothstep(7.,13.,position.z)
			*(1.-smoothstep(1.55,4.1,abs(p.x))) * smoothstep(178.,184.,position.y);
		float turn = .47*say*lower;
		transformed.y = mix(transformed.y,position.y,smoothstep(7.,11.,position.z));
		transformed.y -= turn*max(0.,position.z-8.);
		transformed.z = position.z+turn*(position.y-190.);
	}
}
movedFace=transformed.xy;
`;

// Guard the eye and mouth work with their small projected regions. The
// skin, scar, paint and lashes remain attached to the neutral surface.
const detail = `
uniform vec2 plateSize;
float mouthShadow=0.;
vec3 performFace(vec3 color, vec2 uv, vec3 point,float weight) {
	float x=point.x-orbit.x;
	float side=abs(x)/orbit.y;
	vec2 eye=vec2(side-1.,(point.y-orbit.z)/orbit.y);
	float blink=actionFace.y;
	float mode=aperture.w;
	if (abs(eye.x)<.76 && abs(eye.y)<.46) {
        vec3 original=color;
		float reach=eye.x;
		float tilt = .086*reach;
		float y = eye.y - tilt;
		float curve=1.-smoothstep(.08,.58,abs(reach));
		float field=(1.-smoothstep(.22,.49,abs(reach))) * (1.-smoothstep(.067,.141,abs(y)));
		// Shift only iris pigment within the almond opening.
		vec2 shift = actionBrow.zw * (1.-blink);
		if (field>.001 && mode<1.5) {
			vec3 iris=texture2D(portraitMap,uv-shift/plateSize).rgb;
			color=mix(color,iris,field);
		}
		if(blink>.012){
			float lashY=-.058*curve;
			float line=lashY + .253*curve*(1.-blink);
			float cover=smoothstep(line-.026,line+.026,y)*smoothstep(.0,.09,blink);
			float rim=1.-smoothstep(.175,.317,abs(y));
			float within=rim*(1.-smoothstep(.395,.618,abs(reach)));
			vec2 skinUV=uv+vec2(0.,orbit.y*(-.334-.73*y)/plateSize.y);
			vec3 shade=texture2D(portraitMap,skinUV).rgb;
			float base= .56+.29*smoothstep(-.035,.078,y-line);
			float lash=1.-smoothstep(.008,.045,abs(y-line));
			float lower=blink*smoothstep(-.233,-.121,y);
			color=mix(color, shade*base,within*max(cover,lower));
			color*=1.-.92*lash*within*smoothstep(.04,.29,blink);
		}
        color=mix(original,color,weight);
	}
	float jaw = actionFace.x;
	float dental=actionLip.z;
	if (mode<.5 && jaw+dental>.01 && abs(point.y-aperture.x)<3. && side<1.3) {
		// The original surface bridges the lips. Expose the cavity in
		// deformed centimetres to avoid stretching the painted seam.
		float span=aperture.y*(1.+.185*actionLip.y-.364*actionLip.x);
		float u=(movedFace.x-orbit.x)/span;
		float arc=max(0.,1.-u*u);
		float corner=.20*actionLip.y+.44*actionLip.w*smoothstep(-3.,2.,x);
		float line=aperture.x+(corner-aperture.z)*u*u;
		// Upper teeth stay attached to the skull. The tongue sits
		// behind the lower lip, inside the shadow of the upper arch.
		float top=line+.225*jaw+.21*dental;
		float height=(1.94*jaw+.25*dental)*sqrt(arc)*(1.-.13*actionLip.x);
		float edge=top-.07*jaw*exp(-32.*u*u)-movedFace.y;
		float feather=clamp(.59*fwidth(edge),.066,.21);
		float lips=smoothstep(-feather,feather,edge)*(1.-smoothstep(height-feather,height+feather,edge))
			*(1.-smoothstep(.83,1.01,abs(u)))*smoothstep(.035,.19,jaw+dental);
		float seam=1.-smoothstep(.0,.16,abs(fract(x*1.19)-.5));
		float tooth=(.44*jaw+.38*dental+.16*actionLip.y)*(1.-.48*abs(u))*(1.-.23*seam);
		float teeth=smoothstep(.0,.082,edge)*(1.-smoothstep(tooth-feather,tooth+feather,edge))
			*(1.-smoothstep(.52,.91,abs(u)));
		float enamel=(.94-.16*seam)*(.36+.64*smoothstep(.02,.31,edge));
		float tongue=smoothstep(.11,.5,edge)*(1.-smoothstep(.0,.8,height-edge))
			*(1.-smoothstep(.17,.82,abs(u)));
		vec3 cavity=vec3(.01,.0018,.0034)+tongue*vec3(.142,.038,.035);
		cavity=mix(cavity,enamel*vec3(.47,.38,.29),teeth);
		// Some scans have near-vertical lip polygons. Retain the cavity
		// where the front projection mask fades out across that fold.
		float front=smoothstep(-1.46,-.46,(point.z-orbit.w)/orbit.y);
		mouthShadow=lips*front;
		color=mix(color,cavity,mouthShadow);
	} else if (mode==1. && jaw>.01 && abs(point.y-aperture.x)<2.1) {
		float u=abs(x)/aperture.y;
		float v=aperture.x-aperture.z*u*u-movedFace.y;
		float drop=.39+2.39*jaw*(1.-.27*u*u);
		float gap=smoothstep(.42,.56,v)*(1.-smoothstep(drop,drop+.12,v));
		vec3 cavity=vec3(.012,.002,.003)+vec3(.09,.014,.017)*smoothstep(drop-.48,drop,v);
		color=mix(color,cavity,gap*(1.-smoothstep(.84,1.,u))*weight);
	}
	return color;
}
vec3 performFace(vec3 color,vec2 uv,vec3 point) {
    return performFace(color,uv,point,1.);
}
`;

export function performPortrait(
	shader: Shader,
	id: FighterId,
	expression: Vector4,
	orbit: Vector4,
	width: number,
	height: number
) {
	const pose = expression instanceof FacePose ? expression : new FacePose(0, 0, 0, 0);
	shader.uniforms.orbit = { value: orbit };
	shader.uniforms.aperture = { value: new Vector4(...lips[id]) };
	shader.uniforms.actionFace = { value: expression };
	shader.uniforms.actionBrow = { value: pose.intent };
	shader.uniforms.actionLip = { value: pose.speech };
	shader.uniforms.plateSize = { value: [width, height] };
	shader.vertexShader =
		uniforms + shader.vertexShader.replace('#include <morphtarget_vertex>', motion);
	shader.fragmentShader =
		uniforms +
		shader.fragmentShader.replace('void main() {', detail + '\nvoid main() {').replace(
			'#include <opaque_fragment>',
			`
    // Shade the tongue in the shadow of the lips. A grazing key light
    // must not catch the old skin normals inside an open mouth.
    outgoingLight = mix(outgoingLight,min(outgoingLight,diffuseColor.rgb*.87),mouthShadow);
    #include <opaque_fragment>
    `
		);
}
