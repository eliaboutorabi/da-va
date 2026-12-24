// Preserve the Pages project path when opened from either turntable.
export function fighterAsset(file: string) {
	const base = new URL(document.baseURI);
	base.pathname = base.pathname.replace(/\/(?:rostam|zahak)\/?$/, '/');
	return new URL(file, base).href;
}
