import { error } from '@sveltejs/kit';
import { ids } from '../../lib/game/types';
import type { EntryGenerator, PageLoad } from './$types';

// Publish a complete set of /<fighter>/index.html files on GitHub Pages.
export const trailingSlash = 'always';
export const entries: EntryGenerator = () => ids.map((fighter) => ({ fighter }));

export const load: PageLoad = ({ params }) => {
	const id = ids.find((fighter) => fighter === params.fighter);
	if (!id) error(404, 'این مبارز پیدا نشد.');
	return { id };
};
