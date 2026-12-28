import type { Articulation } from '../articulation';
import { VICTORY_FRAMES, type Battle } from '../game/combat';
import { victoryLens } from './victory';
import type { Arena } from '../game/arenas';
import {
	CanvasTexture,
	DirectionalLight,
	HemisphereLight,
	MathUtils,
	Mesh,
	MeshBasicMaterial,
	PCFShadowMap,
	PointLight,
	Color,
	PerspectiveCamera,
	PlaneGeometry,
	Scene,
	ShadowMaterial,
	WebGLRenderer
} from 'three';
import type { FighterId, GameEvent, Match } from '../game/types';
import { ARENA_FOV, Director, lensDistance, unit as clampUnit } from './direction';
import { terrace } from './terrace';
import { Effects } from './effects';
import { createFighter, type Costume } from './fighter';
import { chargeRadiance } from './radiance';

type Costumes = Partial<Record<FighterId, Costume>>;

// A mirror match needs only one download. Either fighter can fall back
// independently if a model or its detail maps fail to load.
export async function loadCostume(roster: readonly FighterId[]): Promise<Costumes> {
	const query = new URLSearchParams(location.search);
	const costumes: Costumes = {};
	await Promise.all(
		[...new Set(roster)].map(async (id) => {
			if (query.get(id) === 'classic') return;
			try {
				costumes[id] = await (await import('./collection')).loadFitted(id);
			} catch (error) {
				console.warn(`Using the original ${id.charAt(0).toUpperCase() + id.slice(1)} model`, error);
			}
		})
	);
	return costumes;
}

function contactMap() {
	const image = document.createElement('canvas');
	image.width = image.height = 128;
	const ctx = image.getContext('2d')!;
	const falloff = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
	falloff.addColorStop(0, '#09080a');
	falloff.addColorStop(0.42, '#09080aba');
	falloff.addColorStop(0.77, '#09080a33');
	falloff.addColorStop(1, '#09080a00');
	ctx.fillStyle = falloff;
	ctx.fillRect(0, 0, 128, 128);
	return new CanvasTexture(image);
}

