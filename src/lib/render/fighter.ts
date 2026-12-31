import { capturedMotion } from './capture';
import { response } from './response';
import { staffGuide } from './staff';
import { barbatRig, barbatAccent } from './barbat-rig';
import { signatures } from './signature';
import { finales } from './finale';
import { motionStance } from './movement';
import { footwork } from './footwork';
import { royalBraid } from './royalBraid';
import { clinch } from './clinch';
import { striking } from './striking';
import { techniqueRig } from './technique';
import { weaponStroke } from './weapon-stroke';
import { weapon } from './armory';
import { salutations } from './victory';
import { drapeSkirt } from './skirt';
import { stature } from './stature';
import { mythicRig } from './mythic';
import { expression } from './expression';
import { bakeOcclusion } from './occlusion';
import { Group, Matrix4, Mesh, Quaternion, Vector3 } from 'three';
import type { FighterId, Pose } from '../game/types';
import { FPS, SUPER_FREEZE, juggleHeight, tumble } from '../game/combat';
import { basics, moves, weapons, riposte as counterStrike } from '../game/moves';
import { fighterMaterial } from './material';
import * as details from './regalia';
import * as art from './models';
import { handMesh } from './hand';
import { equipment } from './equipment';
import { palettes } from './costume';
import { Sculpt, sides } from './sculpt';

const clamp = (n: number) => Math.min(1, Math.max(0, n));
const ease = (n: number) => {
	const x = clamp(n);
	return x * x * (3 - 2 * x);
};
const mix = (a: number, b: number, x: number) => a + (b - a) * x;
const envelope = (p: number, a: number, b: number, c: number, d: number) =>
	ease((p - a) / (b - a)) * (1 - ease((p - c) / (d - c)));
const forwardAxis = new Vector3(0, 0, 1);
const worldUp = new Vector3(0, 1, 0);

// A two-bone chain with fixed lengths in cm. The solved joint travels on
// the circle where the two bone-length spheres meet. Arm solutions keep
// the forearm outside the rib cage, including at full pronation.
function limb(a: Mesh, b: Mesh, end: Mesh, side: number, arm: boolean, div: boolean) {
	const upper = arm ? (div ? 39 : 35.5) : 52;
	const lower = arm ? (div ? 35 : 32.5) : 50;
	const restUpper = arm ? (div ? 39 : 35) : 46;
	const restLower = arm ? (div ? 39 : 35) : div ? 54 : 46;
	a.scale.y = upper / restUpper;
	b.scale.y = lower / restLower;
	const reach = (upper + lower) * 0.996;
	const start = new Vector3(),
		target = new Vector3(),
		pole = new Vector3(),
		previous = new Vector3();
	const axis = new Vector3(),
		joint = new Vector3(),
		bend = new Vector3(),
		out = new Vector3();
	const x = new Vector3(),
		y = new Vector3(),
		z = new Vector3(),
		lastZ = new Vector3();
	const basis = new Matrix4();
	const previousAxis = new Quaternion();
	let carrying = false;
	const outside = -side;
	function segment(mesh: Mesh, from: Vector3, to: Vector3, dt: number) {
		mesh.position.copy(from);
		previousAxis.copy(mesh.quaternion);
		y.subVectors(from, to).normalize();
		const normal = arm ? forwardAxis : pole;
		// Carry the previous bracer normal through a vertical or end-on
		// crossing instead of snapping the glove through a half turn.
		lastZ.copy(forwardAxis).applyQuaternion(mesh.quaternion);
		lastZ.addScaledVector(y, -lastZ.dot(y));
		x.crossVectors(y, normal);
		if (x.lengthSq() < 0.0001) x.crossVectors(y, worldUp);
		if (x.lengthSq() < 0.0001) x.crossVectors(y, forwardAxis);
		x.normalize();
		z.crossVectors(x, y);
		mesh.quaternion.setFromRotationMatrix(basis.makeBasis(x, y, z));
		if (dt >= 0 && dt < 0.09 && lastZ.lengthSq() > 0.001) {
			const diff = Math.atan2(lastZ.dot(x), lastZ.dot(z));
			mesh.rotateY(Math.sign(diff) * Math.max(0, Math.abs(diff) - dt * 19));
		}
		// Canceled strikes can change the pole by almost half a turn.
		// Limit rotation per tick and hold the correction through hitstop.
		if (!arm || dt < 0 || dt >= 0.065 || (!dt && !carrying)) return false;
		const turn = dt * 48;
		if (previousAxis.angleTo(mesh.quaternion) <= turn) return false;
		mesh.quaternion.copy(previousAxis.rotateTowards(mesh.quaternion, turn));
		return true;
	}
	return {
		start,
		target,
		pole,
		previous,
		aim(weight: number, horizontal: number, vertical: number, depth = target.z) {
			target.set(
				mix(target.x, horizontal, weight),
				mix(target.y, vertical, weight),
				mix(target.z, depth, weight)
			);
		},
		solve(dt: number, clearance = 0) {
			axis.subVectors(target, start);
			if (arm) {
				// Preserve space for a bent elbow when reaching around
				// the chest. Project the upper and lower bones into XY
				// with just enough lateral offset to clear the ribs.
				const inner = Math.max(0, clearance - outside * start.z);
				const outer = Math.max(0, clearance - outside * target.z);
				const span =
					Math.sqrt(Math.max(70, upper * upper - inner * inner)) +
					Math.sqrt(Math.max(70, lower * lower - outer * outer));
				const ratio = Math.min(1, (0.996 * span) / Math.max(0.1, Math.hypot(axis.x, axis.y)));
				axis.x *= ratio;
				axis.y *= ratio;
			}
			if (!arm && target.y <= 10 && axis.lengthSq() > reach * reach) {
				// On a long lunge the back heel slides in. Avoid lifting
				// the planted foot or stretching the knee to reach it.
				const span = Math.sqrt(Math.max(0, reach * reach - axis.y * axis.y - axis.z * axis.z));
				axis.x = Math.sign(axis.x) * Math.min(span, Math.abs(axis.x));
			}
			const d = Math.max(arm ? 29 : 25, Math.min(reach, axis.length()));
			if (axis.lengthSq() < 0.001) axis.set(1, 0, 0);
			axis.normalize();
			target.copy(start).addScaledVector(axis, d);
			const along = (d * d + upper * upper - lower * lower) / (2 * d);
			const radius = Math.sqrt(Math.max(0, upper * upper - along * along));
			joint.copy(start).addScaledVector(axis, along);
			if (arm) {
				// The first tangent flexes the elbow downward or back.
				// The second opens it outward at the shoulder. Bound the
				// latter so the elbow cannot track inside the rib cage.
				bend.set(axis.y, -axis.x, 0).normalize();
				if (bend.lengthSq() < 0.001) bend.set(0, -1, 0);
				out.crossVectors(bend, axis).multiplyScalar(outside);
				const spread = Math.max(
					0,
					(clearance - outside * joint.z) / Math.max(0.01, radius * outside * out.z)
				);
				const splay = Math.min(1, Math.max(pole.z, spread));
				const angle = mix(Math.asin(splay), Math.PI - Math.asin(splay), pole.y);
				joint
					.addScaledVector(bend, radius * Math.cos(angle))
					.addScaledVector(out, radius * Math.sin(angle));
			} else {
				bend.copy(pole).addScaledVector(axis, -pole.dot(axis)).normalize();
				joint.addScaledVector(bend, radius);
			}
			const carryingUpper = segment(a, start, joint, dt);
			const carryingLower = segment(b, joint, target, dt);
			carrying = carryingUpper || carryingLower;
			if (carrying) {
				// Rebuild the joint positions from the corrected axes.
				b.position.set(0, -upper, 0).applyQuaternion(a.quaternion).add(start);
				target.set(0, -lower, 0).applyQuaternion(b.quaternion).add(b.position);
			}
			end.position.copy(target);
			end.quaternion.copy(b.quaternion);
		}
	};
}

// The hammer shaft exits Kaveh's fist toward the thumb. Keep it inside
// the curled fingers and share steep angles between the wrist and haft.
function grip(weapon: Mesh, palmDepth = 3) {
	const shaft = new Vector3(),
		forearm = new Vector3(),
		tangent = new Vector3();
	const x = new Vector3(),
		y = new Vector3(),
		z = new Vector3(),
		basis = new Matrix4();
	const rotation = new Quaternion();
	const lastTangent = new Vector3(),
		lastArm = new Vector3();
	return (hand: Mesh, angle: number, dt: number, swing = 0, reach = 0, carry = 0, guide = 0) => {
		shaft.set(-Math.sin(angle), Math.cos(angle), 0);
		// Directional cuts travel from outside the shoulder towards the
		// centre line. Lead with the tip while keeping the grip off the ribs.
		if (reach) shaft.z = (-swing * hand.position.z) / reach - guide * 0.89;
		shaft.normalize();
		forearm.set(0, -1, 0).applyQuaternion(hand.quaternion);
		// A diagonal grip lets the haft run across the palm while keeping
		// the wrist within its original limit.
		const cosine = shaft.dot(forearm);
		const limit = 0.48 + (reach ? 0.34 : 0.19) * swing + 0.38 * carry;
		const tilt = Math.max(-limit, Math.min(limit, cosine));
		tangent.copy(shaft).addScaledVector(forearm, -cosine);
		if (tangent.lengthSq() < 0.001) tangent.set(0, 0, 1);
		tangent.normalize();
		// A handle passing through the forearm's line has two equivalent
		// roll solutions. Transport the grip through that singularity.
		if (dt >= 0 && dt < 0.08 && lastArm.lengthSq() > 0.9) {
			lastTangent.applyQuaternion(rotation.setFromUnitVectors(lastArm, forearm));
			const change = Math.atan2(
				forearm.dot(z.crossVectors(lastTangent, tangent)),
				lastTangent.dot(tangent)
			);
			const turn = dt * (reach ? 30 + 14 * swing : 30);
			if (Math.abs(change) > turn)
				tangent.copy(lastTangent).applyAxisAngle(forearm, Math.sign(change) * turn);
		}
		lastArm.copy(forearm);
		lastTangent.copy(tangent);
		const wristTilt = Math.max(-0.48, Math.min(0.48, tilt));
		hand.userData.gripAngle = Math.asin(tilt) - Math.asin(wristTilt);
		x.copy(tangent)
			.multiplyScalar(-Math.sqrt(1 - wristTilt * wristTilt))
			.addScaledVector(forearm, -wristTilt);
		tangent.multiplyScalar(Math.sqrt(1 - tilt * tilt)).addScaledVector(forearm, tilt);
		weapon.rotation.set(0, 0, angle);
		if (reach) shaft.set(-Math.sin(angle), Math.cos(angle), 0);
		weapon.quaternion.premultiply(rotation.setFromUnitVectors(shaft, tangent));
		z.crossVectors(forearm, x).normalize();
		y.crossVectors(z, x);
		hand.quaternion.setFromRotationMatrix(basis.makeBasis(x, y, z));
		weapon.position
			.set(0, -7, palmDepth)
			.multiplyScalar(Math.min(hand.scale.y, 1.2))
			.applyQuaternion(hand.quaternion)
			.add(hand.position);
	};
}

// Anticipation at half startup. Both hands are relative to the belt (cm).
// The shaft starts upright at 0 radians, positive over the shoulder.
type Chamber = readonly [
	gripX: number,
	gripY: number,
	depth: number,
	angle: number,
	leadX: number,
	leadY: number
];
const chambers: Record<FighterId, Chamber> = {
	rostam: [-19, 92, 47, 0.95, 62, 56],
	zahak: [-24, 52, 42, 0.86, 63, 46],
	gordafarid: [9, 24, 42, -1.3, 72, 58],
	'ibn-sina': [26, 27, 42, -0.65, 80, 42],
	kaveh: [-11, 88, 47, 0.51, 65, 36],
	anahita: [39, 33, 44, -0.89, 46, 62],
	'div-e-sepid': [-21, 93, 62, 1.04, 79, 46],
	sudabeh: [38, 38, 46, -0.79, 39, 61],
	jamshid: [36, 41, 39, -0.53, 80, 54],
	akvan: [-18, 74, 56, 0.74, 65, 40],
	barbad: [-20, 41, 46, 0.69, 58, 51],
	'fatemeh-khanum': [-21, 48, 41, 0.72, 50, 27],
	ezhdeha: [-26, 41, 53, 1.09, 68, 52],
	rudabeh: [-13, 90, 49, 0.59, 65, 31],
	simurgh: [52, 39, 48, -0.98, 63, 78],
	manticore: [3, 39, 65, 0.98, 58, 66]
};

export type Motion = Pose & { x?: number; y?: number };
export type Costume = (root: Group) => {
	sync(state: Motion): void;
	dispose(): void;
	vipers?: { move(side: number, ...args: Parameters<ReturnType<typeof details.serpent>>): void };
};

