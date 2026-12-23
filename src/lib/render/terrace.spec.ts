import {
	CylinderGeometry,
	InstancedMesh,
	Matrix4,
	Mesh,
	ShaderMaterial,
	Texture,
	TextureLoader,
	Vector3
} from 'three';
import { afterEach, expect, test, vi } from 'vitest';
import { arenas } from '../game/arenas';
import { createMatch } from '../game/combat';
import { terrace } from './terrace';

afterEach(() => vi.restoreAllMocks());

test.each(arenas)('$id batches static trim while preserving the torch layout', (venue) => {
	vi.spyOn(TextureLoader.prototype, 'load').mockReturnValue(new Texture());
	const stage = terrace(venue);
	const match = createMatch('rostam', 'zahak');
	const batches = stage.root.children.filter((o): o is InstancedMesh => o instanceof InstancedMesh);
	const release = batches.map((batch) => vi.spyOn(batch, 'dispose'));
	try {
		stage.draw(match);
		const fires = stage.root.children.filter(
			(o) => o instanceof Mesh && o.material instanceof ShaderMaterial && o.material.uniforms.energy
		);
		expect(fires).toHaveLength(4);
		const trim = batches.filter((o) => o.visible);
		expect(trim.map((o) => o.count).sort((a, b) => a - b)).toEqual(
			venue.id === 'isfahan' ? [17, 28, 64] : venue.id === 'forge' ? [17, 64, 64] : [17, 64]
		);
		const prongs = trim.find((o) => o.geometry instanceof CylinderGeometry && o.count === 64)!;
		const matrix = new Matrix4();
		const position = new Vector3();
		const scale = new Vector3();
		for (let i = 0; i < prongs.count; i++) {
			prongs.getMatrixAt(i, matrix);
			position.setFromMatrixPosition(matrix);
			const torch = fires[Math.floor(i / 16)].position;
			expect(Math.hypot(position.x - torch.x, position.z - torch.z)).toBeCloseTo(0.174, 5);
			expect(scale.setFromMatrixScale(matrix).y).toBeCloseTo(1, 5);
		}

		// Animated rubble can swap materials and update only its own instance data.
		const before = trim.map((o) => o.instanceMatrix.version);
		match.fighters[0].action = 'super';
		match.fighters[0].progress = 0.5;
		stage.draw(match);
		expect(batches.filter((o) => o.visible)).toHaveLength(trim.length + 2);
		expect(trim.map((o) => o.instanceMatrix.version)).toEqual(before);
	} finally {
		stage.dispose();
	}
	for (const dispose of release) expect(dispose).toHaveBeenCalledTimes(1);
});
