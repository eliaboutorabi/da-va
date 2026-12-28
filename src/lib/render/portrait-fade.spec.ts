import {
	CustomBlending,
	Group,
	Mesh,
	MeshBasicMaterial,
	PerspectiveCamera,
	PlaneGeometry,
	Scene,
	ShaderMaterial,
	Vector3,
	type WebGLRenderer
} from 'three';
import { expect, test, vi } from 'vitest';
import { FIRST_INTRO_FRAMES, SUPER_FREEZE } from '../game/combat';
import { practicePair } from '../game/training';
import { Director } from './direction';
import { GroundShadow } from './ground-shadow';
import { portraitFade, portraitVisibility } from './portrait-fade';

test.each([0, 1] as const)('super by player %s fades the opponent in both directions', (side) => {
	const match = practicePair('rostam', 'zahak');
	const director = new Director();
	director.event({ type: 'super', side, x: match.fighters[side].x, y: 1 }, match);
	let previous = 1;
	for (let i = 0; i < SUPER_FREEZE + 14; i++, match.frame++) {
		const shot = director.frame(match, false);
		const visibility = portraitVisibility(shot, 1 - side, false);
		expect(Math.abs(visibility - previous)).toBeLessThan(0.18);
		if (i === 13) expect(visibility).toBe(0);
		expect(portraitVisibility(shot, side, false)).toBe(1);
		expect(portraitVisibility(shot, 1 - side, true)).toBe(1);
		expect(portraitVisibility(director.frame(match, true), 1 - side, false)).toBe(1);
		previous = visibility;
	}
	expect(previous).toBe(1);
});

test('the opening returns both players to view before the bell', () => {
	const match = practicePair('barbad', 'gordafarid');
	match.phase = 'ready';
	const director = new Director();
	let prior = 0;
	for (let i = Math.floor(FIRST_INTRO_FRAMES * 0.76); i <= FIRST_INTRO_FRAMES; i++) {
		match.frame = i;
		const shot = director.frame(match, false);
		const current = portraitVisibility(shot, 0, false);
		expect(current).toBeGreaterThanOrEqual(prior);
		expect(current - prior).toBeLessThan(0.085);
		expect(portraitVisibility(shot, 1, false)).toBe(1);
		prior = current;
	}
	expect(prior).toBe(1);
});

test('only partial coverage uses a depth pass and the original draw state is restored', () => {
	const plane = new PlaneGeometry();
	const body = new Mesh(plane, new MeshBasicMaterial());
	const root = new Group();
	root.renderOrder = 2;
	const contact = new GroundShadow(plane);
	const signal = new Vector3(1, 12, 0.8);
	const halo = new Mesh(
		plane,
		new ShaderMaterial({
			transparent: true,
			uniforms: { chargeSignal: { value: signal } }
		})
	);
	halo.name = 'full meter';
	root.add(body, halo);
	const { material } = body;
	const { blending, blendAlpha } = material;
	const before = vi.fn();
	material.onBeforeRender = before;
	const renderBufferDirect = vi.fn(() => {
		expect(material.colorWrite).toBe(false);
		expect(material.depthWrite).toBe(true);
	});
	const draw = () =>
		material.onBeforeRender(
			{ renderBufferDirect } as unknown as WebGLRenderer,
			new Scene(),
			new PerspectiveCamera(),
			plane,
			body,
			root
		);
	const fade = portraitFade(root, contact);
	contact.track(root, 0, 0);
	fade(1);
	draw();
	expect(before).toHaveBeenCalledOnce();
	fade(0.5);
	expect(root.visible && contact.visible).toBe(true);
	expect(root.renderOrder).toBeGreaterThan(2);
	expect(signal.toArray()).toEqual([0.5, 12, 0.4]);
	expect((contact.material.uniforms.weight.value as Vector3).z).toBe(0.5);
	expect(material.blending).toBe(CustomBlending);
	expect(material.blendAlpha).toBe(0.5);
	draw();
	expect(renderBufferDirect).toHaveBeenCalledOnce();
	expect(material.colorWrite).toBe(true);
	fade(0);
	expect(root.visible || contact.visible).toBe(false);
	fade(0.2);
	fade(1);
	expect(root.visible && contact.visible).toBe(true);
	draw();
	expect(before).toHaveBeenCalledTimes(2);
	expect(renderBufferDirect).toHaveBeenCalledOnce();
	expect(material).toMatchObject({ blending, blendAlpha });
	expect(root.renderOrder).toBe(2);
	plane.dispose();
	material.dispose();
	halo.material.dispose();
	contact.material.dispose();
});
