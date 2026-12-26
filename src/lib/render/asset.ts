import { ids } from '../game/types';

// The menu and every studio share the same assets. The deployment prefix can
// be nested, and a studio URL can arrive with or without a trailing slash.
export function fighterAsset(file: string) {
	const base = new URL(document.baseURI);
	const path = base.pathname.replace(/\/$/, '');
	if (ids.some((id) => path.endsWith('/' + id))) {
		base.pathname = path.slice(0, path.lastIndexOf('/') + 1);
	}
	return new URL(file, base).href;
}
