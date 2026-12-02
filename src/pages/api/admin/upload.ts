import type { APIRoute } from 'astro';
import { BUNNY_CDN_BASE_URL, BUNNY_STORAGE_API_KEY, BUNNY_STORAGE_REGION, BUNNY_STORAGE_ZONE } from 'astro:env/server';
import { BunnyError, uploadImageToBunny } from '../../../lib/bunnyUpload';
import { hasImageAdminSession, sameSiteRequest } from '../../../lib/imageAdminAccess';
import { MAX_UPLOAD_BYTES } from '../../../lib/imageSections';
import { json } from '../../../lib/privateResponse';

export const prerender = false;

export const POST: APIRoute = async ({ request, cookies, url }) => {
	if (!sameSiteRequest(request, url)) return json({ error: 'Request blocked.' }, 403);
	if (!hasImageAdminSession(cookies)) return json({ error: 'Sign in required.' }, 401);

	const zone = BUNNY_STORAGE_ZONE?.trim();
	const apiKey = BUNNY_STORAGE_API_KEY?.trim();
	const cdnBase = BUNNY_CDN_BASE_URL?.trim();
	if (!zone || !apiKey || !cdnBase) {
		return json({ error: 'Image upload is not configured on this server.' }, 503);
	}

	const form = await request.formData().catch(() => null);
	const file = form?.get('file');
	if (!(file instanceof File)) return json({ error: 'Choose an image file.' }, 400);
	if (file.size > MAX_UPLOAD_BYTES) return json({ error: 'That image is larger than 20 MB.' }, 413);

	try {
		const bytes = new Uint8Array(await file.arrayBuffer());
		const saved = await uploadImageToBunny({
			zone,
			apiKey,
			region: BUNNY_STORAGE_REGION,
			cdnBase,
			filename: file.name || 'image',
			bytes,
			declaredType: file.type
		});
		return json({ url: saved.url });
	} catch (error) {
		if (!(error instanceof BunnyError)) console.error('Image upload failed');
		const message = error instanceof BunnyError ? error.message : 'Upload failed.';
		return json({ error: message }, 400);
	}
};
