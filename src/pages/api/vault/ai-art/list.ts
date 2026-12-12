import type { APIRoute } from 'astro';
import { hasVaultAccess } from '../../../../lib/access';
import { aiArtImagePage, aiArtVideoPage } from '../../../../lib/aiArtCatalog';
import { privateHeaders } from '../../../../lib/privateResponse';

export const prerender = false;

const denied = () =>
	new Response(null, {
		status: 404,
		headers: { ...privateHeaders, Vary: 'Cookie' }
	});

export const GET: APIRoute = async ({ url, cookies }) => {
	if (!hasVaultAccess(cookies)) return denied();
	const view = url.searchParams.get('view');
	const offset = Number(url.searchParams.get('offset') ?? '0');
	if ((view !== 'images' && view !== 'videos') || !Number.isInteger(offset) || offset < 0 || offset > 100_000) {
		return denied();
	}
	const page = view === 'videos' ? await aiArtVideoPage(offset) : await aiArtImagePage(offset);
	return new Response(JSON.stringify({ view, ...page }), {
		headers: {
			...privateHeaders,
			Vary: 'Cookie',
			'Content-Type': 'application/json; charset=utf-8'
		}
	});
};
