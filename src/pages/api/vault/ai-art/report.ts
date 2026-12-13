import type { APIRoute } from 'astro';
import { hasVaultAccess } from '../../../../lib/access';
import { isAiArtId } from '../../../../lib/aiArt';
import { getAiArtCatalog } from '../../../../lib/aiArtCatalog';
import { aiVaultImagePermission, memberMayViewVideo } from '../../../../lib/aiArtReview';
import { allowVaultWrite, cleanReportNote, cleanReportReason, saveVaultReport, vaultActor } from '../../../../lib/aiVaultTags';
import { privateHeaders } from '../../../../lib/privateResponse';

export const prerender = false;

const json = (status: number, body: unknown) =>
	new Response(JSON.stringify(body), {
		status,
		headers: { ...privateHeaders, Vary: 'Cookie', 'Content-Type': 'application/json; charset=utf-8' }
	});

export const POST: APIRoute = async ({ request, cookies }) => {
	if (!hasVaultAccess(cookies)) return json(404, { error: 'Not found' });
	if (!allowVaultWrite(`report:${vaultActor(cookies.get('mvp_vault_access')?.value)}`, 8, 10 * 60_000)) {
		return json(429, { error: 'Too many reports. Try again later.' });
	}
	const raw = await request.text();
	if (raw.length > 2000) return json(400, { error: 'Invalid report' });
	let body: unknown;
	try {
		body = JSON.parse(raw);
	} catch {
		return json(400, { error: 'Invalid report' });
	}
	if (!body || typeof body !== 'object') return json(400, { error: 'Invalid report' });
	const row = body as Record<string, unknown>;
	const id = typeof row.id === 'string' ? row.id : '';
	const reason = cleanReportReason(row.reason ?? '');
	const note = cleanReportNote(row.note ?? '');
	if (!isAiArtId(id) || reason === null || note === null) return json(400, { error: 'Invalid report' });
	const catalog = await getAiArtCatalog();
	const image = catalog.images.find((item) => item.id === id);
	const video = catalog.videos.find((item) => item.id === id);
	let kind: 'image' | 'video';
	let filename: string;
	if (image) {
		if (!(await aiVaultImagePermission(image.filename))) return json(404, { error: 'Not found' });
		kind = 'image';
		filename = image.filename;
	} else if (video) {
		if (!(await memberMayViewVideo(video.id))) return json(404, { error: 'Not found' });
		kind = 'video';
		filename = video.filename;
	} else {
		return json(404, { error: 'Not found' });
	}
	try {
		await saveVaultReport({ itemId: id, kind, filename, reason, note, at: new Date().toISOString() });
	} catch {
		return json(503, { error: 'The report was not saved.' });
	}
	return json(200, { ok: true });
};