export function createArena(
	canvas: HTMLCanvasElement,
	fx: HTMLCanvasElement,
	bg: HTMLElement,
	match: Battle,
	place: Arena,
	costumes: Costumes = {}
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
	const camera = new PerspectiveCamera(ARENA_FOV, 1, 0.1, 120);
	const key = new DirectionalLight(place.sun, 2.1);
	key.position.set(2.5, 5, 4);
	key.castShadow = true;
	key.shadow.mapSize.set(1536, 1536);
	Object.assign(key.shadow.camera, { left: -5, right: 5, bottom: -5, top: 5, near: 0.1, far: 16 });
	key.shadow.camera.updateProjectionMatrix();
	key.shadow.normalBias = 0.008;
	key.shadow.bias = -0.0003;
	key.shadow.radius = 2;
	const rim = new DirectionalLight(place.rim, 4.2);
	rim.position.set(-1.5, 3, -5);
	const fill = new DirectionalLight(0x92c9ff, 1.08);
	fill.position.set(-4, 3, 3);
	const ambient = new HemisphereLight(place.sky, place.ground, 1.15);
	const flare = new PointLight(0xffcf97, 0, 4.75, 1.8);
	const sunset = new Color(place.rim);
	const tallScenery = place.id === 'persepolis' || place.id === 'forge';
	let director = new Director(tallScenery);
	scene.add(ambient, key, rim, fill, flare);
	const stage = terrace(place);
	const plane = new PlaneGeometry(1, 1);
	// The front lip becomes visible on a tall screen when players separate.
	const plinth = new Mesh(plane, new MeshBasicMaterial({ color: 0x10172d }));
	plinth.position.set(0, -10, 4);
	plinth.scale.set(24, 20, 1);
	const shadow = new Mesh(
		plane,
		new ShadowMaterial({ color: 0x06050a, opacity: 0.52, depthWrite: false })
	);
	shadow.rotation.x = -Math.PI / 2;
	shadow.scale.set(16, 7, 1);
	shadow.position.y = 0.001;
	shadow.receiveShadow = true;
	scene.add(stage.root, plinth, shadow);
	const shade = contactMap();
	const fighter = (id: FighterId) => createFighter(id, costumes[id]);
	const actors = match.fighters.map((f) => {
		const model = fighter(f.id);
		const contact = new Mesh(
			plane,
			new MeshBasicMaterial({ map: shade, transparent: true, depthWrite: false })
		);
		contact.position.y = 0.002;
		contact.rotation.x = -Math.PI / 2;
		contact.renderOrder = 1;
		scene.add(model.root, contact);
		return { model, contact, id: f.id, glow: chargeRadiance(f.id, model.root) };
	});
	const effects = new Effects(fx, place.id);
	scene.add(effects.root);
	let width = 1,
		height = 1,
		budget = 1900000;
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
	let paused = false;
	const observer = new ResizeObserver(() => {
		// Updating a canvas's backing size clears it even if play is paused.
		const lastWidth = width,
			lastHeight = height;
		resize();
		if (lastWidth !== width || lastHeight !== height) {
			draw(current, 0, undefined, paused);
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
	const distanceFactor = lensDistance;
	const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
	const touch = window.matchMedia('(pointer: coarse)');
	let shake = 0,
		strikeDirection = 1,
		phase = 0,
		bgX = NaN,
		bgY = NaN;
	function draw(m: Battle, dt: number, speech?: Articulation & { id: FighterId }, pause = false) {
		paused = pause;
		current = m;
		adapt(dt);
		const ms = MathUtils.clamp(dt, 0, 80);
		const [a, b] = m.fighters;
		const shot = director.frame(m, reduceMotion.matches, camera.aspect, touch.matches);
		for (let i = 0; i < 2; i++) {
			const f = m.fighters[i],
				actor = actors[i];
			if (actor.id !== f.id) {
				scene.remove(actor.model.root);
				actor.glow.dispose();
				actor.model.dispose();
				actor.id = f.id;
				actor.model = fighter(f.id);
				actor.glow = chargeRadiance(f.id, actor.model.root);
				scene.add(actor.model.root);
			}
			actor.model.root.visible = actor.contact.visible =
				paused ||
				((shot.opening < 0.93 || i === shot.speaker) && (shot.zoom < 0.86 || i === shot.caster));
			actor.model.root.position.set(f.x, f.y, 0);
			actor.model.pose(
				f,
				shot.intro < 1 ? clampUnit((shot.intro - (i === 0 ? 0 : 0.41)) / 0.55) : undefined,
				m.fighters[1 - i],
				shot.charging,
				shot.dodge
			);
			actor.model.animateFace(m, shot, i, speech?.id === f.id ? speech : undefined);
			actor.glow.draw(
				m.phase === 'fight' && f.meter >= 100 && f.action !== 'super',
				paused ? 0 : ms,
				reduceMotion.matches
			);
			actor.contact.position.x = f.x;
			actor.contact.scale.set(1.99 + f.y * 0.35, 0.85 + f.y * 0.35, 1);
			actor.contact.material.opacity = 0.97 / (1 + f.y * 2);
		}

		const { duel } = shot;
		const jump = Math.max(a.y, b.y, 0);
		const span = Math.abs(b.x - a.x);
		const target = (a.x + b.x) * 0.5;
		if (reduceMotion.matches) shake = 0;
		phase += ms * 0.105;
		let x =
			MathUtils.lerp(duel.x, shot.aimX, shot.weight) + strikeDirection * Math.sin(phase) * shake;
		let y =
			MathUtils.lerp(duel.y, shot.aimY, shot.weight) +
			0.09 * shot.crane +
			Math.cos(phase * 1.36) * shake * 0.52;
		shake *= Math.exp(-ms * 0.021);
		let distance =
			MathUtils.lerp(
				duel.size,
				shot.opening ? shot.size : Math.max(shot.size, 1.4 / camera.aspect),
				shot.weight
			) *
			distanceFactor *
			(1 + 0.085 * shot.crane);
		let yaw = MathUtils.lerp(duel.yaw, shot.yaw, shot.weight) - 0.1 * shot.crane;
		let elevation = MathUtils.lerp(duel.elevation, shot.elevation, shot.weight) + 0.47 * shot.crane;
		// A lens shift makes room for the menu without changing the simulation
		// or panning away from either fighter on the next gameplay frame.
		// Finish the camera move before the menu fades in. The victory
		// line plays over the same lens, with no cut when control returns.
		const crowning =
			m.phase === 'ko' &&
			m.winner !== null &&
			m.fighters[m.winner].wins >= 2 &&
			!reduceMotion.matches;
		const framingMenu =
			paused || m.phase === 'over'
				? 1
				: crowning
					? MathUtils.smoothstep(m.phaseFrame, VICTORY_FRAMES - 62, VICTORY_FRAMES - 4)
					: 0;
		if (framingMenu) {
			const stacked = canvas.clientWidth <= canvas.clientHeight;
			const panel = camera.aspect <= 1.4 ? 0.4 : 0.35;
			const subject = m.fighters[m.winner ?? 0];
			if (paused) {
				const field = stacked
					? Math.max((2.42 + jump) / 0.45, (span + 1.87) / camera.aspect)
					: Math.max(2.91 + jump, (span + 1.83) / (camera.aspect * (1 - panel)));
				x = target;
				y = 1.07 + jump / 2;
				distance = field * distanceFactor;
				yaw = 0;
				elevation = 0.49;
			} else {
				x = MathUtils.lerp(x, subject.x, framingMenu);
				const lens = victoryLens(subject.id, camera.aspect);
				y = MathUtils.lerp(y, lens.center, framingMenu);
				distance = MathUtils.lerp(distance, lens.field * distanceFactor, framingMenu);
				yaw = MathUtils.lerp(yaw, subject.facing * lens.yaw, framingMenu);
				elevation = MathUtils.lerp(elevation, lens.elevation, framingMenu);
			}
			camera.setViewOffset(
				width,
				height,
				stacked ? 0 : framingMenu * width * panel * 0.5 * (paused ? 1 : subject.facing),
				stacked ? framingMenu * height * 0.25 : 0,
				width,
				height
			);
		} else if (camera.view?.enabled) camera.clearViewOffset();
		const horiz = Math.sqrt(distance * distance - elevation * elevation);
		camera.position.set(x + horiz * Math.sin(yaw), y + elevation, horiz * Math.cos(yaw));
		camera.lookAt(x, y, 0);
		const gain = shot.power + 0.42 * shot.magic;
		const portrait = shot.opening;
		// Mirror the key and rim for the reverse angle. Reuse the combat
		// point light as a soft catchlight until the fighters face off.
		const side = shot.zoom ? Math.sign(shot.yaw) : shot.speaker === 0 ? 1 : -1;
		const quarter = portrait + shot.zoom * 0.63;
		key.position.set(
			MathUtils.lerp(2.5, side * 6.75, quarter),
			5 - quarter * 2,
			4 - portrait * 5.65
		);
		key.intensity =
			(place.id === 'isfahan' ? 2.23 : 2.06) - 0.98 * gain + 2.15 * portrait + 0.92 * shot.zoom;
		ambient.intensity = (place.id === 'isfahan' ? 1.21 : 0.91) - 0.4 * gain - 0.32 * portrait;
		fill.position.x = MathUtils.lerp(-4, -side * 5, quarter);
		rim.position.x = MathUtils.lerp(-1.5, -side * 5, quarter);
		rim.intensity = 4 + gain * 2.5 + quarter * 3.75;
		flare.color.set(portrait ? place.sun : shot.color);
		rim.color.copy(sunset).lerp(flare.color, gain * 0.85);
		flare.position.set(
			portrait ? shot.aimX : shot.lightX,
			portrait ? 1.9 : shot.lightY,
			0.93 - 0.2 * clampUnit(shot.burst)
		);
		flare.intensity =
			(shot.power * 4.1 + shot.magic * 2.6 + shot.burst * 2.6 + portrait * 0.35) *
			(reduceMotion.matches ? 0.48 : 1);
		stage.draw(m);
		effects.draw(m, shot, reduceMotion.matches, budget < 1000000, actors);
		renderer.render(scene, camera);
		// Distant scenery moves with the projected rear of the terrace.
		// Preserve the reverse angle used in the entrance close-ups.
		const parallaxX = Math.round(-x * 95 + yaw * MathUtils.lerp(2150, -1520, shot.weight));
		const parallaxY = Math.round(
			duel.lift * 220 +
				(0.68 - duel.elevation) * 390 * (1 - shot.weight) -
				shot.weight * 550 -
				shot.elevation * portrait * 1900 -
				shot.crane * 160
		);
		if (parallaxX !== bgX || parallaxY !== bgY || shot.weight) {
			bgX = parallaxX;
			bgY = parallaxY;
			bg.style.transform =
				'translate3d(' +
				bgX / 100 +
				'%,' +
				bgY / 100 +
				'%,0) scale(' +
				Math.max(
					1.1 + 0.41 * shot.weight - portrait * (shot.size - 1) * 0.24 - 0.035 * shot.crane,
					1.025 + Math.max(Math.abs(bgX), Math.abs(bgY)) / 5000
				) +
				')';
		}
		const grade = shot.weight * 0.48 + gain * 0.37 + 0.12 + 0.45 * portrait;
		bg.style.filter =
			'brightness(' +
			((place.id === 'isfahan' ? 1.12 : place.id === 'persepolis' ? 0.76 : 0.89) -
				0.65 * gain -
				portrait * 0.24) +
			') blur(' +
			(grade * 6 + (place.id === 'damavand' ? 0 : 0.63)) +
			'px)';
	}
	function event(e: GameEvent, m: Match) {
		director.event(e, m);
		effects.event(e, m);
		if (reduceMotion.matches || (e.type === 'parry' && e.action === 'dash')) return;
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
			strikeDirection = m.fighters[e.side].facing;
			phase = 1;
		}
	}
	function reset() {
		shake = 0;
		director = new Director(tallScenery);
		effects.reset();
		for (const actor of actors) actor.glow.reset();
	}
	function dispose() {
		observer.disconnect();
		for (const { model, contact, glow } of actors) {
			glow.dispose();
			model.dispose();
			contact.material.dispose();
		}
		stage.dispose();
		effects.dispose();
		key.shadow.dispose();
		shadow.material.dispose();
		plinth.material.dispose();
		shade.dispose();
		plane.dispose();
		renderer.dispose();
		bg.style.transform = '';
		bg.style.filter = '';
	}
	return { draw, event, reset, dispose };
}
