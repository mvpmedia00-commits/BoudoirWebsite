import type { APIRoute } from 'astro';
import sharp from 'sharp';
import { BUNNY_STORAGE_ORIGIN } from '../../../../../data/siteMedia';
import { previewWidths } from '../../../../../lib/galleryImages';
import { hasVaultAccess, hasAdminAccess } from '../../../../../lib/access';
import { builtInImages, freeBuiltInImageKeys } from '../../../../../lib/portfolioData';

export const prerender = false;

export const GET: APIRoute = async ({ params, cookies }) => {
	const key = params.key ?? '';
	const url = builtInImages.get(key);
	const free = freeBuiltInImageKeys.has(key);
	if (!free && !hasVaultAccess(cookies) && !hasAdminAccess(cookies)) {
		return new Response(null, { status: 404, headers: { 'Cache-Control': 'private, no-store' } });
	}
	const width = previewWidths.find((value) => String(value) === params.width);
	if (!url?.startsWith(BUNNY_STORAGE_ORIGIN + '/') || !width) return new Response(null, { status: 404 });

	try {
		const upstream = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(12000) });
		if (!upstream.ok || !upstream.body) throw new Error('Image unavailable');
		const chunks: Uint8Array[] = [];
		const reader = upstream.body.getReader();
		let size = 0;
		try {
			for (;;) {
				const { value, done } = await reader.read();
				if (done) break;
				size += value.byteLength;
				if (size > 32 * 1024 * 1024) throw new Error('Image exceeds processing limit');
				chunks.push(value);
			}
		} finally {
			await reader.cancel();
		}
		const bytes = await sharp(Buffer.concat(chunks), { limitInputPixels: 65_000_000 })
			.autoOrient().resize({ width, withoutEnlargement: true }).webp({ quality: 78 }).toBuffer();
		return new Response(new Uint8Array(bytes), { headers: {
			'Content-Type': 'image/webp',
			'Cache-Control': free ? 'public, max-age=86400' : 'private, no-store',
			...(free ? { 'Vercel-CDN-Cache-Control': 'public, s-maxage=2592000, stale-while-revalidate=86400' } : {})
		} });
	} catch {
		return new Response(null, { status: 302, headers: { Location: url, 'Cache-Control': 'private, no-store' } });
	}
};