export function createFighter(id: FighterId, costume?: Costume, useCapture = true) {
	const stance = motionStance(id, !!costume && useCapture);
	const steps = footwork(id, stance);
	const respond = response(id);
	const ceremony = salutations[id];
	const stroke = striking(id);
	const form = techniqueRig(id);
	let wonAt = -Infinity;
	const scale = stature(id);
	const root = new Group();
	const material = fighterMaterial(id);
	const expressionRig = expression(id);
	const body = new Group();
	root.add(body);
	const trickster = id === 'akvan',
		sovereign = id === 'jamshid',
		princess = id === 'fatemeh-khanum',
		bard = id === 'barbad',
		dragon = id === 'ezhdeha',
		braid = id === 'rudabeh',
		bird = id === 'simurgh',
		lion = id === 'manticore';
	const cup = sovereign || princess;
	const build = palettes[id].build * (id === 'div-e-sepid' || trickster ? 0.93 : 0.9);
	const parts: Mesh[] = [];
	function part(shape: Sculpt, name = 'detail') {
		const mesh = shape.mesh(name === 'head' ? expressionRig.material : material);
		if (name === 'head') expressionRig.sculpt(mesh.geometry);
		bakeOcclusion(mesh.geometry);
		mesh.name = name;
		body.add(mesh);
		parts.push(mesh);
		return mesh;
	}
	const warrior = id === 'gordafarid',
		king = id === 'zahak',
		hero = id === 'rostam',
		scholar = id === 'ibn-sina',
		smith = id === 'kaveh',
		water = id === 'anahita',
		div = id === 'div-e-sepid' || trickster,
		veilMage = id === 'sudabeh';
	const queen = water || veilMage;
	const sample = costume && useCapture ? capturedMotion(id) : undefined;
	// Match wrist and elbow clearance to the fitted silhouette. In particular, the
	// White Div wears a deep mane and the two robes have flared sleeves.
	const mane = costume && id === 'div-e-sepid';
	const beast = costume && (div || lion || dragon);
	const brow = mane
		? 59
		: beast
			? 46
			: div || (costume && bird)
				? 34
				: hero || (king && costume)
					? 37
					: 29;
	const chest = mane ? 51 : (div ? 33 : princess ? 36 : 30) * build;
	const sleeve = costume ? (princess ? 9 : scholar ? 6 : mane ? 8 : hero ? 14 : 0) : 0;
	const looseSleeve = costume && (princess || scholar);

	const caster = king || scholar || queen || cup || bard || braid || bird || dragon || lion;
	// A complete imported skin needs the solved transforms and weapon,
	// but no procedural body geometry, UV projection or ambient bake.
	function joint(sculpt: (id: FighterId) => Sculpt, name: string) {
		if (!costume) return part(sculpt(id), name);
		const driver = new Mesh(undefined, material);
		driver.name = name;
		body.add(driver);
		parts.push(driver);
		return driver;
	}
	const torso = joint(art.torso, 'torso'),
		head = joint(art.head, 'head'),
		sash = joint(art.sash, 'sash');
	head.userData.expression = expressionRig.features;
	// A scan already has its clothes, hair and jewelry. Keep only the
	// separately moving appendages and the props used by the choreography.
	function accessory(shape: Sculpt, name: string) {
		const mesh = part(shape, name);
		mesh.userData.keepWithCostume = true;
		return mesh;
	}
	const gown = princess && !costume ? drapeSkirt(sash) : null;
	const plumage = costume && trickster ? null : mythicRig(id, accessory, torso);
	const torsoWidth = warrior || king || hero || scholar ? 1.077 : 1;
	torso.scale.set(build * torsoWidth, 1, build * torsoWidth);
	head.scale.setScalar(
		div ? 0.985 : hero ? 0.946 : queen ? 0.89 : smith ? 0.89 : princess ? 0.99 : braid ? 0.87 : 0.9
	);
	const limbs = sides.map((s) => {
		const side = s === -1 ? 'rear' : 'lead';
		const hand = costume
			? new Mesh(undefined, material)
			: handMesh(id, (smith || cup) && s === -1, material);
		hand.name = side + ' fist';
		body.add(hand);
		parts.push(hand);
		const upper = joint(art.upperArm, side + ' arm'),
			lower = joint(art.forearm, side + ' forearm');
		const boot = joint(art.foot, side + ' boot'),
			thigh = joint(art.thigh, side + ' thigh'),
			shin = joint(art.shin, side + ' shin');
		for (const m of [upper, lower, thigh, shin, boot]) m.scale.set(build, 1, build);
		// Size each fist to the cuff and forearm below it.
		const size = build * (div ? 1.31 : queen || warrior || braid || princess ? 1.04 : 1.19);
		hand.scale.set(-s * size, size, size);
		return {
			s,
			hand,
			boot,
			lastBoot: new Quaternion(),
			lastHand: new Quaternion(),
			lastKnee: new Vector3(),
			lastElbow: new Vector3(),
			lastRoom: 0,
			room: 0,
			arm: limb(upper, lower, hand, s, true, div),
			leg: limb(thigh, shin, boot, s, false, div),
			shin
		};
	});
	const veil = costume
		? null
		: warrior
			? part(details.braid())
			: scholar
				? part(details.turban())
				: null;
	const cloak = costume
		? null
		: king
			? part(details.cape('#b20e27', 115, 62))
			: scholar
				? part(details.cape('#027676', 52, 27))
				: null;
	const windCloth = cloak ? details.fabric(cloak, king ? 115 : 52) : null;

	const gear = !costume || cup || bard || smith ? equipment(id) : {};
	// The lute has two contacts, one at the frets and one on the soundboard.
	let playing = 0;
	const back = gear.back && (!costume || smith || bard) ? accessory(gear.back, 'mantle') : null;
	const strings = bard && back ? barbatRig(back) : null;
	const prop = gear.hand ? accessory(gear.hand, 'cup') : null;
	const grasp = prop ? grip(prop) : null;
	const blade = weapon(id, material);
	bakeOcclusion(blade.geometry);
	body.add(blade);
	parts.push(blade);
	const hold = grip(blade, hero ? 1.15 : 3);
	const [edge, length] = blade.userData.tip as number[];
	const tipAngle = Math.atan2(length, edge);
	const tipRadius = Math.hypot(edge, length);
	const club = hero || div || smith;
	const [gripX, gripY, gripZ, incline, leadX, leadY] = chambers[id];
	const thrust = warrior || scholar || sovereign;
	const wield = weaponStroke(id, tipRadius);
	const staff = thrust ? staffGuide(id, blade, limbs[0].hand) : undefined;
	const restingWrist = new Quaternion();
	const relativeGrip = new Quaternion(),
		twistGrip = new Quaternion();
	let wristTurn = 0;
	const plait = costume && braid ? royalBraid(body, head, torso) : null;
	const hair = gear.hair ? part(gear.hair, 'hair') : null;
	const train =
		back && (smith || queen || sovereign)
			? details.drape(back, smith ? 'streamers' : 'train')
			: undefined;
	const locks =
		hair && (queen || braid)
			? details.drape(hair, 'locks')
			: veil
				? details.drape(veil, 'braid')
				: undefined;
	let lastX = 0,
		lastY = 0,
		lastFacing = 0;
	const anchor = new Vector3(),
		bitePoint = new Vector3();
	const previousBody = new Vector3();
	const incomingAxis = new Vector3(),
		outgoingAxis = new Vector3();
	const transported = new Quaternion();
	const previousFall = new Quaternion();
	const chamberFoot = new Vector3();
	const previousHip = torso.position.clone();
	const previousTorso = torso.quaternion.clone();
	const previousHead = head.quaternion.clone();
	const ankleAxis = new Vector3();
	const ankleBend = new Quaternion();
	const ankleGoal = new Quaternion();
	let haft = 0,
		previousHaft = 0;
	let previousAction: Pose['action'] = 'idle';
	let previousProgress = 0;
	let previousAttack = false;
	let linked = false;
	let repeatKick = false;
	let returning = false;
	let attackingAirborneTarget = false;
	let previousCharge = 0;
	let catchFrames = 0;
	let gaze = 0,
		distanceBlend = 0,
		transition = -Infinity,
		last = -Infinity,
		brace = 0,
		crouch = 0,
		jumping = 0,
		landingAt = -Infinity,
		walkSign = 1;

	function pose(
		state: Motion,
		intro = 1,
		rival?: Pose & { x: number; y: number; id?: FighterId },
		superCharge = 1,
		dodge = 0,
		freeze = 0
	) {
		motion = state;
		const { action, progress: p, time: t, facing, moving, airborne, technique } = state;
		// A sword cut sinks through its own hip track. Do not also apply
		// the crouch offset from low-guard collision handling.
		const crouching = state.crouching && technique !== 'cut';
		const dt = t - last;
		const impact = respond(state, freeze);
		const blend = dt > 0 ? 1 - Math.exp(-dt * 36) : dt === 0 ? 0 : 1;
		last = t;
		// Close guard. Leave space between lead knees when the two
		// fighters meet and lower the aim against a crouching opponent.
		const gap = rival && state.x !== undefined ? Math.abs(state.x - rival.x) : 3;
		const holdPose = clinch(id, state, rival, gap);
		distanceBlend = mix(distanceBlend, ease((2.05 - gap) / 0.87), blend);
		const inside = distanceBlend;
		const lowTarget = rival?.crouching ? 1 : 0;
		const targetScale = rival?.id ? stature(rival.id) : scale;
		const targetRise = Math.max(-30, Math.min(24, 138 * (targetScale / scale - 1)));
		if (moving) walkSign = moving;
		// Keep the first two ticks of a block from snapping a resting fist
		// all the way to the cheek. The visual weight is held in hitstop.
		const settleStep = dt >= 0 ? dt * FPS : Infinity;
		brace = clamp(brace + settleStep * (action === 'block' ? 0.18 : -0.15));
		crouch = clamp(crouch + settleStep * (crouching || action === 'crouch' ? 0.175 : -0.15));
		if (dt < 0) landingAt = -Infinity;
		if (!airborne && jumping > 0 && dt > 0 && dt < 0.09) landingAt = t;
		// Put the feet down on the landing tick; let the hips absorb it.
		jumping = airborne ? mix(jumping, 1, blend) : 0;
		const landing = airborne ? 0 : envelope(t - landingAt, -0.02, 0.044, 0.064, 0.18);

		// Anticipation, active frames and follow-through are separate curves.
		// Keep the striking limb extended through the entire contact window.
		const special = action === 'special',
			downSpecial = action === 'down',
			forward = action === 'forward',
			superMove = action === 'super';
		const jab = action === 'punch',
			rear = action === 'cross',
			hook = action === 'uppercut';
		const spinning = (downSpecial && warrior) || (forward && dragon);
		const round =
				technique === 'crescent' || (action === 'roundhouse' && technique !== 'heel') || spinning,
			footStrike = technique === 'heel' || (action === 'kick' && !round);
		const grappling =
			action === 'throw' || (special && div && !trickster) || (superMove && (trickster || braid));
		const armed = action === 'weapon';
		const preparation =
			(technique || armed) && state.move
				? state.move
				: armed
					? weapons[id]
					: jab ||
						  rear ||
						  hook ||
						  action === 'kick' ||
						  action === 'roundhouse' ||
						  action === 'throw'
						? basics[action]
						: special || forward || downSpecial || superMove
							? moves[id][action]
							: undefined;
		const move = preparation?.counter && state.perfect ? counterStrike : preparation;
		const duration = move ? move.startup + move.active + move.recovery : 1;
		const beat = move ? move.startup / duration : 0;
		const lastImpact = move
			? beat + Math.max(move.active, (move.interval ?? 0) * ((move.pulses ?? 1) - 1)) / duration
			: 0;
		const strike = beat ? envelope(p, beat * (jab ? 0.14 : 0.34), beat, lastImpact, 0.94) : 0;
		const drive = beat ? envelope(p, beat * 0.03, beat * 0.91, lastImpact, 0.975) : 0;
		// Step in from the hips so a shorter fighter can reach the
		// same contact plane. Keep the back foot planted on punches.
		const reachStep =
			(1 / scale - 1) *
			(footStrike || round ? 114 : 99) *
			(jab || rear || hook || grappling || footStrike || round || armed || (special && warrior)
				? drive
				: 0);
		const freeSwing = armed && !technique;
		// Inside the reach of the haft, keep weight on the back leg and
		// bring the elbow out. The head can reach the near shoulder without
		// pushing the fist into the chest or passing through the opponent.
		const insideReach = freeSwing ? ease((1.77 - gap) / 0.55) : 0;
		const charge = freeSwing ? (state.weaponCharge ?? 0) : 0;
		// The simulation holds the movement clock halfway through startup.
		// Draw early, then keep the head of the weapon back while the hips
		// initiate the release. A tap travels through the very same pose.
		const draw = armed
			? envelope(
					p,
					0,
					beat * (technique ? 0.54 : 0.46),
					freeSwing ? 0.72 + 0.045 * charge : lastImpact + 0.22,
					1
				)
			: 0;
		const weaponLift = freeSwing ? envelope(p, 0, beat * 0.48, beat * 0.53, beat * 0.92) : 0;
		const coil = weaponLift * charge;
		const support = staff ? ease((weaponLift - 0.18) / 0.74) : 0;
		const cut = freeSwing
			? envelope(p, beat * 0.41, beat * 0.92, lastImpact, 0.9)
			: armed
				? strike
				: 0;
		const weaponPose = freeSwing
			? wield(state, beat, lastImpact, cut, insideReach, freeze)
			: undefined;
		// A guard sends the load back through the elbow. Start after the
		// actual contact (which can be late in the active window) and hold
		// still through hitstop. A thrust buckles along its axis, while a
		// club lifts off the guard and a blade slides outside the shoulder.
		const guardAt = armed ? state.weaponGuardAt : undefined;
		const rebound =
			guardAt === undefined
				? 0
				: envelope(p * duration - guardAt, 0, club ? 5 : 4, 6, 17) *
					(1 + 0.52 * (weaponPose?.mass ?? 0));
		const tight = weaponPose?.close ?? 0;
		const followThrough = weaponPose?.carry ?? 0;
		// Sweep the contact point from shoulder to ribs during the active
		// ticks. The handle reaches the strike plane a little before the tip.
		const swing = armed
			? envelope(p, beat * (freeSwing ? 0.46 : 0.16), beat, lastImpact + 0.025, 0.88) -
				(weaponPose?.wristLag ?? 0)
			: 0;
		const withdraw = armed ? ease(((p - lastImpact) * duration + 1) / 8) : 0;
		const arcCut = armed
			? ease(((p - beat) * duration + 2) / ((move?.active ?? weapons[id].active) + 3))
			: 0;
		const freeHand = holdPose && holdPose.weight > 0.12;
		const unsheathe = technique && !blade.visible;
		blade.visible = (smith || draw > 0.02) && !freeHand;
		if (prop) prop.visible = !blade.visible && !freeHand;
		if (bard && back) back.visible = !blade.visible;
		// The game pauses the action clock for a super. Use the director's
		// normalized close-up time to wind up during that pause.
		const charging = superMove && p === 0 ? clamp(superCharge) : 1;
		// The throw has its own short contact hold. The defender's shoulders
		// move into the hands over that hold, before the lift begins.
		const catchStep =
			action === 'thrown' && !p && dt === 0 ? Math.max(0, catchFrames - freeze) / FPS : 0;
		catchFrames = action === 'thrown' ? freeze : 0;
		const armStep =
			dt === 0 && superMove && p === 0
				? (Math.max(0, charging - previousCharge) * SUPER_FREEZE) / FPS
				: dt || impact.armStep || catchStep;
		previousCharge = charging;
		const tableau = superMove ? finales[id] : undefined;
		// The pelvis settles first. Bring the arms through a wider path on
		// the way up. Unwind during live startup, in time with the hit.
		const gather = tableau ? ease(charging / 0.73) * (1 - ease((p / beat - 0.11) / 0.84)) : 0;
		// Start the arm swing while the hips unwind. Akvan is still
		// gathering the ground in his palms until the second beat.
		const openAt = trickster ? 0.26 : 0.04;
		const reachAt = trickster ? 0.32 : 0.12;
		const unfurl = tableau
			? ease((charging - 0.055) / 0.81) * (1 - ease((p / beat - openAt) / (0.98 - openAt)))
			: 0;
		const follow = tableau
			? ease((p / beat - reachAt) / (1 - reachAt)) *
				(1 - ease((p - lastImpact) / (0.95 - lastImpact)))
			: 0;
		const cadence =
			tableau && move?.interval
				? Math.cos(((p * duration - move.startup) * Math.PI) / move.interval) * follow
				: 0;
		const wind = superMove
			? ease(charging / 0.67) * (1 - ease((p - beat * 0.49) / (beat * 0.43)))
			: beat
				? envelope(p, 0, beat * (jab ? 0.22 : 0.36), beat * 0.41, beat * 0.91)
				: 0;
		// Blend into a cancel from the actual last contact point rather
		// than snapping both hands and the kicking leg back to guard.
		// A juggle refreshes hitstun, and an air recovery returns to a normal
		// jump with the same action. Both restart the pose curve.
		const restarted = (action === 'hit' || action === 'jump' || !!move) && p < previousProgress;
		// Select the motion at the start of a blow. A launcher changes
		// the opponent's state during hitstop, before our recovery begins.
		if (sample && (action !== previousAction || p < previousProgress || dt < 0))
			attackingAirborneTarget = !!rival?.knocked;
		if (action !== previousAction || dt < 0 || restarted) {
			linked =
				(previousAttack || previousAction === 'sidestep' || previousAction === 'dash') &&
				!!move &&
				!superMove;
			repeatKick = linked && previousAction === 'kick' && round && !technique;
			returning =
				(action === 'idle' || action === 'walk') &&
				(previousAttack ||
					previousAction === 'hit' ||
					previousAction === 'rise' ||
					previousAction === 'dash' ||
					previousAction === 'sidestep' ||
					previousAction === 'block');
			const entering =
				p < 0.15 &&
				(move ||
					action === 'thrown' ||
					action === 'sidestep' ||
					action === 'dash' ||
					action === 'hit' ||
					action === 'block' ||
					action === 'victory' ||
					action === 'ko');
			transition =
				dt > 0 &&
				dt < 0.06 &&
				(!superMove || charging < 1) &&
				(entering || returning || action === 'jump')
					? t
					: -Infinity;
			previousBody.copy(body.position);
			previousFall.copy(body.quaternion);
			previousHip.copy(torso.position);
			previousTorso.copy(torso.quaternion);
			previousHead.copy(head.quaternion);
			previousHaft = haft;
			for (const limb of limbs) {
				const { arm, leg, lastBoot, boot, hand, lastHand, lastKnee, lastElbow } = limb;
				limb.lastRoom = limb.room;
				lastHand.copy(hand.quaternion);
				lastKnee.copy(leg.pole);
				lastElbow.copy(arm.pole);
				arm.previous.copy(arm.target);
				leg.previous.copy(leg.target);
				lastBoot.copy(boot.quaternion);
			}
			previousAction = action;
		}
		previousProgress = p;
		previousAttack = !!move;
		const carryRate =
			holdPose && !holdPose.attack
				? 52 - 9 * Math.min(3, catchFrames)
				: action === 'hit' || action === 'jump' || action === 'victory' || action === 'ko'
					? 12
					: 15;
		// A link starts from the last contact pose, including its reach offset
		// and bend directions. Give the planted leg and the returning hand
		// time to unload without altering the next active tick.
		const age = (t - transition) * FPS;
		const unload = linked && move ? Math.min(9, move.startup * 0.84) : returning ? 6 : 0;
		const carry =
			1 -
			ease(
				unload
					? (age + 0.42) / unload
					: ((age + 1) * carryRate) / FPS + (superMove ? charging * 2 : impact.carry)
			);
		const recoil = beat ? envelope(p, 0.54, 0.72, 0.74, 1) : 0;
		const guardMove = !!preparation?.counter;
		const riposte = guardMove && state.perfect ? strike : 0;
		const cue = special || forward || downSpecial ? signatures[id][action] : undefined;
		// A successful counter restarts the clock at the end of the guard.
		// Hold that pose through the changeover and lead with the hips.
		const chamberWeight = cue
			? guardMove
				? state.perfect
					? 1 - ease(p / beat)
					: envelope(p, -0.02, 0.17, lastImpact, 0.95)
				: envelope(p, 0, beat * 0.44, beat * 0.5, beat * 0.99)
			: 0;
		const castWeight = cue ? strike : 0;
		const windHand = unfurl + chamberWeight;
		const hitHand = follow + castWeight;
		const guard = guardMove ? 1 - ease((p - 0.49) / 0.4) : brace;
		// Each down-special has its own anticipation and follow-through.
		const stamping = (downSpecial && (hero || princess)) || (princess && superMove);
		const stomp = stamping ? strike : 0;
		const raisedKnee = stamping ? envelope(p, 0, 0.2, 0.26, beat) : 0;
		const bloom = downSpecial && king ? strike : 0;
		const alchemy = downSpecial && scholar ? strike : 0;
		const overhead = downSpecial && (smith || (div && !trickster) || sovereign) ? strike : 0;
		const undertow = downSpecial && water ? strike : 0;
		const mirage = downSpecial && veilMage;
		const slash = mirage ? strike : 0;
		const spinAngle = spinning ? ease((p - 0.045) / (beat - 0.045)) : 0;
		const sweep =
			((warrior || bard) && forward) || (footStrike && crouching) || (water && special)
				? strike
				: 0;
		const flip = (warrior && superMove) || (braid && forward) ? strike : 0;
		const skybreak = ease((p - beat) / 0.23);
		const kick =
			(footStrike && !crouching) || (warrior && special) || ((bird || princess) && forward) || round
				? strike
				: 0;
		const legStrike = Math.max(kick, sweep, flip);
		// The roundhouse sweeps through the depth axis; the straight
		// kick drives the heel directly into the opponent.
		const wheel = round ? ease((p - beat + 0.12) / 0.26) : 0;
		// Initiate the swing with the shoulders, leaving a clear path for the
		// knee to rise past the forearm before the hips complete the turn.
		const counterSwing = round ? envelope(p, 0, beat * 0.92, lastImpact, 0.94) : legStrike;
		const chamber =
			(footStrike && !crouching) ||
			round ||
			(warrior && (special || superMove)) ||
			(forward && (bird || braid || princess))
				? envelope(p, 0, beat * 0.67, beat * 0.72, beat * 1.09) + 0.48 * recoil
				: 0;
		const punch = jab ? strike : 0;
		const cross = rear ? strike : 0;
		const upper = hook ? strike : 0;
		const cast = (forward && (scholar || water || veilMage)) || (king && special) ? strike : 0;
		const snare = king && forward ? strike : 0;
		const rush =
			((hero || lion) && forward) || (trickster && special) || (dragon && downSpecial) ? strike : 0;
		const forge = smith && forward ? strike : 0;
		const arcUp = ease((p - beat + 0.055) / 0.27);
		const breath = (div && !trickster && forward) || (dragon && special) ? strike : 0;
		const smash = (hero || smith || div) && superMove ? strike : 0;
		const lift = caster && superMove ? strike : 0;
		const grab = grappling ? envelope(p, 0, beat, 0.43, 0.63) : 0;
		const toss = grappling ? envelope(p, 0.385, 0.62, 0.67, 0.99) : 0;
		const dash = state.running
			? 0.77 * (state.runWeight ?? 0)
			: action === 'dash'
				? envelope(p, 0, 0.395, 0.52, 1)
				: 0;
		const sprint = dash * walkSign;
		// The evasion freeze can happen on the very first dash frame.
		// Keep the eyes on the attacker while slipping behind the rear shoulder.
		const evade =
			action === 'dash' && moving < 0 && state.timing
				? (0.36 + 0.64 * Math.max(dodge, ease(p / 0.28))) * (1 - ease((p - 0.28) / 0.72))
				: 0;
		const win = action === 'victory' ? ease(p * 1.82) : 0;
		if (action !== 'victory') wonAt = -Infinity;
		else if (!Number.isFinite(wonAt) || dt < 0) wonAt = t - (p * 38) / FPS;
		const finish = ease((t - wonAt - 0.21) / 0.57);
		const noteTick = action === 'victory' ? (t - wonAt) * FPS : p * duration - (move?.startup ?? 0);
		const phrase = bard ? barbatAccent(action, noteTick) : 0;
		const entry = 1 - ease((intro - 0.61) / 0.39);
		const salute = envelope(intro, 0.04, 0.4, 0.59, 0.93);
		const thrown = action === 'thrown' ? ease((p - 0.3) / 0.62) : 0;
		const recovering = action === 'rise' || action === 'downed';
		const aerialRecovery = state.recovering && airborne;
		const rise = aerialRecovery ? 0.7 * (1 - ease(p / 0.81)) : impact.rise;
		const planted = impact.planted;
		const tuck = aerialRecovery ? Math.sin(Math.PI * p) : impact.tuck;
		const fall = Math.max(thrown, rise, tumble(state));
		const { hurt, snap, settle } = impact;
		const fold = state.reaction === 'body' ? hurt : 0;
		const stagger = state.reaction === 'cross' ? hurt : 0;
		const buckle = state.reaction === 'sweep' ? hurt : 0;
		const launch = state.reaction === 'rising' ? hurt : 0;
		const absorb = action === 'block' && p > 0 ? envelope(p, 0, 0.22, 0.31, 1) : 0;
		const seized = action === 'thrown' ? 1 - thrown : 0;
		const low = Math.max(
			downSpecial && king ? envelope(p, 0, 0.17, 0.18, 0.37) : crouch,
			sweep,
			smash,
			snare,
			tuck * 0.86,
			stomp * 0.6,
			overhead * 0.42
		);
		const [, footLift, rock] = stance.feet;
		const { step, gait, footSpan, walkGuard, walkWeight } = steps.advance(
			state,
			dt,
			rival ? state.x : undefined
		);
		// Relax out of the high guard when no one is in reach. Entering
		// striking distance lowers the hips and draws both arms in before
		// the first strike. This anticipation never grants a combat block.
		const load = Math.max(drive, hurt, fall, 0.45 * dash, low, guard, win);
		const ready = Math.max(inside, walkGuard, 0.67 * jumping, guard, crouch, wind, drive);
		const rest = 1 - Math.max(ready, win, hurt, fall, entry, low, jumping, draw);
		// Preserve the original line of each blow. Settle from the fighter's
		// own idle stance into a lower, braced posture over the startup.
		const [heightOnLoad, leanOnLoad, twistOnLoad] = stance.load;
		const hipHeight = mix(stance.hips, heightOnLoad, load);
		const pitch = mix(stance.lean, leanOnLoad, load);
		const turn = mix(stance.twist, twistOnLoad, load);
		const cycle = t * stance.tempo;
		const breathCycle = Math.sin(cycle);
		// Lead the shoulders with a shift across the feet. A half-time
		// accent leaves a pause between challenges rather than a steady bob.
		const sway = Math.sin(cycle * 0.5);
		const accent = 0.5 + 0.5 * Math.sin(cycle * 0.5 - 0.57);
		const flow = 1 - Math.max(load, entry, jumping, landing, draw, wind);
		const rockWeight = (rock + 1.25 * inside) * flow;
		const swayX = (1 - 0.65 * walkWeight) * rockWeight * (sway + 0.28 * Math.sin(cycle * 1.5));
		const bob = 1 - Math.max(strike, fall, win);
		const bounce =
			(breathCycle * (0.45 + 0.35 * ready) +
				0.7 * rockWeight * (Math.cos(cycle) * 0.5 - 0.23) -
				2.5 * step +
				1.5 * Math.max(0, -step)) *
			bob;
		const airborneGuard =
			action === 'jump' && !aerialRecovery ? envelope(p, -0.025, 0.28, 0.61, 1) : 0;
		const flight = jumping * ease((state.y ?? 1) / 0.55);
		const leap =
			flight * (1 - Math.max(kick, flip, fall)) * (action === 'jump' ? airborneGuard : 1);
		const dive = jumping * Math.min(70, (state.y ?? 0.6) * 71) - Math.min(25, (rival?.y ?? 0) * 42);
		const lead = Math.max(jab || hook ? drive : 0, cast, forge, riposte);
		let hipX =
			swayX +
			6 * step * bob +
			10 * lead +
			15 * cut +
			4 * punch +
			4 * seized +
			8 * cross +
			18 * rush -
			(jab ? 3 : 7) * wind -
			7 * hurt -
			12 * fold -
			7 * absorb -
			14 * evade +
			14 * grab +
			14 * toss +
			(27 + 5 * Number(warrior && special) - 13 * inside) * kick +
			13 * chamber * (1 - kick) +
			19 * flip +
			13 * sweep +
			4 * win +
			10 * sprint +
			23 * stomp -
			17 * raisedKnee +
			17 * overhead +
			16 * alchemy +
			12 * slash;
		let hipY = Math.min(
			airborne ? 120 : 106,
			hipHeight +
				bounce -
				Math.max(0, hipHeight - 95) * walkWeight * (1 - low) * bob -
				3.8 * ready * (1 - load) * bob -
				(hipHeight - 53) * low -
				(hero || div ? 7 : 0) * smash -
				11 * rush -
				(hook || (smith && forward) || grappling ? 20 : 6) * wind -
				5 * guard -
				9 * hurt -
				7 * fold -
				6 * absorb -
				12 * buckle +
				14 * launch -
				9 * seized +
				4 * win +
				4 * leap -
				9 * landing * (1 - low) * (1 - fall) -
				6 * fall -
				8 * dash +
				8 * upper +
				(107 - hipHeight) * kick +
				5 * toss +
				4 * entry +
				6 * bloom +
				5 * undertow -
				9 * slash +
				6 * raisedKnee
		);
		let lean = mix(
			pitch +
				(0.238 - pitch) * punch +
				0.08 * (lead - punch) +
				0.16 * cut +
				(0.25 - pitch) * cross +
				0.64 * rush +
				(div ? 0.48 : 0.72) * smash +
				0.17 * low -
				(footStrike ? 0.48 : 0.62) * kick -
				(0.56 + skybreak * 0.53) * flip -
				0.61 * hurt +
				1.03 * fold +
				0.29 * buckle -
				0.23 * launch +
				0.12 * settle -
				0.14 * absorb -
				0.43 * evade +
				(0.24 - pitch) * seized -
				(jab ? 0.02 : 0.12) * wind -
				(pitch - ceremony.lean) * win -
				0.27 * lift +
				(0.35 - pitch) * grab +
				(0.24 - pitch) * toss +
				0.16 * sprint +
				0.11 * landing +
				0.12 * airborneGuard +
				0.38 * breath +
				0.42 * snare +
				0.28 * stomp +
				0.37 * overhead -
				0.18 * undertow +
				0.14 * alchemy +
				0.27 * slash -
				Math.max(0, pitch - 0.02) * entry +
				(0.013 * breathCycle +
					0.006 * rockWeight * Math.sin(cycle * 0.5 + 0.3) +
					(beast ? 0.065 : 0.107) * ready * (1 - load)) *
					bob,
			0.02 + 0.52 * tuck,
			fall
		);
		let twist = mix(
			turn +
				(1.53 - turn) * (lead + cut) +
				(0.49 - turn) * cross +
				0.88 * rush +
				0.107 * step +
				0.021 * rockWeight * Math.sin(cycle * 0.5 - 0.47) -
				(jab ? 0.05 : 0.19) * wind -
				(turn - ceremony.turn) * win -
				(round ? 0.77 - 1.36 * wheel : 0.36) * kick -
				(veilMage || scholar ? -0.49 : 0.18) * lift +
				0.19 * upper +
				0.66 * toss +
				0.32 * stagger -
				0.13 * fold +
				0.22 * evade +
				0.53 * alchemy +
				0.65 * overhead +
				0.51 * bloom +
				0.63 * slash -
				0.12 * entry,
			1.49,
			fall
		);
		const motionWeight = steps.pose(state, dash, airborneGuard, evade, entry, inside);
		hipX += motionWeight.shift;
		hipY += motionWeight.rise;
		lean += motionWeight.lean;
		twist += motionWeight.turn;
		const impactMotion = stroke.prepare(state, beat, lastImpact, strike, wind, absorb);
		const weight = technique && form.prepare(state, technique, beat, lastImpact, wind, strike);
		if (weight) {
			hipX += weight.step;
			hipY -= weight.sink;
			twist += weight.turn;
			lean += weight.lean;
		}
		// On the second juggle, step through with a short shovel hook
		// under the falling hip instead of punching toward a standing chin.
		const scoop =
			hook && rival?.knocked
				? ease((tumble(rival) - 0.2) / 0.44) * (1 - ease((p - beat) / 0.28))
				: 0;
		hipX += 5 * scoop * drive;
		hipY -= 13 * scoop * drive;
		lean += 0.16 * scoop * drive;
		hipX += impactMotion.shift;
		hipY -= impactMotion.dip;
		twist += impactMotion.twist;
		lean += impactMotion.lean;
		if (weaponPose) {
			// Brace the rear knee and draw back the shoulder, then plant the
			// lead foot and turn through the blow, even on a miss.
			hipX += weaponPose.shift - 7 * rebound;
			hipY -= weaponPose.dip + 2.5 * rebound;
			lean += weaponPose.lean - 0.058 * rebound;
			twist += weaponPose.turn - 0.13 * rebound;
			hipX -= 17 * tight * cut;
			lean -= 0.17 * tight * cut;
		}
		if (cue) {
			const { load, hit } = cue;
			hipX += load[0] * chamberWeight + hit[0] * castWeight;
			hipY -= load[1] * chamberWeight + hit[1] * castWeight;
			lean += load[2] * chamberWeight + hit[2] * castWeight;
			twist += load[3] * chamberWeight + hit[3] * castWeight;
		}
		if (tableau) {
			const { body, finish } = tableau;
			hipX = mix(hipX, body[0], gather);
			hipY = mix(hipY, body[1], gather);
			lean = mix(lean, body[2], gather);
			twist = mix(twist, body[3], gather);
			if (finish) {
				hipX = mix(hipX, finish[0], follow);
				hipY = mix(hipY, finish[1], follow);
				lean = mix(lean, finish[2], follow);
				twist =
					mix(twist, finish[3], follow) + (king ? 0.22 : water || veilMage ? 0.09 : 0) * cadence;
			}
		}
		if (phrase) {
			lean += 0.034 * phrase;
			twist -= 0.047 * phrase;
			hipY -= 0.9 * phrase;
		}
		if (holdPose) {
			const { weight } = holdPose;
			hipX = mix(hipX, holdPose.hipX, weight);
			hipY = mix(hipY, holdPose.hipY, weight);
			lean = mix(lean, holdPose.lean, weight);
			twist = mix(twist, holdPose.twist, weight);
		}
		const capture = sample?.(
			state,
			dt,
			inside,
			gait,
			walkWeight,
			guard,
			crouch,
			entry,
			attackingAirborneTarget
		);
		const bodyWeight = capture ? capture.weight * capture.body * (1 - 0.92 * strike) : 0;
		const balanceWeight = capture?.feminine ? bodyWeight : 0;
		const lateralLean = (state.depthStep ?? 0) * Math.sin(p * Math.PI * 2);
		let hipDepth = balanceWeight * (capture?.depth ?? 0) + 4.5 * lateralLean;
		if (action === 'jump' && !p && airborne) hipY -= 6;
		if (capture) {
			hipX += (capture.shift - 8 * crouch) * balanceWeight;
			hipY += (13 * crouch - 1.25 * walkWeight) * balanceWeight;
			hipY += Math.max(-3, Math.min(2, capture.lift * 0.45)) * bodyWeight;
			lean = mix(lean, capture.lean, bodyWeight * 0.58 * (1 - 0.68 * low));
			twist = mix(twist, capture.twist, bodyWeight * 0.8);
			if (capture.gliding) {
				// Keep a long line through the spine through a passing step.
				// The game still owns root travel, strike and contact times.
				hipY += (1 - low) * ((2.6 + 0.48 * (stance.hips - 95)) * walkWeight + 1.4 * (1 - guard));
				// Leave flexion in both knees before weight reaches the heel.
				// A locked rear leg otherwise pops straight on the first step.
				hipY = Math.min(101, hipY);
				hipDepth = capture.settle(14, hipDepth, 30);
				hipX = capture.settle(0, hipX, 31);
				hipY = capture.settle(1, hipY, 34);
				lean = capture.settle(2, lean, 33);
				twist = capture.settle(3, twist, 32);
			}
		}
		root.scale.set(facing * scale * 0.01, scale * 0.01, scale * 0.01);
		body.rotation.set(
			0,
			-2 * Math.PI * spinAngle,
			(1.55 - 0.09 * impact.curl - 0.055 * impact.rebound) * fall,
			'ZYX'
		);
		// Hide the crossing frame while a cloud of petals bridges the swap.
		body.visible = !(mirage && p * duration >= 7 && p * duration < 9);
		body.position.set(
			(hipY - 14) * fall + reachStep,
			(king ? 26 : scholar ? 23 : warrior ? 21 : div ? 32 : princess ? 31 : hero ? 28.6 : 24) *
				fall +
				(airborne || recovering || state.knocked ? 10 : 29) * Math.sin(fall * Math.PI) +
				4.5 * impact.rebound,
			0
		);
		if (carry && (linked || returning || action === 'hit' || action === 'ko')) {
			body.position.lerp(previousBody, carry);
			body.quaternion.slerp(previousFall, carry);
		}
		body.position.x += (impact.drag * facing * 100) / scale;
		torso.position.set(hipX, hipY, hipDepth);
		// The relaxed shoulder follows the hand that hangs lower.
		const slope =
			rest * (stance.rest[1][1] - stance.rest[0][1]) * 0.00124 +
			0.014 * rockWeight * Math.cos(cycle * 0.5 - 0.25);
		torso.rotation.set(
			-0.14 * (upper + cross) +
				0.08 * step +
				0.14 * lateralLean +
				slope +
				(capture?.gliding ? capture.settle(15, capture.roll, 30) : (capture?.roll ?? 0)) *
					bodyWeight *
					0.69 +
				impactMotion.roll +
				(weight?.roll ?? 0) +
				(weaponPose?.roll ?? 0),
			twist,
			-lean,
			'ZXY'
		);
		if (carry) {
			torso.position.lerp(previousHip, carry);
			torso.quaternion.slerp(previousTorso, carry);
		}
		head.position
			.set(0, queen ? 76 : div ? 83 : 80, div ? 8 : 3)
			.applyQuaternion(torso.quaternion)
			.add(torso.position);
		// A fighter facing along +X pitches about the arena's Z axis.
		// Ease towards the rival's eyes without banking during a jump.
		const eyeRise =
			targetRise + 100 * ((rival?.y ?? 0) - (state.y ?? 0)) + 38 * (crouch - lowTarget);
		const aim = Math.max(-0.29, Math.min(0.25, Math.atan2(eyeRise, Math.max(116, gap * 100))));
		gaze = mix(gaze, aim, dt < 0 ? 1 : 1 - Math.exp(-dt * 14));
		const track = gaze * (1 - Math.max(entry, win, hurt, fall, drive, seized));
		head.rotation.set(
			0.044 +
				0.035 * ready * flow -
				0.022 * sway * flow -
				track * 0.2 +
				guard * 0.11 -
				(0.055 - ceremony.pitch + 0.095 * (1 - finish)) * win -
				0.42 * snap +
				0.68 * fold -
				0.21 * launch +
				0.16 * settle +
				0.13 * seized -
				0.19 * lift -
				0.16 * undertow -
				0.14 * bloom +
				0.08 * entry -
				0.12 * salute +
				0.13 * wind,
			1.27 -
				(king ? 0.69 : 0.23) * fall +
				0.029 * Math.sin(cycle + 0.55) +
				0.075 * inside * flow +
				0.135 * (lead + cut) -
				0.56 * stagger +
				0.25 * (snap - fold) -
				(0.51 - 0.31 * (1 - finish)) * win -
				0.53 * entry +
				0.14 * salute +
				0.39 * Math.sin(Math.PI * spinAngle),
			track - 0.155 * lean + (bird ? -0.12 : 0.1) * fall + 0.18 * stagger,
			'ZXY'
		);
		if (cue) head.rotation.z += (cue.load[4] ?? 0) * chamberWeight + (cue.hit[4] ?? 0) * castWeight;
		if (tableau) {
			head.rotation.x = mix(head.rotation.x, 0.015, gather);
			head.rotation.z = mix(head.rotation.z, tableau.body[4], gather);
			if (tableau.finish) head.rotation.z = mix(head.rotation.z, tableau.finish[4], follow);
		}
		if (holdPose) {
			const { attack, weight, pull, heave } = holdPose;
			head.rotateX(weight * (attack ? 0.18 * pull - 0.24 * heave : 0.21 * pull - 0.61 * heave));
		}
		if (bard) {
			// Look down the neck on the first accent, then return to the rival.
			head.rotation.x += 0.1 * phrase;
			head.rotation.y += 0.09 * phrase;
		}
		if (carry) head.quaternion.slerp(previousHead, carry);
		if (back) {
			back.position.copy(torso.position);
			// The standard lays over the shoulder as Kaveh lands.
			if (smith) back.position.x += 12 * fall;
			back.quaternion.copy(torso.quaternion);
			back.scale.copy(torso.scale);
			if (bard) {
				// Swing the strapped instrument around the lead side. During a cancel
				// follow from its current angle so it never jumps through the body.
				const target = superMove
					? ease(charging / 0.68) * (1 - ease((p - lastImpact) / (0.99 - lastImpact)))
					: special || downSpecial || forward
						? envelope(p, -0.01, 0.94 * beat, lastImpact, 0.995)
						: action === 'victory'
							? Math.max(win, playing)
							: 0;
				const step = armStep >= 0 && armStep < 0.09 ? armStep * 11 : 1;
				playing += Math.max(-step, Math.min(step, target - playing));
				const orbit = Math.sin(Math.PI * playing);
				back.position.x += 11 * playing + 22 * orbit + 7 * sweep;
				back.position.y += 5 * playing - 18 * orbit - 6 * sweep;
				back.rotateY(-Math.PI * playing);
				back.rotateZ(0.19 * sweep + 0.19 * playing + 0.043 * phrase);
				strings?.update(action, noteTick, playing);
			}
			if (sovereign) back.scale.z *= 1 - 0.41 * fall;
			if (queen) {
				// Compress the silk tails under the shoulders on landing.
				back.scale.z *= 1 - 0.68 * fall;
				back.scale.y *= 1 - 0.11 * low;
			}
		}
		if (hair) {
			hair.position.copy(head.position);
			hair.quaternion.copy(head.quaternion);
			hair.scale.copy(head.scale);
			if (queen || braid) {
				hair.scale.z *= 1 - 0.3 * fall;
				hair.rotateX((0.05 * breathCycle + 0.24 * dash + 0.15 * strike) * (1 - fall));
			}
		}
		if (!gown) {
			sash.position
				.set(0, 4, 15 * build)
				.applyQuaternion(torso.quaternion)
				.add(torso.position);
			sash.rotation.set(
				0.05 + 0.36 * Math.abs(step) + 0.12 * lead + 0.12 * Math.sin(t * 3),
				0.73 - 0.48 * kick,
				-0.12 - 0.45 * kick,
				'YXZ'
			);
		}
		if (veil) {
			veil.position
				.set(0, warrior ? 9 : 13, -13)
				.applyQuaternion(head.quaternion)
				.add(head.position);
			veil.rotation.z =
				0.13 * Math.sin(t * 4) -
				0.14 -
				0.33 * lead -
				0.39 * step -
				0.3 * low -
				0.54 * rush +
				0.33 * hurt +
				(warrior ? 3.63 : 3.83) * fall;
		}
		if (cloak) {
			cloak.position
				.set(0, king ? 51 : 6, -10)
				.applyQuaternion(torso.quaternion)
				.add(torso.position);
			if (king) {
				cloak.position.x += 10 * fall;
				cloak.scale.x = 1 - 0.55 * fall;
			}
			// Fold the train against the spine while pushing away from the floor.
			cloak.scale.y = 1 - 0.38 * tuck;
			cloak.scale.z = 1 - 0.42 * tuck;
			cloak.rotation.set(
				0,
				king ? 0.54 + 0.32 * fall : 1.15,
				mix(
					-0.27 - 0.12 * Math.sin(t * 3) - 0.57 * low - 0.39 * lead - 0.33 * step - 0.7 * rush,
					king ? 0.56 : 0.68,
					fall
				),
				'ZXY'
			);
		}

		// Use actual motion so fabric also responds to knockback and side changes.
		const x = (state.x ?? 0) + hipX * facing * 0.01,
			y = (state.y ?? 0) + hipY * 0.01;
		const velocity =
			dt > 0 && dt < 0.11 && lastFacing === facing
				? ((x - lastX) * facing + 0.48 * (lastY - y)) / dt
				: 0;
		lastX = x;
		lastY = y;
		lastFacing = facing;
		const drag =
			Math.max(-0.36, Math.min(1.63, velocity * 0.19)) + 0.35 * Math.sin(Math.PI * spinAngle);
		const free = (1 - fall) * (1 - 0.6 * tuck);
		train?.(t, dt, drag + 0.33 * dash, free);
		locks?.(t, dt, drag + 0.21 * lift, free);
		plait?.sync(
			state,
			armStep,
			drag,
			fall,
			(special || superMove || forward ? Math.max(strike, 0.52 * unfurl) : 0) + 0.24 * flight,
			superMove ? ease(charging / 0.59) * (1 - ease((p - beat * 0.24) / (beat * 0.92))) : 0
		);
		plumage?.(t, fall, low, dash, flight, strike, wind, action);
		windCloth?.(t, free * (0.6 + dash + 0.5 * lead + 0.6 * lift + 0.31 * drag));
		for (const limb of limbs) {
			const { s, hand, boot, arm, leg, shin, lastBoot, lastHand, lastKnee, lastElbow } = limb;
			const near = s === -1;
			const ankleSwing = walkWeight * Math.max(0, s * Math.cos(gait * Math.PI * 0.5));
			const stepHeight = ankleSwing * ankleSwing * footLift;
			const heel = near ? legStrike : 0;
			leg.start.set(
				torso.position.x + s * 10,
				torso.position.y,
				torso.position.z - s * 10 * build + (near ? 0 : 4 * facing)
			);
			leg.target.set(
				s * footSpan +
					(near ? -12 : 8) * rush +
					12 * s * dash -
					(near ? 1 : Math.max(0, stance.stride - 35)) * inside * (1 - walkWeight),
				9.9 + stepHeight + (near ? 28 : 39) * leap,
				-s * (16 + 12 * low)
			);
			if (weaponPose && !near) {
				leg.target.x += weaponPose.stride;
				leg.target.y += weaponPose.heel;
			}
			leg.aim(entry, s * 32, 9.9);
			leg.aim(win, near ? -25 : 27, 9.9);
			steps.leg(leg, near);
			leg.aim(smash, near ? -58 : 36, 9.9, -s * 28);
			if (!near) leg.aim(buckle, 42, 35, -27);
			if (near) {
				leg.aim(chamber * impactMotion.kneeLift, 8, round ? 68 : 61, round ? 54 : 20);
				if ((footStrike && crouching) || (water && special) || (warrior && forward)) {
					// Travel low across the floor, keeping the knee under the hip.
					leg.aim(wind, -31, 18, 33);
				}
				leg.aim(
					kick,
					(div ? 104 : 109) +
						16 * Number(special) +
						7 * Number(round) -
						(round || special ? 28 : 19) * inside,
					round
						? spinning
							? 130
							: stroke.instep
						: (footStrike ? stroke.heel : warrior ? 131 : div ? 107 : 115) -
								(special ? 21 : 0.68 * dive),
					round ? 53 - 84 * wheel : 13
				);
				leg.aim(sweep, forward ? 117 : 101, 15, 18);
				// First contact is near the ribs after adding the jump
				// height. The heel rises past the jaw on follow-through.
				leg.aim(flip, 113 - 47 * skybreak, 65 + 102 * skybreak, 10);
				leg.target.z += impactMotion.knee;
				if (technique) form.foot(leg);
			} else {
				leg.aim(
					legStrike,
					hipX + 5 - 47 * flight + 10 * sweep - 24 * Number(round),
					9.9 + 45 * flight,
					-12
				);
				leg.aim(upper, 42, 9.9, -17);
				if (technique === 'reap') leg.target.z -= 13 * sweep;
				leg.aim(toss, 62 - 21 * inside, 9.9, -12);
				if (spinning) leg.aim(wind, 2, 9.9, -6);
				leg.aim(raisedKnee, 18, 82, -22);
				leg.aim(stomp, 82, 9.9, -18);
				leg.aim(overhead, 72, 9.9, -14);
			}
			if (tableau) {
				const [rearX, leadX, raised = 0] = tableau.feet;
				leg.aim(
					gather,
					near ? rearX : leadX,
					9.9 + (near ? 0 : raised),
					-s * (div || lion ? 26 : 17)
				);
			}
			if (holdPose) {
				const { weight, attack, pull, heave } = holdPose;
				if (attack) leg.aim(weight, near ? -26 + 14 * heave : 55 + 5 * heave, 9.9, -s * 17);
				else
					leg.aim(
						weight,
						near ? -19 + 15 * pull : 37 + 8 * pull,
						9.9 + heave * (near ? 18 : 7),
						-s * 19
					);
			}
			leg.aim(fall, near ? -10 : 5, near ? 2 : 34);
			// During a stagger the rear boot receives the load before the
			// planted lead boot steps back to restore fighting distance.
			if (!near) leg.target.x += (impact.plant * facing * 100) / scale;
			leg.target.y += near ? 5.3 * impact.catchStep : 4.5 * impact.stepThrough;
			leg.target.x += fall * (near ? 17 : 28) * (impact.curl + impact.rebound);
			leg.target.y += fall * (near ? 18 : 10) * impact.curl;
			if (recovering) {
				// Bring the boots under the hips in world space before standing.
				// Undo the tilt to solve the knees in the local frame.
				const step = impact.step;
				const x = (near ? mix(hipY - 29, -stance.stride, step) : stance.stride) - body.position.x;
				const y = 9.9 + (near ? 56 * step * (1 - step) : 0) - body.position.y;
				const c = Math.cos(body.rotation.z),
					u = Math.sin(body.rotation.z);
				leg.aim(planted, c * x + u * y, c * y - u * x);
			}
			// Offset the two lead boots in depth, so both feet have a
			// separate place to plant at point-blank range.
			const pivotYaw = 1.62 - (round ? 1.98 : 0.94) * legStrike + (weaponPose?.pivot ?? 0);
			if (!near) {
				leg.target.z += (3 + 10 * inside) * facing * (1 - fall) * (1 - flight);
				stroke.pivot(state, leg.target, pivotYaw, reachStep);
			}
			if (near && !legStrike) leg.target.x -= reachStep;
			if (near) {
				leg.target.x -= impactMotion.anchor + (weaponPose?.trail ?? 0);
				leg.target.y += impactMotion.press * 3.3 + (weaponPose?.push ?? 0) * 4.7;
			}

			leg.pole.set(
				near ? 0.38 + 0.57 * rest + fall + 0.2 * chamber - 0.31 * heel : 1,
				0.28 + heel + 0.46 * chamber,
				-s * (near ? 1.28 - 0.8 * fall - 0.51 * heel : 0.24 + 0.62 * sweep - 0.5 * inside * facing)
			);
			// Let the trailing knee fold forward below the hip. At full
			// contact the strike and its support-foot pivot own both legs.
			if (balanceWeight && near) {
				leg.pole.x = mix(leg.pole.x, 1, balanceWeight);
				leg.pole.z = mix(leg.pole.z, 0.54 + 0.24 * low, balanceWeight);
			}
			if (near) capture?.leg(leg.start, leg.target, leg.pole, legStrike);
			if (state.running) {
				leg.pole.x = 1.55;
				leg.pole.z = -s * 0.38;
			}
			if (carry) {
				leg.pole.lerp(lastKnee, carry);
				leg.target.lerp(leg.previous, carry);
			}
			if (
				near &&
				action === 'kick' &&
				!technique &&
				!crouching &&
				!airborne &&
				p < beat &&
				Number.isFinite(age)
			) {
				// Lift early when leaving a planted stance. Otherwise the pose
				// blend and the chamber both delay the boot until half startup.
				const phase = p / beat;
				const lift = ease(phase);
				chamberFoot.set((div ? 104 : 109) - 19 * inside, stroke.heel, 13);
				chamberFoot.lerp(leg.previous, 1 - lift);
				chamberFoot.z += 20 * Math.sin(phase * Math.PI);
				leg.target.lerp(chamberFoot, 0.72 * (1 - ease((phase - 0.68) / 0.32)));
			}
			if (near && repeatKick && p < 0.83 * beat && Number.isFinite(age)) {
				// A second kick folds the heel back under the raised knee. It
				// never visits the standing target between the two contacts.
				const phase = p / beat;
				chamberFoot.set(29, 74, 52).lerp(leg.previous, 1 - ease(phase / 0.52));
				leg.target.lerp(chamberFoot, 1 - ease((phase - 0.41) / 0.42));
			}
			leg.solve(dt);
			boot.rotation.set(
				0.04 -
					leap * 0.34 +
					steps.ankle(near) +
					(near ? 0.29 * (weaponPose?.push ?? 0) + 0.19 * impactMotion.press : 0),
				near ? 0.67 + 0.87 * sweep - 0.2 * fall : pivotYaw,
				(near ? -0.05 * sweep : 0) - 0.11 * ankleSwing - planted * body.rotation.z,
				'ZXY'
			);
			if (near && (kick || chamber || flip)) {
				// Follow the shin through chamber, extension and retraction.
				// Present the heel on a front kick and extend the instep for a roundhouse.
				boot.quaternion.slerp(shin.quaternion, ease((chamber + kick + flip) / 0.93));
				boot.rotateX(0.25 * chamber + (round ? 0.72 : -0.2) * kick + 0.13 * flip);
			}
			if (!near && (buckle || flight)) {
				// The trailing foot follows the shin's bend, without its axial
				// roll which can cross 180 degrees as the knee folds in flight.
				ankleAxis.subVectors(shin.position, boot.position).normalize();
				ankleBend
					.identity()
					.slerp(
						ankleGoal.setFromUnitVectors(worldUp, ankleAxis),
						Math.max(buckle, flight * (1 - fall))
					);
				boot.quaternion.premultiply(ankleBend);
			}
			if (carry) boot.quaternion.slerp(lastBoot, carry);
			arm.start
				.set(s * 26 * build, 49, 0)
				.applyQuaternion(torso.quaternion)
				.add(torso.position);
			const space = Math.max(0, 16 * build + s * arm.start.z);
			arm.start.z -= s * space * 0.49;
			const side = near ? 0 : 1;
			const [reach, height, depth] = stance.rest[side];
			const close = stance.ready[side];
			const travel = stance.gesture[side];
			const flare = !near && looseSleeve;
			// The wrists follow the turn of the rib cage a fraction of a
			// beat apart. The spellcasters and Simurgh carry longer arcs.
			const phase = cycle - (near ? 0.96 : 0.33);
			const rhythm = bard ? 0.5 + 0.5 * Math.sin(phase * 2) : 0.5 + 0.5 * Math.sin(phase);
			const accentHand = near ? 1 - accent : accent;
			const gesture =
				flow *
				(1 - 0.46 * ready) *
				(bird
					? 0.5 + 0.5 * Math.sin(cycle - 0.5)
					: water
						? rhythm
						: trickster || lion
							? ease(rhythm) * (0.45 + 0.55 * accentHand)
							: rhythm * (0.28 + 0.72 * accentHand));
			const swayOffset = flow * Math.cos(phase) * (0.58 + 1.15 * rest);
			const [blockX, blockY, blockZ] = stance.block[side];
			arm.target.set(
				hipX + mix(reach, close[0], ready) + travel[0] * gesture + swayOffset + s * step * 6,
				hipY + mix(height, close[1], ready) + travel[1] * gesture + 1.25 * Math.sin(phase),
				-s * (mix(depth, close[2], ready) + travel[2] * gesture - swayOffset)
			);

			// Each entrance starts settled, then raises the fighter's signature
			// implement or hands before easing into their ready stance.
			arm.aim(entry, near ? -15 : 39, hipY + (near ? 4 : 12), -s * (costume ? 47 : 32) * build);
			if (cup) arm.aim(salute, near ? 4 : 54, hipY + (near ? 47 : 27), -s * 45);
			if (bard || braid) arm.aim(salute, near ? 14 : 65, hipY + (near ? 33 : 57), -s * 32);
			if (bird || dragon || lion)
				arm.aim(salute, near ? -39 : 63, hipY + (bird ? 79 : 49), -s * 48);
			if (king) arm.aim(salute, near ? 28 : 71, hipY + (near ? 43 : 72));
			if (hero) arm.aim(salute, near ? 18 : 48, hipY + (near ? 53 : 46), near ? 45 : -36);
			if (scholar) arm.aim(salute, near ? 29 : 52, hipY + (near ? 33 : 64), -s * (near ? 38 : 24));
			if (warrior) arm.aim(salute, near ? 22 : 49, hipY + (near ? 59 : 73), -s * 21);
			if (smith) arm.aim(salute, near ? 2 : 57, hipY + (near ? 43 : 44), -s * 38);
			if (water) arm.aim(salute, near ? 17 : 58, hipY + (near ? 30 : 85), -s * (near ? 32 : 23));
			if (div) arm.aim(salute, near ? -38 : 57, hipY + (near ? 18 : 22), -s * (near ? 64 : 54));
			if (veilMage) arm.aim(salute, near ? 31 : 52, hipY + (near ? 51 : 39));
			steps.arm(arm, near, hipX, hipY);
			arm.aim(evade, near ? -10 : 13, hipY + (near ? 69 : 28), -s * (mane ? 60 : 32));
			// Keep the lead arm between the face and the attacker. A low
			// block turns the rear forearm down to intercept a shin.
			arm.aim(
				guard,
				hipX + blockX + (near ? 5 : -2) * low - 7 * absorb,
				hipY + blockY - (near ? 23 : 8) * low - 5 * absorb,
				-s * (blockZ + 4 * low)
			);
			if (guardMove) {
				arm.aim(guard, near ? (hero ? 39 : 33) : hero ? 57 : 68, hipY + (near ? 39 : 66));
			}
			const cover = rear || round || footStrike || grappling;
			arm.aim(
				wind,
				near ? (cover ? 21 : jab ? 16 : -7) : 61,
				hipY + (near ? (cover ? 51 : jab ? 41 : 20) : 55),
				-s * 31
			);
			const handStrike = stroke.fistPath(
				arm,
				near,
				hipX,
				hipY,
				150 + targetRise - dive - 30 * lowTarget
			);
			if (rival && scoop && handStrike)
				arm.aim(scoop * handStrike, 100, (100 * juggleHeight(rival)) / scale);
			hand.userData.strike = handStrike;
			if (near) {
				if (round && princess) arm.aim(counterSwing, hipX + 20, hipY + 48, 60);
				else if (round) arm.aim(counterSwing, spinning ? -76 : stroke.counter, hipY + 22, 42);
				else if (smith) arm.aim(kick, -42, hipY + 8, 42);
				// The straight kick leaves a hand between the chin and the
				// opponent. Keep cups outside the cheek as the knee rises.
				else if (footStrike && caster)
					arm.aim(
						Math.max(kick, 0.72 * chamber),
						hipX - (cup ? 20 : 9),
						hipY + (cup ? 32 : 43) + 9 * chamber,
						cup ? 49 : 32
					);
				else if (caster) arm.aim(kick, -90, hipY + 12, 40);
				else arm.aim(kick, hipX - 32, hipY + 55, 37);
				arm.aim(sweep, arm.start.x - 14, arm.start.y - 46, 35);
				arm.aim(flip, -86, hipY + 13, 35);
				arm.aim(riposte, 96, hipY + 59, 13);
			} else {
				if (footStrike && !crouching) arm.aim(kick, hipX + (caster ? 37 : 33), hipY + 61, -19);
				else arm.aim(legStrike, hipX + 46, hipY + (sweep ? 35 : 62), -23);
				arm.aim(riposte, 65, hipY + 17);
			}
			stroke.balanceArm(arm, near, hipX, hipY);
			arm.aim(grab, near ? 91 : 96, hipY + (near ? 52 : 38), -s * 21);
			arm.aim(toss, near ? 96 : 85, hipY + (near ? 61 : 71), -s * 16);
			if (water) {
				// Draw the current back over the shoulder after the low cast.
				const pull = ease((p - beat) / 0.28);
				arm.aim(cast, near ? 93 - 45 * pull : 63, hipY + (near ? 21 + 48 * pull : 54), -s * 23);
			} else arm.aim(cast, near ? 101 : 34, hipY + (near ? 51 : 27), -s * 14);
			arm.aim(rush, near ? 54 : 5, hipY + (near ? 33 : 29));
			arm.aim(snare, near ? 85 : 65, near ? 15 : 62, -s * 26);
			arm.aim(forge, near ? 86 - 19 * arcUp : 32, hipY + (near ? 22 + 63 * arcUp : 15), -s * 20);
			arm.aim(breath, near ? 5 : 66, hipY + (near ? 13 : 30));

			if (downSpecial) {
				if (hero) {
					arm.aim(raisedKnee, near ? 28 : 54, hipY + (near ? 58 : 87), -s * 38);
					arm.aim(stomp, near ? -9 : 83, hipY + (near ? 39 : 37), -s * 39);
				}
				if (king) arm.aim(bloom, near ? 52 : 72, hipY + (near ? 67 : 83), -s * 34);
				if (scholar) {
					arm.aim(wind, near ? 33 : 58, hipY + (near ? 43 : 57), -s * 14);
					arm.aim(alchemy, near ? 90 : 99, hipY + (near ? 38 : 60), -s * 11);
				}
				if (smith || div) {
					arm.aim(wind, near ? -5 : 48, hipY + (near || div ? 102 : 45), -s * 32);
					arm.aim(
						overhead,
						near ? 105 : div ? 112 : 27,
						hipY + (near ? 34 : div ? 26 : 37) - 16 * ease((p - beat) / 0.28),
						-s * 21
					);
				}
				if (water) {
					arm.aim(wind, near ? 29 : 62, hipY + 22, -s * 24);
					arm.aim(undertow, near ? 17 : 73, hipY + (near ? 107 : 76), -s * 29);
				}
				if (mirage) {
					arm.aim(wind, near ? 23 : 47, hipY + (near ? 70 : 34), -s * 23);
					const cut = ease((p - beat + 0.1) / 0.25);
					arm.aim(
						slash,
						near ? 93 : 39,
						hipY + (near ? 56 - 23 * cut : 27),
						near ? 56 - 46 * cut : -36
					);
				}
			}
			if (superMove) {
				if (caster) {
					arm.aim(wind, near ? 39 : 65, hipY + 42, -s * 17);
					if (king) arm.aim(lift, near ? 20 : 70, hipY + (near ? 46 : 76), -s * 41);
					if (scholar) arm.aim(lift, near ? 68 : 81, hipY + (near ? 54 : 73), -s * 19);
					if (veilMage) {
						const close = ease((p - 0.34) / 0.21);
						arm.aim(
							lift,
							mix(near ? -36 : 82, 49, close),
							hipY + 48 + 16 * close,
							-s * mix(34, 7, close)
						);
					}
					if (water) {
						const ripple = Math.sin((p - 0.32) * Math.PI * 10 + s);
						arm.aim(lift, near ? 15 : 61, hipY + 92 + 12 * ripple, -s * 25);
					}
				} else if (!warrior) {
					arm.aim(wind, near ? 2 : 33, hipY + 107, -s * 17);
					arm.aim(
						smash,
						near ? 61 : smith ? 90 : 83,
						smith ? (near ? 21 : 62) : div ? (near ? 17 : 27) : hero ? 13.2 : 11,
						near ? 13 : -42
					);
				}
			}
			// Distinct releases, all driven by the move's active frame and the same
			// joint limits as physical strikes. Keep the prop hand clear of the face.
			if (cup && (special || (sovereign && forward))) {
				arm.aim(wind, near ? 14 : 54, hipY + (near ? 34 : 42), -s * 36);
				arm.aim(
					strike,
					near ? (princess ? 32 : 49) : forward ? 105 : 53,
					hipY + (near ? (princess ? 68 : 61) : forward ? 58 : 24),
					-s * (near ? 31 : 17)
				);
			}
			if (sovereign && superMove) {
				arm.aim(wind, near ? 3 : 63, hipY + 34, -s * 36);
				arm.aim(lift, near ? 87 : 51, hipY + (near ? 60 : 84), -s * 30);
			}
			if (sovereign && downSpecial)
				arm.aim(overhead, near ? 33 : 92, hipY + (near ? 41 : 18), -s * 26);
			if (trickster && forward)
				arm.aim(strike, near ? 99 : 26, hipY + (near ? 68 : 23), near ? 54 - 52 * arcUp : -31);
			if (trickster && downSpecial)
				arm.aim(strike, near ? 22 : 67, hipY + (near ? 99 : 74), -s * 36);
			if (trickster && superMove) arm.aim(smash, near ? 47 : 62, hipY + 10 + 95 * arcUp, -s * 29);
			if (princess && (downSpecial || superMove))
				arm.aim(strike, near ? 28 : 68, hipY + (near ? 51 : 85), -s * 37);
			if (braid && (special || downSpecial)) {
				arm.aim(wind, near ? -26 : 57, hipY + (near ? 81 : 41), -s * 37);
				arm.aim(
					strike,
					near ? 98 - 52 * arcUp : 51,
					hipY + (near ? (special ? 75 : 10) : 44),
					-s * 21
				);
			}
			if (bird && (special || downSpecial || superMove))
				arm.aim(
					strike,
					near ? -44 : 83,
					hipY + (superMove ? 90 : 42) + 23 * Math.sin(p * 11),
					-s * 50
				);
			if ((dragon || lion) && superMove)
				arm.aim(lift, near ? -24 : 68, hipY + (lion ? 106 : 14), -s * 39);
			if (lion && (special || downSpecial || forward))
				arm.aim(
					strike,
					near ? (forward ? 104 : -21) : 82,
					hipY + (downSpecial ? 11 : forward ? 66 : 34),
					-s * 35
				);
			if (armed) {
				// The elbow leads a descending club stroke. Short blades
				// cut across the body. Polearms extend from a lower guard.
				if (near) {
					arm.aim(
						draw,
						mix(freeSwing ? hipX + gripX - 9 * coil : club ? 17 : 28, 43, withdraw),
						hipY +
							mix(
								freeSwing ? gripY + (thrust ? -4 : 9) * coil : club ? 89 : thrust ? 28 : 60,
								30,
								withdraw
							),
						mix(freeSwing ? gripZ + 6 * coil : 49, mane ? 61 : 31, withdraw)
					);
					// Reserve the opponent’s near-side hurt radius. A longer
					// blade needs less elbow extension to reach the same target.
					const reach =
						((move?.reach ?? weapons[id].reach) * 100 - 28) / scale - reachStep - tipRadius;
					// At point-blank range the paw must still pass in front of
					// the chest. Zahak's gauntlet can draw back halfway.
					const pullback = costume && (mane || lion) ? 0 : costume && king ? 6 : 13;
					const wrist =
						Math.max(66, Math.min(96, reach)) -
						pullback * inside -
						tight * Math.min(44, Math.max(13, tipRadius - 56));
					arm.aim(
						swing,
						wrist + (thrust ? 5 : 3) * arcCut,
						hipY +
							(club ? 48 - 23 * arcCut : thrust ? 29 : 36 - 14 * arcCut) +
							targetRise * 0.74 -
							lowTarget * 14,
						(thrust ? 10 : 16 - 8 * arcCut + (costume && lion ? 7 * lowTarget * (1 - arcCut) : 0)) +
							(warrior || king || lion ? 52 : thrust || div || dragon || braid ? 43 : 34) * tight
					);
					if (weaponPose) {
						arm.target.y += weaponPose.lift;
						arm.target.z += weaponPose.outside;
						const [x, y, z] = weaponPose.finish;
						const folded = tight * (thrust ? 1 : 0.56);
						arm.aim(followThrough, x - 15 * folded, hipY + y, z + 23 * folded);
					}
				} else if (costume && (hero || mane)) {
					// Let the free shoulder open as the heavy mace accelerates.
					// Keep the wrist outside the lion pelt or the Div's mane.
					arm.aim(draw, mane ? 78 : 73, hipY + (mane ? 35 : 49), mane ? -59 : -48);
					arm.aim(cut, mane ? 22 : 26, hipY + (mane ? 6 : 25), mane ? -65 : -52);
				} else {
					arm.aim(draw, 54, hipY + 63, -28);
					arm.aim(cut, thrust ? 47 : 6, hipY + (thrust ? 42 : 37), -39);
				}
			}
			if (!near && freeSwing) {
				arm.aim(weaponLift, hipX + leadX, hipY + leadY, mane ? -59 : -33);
				arm.aim(followThrough, 23, hipY + 26, -45);
			}
			if (technique && ((armed && near) || ((jab || rear || hook) && near !== (cup || rear))))
				form.wrist(arm, near, handStrike, hipX, hipY, targetRise);
			// Lower the wrist as well as the tip for leg cuts with longer blades.
			if (near && technique === 'cut' && state.move?.height === 'low') arm.target.y -= 7 * swing;
			if (technique) form.cover(arm, near, hipX, hipY, hero || mane || king || lion);
			if (near && rebound) {
				arm.target.x -= (thrust ? 24 : 13) * rebound;
				arm.target.y += (club ? 13 : thrust ? 2 : 7) * rebound;
				arm.target.z += (thrust ? 4 : 11) * rebound;
			}
			if (fold) arm.aim(impact.arms, near ? 18 : 45, hipY + (near ? 29 : 35), -s * 29);
			else if (stagger) arm.aim(impact.arms, near ? -28 : 49, hipY + (near ? 15 : 29), -s * 47);
			else if (buckle) arm.aim(impact.arms, near ? 14 : 61, hipY + (near ? 73 : 68), -s * 44);
			else if (launch) arm.aim(impact.arms, near ? -36 : 39, hipY + 14, -s * 36);
			else arm.aim(impact.arms, near ? -29 : 35, hipY + (near ? 14 : 38));
			arm.aim(seized, near ? 41 : 66, hipY + (near ? 38 : 51), -s * 35);
			const palm = near ? (tableau?.rear ?? cue?.rear) : (tableau?.lead ?? cue?.lead);
			const release = near
				? (tableau?.right ?? cue?.releaseRear)
				: (tableau?.left ?? cue?.releaseLead);
			if (palm && !bard) {
				const arc = Math.sin(Math.PI * windHand);
				arm.aim(windHand, palm[0], hipY + palm[1], -s * palm[2]);
				arm.target.z -= s * arc * (cue ? 10 : near ? 23 : 15);
				// Simurgh sweeps a wing behind the shoulder. Rostam folds
				// his front arm down as the other fist comes through.
				if (tableau && near && bird && p > 0) arm.target.x -= 38 * arc;
				if (release) {
					const alternate = near ? 1 : -1;
					const reach = king || veilMage || water ? alternate * 18 * cadence : 0;
					const wave = water ? 22 * alternate * cadence : veilMage ? 12 * cadence : 0;
					arm.aim(hitHand, release[0] + reach, hipY + release[1] + wave, -s * release[2]);
					if (hero && !near) arm.target.y -= 35 * Math.sin(Math.PI * follow);
				}
			}
			if (holdPose) {
				const { weight, attack, heave, pull } = holdPose;
				if (attack) {
					arm.aim(weight, holdPose.reach(s) - reachStep, holdPose.height(s), holdPose.depth(s));
				} else {
					// Reach to the grabbing arm, then lift the hands clear as the
					// throw breaks the defender's balance.
					arm.aim(
						weight,
						(near ? 43 : 48) + 4 * pull - 19 * heave,
						hipY + (near ? 18 : 44) + 12 * heave,
						-s * (39 + 7 * heave)
					);
				}
			}
			const end = near ? ceremony.rear : ceremony.lead;
			const windup = (near ? ceremony.lift : ceremony.reach) ?? end;
			if (win && !bard) {
				// Keep the larger hammer head inside the victory shot.
				const victoryHeight = end[1] - (near && smith ? 20 : 0);
				arm.aim(
					win,
					mix(windup[0], end[0], finish),
					hipY + mix(windup[1], victoryHeight, finish) + breathCycle * 1.25,
					mix(windup[2], end[2], finish)
				);
			}
			arm.aim(fall, near ? (queen ? 14 : -6) : 0, hipY + (near ? 6 : queen ? 70 : 98), -s * 31);
			// The lead hand trails the blow while the other arm flings
			// outward. Tie the release to rotation, including wall bounces.
			if (state.weaponFall && airborne) {
				const trail = near ? 0.12 : 0;
				const fling = ease((fall - trail) / 0.37) * (1 - ease((fall - 0.45 - trail) / 0.41));
				arm.aim(fling, near ? 19 : 30, hipY + (near ? 47 : 82), -s * (near ? 58 : 44));
			}
			arm.target.x += (near ? 14 : 7) * impact.rebound;
			arm.aim(tuck, near ? -4 : 45, hipY + (near ? 18 : 51), -s * 29);
			if (near && smith && recovering) {
				const swing = action === 'rise' ? ease((p - 0.42) / 0.43) : 0;
				arm.aim(tuck, 30 - 65 * swing, hipY + 3 - 17 * Math.sin(Math.PI * swing), 56);
			}
			if (near && impact.push) {
				const x = -48 - body.position.x,
					y = 9 - body.position.y;
				const c = Math.cos(body.rotation.z),
					u = Math.sin(body.rotation.z);
				arm.aim(impact.push, c * x + u * y, c * y - u * x, 46);
			}
			// Clear the breastplate and face with the wrist before solving
			// the elbow. Respect the character's shoulder width and head size.
			const wrist = arm.target;
			const outside = -s;
			// Route the counterbalancing hand under the shoulder on sweeping kicks.
			// Passing directly across the shoulder axis makes the elbow reverse
			// its bend in the middle of a single frame.
			if (near && ((round && !princess) || (sweep && technique !== 'reap') || flip)) {
				const across =
					ease((55 - Math.abs(wrist.x - arm.start.x)) / 46) * ease(counterSwing / 0.45);
				wrist.y = mix(wrist.y, Math.min(wrist.y, arm.start.y - (round ? 26 : 38)), across);
			}
			// Carry the hammer outside the rear hip. Its full-size head would otherwise
			// obscure the face when the fighter turns toward the camera.
			const carryHammer =
				smith && near
					? 1 - Math.max(guard, drive, wind, draw, win, entry, fall, dash, holdPose?.weight ?? 0)
					: 0;
			if (carryHammer) {
				wrist.x -= 16 * carryHammer;
				wrist.z += 4 * carryHammer;
			}
			// Maintain clearance through the handoff. Taking only the
			// larger weight would pull the wrist back in front mid-swing.
			const freeArc = cue
				? clamp(chamberWeight + castWeight)
				: trickster
					? Math.max(unfurl, follow)
					: clamp(unfurl + follow);
			// Keep the game's target-height correction and full extension
			// through active frames. Rejoin the recorded arc on withdrawal.
			const armWeight = capture?.armWeight(near, counterSwing, guard) ?? 0;
			const amount = armWeight * (1 - handStrike);
			const spread = capture?.wrist(near, wrist, hipX, hipY, amount);
			if (capture && hero && hook && near) {
				// Carry through the jaw with a bent elbow at the apex.
				wrist.y -= 16 * ease((p - beat) / (lastImpact - beat)) * handStrike * capture.weight;
			}
			const dy = wrist.y - arm.start.y;
			const inFront =
				1 - Math.max(near ? counterSwing : 0, fall, entry * salute, hurt, win, freeArc);
			const minForward = 27 * inFront * (1 - ease((Math.abs(dy) - 10) / 18));
			wrist.x = mix(
				wrist.x,
				Math.max(wrist.x, arm.start.x + 27 - (near && (king || warrior) ? 12 * tight * swing : 0)),
				minForward / 27
			);
			// A canceled spin leaves a hand behind the shoulder. Apply the
			// guard limit to the destination only, and return along a low arc.
			if (carry) {
				wrist.lerp(arm.previous, carry);
				const trailing = ease((arm.start.x - arm.previous.x) / 29);
				wrist.y -= 36 * trailing * Math.sin(Math.PI * carry);
			}
			const centerY = Math.max(0, Math.min(54, wrist.y - torso.position.y));
			const centerX = torso.position.x + centerY * Math.sin(lean);
			// Pad the waist below the sash, where coats flare around the thighs.
			const hem = costume ? ease((torso.position.y + 28 - wrist.y) / 26) : 0;
			const torsoRadius = chest + hem * (princess || veilMage ? 20 : dragon || king ? 16 : 12);
			const ribs = Math.sqrt(
				Math.max(
					0,
					torsoRadius ** 2 - (wrist.x - centerX) ** 2 - (wrist.y - torso.position.y - centerY) ** 2
				)
			);
			// Once the mace is ahead of the horns, the hand can return
			// over the opponent's centre line without crossing through the mane.
			const clearance = mane && near ? brow - 13 * swing : brow;
			const face = Math.sqrt(
				Math.max(
					0,
					clearance ** 2 - (wrist.x - head.position.x) ** 2 - (wrist.y - head.position.y) ** 2
				)
			);
			wrist.z = outside * Math.max(outside * wrist.z, ribs, face + outside * head.position.z, 8);
			// The neck can cross the stage centre plane when the shoulders
			// face the lens. Solve both hands in the instrument frame last.
			const contact = near ? strings?.pick : strings?.fret;
			if (contact) wrist.lerp(contact.wrist, contact.weight);
			if (!near && support && staff) wrist.lerp(staff.aim(), support);
			const extension = near ? Math.max(handStrike, cast, riposte, forge, cut) : handStrike;
			arm.pole.y = overhead + (smith && near ? 0.86 * forge * (1 - arcUp) : 0);
			arm.pole.z = 0.38 + 0.24 * guard + 0.23 * extension + (queen ? 0.6 : 0.38) * fall;
			arm.pole.z += impactMotion.elbow * handStrike;
			if (spread !== undefined) arm.pole.z = mix(arm.pole.z, spread, amount);
			if (armed && near) {
				arm.pole.z = mix(arm.pole.z, 0.93, swing);
				arm.pole.z += (club ? 0.33 : 0.24) * weaponLift;
			}
			if (holdPose) arm.pole.z = mix(arm.pole.z, holdPose.attack ? 0.51 : 0.79, holdPose.weight);
			const sideReach = clamp((arm.start.x - centerX) / 29);
			const sideBehind = clamp((centerX - arm.start.x) / 22);
			const balance = round || (footStrike && !crouching) ? Math.max(wind, drive) : 0;
			const extra =
				(flare ? 5 : mane ? 5 * Math.max(guard, dash) : 0) +
				(near && princess ? 15 : mane || hero ? 7 : 0) * balance;
			const sideClearance =
				(26 + sleeve * (1 - 0.58 * amount) + extra + 6 * sideBehind - 6 * sideReach) *
				(1 - 0.26 * extension) *
				build *
				(1 - 0.36 * fall);
			// On the way up from a ground slam the elbow passes outside
			// the bent front knee, then tucks back under the shoulder.
			const elbowRoom = !near && smash ? 49 * ease(smash / 0.52) * ease(p / beat) : 0;
			// Slow the elbow's turn through the close-up. Retain the full
			// speed of Akvan's lift so both hands reach the impact point.
			let turnStep =
				cue && armStep > 0 && armStep < 0.065 ? armStep * (legStrike ? 0.38 : 0.46) : armStep;
			if (superMove && armStep > 0 && armStep < 0.065) {
				if (!p) turnStep *= 0.34;
				else if (!trickster || p > beat) turnStep *= 0.62;
			}
			if (!near && support) arm.pole.z = mix(arm.pole.z, 0.28, support);
			if (contact) arm.pole.z = mix(arm.pole.z, near ? 0.46 : 0.14, contact.weight);
			if (carry) arm.pole.lerp(lastElbow, carry);
			limb.room = mix(
				Math.max(sideClearance, elbowRoom) * (1 - 0.68 * (contact?.weight ?? 0)),
				limb.lastRoom,
				carry
			);
			arm.solve(turnStep, limb.room);
			const force = near ? Math.max(handStrike, riposte, draw) : handStrike;
			// Let the palms roll inward when the wrists drop below the belt.
			const turnHand = rest * (near ? 0.52 : 0.31);
			const roll = near ? 0.47 + force * 0.9 - turnHand : Math.PI - 0.47 - force * 0.9 + turnHand;
			hand.rotateY(roll - Math.PI);
			if (capture)
				hand.rotateY(
					capture.pronation(hand.quaternion, s, handStrike) *
						(capture.feminine ? amount : armWeight)
				);
			if (costume || hand.morphTargetInfluences) {
				// Travel through a partially curled pose to keep finger length
				// through a clench. Close before the active frame of a strike.
				const relaxed =
					king || div
						? (near ? 0.52 : 0.62) + 0.11 * salute + 0.21 * cast
						: caster
							? (near ? 0.67 : 0.87) + 0.13 * Math.max(lift, salute, cast, alchemy, undertow)
							: 0.18 * entry * (1 - salute);
				const squeeze = Math.max(
					force * 1.8,
					hurt * 2,
					footStrike ? kick * (near ? 0.84 : 0.42) : 0,
					fall * 6,
					win,
					guard,
					toss * 2,
					div && (superMove || downSpecial) ? 1 : 0
				);
				let goal = Math.max(relaxed, grab) * (1 - ease(squeeze));
				if (!near && freeSwing) goal = mix(goal, thrust ? 0.75 : 0.56, weaponLift);
				if (palm) goal = mix(goal, palm[3], windHand);
				if (release) goal = mix(goal, release[3], hitHand);
				if (win) goal = mix(goal, mix(windup[3], end[3], finish), win);
				if (holdPose) {
					const grasp = holdPose.attack
						? holdPose.caught
							? 0.23 + holdPose.release * 0.6
							: 0.94
						: 0.58;
					goal = mix(goal, grasp, holdPose.weight);
				}
				const weights = hand.morphTargetInfluences;
				const previous = weights
					? weights[0] * 0.5 + weights[1]
					: Number(hand.userData.openness ?? 0);
				const limit = armStep >= 0 ? armStep * 16 : 1;
				const open = previous + Math.min(limit, Math.max(-limit, goal - previous));
				if (weights) {
					weights[1] = Math.max(0, 2 * open - 1);
					weights[0] = 2 * (open - weights[1]);
					hand.rotateY((near ? 1 : -1) * (king ? 0.41 : -0.55) * open);
					hand.rotateZ(s * (king ? 0.18 : 0.27) * open);
				} else {
					hand.userData.gesture = gesture;
					hand.userData.guard = ready;
					if (sample) {
						hand.userData.kickGuard = capture?.legWeight ?? 0;
						hand.userData.capturedGuard = capture?.feminine ? amount : 0;
					}
					hand.userData.openness = open;
					hand.userData.castStep = armStep;
					hand.userData.poseWeight = Math.max(palm ? windHand : 0, release ? hitHand : 0);
				}
			}
			// Transport the old palm normal to the new forearm. Only roll is
			// inherited. Blending the old bend would bend a gripping wrist twice.
			if (carry) {
				incomingAxis.set(0, 1, 0).applyQuaternion(lastHand);
				outgoingAxis.set(0, 1, 0).applyQuaternion(hand.quaternion);
				transported.setFromUnitVectors(incomingAxis, outgoingAxis).multiply(lastHand);
				hand.quaternion.slerp(transported, carry);
			}
			if (contact) {
				hand.userData.noteTick = noteTick;
				hand.userData.strings = contact.weight;
				hand.quaternion.slerp(contact.turn, contact.weight);
			}
			if (!near && staff) {
				hand.userData.support = support;
				if (support) hand.quaternion.slerp(staff.turn, support);
			}
			if ((smith || grasp) && near) {
				haft = mix(
					0.38 +
						0.08 * breathCycle * bob -
						(smith ? -0.65 : 0.78) * guard +
						(0.72 * wind - (1.61 - arcUp * 1.28) * forge) -
						1.79 * smash -
						1.86 * overhead +
						0.29 * salute +
						0.16 * punch -
						1.12 * riposte +
						0.08 * upper -
						impactMotion.haft -
						0.35 * win -
						1.58 * fall -
						(smith && recovering ? 0.59 * tuck : 0),
					previousHaft,
					carry
				);
				if (cup) haft = 0.045 * Math.sin(t * 3) - 0.16 * guard - 0.31 * fall + 0.21 * salute;
				if (grasp && prop?.visible) grasp(hand, haft, armStep);
			}
			if (blade.visible && near) {
				const drawAngle = mix(
					technique ? form.drawAngle() : incline + (thrust ? -0.15 : 0.23) * coil,
					-0.52,
					withdraw
				);
				const height = technique
					? form.bladeHeight()
					: thrust
						? 142 - 18 * arcCut
						: club
							? 147 - 45 * arcCut
							: 146 - (princess ? 26 : 32) * arcCut;
				// Keep the square striking face above the knees on a crouching opponent.
				const drop = technique === 'cut' ? 0 : smith ? 27 - 12 * arcCut : 27;
				const aim = (height * targetScale) / scale - drop * lowTarget;
				const contact =
					Math.asin(Math.max(-0.63, Math.min(0.63, (aim - hand.position.y) / tipRadius))) -
					tipAngle;
				const arc = mix(drawAngle, contact, swing - (weaponPose?.haftLag ?? 0));
				const exit = weaponPose ? weaponPose.finish[3] - tipAngle : arc;
				const liftOff = (club ? 0.49 : thrust ? 0.09 : 0.32) * rebound;
				const angle = mix(haft, mix(arc, exit, followThrough) + liftOff, draw);
				// In recovery let the shaft turn more slowly than the wrist.
				// This damps the roll as the blade crosses the forearm axis.
				const folding = tight * ease((p - beat) / 0.14);
				const braking = mix(0.52 * withdraw, thrust ? 0.79 : 0.63, folding);
				const rollStep = freeSwing ? armStep * (1 - braking) : armStep;
				restingWrist.copy(hand.quaternion);
				hold(
					hand,
					angle,
					unsheathe ? Infinity : rollStep,
					swing,
					armed ? tipRadius : 0,
					carryHammer,
					support * (warrior ? 1 : 0.58)
				);
				if (!smith) {
					if (freeSwing && p > 0.6) {
						// Interpolate wrist bend and pronation separately. A returning hilt
						// can pass the half-turn midway through a release. Stay on the same
						// branch instead of changing roll direction across the thumb.
						relativeGrip.copy(restingWrist).invert().multiply(hand.quaternion);
						const turn = 2 * Math.atan2(relativeGrip.y, relativeGrip.w);
						const delta = turn - wristTurn;
						wristTurn += Math.atan2(Math.sin(delta), Math.cos(delta));
						twistGrip.setFromAxisAngle(worldUp, -wristTurn);
						relativeGrip.premultiply(twistGrip);
						twistGrip.setFromAxisAngle(worldUp, wristTurn * draw);
						hand.quaternion.copy(restingWrist).multiply(twistGrip);
						hand.quaternion.multiply(twistGrip.identity().slerp(relativeGrip, draw));
					} else {
						wristTurn = 0;
						hand.quaternion.slerp(restingWrist, 1 - draw);
					}
					blade.scale.setScalar(draw);
				}
			}
			// Each viper needs the solved wrist on its side to avoid it in recovery.
			if (king) {
				anchor
					.set(s * 19, 52, 1)
					.applyQuaternion(torso.quaternion)
					.add(torso.position);
				// The second head bites on the second damage pulse.
				const bite = near ? lift : lift * ease((p - beat + 0.03) / 0.17);
				const rise = near ? bloom * ease((p - beat + 0.03) / 0.19) : bloom;
				const range = superMove ? moves.zahak.super.reach : moves.zahak.special.reach;
				const height = superMove && rival?.crouching ? 1.01 : 1.46;
				const riseOfTarget = Math.min(0.39, rival?.y ?? 0);
				bitePoint.set(Math.min(gap, range) * 100, (height + riseOfTarget) * 100, 0);
				snakes[near ? 0 : 1](
					anchor,
					t,
					cast,
					snare,
					bite,
					fall,
					salute + win,
					wind,
					rise,
					rival ? bitePoint : undefined
				);
			}
		}
		if (gown) {
			sash.position.copy(torso.position);
			gown(limbs[0].shin, limbs[1].shin, fall, drag + 0.3 * step);
		}
	}
	// Install the alternate head pair before solving the first pose so both
	// versions receive the same target, timing and strike range.
	const skin = costume?.(root);
	const snakes = king
		? sides.map((s) =>
				skin?.vipers ? skin.vipers.move.bind(skin.vipers, s) : details.serpent(part, s)
			)
		: [];
	let motion: Motion = {
		action: 'idle',
		time: 0,
		progress: 0,
		facing: 1,
		moving: 0,
		airborne: false,
		crouching: false
	};
	pose(motion);
	skin?.sync(motion);
	last = -Infinity;
	return {
		root,
		pose,
		animateFace(...args: Parameters<typeof expressionRig.animate>) {
			expressionRig.animate(...args);
			skin?.sync(motion);
		},
		dispose() {
			plait?.dispose();
			skin?.dispose();
			for (const part of parts) part.geometry.dispose();
			material.dispose();
			expressionRig.material.dispose();
		}
	};
}
