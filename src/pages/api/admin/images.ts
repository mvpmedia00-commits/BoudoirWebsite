import type { APIRoute } from 'astro';
import { GithubError, commitImageDocument } from '../../../lib/githubImages';
import { ImageContentError, normalizeImageDocument } from '../../../lib/imageContent';
import { hasImageAdminSession, sameSiteRequest } from '../../../lib/imageAdminAccess';
import { json } from '../../../lib/privateResponse';

export const prerender = false;

export const PUT: APIRoute = async ({ request, cookies, url }) => {
	if (!sameSiteRequest(request, url)) return json({ error: 'Request blocked.' }, 403);
	if (!hasImageAdminSession(cookies)) return json({ error: 'Sign in required.' }, 401);

	const length = Number(request.headers.get('content-length') || '0');
	if (Number.isFinite(length) && length > 1_500_000) return json({ error: 'That update is too large.' }, 413);

	let body: unknown;
	try {
		body = await request.json();
	} catch {
		return json({ error: 'The image update could not be read.' }, 400);
	}

	try {
		const document = normalizeImageDocument(body);
		const result = await commitImageDocument(document);
		return json({ ok: true, unchanged: result.unchanged, document });
	} catch (error) {
		if (error instanceof ImageContentError) return json({ error: error.message }, 400);
		if (error instanceof GithubError) return json({ error: error.message }, 502);
		console.error('Image save failed');
		return json({ error: 'The image file could not be saved.' }, 500);
	}
};
