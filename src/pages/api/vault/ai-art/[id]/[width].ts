import type { APIRoute } from 'astro';
import sharp from 'sharp';
import { hasVaultAccess } from '../../../../../lib/access';
import { aiArtWidth, isAiArtId } from '../../../../../lib/aiArt';
import { getAiArtCatalog } from '../../../../../lib/aiArtCatalog';
import { aiImageDigest, aiVaultImagePermission, readAiVaultOriginal } from '../../../../../lib/aiArtReview';
import { privateHeaders } from '../../../../../lib/privateResponse';

export const prerender = false;
const headers = { ...privateHeaders, Vary: 'Cookie' };
const denied = () => new Response(null, { status: 404, headers });

export const GET: APIRoute = async ({ params, cookies }) => {
	if (!hasVaultAccess(cookies)) return denied();
	const width = aiArtWidth(params.width);
	const item = isAiArtId(params.id) ? (await getAiArtCatalog()).imageById.get(params.id) : undefined;
	if (!item || !width) return denied();

	try {
		const permission = await aiVaultImagePermission(item.filename);
		if (!permission) return denied();
		const bytes = await readAiVaultOriginal(item.filename);
		// Replacing a Bunny file under the same name never inherits its approval.
		if (permission.digest && aiImageDigest(bytes) !== permission.digest) return denied();
		const resized = await sharp(bytes, { limitInputPixels: 65_000_000 })
			.autoOrient().resize({ width, withoutEnlargement: true })
			.webp({ quality: 78 }).toBuffer();
		return new Response(new Uint8Array(resized), {
			headers: { ...headers, 'Content-Type': 'image/webp', 'Content-Length': String(resized.byteLength) }
		});
	} catch {
		return denied();
	}
};
