import type { Group, Texture } from 'three';
import { fittedCostume, loadScan } from './fitted';

export async function loadRostam() {
	return fittedCostume(await loadScan('rostam'), { name: 'Rostam' });
}

export function rostamCostume(scene: Group, face: Texture, hands: Texture) {
	return fittedCostume({ scene, face, hands }, { name: 'Rostam' });
}
