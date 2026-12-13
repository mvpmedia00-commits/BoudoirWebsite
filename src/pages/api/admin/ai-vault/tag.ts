import type { APIRoute } from 'astro';
import { isAiArtId } from '../../../../lib/aiArt';
import { getAiArtCatalog } from '../../../../lib/aiArtCatalog';
import { hasImageAdminSession } from '../../../../lib/imageAdminAccess';
import { allowVaultWrite, isVaultTag, setItemTag, vaultActor } from '../../../../lib/aiVaultTags';
import { privateHeaders } from '../../../../lib/privateResponse';

export const prerender = false;

const json = (status: number, body: unknown) =>
	new Response(JSON.stringify(body), {
		status,
		headers: { ...privateHeaders, Vary: 'Cookie', 'Content-Type': 'application/json; charset=utf-8' }
	});

export const POST: APIRoute = async ({ request, cookies }) => {
	if (!hasImageAdminSession(cookies)) return json(404, { error: 'Not found' });
	if (!allowVaultWrite(`admin-tag:${vaultActor(cookies.get('mvp_image_admin')?.value)}`, 80, 60_000)) {
		return json(429, { error: 'Too many tags. Try again in a minute.' });
	}
	const raw = await request.text();
	if (raw.length > 400) return json(400, { error: 'Invalid tag' });
	let body: unknown;
	try {
		body = JSON.parse(raw);
	} catch {
		return json(400, { error: 'Invalid tag' });
	}
	if (!body || typeof body !== 'object') return json(400, { error: 'Invalid tag' });
	const row = body as Record<string, unknown>;
	const id = typeof row.id === 'string' ? row.id : '';
	const tag = typeof row.tag === 'string' ? row.tag : '';
	if (!isAiArtId(id) || !isVaultTag(tag) || typeof row.on !== 'boolean') return json(400, { error: 'Invalid tag' });
	const catalog = await getAiArtCatalog();
	if (!catalog.images.some((item) => item.id === id) && !catalog.videos.some((item) => item.id === id)) {
		return json(404, { error: 'Not found' });
	}
	try {
		await setItemTag(id, tag, row.on);
	} catch {
		return json(503, { error: 'The tag was not saved.' });
	}
	return json(200, { id, tag, on: row.on });
};
