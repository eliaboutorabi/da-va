import { TextureLoader } from 'three';
import { royalCape } from './royalCape';
import { fighterAsset } from './asset';
import type { FighterId } from '../game/types';
import { fittedCostume, loadScan } from './fitted';
import { loadRostam } from './rostam';
import { loadZahak } from './zahak';

export async function loadFitted(id: FighterId) {
	if (id === 'rostam') return loadRostam();
	if (id === 'zahak') return loadZahak();
	if (id === 'jamshid') {
		const [scan, map] = await Promise.all([
			loadScan(id),
			new TextureLoader().loadAsync(fighterAsset('models/jamshid-cape.webp'))
		]);
		return fittedCostume(scan, {
			name: id,
			textures: [map],
			mount(instance, body, spine) {
				return royalCape(instance, body, spine, map, 'Jamshid');
			}
		});
	}
	return fittedCostume(await loadScan(id), { name: id });
}
