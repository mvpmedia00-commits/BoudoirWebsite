import type { APIRoute } from 'astro';
import { BUNNY_STORAGE_API_KEY } from 'astro:env/server';
import { hasAiAdminPreview } from '../../../../../lib/aiArtAdminPreview';
import { hasVaultAccess } from '../../../../../lib/access';
import { hasImageAdminSession } from '../../../../../lib/imageAdminAccess';
import { AI_ART_VIDEO_FOLDER, aiArtStorageUrl, isAiArtId, safeMediaName } from '../../../../../lib/aiArt';
import { getAiArtCatalog } from '../../../../../lib/aiArtCatalog';
import { memberMayViewVideo } from '../../../../../lib/aiArtReview';
import { publicFailureDetail } from '../../../../../lib/bunnyUpload';
import { privateHeaders } from '../../../../../lib/privateResponse';

export const prerender = false;

const denied = () => new Response(null, { status: 404, headers: videoHeaders() });

function videoHeaders(extra?: HeadersInit) {
	return {
		...privateHeaders,
		Vary: 'Cookie',
		...extra
	};
}

// One range only. A full-file download of every video would blow the function
// response limit, so the player asks for byte ranges and this route streams
// each range through without buffering it.
function singleRange(header: string | null) {
	if (!header || !/^bytes=\d*-\d*$/.test(header) || header === 'bytes=-') return undefined;
	return header;
}

export const GET: APIRoute = async ({ params, request, cookies }) => {
	const admin = hasImageAdminSession(cookies);
	if (!isAiArtId(params.id) || (!hasVaultAccess(cookies) && !admin && !hasAiAdminPreview(cookies, 'video', params.id))) return denied();
	const item = (await getAiArtCatalog()).videoById.get(params.id);
	if (!item || !safeMediaName(item.filename, 'video')) return denied();
	if (!admin && !(await memberMayViewVideo(item.id))) return denied();

	const apiKey = BUNNY_STORAGE_API_KEY?.trim();
	if (!apiKey) {
		console.error('ai art video storage is not configured');
		return new Response(null, { status: 503, headers: videoHeaders() });
	}

	try {
		const range = singleRange(request.headers.get('range'));
		const upstream = await fetch(aiArtStorageUrl(`${AI_ART_VIDEO_FOLDER}/${item.filename}`), {
			headers: {
				AccessKey: apiKey,
				Accept: 'video/mp4',
				...(range ? { Range: range } : {})
			},
			redirect: 'error'
		});
		if (upstream.status === 401 || upstream.status === 403) {
			await upstream.body?.cancel();
			console.error(`ai art video storage rejected the API key (${upstream.status})`);
			return new Response(null, { status: 503, headers: videoHeaders() });
		}
		if ((upstream.status !== 200 && upstream.status !== 206) || !upstream.body) {
			await upstream.body?.cancel();
			console.error(`ai art video storage response ${upstream.status}`);
			return new Response(null, { status: 502, headers: videoHeaders() });
		}
		const length = upstream.headers.get('content-length');
		const contentRange = upstream.headers.get('content-range');
		return new Response(upstream.body, {
			status: upstream.status,
			headers: videoHeaders({
				'Content-Type': 'video/mp4',
				'Accept-Ranges': 'bytes',
				...(length && /^\d+$/.test(length) ? { 'Content-Length': length } : {}),
				...(contentRange && /^bytes \d+-\d+\/(\d+|\*)$/.test(contentRange) ? { 'Content-Range': contentRange } : {})
			})
		});
	} catch (error) {
		console.error(`ai art video failed: ${publicFailureDetail(error instanceof Error ? error.message : 'error')}`);
		return new Response(null, { status: 502, headers: videoHeaders() });
	}
};
