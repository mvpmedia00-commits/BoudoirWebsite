import type { APIRoute } from 'astro';
import sharp from 'sharp';
import { aiArtWidth, isAiArtId } from '../../../../../../lib/aiArt';
import { getAiArtCatalog } from '../../../../../../lib/aiArtCatalog';
import { readAiVaultOriginal } from '../../../../../../lib/aiArtReview';
import { hasImageAdminSession } from '../../../../../../lib/imageAdminAccess';
import { privateHeaders } from '../../../../../../lib/privateResponse';

export const prerender = false;

const denied = () => new Response(null, { status: 404, headers: { ...privateHeaders, Vary: 'Cookie' } });

// Admin review thumbs. Members still use the vault route, which hides unapproved and removed files.
export const GET: APIRoute = async ({ params, cookies }) => {
	if (!hasImageAdminSession(cookies) || !isAiArtId(params.id)) return denied();
	const width = aiArtWidth(params.width);
	const item = (await getAiArtCatalog()).imageById.get(params.id);
	if (!item || !width) return denied();

	try {
		const bytes = await readAiVaultOriginal(item.filename);
		const resized = await sharp(bytes, { limitInputPixels: 65_000_000 })
			.autoOrient()
			.resize({ width, withoutEnlargement: true })
			.webp({ quality: 72 })
			.toBuffer();
		return new Response(new Uint8Array(resized), {
			headers: {
				'Cache-Control': 'private, max-age=3600',
				'X-Robots-Tag': 'noindex, nofollow',
				'X-Content-Type-Options': 'nosniff',
				Vary: 'Cookie',
				'Content-Type': 'image/webp',
				'Content-Length': String(resized.byteLength)
			}
		});
	} catch {
		return denied();
	}
};
