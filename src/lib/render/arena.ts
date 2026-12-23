import {
	CanvasTexture,
	DirectionalLight,
	HemisphereLight,
	MathUtils,
	Mesh,
	MeshBasicMaterial,
	PCFShadowMap,
	PerspectiveCamera,
	PlaneGeometry,
	Scene,
	ShadowMaterial,
	Vector3,
	WebGLRenderer
} from 'three';
import type { GameEvent, Match } from '../game/types';
import { Effects } from './effects';
import { createFighter } from './fighter';
import { terrace } from './terrace';

function contactMap() {
	const image = document.createElement('canvas');
	image.width = image.height = 128;
	const ctx = image.getContext('2d')!;
	const falloff = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
	falloff.addColorStop(0, '#210f25');
	falloff.addColorStop(0.42, '#210f25ba');
	falloff.addColorStop(0.77, '#210f2533');
	falloff.addColorStop(1, '#210f2500');
	ctx.fillStyle = falloff;
	ctx.fillRect(0, 0, 128, 128);
	return new CanvasTexture(image);
}

export function createArena(
	canvas: HTMLCanvasElement,
	fx: HTMLCanvasElement,
	bg: HTMLElement,
	match: Match
) {
	const renderer = new WebGLRenderer({
		canvas,
		alpha: true,
		antialias: true,
		powerPreference: 'high-performance'
	});
	renderer.shadowMap.enabled = true;
	renderer.shadowMap.type = PCFShadowMap;
	const scene = new Scene();
	const camera = new PerspectiveCamera(28, 1, 0.1, 120);
	const key = new DirectionalLight(0xffe0b0, 2);
	key.position.set(4, 7, 4);
	key.castShadow = true;
	key.shadow.mapSize.set(1024, 1024);
	Object.assign(key.shadow.camera, { left: -5, right: 5, bottom: -5, top: 5, near: 0.1, far: 16 });
	key.shadow.camera.updateProjectionMatrix();
	key.shadow.normalBias = 0.014;
	key.shadow.bias = -0.0003;
	key.shadow.radius = 2;
	const rim = new DirectionalLight(0xffbc71, 2);
	rim.position.set(-3, 4, -4);
	const fill = new DirectionalLight(0xaccdff, 0.9);
	fill.position.set(-4, 3, 3);
	scene.add(new HemisphereLight(0xfff5ed, 0x9c80a7, 1.7), key, rim, fill);
	const stage = terrace();
	const plane = new PlaneGeometry(1, 1);
	// The front lip becomes visible on a tall screen when players separate.
	const plinth = new Mesh(plane, new MeshBasicMaterial({ color: 0x10172d }));
	plinth.position.set(0, -10, 4);
	plinth.scale.set(24, 20, 1);
	const shadow = new Mesh(
		plane,
		new ShadowMaterial({ color: 0x321632, opacity: 0.37, depthWrite: false })
	);
	shadow.rotation.x = -Math.PI / 2;
	shadow.scale.set(16, 7, 1);
	shadow.position.y = 0.001;
	shadow.receiveShadow = true;
	scene.add(stage.root, plinth, shadow);
	const shade = contactMap();
	const actors = match.fighters.map((f) => {
		const model = createFighter(f.id);
		const contact = new Mesh(
			plane,
			new MeshBasicMaterial({ map: shade, transparent: true, depthWrite: false })
		);
		contact.position.y = 0.002;
		contact.rotation.x = -Math.PI / 2;
		contact.renderOrder = 1;
		scene.add(model.root, contact);
		return { model, contact, id: f.id };
	});
	let effects = new Effects(fx);
	let width = 1,
		height = 1,
		budget = 1900000;
	let initial = true;
	function resize() {
		const w = Math.max(1, canvas.clientWidth),
			h = Math.max(1, canvas.clientHeight);
		const ratio = Math.min(window.devicePixelRatio || 1, Math.sqrt(budget / (w * h)));
		width = Math.max(1, Math.round(w * ratio));
		height = Math.max(1, Math.round(h * ratio));
		camera.aspect = width / height;
		camera.updateProjectionMatrix();
		if (canvas.width !== width || canvas.height !== height) renderer.setSize(width, height, false);
		if (fx.width !== width || fx.height !== height) {
			fx.width = width;
			fx.height = height;
		}
	}
	let current = match;
	const observer = new ResizeObserver(() => {
		// Updating a canvas's backing size clears it even if play is paused.
		const lastWidth = width,
			lastHeight = height;
		resize();
		if (lastWidth !== width || lastHeight !== height) {
			initial = true;
			draw(current, 0);
		}
	});
	observer.observe(canvas);
	resize();

	// Evaluate sustained frame times instead of reacting to a shader compile or tab switch.
	let samples = 0,
		elapsed = 0,
		fast = 0;
	function adapt(ms: number) {
		if (ms <= 0 || ms > 1000) return;
		samples++;
		elapsed += Math.min(ms, 100);
		if (elapsed < 1000) return;
		const mean = elapsed / samples;
		samples = elapsed = 0;
		fast = mean < 17.7 ? fast + 1 : 0;
		if (mean > 21 && shadow.visible) {
			shadow.visible = false;
			key.castShadow = false;
			renderer.shadowMap.enabled = false;
		} else if (mean > 21 && budget > 440000) {
			budget = Math.max(440000, Math.floor(Math.min(width * height, budget) * 0.72));
			resize();
		} else if (fast >= 6 && budget < 1900000) {
			fast = 0;
			budget = Math.min(1900000, Math.ceil(budget * 1.15));
			resize();
		}
	}
	const origin = new Vector3(),
		unit = new Vector3();
	const distanceFactor = 0.5 / Math.tan(MathUtils.degToRad(camera.fov / 2));
	const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
	let center = 0,
		view = 3.35,
		lift = 0,
		shake = 0,
		phase = 0,
		bgX = NaN,
		bgY = NaN;
	function draw(m: Match, dt: number) {
		current = m;
		adapt(dt);
		const ms = MathUtils.clamp(dt, 0, 80);
		const [a, b] = m.fighters;
		for (let i = 0; i < 2; i++) {
			const f = m.fighters[i],
				actor = actors[i];
			if (actor.id !== f.id) {
				scene.remove(actor.model.root);
				actor.model.dispose();
				actor.id = f.id;
				actor.model = createFighter(f.id);
				scene.add(actor.model.root);
			}
			actor.model.root.position.set(f.x, f.y, 0);
			actor.model.pose(f);
			actor.contact.position.x = f.x;
			actor.contact.scale.set(1.65 + f.y * 0.35, 0.85 + f.y * 0.35, 1);
			actor.contact.material.opacity = 0.62 / (1 + f.y * 2);
		}

		// Keep the ground visible during jumps by splitting the extra headroom
		// between a gentle upward track and a zoom out.
		const jump = Math.max(a.y, b.y, 0);
		const span = Math.abs(b.x - a.x);
		const framing = Math.max(3.35 + jump * 0.83, (span + 2.2) / camera.aspect);
		const target = (a.x + b.x) * 0.5;
		const track = initial ? 1 : 1 - Math.exp(-ms * 0.012);
		const widen = initial ? 1 : 1 - Math.exp(-ms * 0.022);
		center = MathUtils.lerp(center, target, track);
		view = MathUtils.lerp(view, framing, view < framing ? widen : track * 0.55);
		view = Math.max(view, (span + 1.65 + 2 * Math.abs(center - target)) / camera.aspect);
		lift = MathUtils.lerp(lift, jump * 0.43, jump * 0.43 > lift ? widen : track);
		initial = false;
		phase += ms * 0.105;
		const x = center + Math.sin(phase) * shake;
		const y = view * 0.31 + lift + Math.cos(phase * 1.36) * shake * 0.6;
		shake *= Math.exp(-ms * 0.021);
		const distance = view * distanceFactor;
		camera.position.set(x, y + 1, Math.sqrt(distance * distance - 1));
		camera.lookAt(x, y, 0);
		renderer.render(scene, camera);
		const parallaxX = Math.round(-x * 95),
			parallaxY = Math.round(lift * 220);
		if (parallaxX !== bgX || parallaxY !== bgY) {
			bgX = parallaxX;
			bgY = parallaxY;
			bg.style.transform = `translate3d(${bgX / 100}%,${bgY / 100}%,0) scale(1.1)`;
		}
		origin.set(0, 0, 0).project(camera);
		unit.set(1, 0, 0).project(camera);
		effects.draw(
			m,
			(origin.x + 1) * width * 0.5,
			(1 - origin.y) * height * 0.5,
			(unit.x - origin.x) * width * 0.5
		);
	}
	function event(e: GameEvent, m: Match) {
		effects.event(e, m);
		if (reduceMotion.matches) return;
		const power =
			e.type === 'ko'
				? 0.086
				: e.type === 'heavy'
					? 0.054
					: e.type === 'parry'
						? 0.036
						: e.type === 'hit'
							? 0.023
							: 0;
		if (power) {
			shake = Math.max(power, shake);
			phase = 1;
		}
	}
	function reset() {
		initial = true;
		shake = 0;
		effects = new Effects(fx);
	}
	function dispose() {
		observer.disconnect();
		for (const { model, contact } of actors) {
			model.dispose();
			contact.material.dispose();
		}
		stage.dispose();
		key.shadow.dispose();
		shadow.material.dispose();
		plinth.material.dispose();
		shade.dispose();
		plane.dispose();
		renderer.dispose();
		bg.style.transform = '';
	}
	return { draw, event, reset, dispose };
}
