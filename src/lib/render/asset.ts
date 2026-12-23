// The game and the turntable can both be served under a Pages subdirectory.
export function fighterAsset(file: string) {
	const base = new URL(document.baseURI);
	if (/\/rostam\/?$/.test(base.pathname)) base.pathname = base.pathname.replace(/rostam\/?$/, '');
	return new URL(file, base).href;
}
