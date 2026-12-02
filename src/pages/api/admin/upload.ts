import type { APIRoute } from 'astro';
import { BUNNY_CDN_BASE_URL, BUNNY_STORAGE_API_KEY, BUNNY_STORAGE_REGION, BUNNY_STORAGE_ZONE } from 'astro:env/server';
import { BunnyError, publicFailureDetail, uploadImageToBunny } from '../../../lib/bunnyUpload';
import { hasImageAdminSession, sameSiteRequest } from '../../../lib/imageAdminAccess';
import { MAX_UPLOAD_BYTES } from '../../../lib/imageSections';
import { json } from '../../../lib/privateResponse';

export const prerender = false;

export const POST: APIRoute = async ({ request, cookies, url }) => {
	console.error(
		`admin upload request ${url.pathname} content-length=${request.headers.get('content-length') ?? 'unknown'}`
	);
	if (!sameSiteRequest(request, url)) {
		console.error('admin upload failed: origin does not match this site');
		return json({ error: 'Request blocked.' }, 403);
	}
	if (!hasImageAdminSession(cookies)) {
		console.error('admin upload failed: missing or invalid session');
		return json({ error: 'Sign in required.' }, 401);
	}

	const zone = BUNNY_STORAGE_ZONE?.trim();
	const apiKey = BUNNY_STORAGE_API_KEY?.trim();
	const cdnBase = BUNNY_CDN_BASE_URL?.trim();
	if (!zone || !apiKey || !cdnBase) {
		return json({ error: 'Image upload is not configured on this server.' }, 503);
	}

	let form: FormData | null = null;
	try {
		form = await request.formData();
	} catch (error) {
		const detail = publicFailureDetail(error instanceof Error ? error.message : 'the body could not be read');
		console.error(`admin upload failed: could not read the form body (${detail})`);
		return json({ error: `Could not read the upload (${detail}).` }, 400);
	}
	const file = form.get('file');
	if (!(file instanceof File)) {
		console.error('admin upload failed: no file in the form');
		return json({ error: 'Choose an image file.' }, 400);
	}
	console.error(`admin upload file ${file.size} bytes type=${file.type || 'unknown'}`);
	if (file.size > MAX_UPLOAD_BYTES) {
		console.error(`admin upload failed: ${file.size} bytes exceeds ${MAX_UPLOAD_BYTES}`);
		return json({ error: 'That image is larger than 20 MB.' }, 413);
	}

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
		const message =
			error instanceof BunnyError
				? error.message
				: publicFailureDetail(error instanceof Error ? error.message : '') || 'Upload failed.';
		console.error(`admin upload failed: ${message}`);
		return json({ error: message }, 400);
	}
};
