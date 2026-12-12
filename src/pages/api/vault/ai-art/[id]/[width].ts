import type { APIRoute } from 'astro';
import { BUNNY_STORAGE_API_KEY } from 'astro:env/server';
import sharp from 'sharp';
import { hasVaultAccess } from '../../../../../lib/access';
import { AI_ART_FOLDER, AI_ART_REGION, AI_ART_ZONE, aiArtById, aiArtWidth } from '../../../../../lib/aiArt';
import { publicFailureDetail, sniffImage, storageEndpoint } from '../../../../../lib/bunnyUpload';
import { privateHeaders } from '../../../../../lib/privateResponse';

export const prerender = false;

const MAX_BYTES = 32 * 1024 * 1024;

const denied = () => new Response(null, { status: 404, headers: imageHeaders() });

function imageHeaders(extra?: HeadersInit) {
	return {
		...privateHeaders,
		Vary: 'Cookie',
		...extra
	};
}

// The file name comes from the manifest allowlist. The request id is only a key into that list.
function storageUrl(filename: string) {
	const endpoint = storageEndpoint(AI_ART_ZONE, AI_ART_REGION, `${AI_ART_FOLDER}/${filename}`);
	const url = new URL(endpoint);
	const storageHost = url.hostname === 'storage.bunnycdn.com' || url.hostname.endsWith('.storage.bunnycdn.com');
	if (url.protocol !== 'https:' || !storageHost || url.username || url.password || url.search || url.hash) {
		throw new Error('AI art storage address was rejected');
	}
	if (url.pathname.includes('..') || !url.pathname.includes(`/${AI_ART_FOLDER}/`)) {
		throw new Error('AI art storage address was rejected');
	}
	return url;
}

async function readStorage(filename: string, apiKey: string) {
	const url = storageUrl(filename);
	const upstream = await fetch(url, {
		headers: { AccessKey: apiKey, Accept: 'image/jpeg,image/png,image/webp' },
		redirect: 'error',
		signal: AbortSignal.timeout(12000)
	});
	if (upstream.status === 401 || upstream.status === 403) {
		await upstream.body?.cancel();
		console.error(`ai art storage rejected the API key (${upstream.status})`);
		return { status: 503 as const, bytes: null };
	}
	if (!upstream.ok || !upstream.body) {
		await upstream.body?.cancel();
		console.error(`ai art storage response ${upstream.status}`);
		return { status: 502 as const, bytes: null };
	}
	const chunks: Uint8Array[] = [];
	const reader = upstream.body.getReader();
	let size = 0;
	try {
		for (;;) {
			const { value, done } = await reader.read();
			if (done) break;
			size += value.byteLength;
			if (size > MAX_BYTES) throw new Error('Image exceeds processing limit');
			chunks.push(value);
		}
	} finally {
		await reader.cancel();
	}
	return { status: 200 as const, bytes: Buffer.concat(chunks) };
}

export const GET: APIRoute = async ({ params, cookies }) => {
	if (!hasVaultAccess(cookies)) return denied();
	const item = aiArtById(params.id);
	const width = aiArtWidth(params.width);
	if (!item || !width) return denied();

	const apiKey = BUNNY_STORAGE_API_KEY?.trim();
	if (!apiKey) {
		console.error('ai art storage is not configured');
		return new Response(null, { status: 503, headers: imageHeaders() });
	}

	try {
		const stored = await readStorage(item.filename, apiKey);
		if (!stored.bytes) return new Response(null, { status: stored.status, headers: imageHeaders() });
		if (!sniffImage(stored.bytes)) {
			console.error('ai art storage did not return an image');
			return new Response(null, { status: 502, headers: imageHeaders() });
		}
		const resized = await sharp(stored.bytes, { limitInputPixels: 65_000_000 })
			.autoOrient()
			.resize({ width, withoutEnlargement: true })
			.webp({ quality: 78 })
			.toBuffer();
		return new Response(new Uint8Array(resized), {
			headers: imageHeaders({
				'Content-Type': 'image/webp',
				'Content-Length': String(resized.byteLength)
			})
		});
	} catch (error) {
		console.error(`ai art image failed: ${publicFailureDetail(error instanceof Error ? error.message : 'error')}`);
		return new Response(null, { status: 502, headers: imageHeaders() });
	}
};
