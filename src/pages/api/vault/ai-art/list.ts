import type { APIRoute } from 'astro';
import { hasVaultAccess } from '../../../../lib/access';
import { AI_ART_VIDEO_PAGE } from '../../../../lib/aiArt';
import { aiArtImagePage, aiArtMixedPage, aiArtVideoPage, getAiArtCatalog } from '../../../../lib/aiArtCatalog';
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
	let offset = Number(url.searchParams.get('offset') ?? '0');
	if ((view !== 'images' && view !== 'videos' && view !== 'all') || !Number.isInteger(offset) || offset < 0 || offset > 100_000) {
		return denied();
	}
	let pagination;
	const requestedPage = url.searchParams.get('page');
	if (view === 'videos' && requestedPage !== null) {
		const catalog = await getAiArtCatalog();
		const pageCount = Math.max(1, Math.ceil(catalog.videos.length / AI_ART_VIDEO_PAGE));
		const parsed = Number(requestedPage);
		const page = Number.isSafeInteger(parsed) ? Math.min(pageCount, Math.max(1, parsed)) : 1;
		offset = (page - 1) * AI_ART_VIDEO_PAGE;
		pagination = { page, pageCount, imageTotal: (await aiArtImagePage(0)).total };
	}
	const page = view === 'videos' ? await aiArtVideoPage(offset) : view === 'all' ? await aiArtMixedPage(offset) : await aiArtImagePage(offset);
	return new Response(JSON.stringify({ view, ...page, ...pagination }), {
		headers: {
			...privateHeaders,
			Vary: 'Cookie',
			'Content-Type': 'application/json; charset=utf-8'
		}
	});
};
