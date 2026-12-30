import {
	CanvasTexture,
	DirectionalLight,
	Group,
	HemisphereLight,
	MathUtils,
	Mesh,
	MeshBasicMaterial,
	MeshLambertMaterial,
	PCFShadowMap,
	PerspectiveCamera,
	PlaneGeometry,
	Scene,
	SRGBColorSpace,
	Vector3,
	WebGLRenderer
} from 'three';
import { createMatch, FPS, step } from '../game/combat';
import { neutral, type FighterId } from '../game/types';
import { GameAudio, type Line } from '../audio';
import { picksKey, readPicks } from '../game/voice-review';
import { Director } from './direction';
import { createFighter } from './fighter';
import { loadFitted } from './collection';
import { stature } from './stature';

export type StudyFighter = FighterId;
export type StudyPose = 'rest' | 'idle' | 'punch' | 'kick' | 'weapon' | 'special';
export type StudyView = 'front' | 'quarter' | 'back' | 'face' | 'hand' | 'viper';
export type Atelier = Awaited<ReturnType<typeof createAtelier>>;

// See under the hooked bill and past the projecting muzzles. Fatemeh
// looks up at her taller opponent, so meet her gaze from slightly above.
const faceAngles: Partial<Record<FighterId, readonly [yaw: number, pitch: number]>> = {
	simurgh: [0.48, 0.02],
	manticore: [0.92, 0.01],
	ezhdeha: [0.98, -0.08],
	'fatemeh-khanum': [1.12, 0.2],
	kaveh: [1.19, 0.04],
	zahak: [1.25, 0]
};
const faceAngle = [1.28, 0] as const;

// Width includes the full reach of the sword or extended snake on a
// narrow display. Measurements are metres and front is the yaw in radians.
const framing = {
	idle: { x: 0, y: 0.99, height: 2.67, width: 1.93, front: 1.08 },
	rest: { x: 0, y: 1.035, height: 2.74, width: 1.93, front: 0 },
	punch: { x: 0.3, y: 0.97, height: 2.66, width: 2.02, front: 1.42 },
	kick: { x: 0.5, y: 1, height: 2.67, width: 2.07, front: 1.28 },
	weapon: { x: 0.59, y: 0.96, height: 2.7, width: 2.77, front: 1.42 },
	special: { x: 0.18, y: 0.98, height: 2.66, width: 2.25, front: 1.32 }
} satisfies Record<
	StudyPose,
	{ x: number; y: number; height: number; width: number; front: number }
>;
// Leave room on both sides for the unfurled cape and raised jaws.
const kingFraming: typeof framing = {
	idle: { x: 0.22, y: 1.055, height: 2.82, width: 2.25, front: 0.89 },
	rest: { x: 0, y: 1.055, height: 2.82, width: 1.93, front: 0 },
	punch: { x: 0.14, y: 1.055, height: 2.82, width: 2.65, front: 1.42 },
	kick: { x: 0.22, y: 1.055, height: 2.82, width: 2.63, front: 1.28 },
	weapon: { x: 0.35, y: 1.055, height: 2.82, width: 3.08, front: 1.42 },
	special: { x: 0.8, y: 1.055, height: 2.82, width: 4, front: 1.32 }
};

// The banner follows Kaveh's back through the entire move. The hammer
// extends in the opposite direction to the boot during the kick.
const smithFraming: typeof framing = {
	idle: { x: 0, y: 1.17, height: 3.08, width: 2.1, front: 1.08 },
	rest: framing.rest,
	punch: { x: 0.2, y: 1.17, height: 3.08, width: 2.36, front: 1.42 },
	kick: { x: 0.14, y: 1.17, height: 3.08, width: 2.8, front: 1.28 },
	weapon: { x: 0.46, y: 1.17, height: 3.08, width: 2.56, front: 1.42 },
	special: { x: 0.09, y: 1.17, height: 3.08, width: 2.15, front: 1.59 }
};

