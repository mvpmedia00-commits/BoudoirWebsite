import type { APIRoute } from 'astro';
import sharp from 'sharp';
import { BUNNY_STORAGE_ORIGIN } from '../../../../../../data/siteMedia';
import { hasAdultAccess } from '../../../../../../lib/access';
import { VAULT_TEASER_LIMIT, vaultTeaserPhotos } from '../../../../../../lib/portfolioData';
import { portfolioStorage } from '../../../../../../lib/portfolioStorage';

export const prerender = false;

const missing = () => new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } });
const MAX_BYTES = 24 * 1024 * 1024;

export const GET: APIRoute = async ({ params, cookies }) => {
	const { mode, category = '', position = '' } = params;
	if (mode !== 'safe' && mode !== 'explicit') return missing();
	if (mode === 'explicit' && !hasAdultAccess(cookies)) return missing();
	const index = Number(position) - 1;
	if (!Number.isInteger(index) || index < 0 || index >= VAULT_TEASER_LIMIT) return missing();
	const photo = vaultTeaserPhotos(category, mode)[index];
	if (!photo) return missing();

	try {
		const privateAsset = photo.image.match(/^\/api\/portfolio\/asset\/([a-f0-9-]{36})$/);
		const upstream = privateAsset
			? await portfolioStorage(`assets/${privateAsset[1]}/320`)
			: photo.image.startsWith(BUNNY_STORAGE_ORIGIN + '/')
				? await fetch(photo.image, { redirect: 'error', signal: AbortSignal.timeout(8000) })
				: null;
		if (!upstream?.ok || !upstream.body) return missing();
		const reader = upstream.body.getReader();
		const chunks: Uint8Array[] = [];
		let size = 0;
		try {
			for (;;) {
				const { done, value } = await reader.read();
				if (done) break;
				size += value.byteLength;
				if (size > MAX_BYTES) return missing();
				chunks.push(value);
			}
		} finally {
			await reader.cancel();
		}
		// Destroy the detail and bake in the veil before serving anything to the browser.
		const lowDetail = await sharp(Buffer.concat(chunks), { limitInputPixels: 65_000_000 })
			.autoOrient().resize(24, 30, { fit: 'inside' }).flatten({ background: '#000' }).png().toBuffer();
		const image = await sharp(lowDetail).resize(240, 300, { fit: 'inside' }).blur(5).linear(0.10)
			.webp({ lossless: true }).toBuffer();
		return new Response(new Uint8Array(image), { headers: {
			'Content-Type': 'image/webp',
			'Cache-Control': mode === 'safe' ? 'public, max-age=900' : 'private, no-store',
			'X-Content-Type-Options': 'nosniff'
		} });
	} catch {
		return missing();
	}
};
