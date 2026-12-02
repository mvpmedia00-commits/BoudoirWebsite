import type { APIRoute } from 'astro';
import { hasAdminAccess } from '../../../../../lib/access';
import { previewWidths } from '../../../../../lib/galleryImages';
import { portfolioStorage, readPortfolio } from '../../../../../lib/portfolioStorage';

export const prerender = false;

export const GET: APIRoute = async ({ params, cookies }) => {
	const id = params.id ?? '';
	const variant = params.width ?? 'original';
	const missing = () => new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } });
	if (!/^[a-f0-9-]{36}$/.test(id) || (variant !== 'original' && !previewWidths.some((width) => String(width) === variant))) return missing();
	try {
		const admin = hasAdminAccess(cookies);
		const published = await readPortfolio('published');
		const matches = (photo: { image: string }) => photo.image === `/api/portfolio/asset/${id}`;
		if (!published.photos.some(matches) && !(admin && (await readPortfolio('draft')).photos.some(matches))) return missing();
		const upstream = await portfolioStorage(`assets/${id}/${variant}`);
		if (!upstream.ok) return missing();
		return new Response(upstream.body, { headers: {
			'Content-Type': upstream.headers.get('content-type') ?? 'application/octet-stream',
			'Cache-Control': 'private, no-cache',
			'X-Content-Type-Options': 'nosniff'
		} });
	} catch {
		return new Response(null, { status: 502 });
	}
};