function framingFor(id: FighterId): typeof framing {
	if (id === 'zahak') return kingFraming;
	if (id === 'kaveh') return smithFraming;
	if (id === 'jamshid') {
		return {
			...kingFraming,
			idle: { ...framing.idle, width: 2.3 },
			rest: framing.rest,
			special: { ...framing.special, x: -0.09, width: 2.4 }
		};
	}
	// Keep the moving wing tips and trailing tail clear of the edge fade,
	// especially when the stage is taller than it is wide.
	if (id === 'simurgh' || id === 'ezhdeha') {
		return {
			idle: { ...framing.idle, x: -0.1, width: id === 'simurgh' ? 1.86 : 2.34 },
			rest: framing.rest,
			punch: { ...framing.punch, x: 0, width: 2.34 },
			kick: { ...framing.kick, x: 0.15, width: 2.4 },
			weapon: { ...framing.weapon, x: 0.32, width: 3 },
			special: { ...framing.special, x: -0.07, width: 2.42 }
		};
	}
	if (id === 'gordafarid') {
		return { ...framing, special: { ...framing.special, x: 0.53, height: 2.78 } };
	}
	if (id === 'rudabeh') {
		// The braid swings out behind her even as the strike travels forward.
		return {
			...framing,
			punch: { ...framing.punch, x: 0.19, width: 2.29 },
			kick: { ...framing.kick, x: 0.28, width: 2.5 },
			weapon: { ...framing.weapon, x: 0.46, width: 2.95 },
			special: { ...framing.special, x: 0.01, width: 2.46 }
		};
	}
	return framing;
}

// Draw the dial on a floor plane so the contact shadows and engraving
// foreshorten together when looking down at the boots.
function dial() {
	const surface = document.createElement('canvas');
	surface.width = surface.height = 1024;
	const context = surface.getContext('2d')!;
	context.translate(512, 512);
	const glow = context.createRadialGradient(0, 0, 0, 0, 0, 508);
	glow.addColorStop(0, '#78614c80');
	glow.addColorStop(0.65, '#60553c68');
	glow.addColorStop(1, '#362c2000');
	context.fillStyle = glow;
	context.fillRect(-512, -512, 1024, 1024);
	context.strokeStyle = '#f1cd8590';
	context.lineWidth = 2;
	for (const radius of [324, 360, 367]) {
		context.beginPath();
		context.arc(0, 0, radius, 0, 2 * Math.PI);
		context.stroke();
	}
	for (let i = 0; i < 120; i++) {
		context.rotate(Math.PI / 60);
		context.beginPath();
		context.moveTo(355, 0);
		context.lineTo(i % 10 ? 346 : 329, 0);
		context.stroke();
	}
	const map = new CanvasTexture(surface);
	map.colorSpace = SRGBColorSpace;
	map.anisotropy = 8;
	return map;
}

