import type { APIRoute } from 'astro';
import { BUNNY_STORAGE_API_KEY } from 'astro:env/server';
import sharp from 'sharp';
import { hasVaultAccess } from '../../../../../lib/access';
import { hasImageAdminSession } from '../../../../../lib/imageAdminAccess';
import { AI_ART_THUMB_FOLDER, aiArtStorageUrl, isAiArtId, safeMediaName } from '../../../../../lib/aiArt';
import { getAiArtCatalog } from '../../../../../lib/aiArtCatalog';
import { memberMayViewVideo } from '../../../../../lib/aiArtReview';
import { posterFilenameFor } from '../../../../../lib/aiArtParse';
import { publicFailureDetail, sniffImage } from '../../../../../lib/bunnyUpload';

export const prerender = false;

const MAX_BYTES = 4 * 1024 * 1024;
const POSTER_CACHE = 'private, max-age=31536000, immutable';
const PLACEHOLDER_CACHE = 'private, max-age=300';

const denied = () =>
	new Response(null, {
		status: 404,
		headers: {
			'Cache-Control': 'private, no-store',
			'X-Robots-Tag': 'noindex, nofollow',
			'X-Content-Type-Options': 'nosniff',
			Vary: 'Cookie'
		}
	});

function jpeg(bytes: Buffer, cache: string) {
	return new Response(new Uint8Array(bytes), {
		headers: {
			'Cache-Control': cache,
			'X-Robots-Tag': 'noindex, nofollow',
			'X-Content-Type-Options': 'nosniff',
			Vary: 'Cookie',
			'Content-Type': 'image/jpeg',
			'Content-Length': String(bytes.byteLength)
		}
	});
}

let placeholder: Promise<Buffer> | undefined;
function placeholderJpeg() {
	placeholder ??= sharp({
		create: { width: 48, height: 27, channels: 3, background: { r: 16, g: 13, b: 10 } }
	})
		.jpeg({ quality: 40 })
		.toBuffer();
	return placeholder;
}

async function readPoster(filename: string, apiKey: string) {
	const upstream = await fetch(aiArtStorageUrl(`${AI_ART_THUMB_FOLDER}/${filename}`), {
		headers: { AccessKey: apiKey, Accept: 'image/jpeg' },
		redirect: 'error',
		signal: AbortSignal.timeout(12000)
	});
	if (upstream.status === 404) {
		await upstream.body?.cancel();
		return null;
	}
	if (upstream.status === 401 || upstream.status === 403) {
		await upstream.body?.cancel();
		console.error(`ai art poster storage rejected the API key (${upstream.status})`);
		return { status: 503 as const };
	}
	if (!upstream.ok || !upstream.body) {
		await upstream.body?.cancel();
		console.error(`ai art poster storage response ${upstream.status}`);
		return null;
	}
	const chunks: Uint8Array[] = [];
	const reader = upstream.body.getReader();
	let size = 0;
	try {
		for (;;) {
			const { value, done } = await reader.read();
			if (done) break;
			size += value.byteLength;
			if (size > MAX_BYTES) throw new Error('Poster exceeds processing limit');
			chunks.push(value);
		}
	} finally {
		await reader.cancel();
	}
	const bytes = Buffer.concat(chunks);
	return sniffImage(bytes) === 'image/jpeg' ? bytes : null;
}

export const GET: APIRoute = async ({ params, cookies }) => {
	const admin = hasImageAdminSession(cookies);
	if ((!hasVaultAccess(cookies) && !admin) || !isAiArtId(params.id)) return denied();
	const catalog = await getAiArtCatalog();
	const video = catalog.videoById.get(params.id);
	if (!video || !safeMediaName(video.filename, 'video')) return denied();
	if (!admin && !(await memberMayViewVideo(video.id))) return denied();

	const poster = catalog.posterByVideo.get(video.filename);
	const filename = poster?.filename ?? posterFilenameFor(video.filename);
	const apiKey = BUNNY_STORAGE_API_KEY?.trim();
	if (!apiKey || !filename) {
		if (!apiKey) console.error('ai art poster storage is not configured');
		return jpeg(await placeholderJpeg(), PLACEHOLDER_CACHE);
	}

	try {
		const stored = await readPoster(filename, apiKey);
		if (stored && 'status' in stored) {
			return new Response(null, {
				status: stored.status,
				headers: {
					'Cache-Control': 'private, no-store',
					'X-Robots-Tag': 'noindex, nofollow',
					'X-Content-Type-Options': 'nosniff',
					Vary: 'Cookie'
				}
			});
		}
		if (!stored) return jpeg(await placeholderJpeg(), PLACEHOLDER_CACHE);
		return jpeg(stored, POSTER_CACHE);
	} catch (error) {
		console.error(`ai art poster failed: ${publicFailureDetail(error instanceof Error ? error.message : 'error')}`);
		return jpeg(await placeholderJpeg(), PLACEHOLDER_CACHE);
	}
};
