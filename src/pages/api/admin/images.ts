import type { APIRoute } from 'astro';
import { BUNNY_CDN_BASE_URL } from 'astro:env/server';
import { siteImages } from '../../../lib/siteImages';
import { GithubError, commitImageDocument } from '../../../lib/githubImages';
import { ImageContentError, normalizeImageDocument } from '../../../lib/imageContent';
import { hasImageAdminSession, sameSiteRequest } from '../../../lib/imageAdminAccess';
import { json } from '../../../lib/privateResponse';

export const prerender = false;

// Existing manifest origins remain supported; new remote media must be on the
// configured CDN. This validation applies to writes, not to existing builds.
const allowedOrigins = () => {
	const allowed = new Set<string>();
	const add = (value?: string) => {
		if (!value) return;
		try {
			const url = new URL(value);
			if (url.protocol === 'https:' && !url.username && !url.password) allowed.add(url.origin);
		} catch { /* local asset or invalid configuration */ }
	};
	for (const section of Object.values(siteImages.sections)) {
		for (const image of section.images) { add(image.src); add(image.poster); }
	}
	add(BUNNY_CDN_BASE_URL);
	return allowed;
};

function assertMediaOrigins(document: ReturnType<typeof normalizeImageDocument>) {
	const allowed = allowedOrigins();
	const local = new Set(Object.values(siteImages.sections).flatMap(section =>
		section.images.flatMap(image => [image.src, image.poster].filter((value): value is string => Boolean(value && value.startsWith('/'))))
	));
	for (const section of Object.values(document.sections)) {
		for (const image of section.images) {
			for (const address of [image.src, image.poster]) {
				if (!address) continue;
				if (local.has(address)) continue;
				let origin = '';
				try { origin = new URL(address).origin; } catch { /* unapproved local path */ }
				if (!allowed.has(origin)) throw new ImageContentError('Use an existing local image or an approved media CDN address.');
			}
		}
	}
}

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
		const update = body as { document?: unknown; revision?: unknown } | null;
		if (!update || typeof update.revision !== 'string' || !/^[a-f0-9]{40}$/.test(update.revision)) {
			return json({ error: 'Reload the admin page before saving.' }, 409);
		}
		const document = normalizeImageDocument(update.document);
		assertMediaOrigins(document);
		const result = await commitImageDocument(document, update.revision);
		return json({ ok: true, unchanged: result.unchanged, revision: result.revision, document });
	} catch (error) {
		if (error instanceof ImageContentError) return json({ error: error.message }, 400);
		if (error instanceof GithubError) return json({ error: error.message }, 502);
		console.error('Image save failed');
		return json({ error: 'The image file could not be saved.' }, 500);
	}
};
