import {
	ConstantAlphaFactor,
	CustomBlending,
	Group,
	Mesh,
	OneMinusConstantAlphaFactor,
	ShaderMaterial,
	type GeometryGroup,
	type Material,
	type Object3D,
	type Vector3
} from 'three';
import { unit, type Shot } from './direction';
import type { GroundShadow } from './ground-shadow';

// Follow the lens in simulation time, including on its way back out.
// A pause or a reduced-motion wide shot always needs the complete pair.
export function portraitVisibility(
	shot: Pick<Shot, 'opening' | 'speaker' | 'zoom' | 'caster'>,
	index: number,
	paused: boolean
) {
	if (paused) return 1;
	// On the entrance pullback, restore the other fighter while still
	// near the edge of the frame, before they are in clear view.
	if (shot.opening && index !== shot.speaker) return unit((0.98 - shot.opening) / 0.43);
	// Both dolly tracks are already eased. Trim only the ends so the
	// extra depth pass is never spent on an imperceptible silhouette.
	return index === shot.caster ? 1 : 1 - unit((shot.zoom - 0.04) / 0.88);
}

// Blend only the nearest surface. Normal mesh transparency would show
// the back of the armour through the chest. Use the same geometry and
// vertex shader for depth, including fitted skin and animated faces.
const depthFirst: Material['onBeforeRender'] = function (
	this: Material,
	renderer,
	scene,
	camera,
	geometry,
	object,
	group
) {
	const color = this.colorWrite;
	this.colorWrite = false;
	try {
		// Three passes the geometry group through both calls, but types
		// the material callback's argument as a scene graph Group.
		renderer.renderBufferDirect(
			camera,
			scene,
			geometry,
			this,
			object,
			group as unknown as GeometryGroup
		);
	} finally {
		this.colorWrite = color;
	}
};

export function portraitFade(root: Group, contact: GroundShadow) {
	const groups: Object3D[] = [];
	const materials = new Set<Material>();
	const weight = contact.material.uniforms.weight.value as Vector3;
	let charge: Vector3 | undefined;
	root.traverse((part) => {
		if (part instanceof Group) groups.push(part as Object3D);
		if (!(part instanceof Mesh)) return;
		const { material } = part as Mesh;
		if (part.name === 'full meter' && material instanceof ShaderMaterial)
			charge = material.uniforms.chargeSignal.value as Vector3;
		for (const item of Array.isArray(material) ? material : [material])
			if (!item.transparent && item.depthWrite) materials.add(item);
	});
	const originals = [...materials].map((material) => {
		const { blending, blendSrc, blendDst, blendAlpha } = material;
		const onBeforeRender = material.onBeforeRender.bind(material);
		return { material, state: { onBeforeRender, blending, blendSrc, blendDst, blendAlpha } };
	});
	const order = groups.map((group) => group.renderOrder);
	let active = false;
	return (amount: number) => {
		const blending = amount > 0 && amount < 1;
		if (blending !== active) {
			// Draw after the other solids. Keep depth testing enabled so
			// a foreground hand still covers the receding silhouette.
			groups.forEach((part, i) => (part.renderOrder = blending ? 10 : order[i]));
			for (const { material, state } of originals) {
				if (blending) {
					material.onBeforeRender = depthFirst;
					material.blending = CustomBlending;
					material.blendSrc = ConstantAlphaFactor;
					material.blendDst = OneMinusConstantAlphaFactor;
				} else Object.assign(material, state);
			}
			active = blending;
		}
		root.visible = contact.visible = amount > 0;
		if (!blending) return;
		for (const { material } of originals) material.blendAlpha = amount;
		// These uniforms are refreshed by the glow and ground trackers
		// before every draw. Scale just the intensity, never the clock.
		if (charge) {
			charge.x *= amount;
			charge.z *= amount;
		}
		weight.multiplyScalar(amount);
	};
}
