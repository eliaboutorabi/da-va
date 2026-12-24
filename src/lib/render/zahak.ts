import { TextureLoader, type Texture } from 'three';
import { fighterAsset } from './asset';
import { fittedCostume, loadScan, type Scan } from './fitted';
import { royalCape } from './royalCape';
import { loadVipers } from './vipers';

export async function loadZahak() {
	const [scan, vipers, velvet] = await Promise.all([
		loadScan('zahak'),
		loadVipers(),
		new TextureLoader().loadAsync(fighterAsset('models/zahak-cape.webp'))
	]);
	return zahakCostume(scan, vipers, velvet);
}

export function zahakCostume(
	scan: Scan,
	makeVipers: Awaited<ReturnType<typeof loadVipers>>,
	velvet: Texture
) {
	return fittedCostume(scan, {
		name: 'Zahak',
		textures: [velvet],
		mount(instance, body, spine) {
			const vipers = makeVipers(body);
			const cape = royalCape(instance, body, spine, velvet);
			return {
				vipers,
				sync: cape.sync,
				rest() {
					vipers.rest();
					cape.rest();
				},
				dispose() {
					vipers.dispose();
					cape.dispose();
				}
			};
		}
	});
}