export async function createAtelier(
	canvas: HTMLCanvasElement,
	id: StudyFighter,
	onOrbit: () => void
) {
	const king = id === 'zahak';
	const shots = framingFor(id);
	const scale = stature(id);
	const creature = ['akvan', 'div-e-sepid', 'ezhdeha', 'manticore', 'simurgh'].includes(id);
	const start = () => createMatch(id, king ? 'rostam' : 'zahak');
	const costume = await loadFitted(id);
	const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
	renderer.shadowMap.enabled = true;
	renderer.shadowMap.type = PCFShadowMap;
	// Use the same drivers as a match (including the moving vipers). Only
	// the neutral study needs to override them with the mesh's bind pose.
	let rest!: () => void;
	const capture = new URLSearchParams(location.search).get('motion') !== 'classic';
	const rigged = createFighter(
		id,
		(root) => {
			const skin = costume(root);
			rest = skin.rest;
			return skin;
		},
		capture
	);
	const original = createFighter(id);
	const scene = new Scene();
	const camera = new PerspectiveCamera(19, 1, 0.03, 30);
	const turntable = new Group();
	turntable.add(rigged.root, original.root);
	original.root.visible = false;
	scene.add(turntable);
	const key = new DirectionalLight(0xffe4c3, 2.48);
	key.position.set(3.3, 4.7, 4);
	key.castShadow = true;
	key.shadow.mapSize.set(1536, 1536);
	Object.assign(key.shadow.camera, { left: -2, right: 2, top: 3, bottom: -1.7, near: 1, far: 12 });
	key.shadow.camera.updateProjectionMatrix();
	key.shadow.normalBias = 0.006;
	key.shadow.bias = -0.0003;
	key.shadow.radius = 4;
	const rim = new DirectionalLight(king ? 0xff974c : 0xffbf6f, king ? 5.4 : 4.2);
	rim.position.set(-2, 3.1, -4.4);
	const fill = new DirectionalLight(0xc6e3f6, king ? 1.8 : 1.45);
	fill.position.set(-4, 1.25, 4);
	scene.add(key, rim, fill, new HemisphereLight(0xfff7ee, 0x9d806c, 1.28));
	const floor = new PlaneGeometry(3.24, 3.24);
	floor.rotateX(-Math.PI / 2);
	const map = dial();
	const engraving = new Mesh(
		floor,
		new MeshLambertMaterial({ map, transparent: true, depthWrite: false })
	);
	engraving.receiveShadow = true;
	scene.add(engraving);
	// The floor fades into the backdrop. Keep dark contact under each
	// planted boot and let it disappear as the kicking foot lifts away.
	const patch = document.createElement('canvas');
	patch.width = patch.height = 96;
	const pen = patch.getContext('2d')!;
	const shade = pen.createRadialGradient(48, 48, 0, 48, 48, 48);
	shade.addColorStop(0, '#030101ed');
	shade.addColorStop(0.44, '#0301018c');
	shade.addColorStop(1, '#03010100');
	pen.fillStyle = shade;
	pen.fillRect(0, 0, 96, 96);
	const contactMap = new CanvasTexture(patch);
	const contact = new MeshBasicMaterial({ map: contactMap, transparent: true, depthWrite: false });
	const feet = ['FootR', 'FootL'].map((name) => {
		const mark = new Mesh(floor, contact);
		mark.renderOrder = 1;
		scene.add(mark);
		return { mark, joint: rigged.root.getObjectByName(name)! };
	});

	const reduce = matchMedia('(prefers-reduced-motion: reduce)');
	const director = new Director();
	let match = start();
	const input = neutral();
	const head = rigged.root.getObjectByName('head')!;
	const lead = rigged.root.getObjectByName('lead fingers')!;
	const rear = rigged.root.getObjectByName('rear fingers')!;
	const carriesCup = id === 'jamshid' || id === 'fatemeh-khanum';
	const audio = new GameAudio('studio');
	let speaking = false;
	let playback = 0;
	function stop() {
		audio.stopPreview();
		if (!speaking) return;
		speaking = false;
		playback++;
		schedule();
	}
	async function speak(line: Line) {
		try {
			audio.setPicks(readPicks(JSON.parse(localStorage.getItem(picksKey) ?? '{}')));
			audio.setEcho(localStorage.getItem('dava:echo:1') !== 'false');
		} catch {
			/* Private tabs can still play the release takes. */
		}
		const token = ++playback;
		speaking = true;
		schedule();
		try {
			return await audio.preview(id, line);
		} finally {
			if (token === playback) {
				speaking = false;
				schedule();
			}
		}
	}
	const viper = rigged.root.getObjectByName('lead viper');
	const oldViper = original.root.getObjectByName('lead viper');
	const restingHead = rigged.root.getObjectByName('Head')!;
	const focus = new Vector3();
	let pose: StudyPose = 'idle';
	let atImpact = false;
	let nextTick = 0;
	let lastTime = 0;
	let frame = 0;
	let yaw = shots.idle.front;
	let angle = yaw;
	let pitch = 0.075;
	let zoom = 1;
	let panX = 0;
	let panY = 0;
	let lens: StudyView = 'front';
	const previous = new Vector3();
	let height = 0;
	let startHeight = 0;
	let changeAt = -Infinity;

	// Step both models through the exact same game inputs. Slow the wind-up,
	// then hold the first active frame for inspection from any angle.
	function tick() {
		match.clock = 2 * FPS; // Never leave the study for a round timeout.
		const [actor, opponent] = match.fighters;
		step(match, [input, neutral()]);
		if (pose !== 'idle' && pose !== 'rest') {
			input[pose] = false;
			// Counter guards are active immediately. Give the arms time to
			// settle in the guard before freezing their first active beat.
			const stop = actor.move?.counter
				? Math.floor(actor.move.active / 2)
				: (actor.move?.startup ?? 0);
			atImpact = actor.action === pose && actor.age >= stop;
			if (atImpact && (pose === 'weapon' || pose === 'special')) void audio.previewGesture();
		}
		const shot = director.frame(match, true);
		const mouth = audio.previewMouth;
		for (const model of [rigged, original]) {
			model.pose(actor, 1, opponent);
			model.animateFace(match, shot, 0, mouth);
		}
		if (pose === 'rest') rest();
	}

	function schedule() {
		if (!frame) frame = requestAnimationFrame(draw);
	}
	function draw(now: number) {
		frame = 0;
		if (!canvas.clientWidth || !canvas.clientHeight) return;
		const dt = Math.min(0.08, (now - lastTime) / 1000);
		lastTime = now;
		if (pose !== 'rest' && !atImpact && !(pose === 'idle' && reduce.matches)) {
			nextTick += dt * FPS * (pose === 'idle' ? 1 : 0.33);
			while (nextTick >= 1 && !atImpact) {
				tick();
				nextTick--;
			}
			if (!atImpact) schedule();
		}
		// Reduced motion holds the body still but a requested line should
		// still move the lips. Draw the silent frame after stop, too.
		if (reduce.matches && pose === 'idle') {
			const shot = director.frame(match, true),
				mouth = audio.previewMouth;
			rigged.animateFace(match, shot, 0, mouth);
			original.animateFace(match, shot, 0, mouth);
			if (speaking) schedule();
		}
		const difference = Math.atan2(Math.sin(yaw - angle), Math.cos(yaw - angle));
		if (reduce.matches || Math.abs(difference) < 0.002) angle = yaw;
		else {
			angle += difference * (1 - Math.exp(-dt * 13));
			schedule();
		}

		const shot = shots[pose];
		const lift = match.fighters[0].y;
		// The snake's full side profile is almost twice as wide as a guard.
		// Project that reach onto the dial as the camera turns.
		let width = shot.width;
		if (king && pose === 'special')
			width = Math.max(2.35, width * Math.abs(Math.cos(angle)) + 0.72);
		if (id === 'ezhdeha' && pose === 'idle') width -= 0.58 * Math.sin(angle) ** 2;
		// The same leg and head anchors serve every fighter. Include the
		// height of a leap and leave the full length of drawn weapons in shot.
		let field = Math.max(
			shot.height * scale + lift + (creature ? 0.24 : 0),
			(width * (pose === 'weapon' ? 1 : scale) + (creature ? 0.4 : 0)) / camera.aspect
		);
		focus.set(shot.x, shot.y * scale + lift * 0.5 + (creature ? 0.09 : 0), 0);
		if (lens === 'face') {
			field = Math.max(king ? 0.71 : 0.65, 0.67 / camera.aspect) * scale * (creature ? 1.32 : 1);
			const target = pose === 'rest' ? restingHead : head;
			turntable.worldToLocal(target.getWorldPosition(focus)).sub(rigged.root.position);
			focus.y += lift;
		} else if (lens === 'hand') {
			field = Math.max(0.54, 0.59 / camera.aspect) * scale * (creature ? 1.18 : 1);
			// Follow the centre of the working palm. The royal cups stay in
			// the other hand during a strike.
			const hand =
				pose === 'rest' || pose === 'weapon' || (pose === 'punch' && !carriesCup) ? rear : lead;
			hand.localToWorld(focus.set(0, -8, 1.5));
			turntable.worldToLocal(focus).sub(rigged.root.position);
			focus.y += lift;
		} else if (lens === 'viper') {
			const snake = original.root.visible ? oldViper : viper;
			if (snake) {
				field = Math.max(0.49, 0.56 / camera.aspect);
				snake.localToWorld(focus.set(8, -3, 0));
				turntable.worldToLocal(focus).sub(rigged.root.position);
			}
		}
		height = field / zoom;
		if (now - changeAt < 350 && !reduce.matches) {
			const ratio = MathUtils.smoothstep(now - changeAt, 0, 350);
			focus.lerp(previous, 1 - ratio);
			height = MathUtils.lerp(startHeight, height, ratio);
			schedule();
		}
		const distance = (height * 0.5) / Math.tan(MathUtils.degToRad(camera.fov / 2));
		turntable.rotation.y = -angle;
		rigged.root.position.set(-focus.x, lift, -focus.z);
		original.root.position.copy(rigged.root.position);
		const y = focus.y + panY;
		camera.position.set(panX, y + Math.sin(pitch) * distance, Math.cos(pitch) * distance);
		camera.lookAt(panX, y, 0);
		for (const { mark, joint } of feet) {
			joint.getWorldPosition(mark.position);
			mark.scale.setScalar(0.19 * (1 - MathUtils.smoothstep(mark.position.y, 0.1, 0.34)));
			mark.position.y = 0;
		}
		renderer.render(scene, camera);
	}

	function view(mode: StudyView) {
		startHeight = height;
		previous.copy(focus);
		if (height > 0) changeAt = performance.now();
		lens = mode;
		let quarter = Math.PI / 4;
		if (pose === 'special' && king) quarter = 0.37;
		// Look past the hammer to see Kaveh's eyes during his counter.
		if (pose === 'special' && id === 'kaveh') quarter = -Math.PI / 4;
		yaw = shots[pose].front + (mode === 'quarter' ? -quarter : mode === 'back' ? Math.PI : 0);
		pitch = lens === 'face' ? 0 : 0.075;
		if (lens === 'face' && pose === 'idle') [yaw, pitch] = faceAngles[id] ?? faceAngle;
		if (lens === 'viper') yaw = pose === 'rest' ? 0.04 : 0.65;
		if (lens === 'hand' && pose !== 'rest') {
			const thrust = (pose === 'punch' && !carriesCup) || pose === 'weapon';
			yaw = king ? (thrust ? 0.94 : 2.35) : thrust ? 0.43 : 1.75;
		}
		zoom = 1;
		panX = panY = 0;
		schedule();
	}
	function select(mode: StudyPose) {
		if (mode === 'weapon' || mode === 'special') audio.prepareGesture(id);
		else audio.stopPreview();
		// Re-enter from neutral, including when replaying the same strike.
		match = start();
		match.phase = 'fight';
		Object.assign(input, neutral());
		pose = mode;
		atImpact = false;
		nextTick = 0;
		tick();
		if (mode !== 'idle' && mode !== 'rest') {
			input[mode] = true;
			if (reduce.matches) for (let i = 0; i < 30 && !atImpact; i++) tick();
		}
		const front = mode === 'idle' || mode === 'rest' || (mode === 'special' && id === 'kaveh');
		view(front ? 'front' : 'quarter');
		return lens;
	}
	function compare(previous: boolean) {
		rigged.root.visible = !previous;
		original.root.visible = previous;
		schedule();
	}
	function resize() {
		const w = Math.max(1, canvas.clientWidth);
		const h = Math.max(1, canvas.clientHeight);
		const ratio = Math.min(devicePixelRatio, 2, Math.sqrt(2600000 / (w * h)));
		renderer.setSize(Math.round(w * ratio), Math.round(h * ratio), false);
		camera.aspect = w / h;
		camera.updateProjectionMatrix();
		schedule();
	}

	function magnify(factor: number) {
		const detail = lens === 'hand' || lens === 'face' || lens === 'viper';
		zoom = MathUtils.clamp(zoom * factor, detail ? 0.38 : 0.86, detail ? 1.8 : 4.6);
		if (zoom <= 1) panX = panY = 0;
		schedule();
	}
	function drag(dx: number, dy: number, pan = false) {
		if (pan) panX = MathUtils.clamp(panX - (dx * 2) / zoom, -1, 1);
		else yaw -= dx * Math.PI;
		if (zoom > 1 || pan) panY = MathUtils.clamp(panY + (dy * 2) / zoom, -1, 1);
		else pitch = MathUtils.clamp(pitch + dy, -0.2, 0.7);
		onOrbit();
		schedule();
	}
	const points = new Map<number, PointerEvent>();
	const abort = new AbortController();
	const listener = { signal: abort.signal };
	canvas.addEventListener(
		'pointerdown',
		(e) => {
			canvas.setPointerCapture(e.pointerId);
			points.set(e.pointerId, e);
		},
		listener
	);
	canvas.addEventListener(
		'pointermove',
		(e) => {
			const prev = points.get(e.pointerId);
			if (!prev) return;
			points.set(e.pointerId, e);
			const size = Math.min(canvas.clientWidth, canvas.clientHeight);
			if (points.size === 1) {
				drag((e.clientX - prev.clientX) / size, (e.clientY - prev.clientY) / size, e.shiftKey);
			} else {
				const other = [...points.values()].find((p) => p.pointerId !== e.pointerId)!;
				const gap = (p: PointerEvent) =>
					Math.max(1, Math.hypot(p.clientX - other.clientX, p.clientY - other.clientY));
				magnify(gap(e) / gap(prev));
				drag(
					(e.clientX - prev.clientX) / (2 * size),
					(e.clientY - prev.clientY) / (2 * size),
					true
				);
			}
		},
		listener
	);
	canvas.addEventListener('lostpointercapture', (e) => points.delete(e.pointerId), listener);
	canvas.addEventListener(
		'wheel',
		(e) => {
			e.preventDefault();
			magnify(Math.exp(-MathUtils.clamp(e.deltaY, -120, 120) * 0.002));
		},
		{ ...listener, passive: false }
	);
	reduce.addEventListener('change', schedule, listener);
	const observer = new ResizeObserver(resize);
	observer.observe(canvas);
	select('idle');
	resize();
	return {
		speak,
		stop,
		compare,
		select,
		view,
		drag,
		magnify,
		dispose() {
			stop();
			audio.dispose();
			cancelAnimationFrame(frame);
			observer.disconnect();
			abort.abort();
			rigged.dispose();
			original.dispose();
			floor.dispose();
			contact.dispose();
			contactMap.dispose();
			engraving.material.dispose();
			map.dispose();
			key.shadow.dispose();
			renderer.dispose();
			renderer.forceContextLoss();
		}
	};
}
