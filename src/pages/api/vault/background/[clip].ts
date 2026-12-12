import type { APIRoute } from 'astro';
import { getSecret } from 'astro:env/server';
import { createDecipheriv } from 'node:crypto';
import { BUNNY_STORAGE_ORIGIN } from '../../../../data/siteMedia';
import { hasVaultAccess } from '../../../../lib/access';

export const prerender = false;

export const GET: APIRoute = async ({ cookies, params, request }) => {
	const headers = new Headers({ 'Cache-Control': 'private, no-store' });
	const clip = params.clip;
	if (!hasVaultAccess(cookies) || (clip !== '557' && clip !== '558')) {
		return new Response(null, { status: 404, headers });
	}

	const key = getSecret('VAULT_BACKGROUND_VIDEO_KEY');
	if (!key || !/^[a-f0-9]{64}$/i.test(key)) return new Response(null, { status: 503, headers });

	let video: Buffer;
	try {
		const upstream = await fetch(`${BUNNY_STORAGE_ORIGIN}/vault-library-${clip}.enc`, {
			redirect: 'error',
			signal: AbortSignal.timeout(8000)
		});
		if (!upstream.ok) return new Response(null, { status: 502, headers });
		const encrypted = Buffer.from(await upstream.arrayBuffer());
		const decipher = createDecipheriv('aes-256-gcm', Buffer.from(key, 'hex'), encrypted.subarray(0, 12));
		decipher.setAAD(Buffer.from(clip));
		decipher.setAuthTag(encrypted.subarray(12, 28));
		video = Buffer.concat([decipher.update(encrypted.subarray(28)), decipher.final()]);
	} catch {
		return new Response(null, { status: 502, headers });
	}

	headers.set('Content-Type', 'video/mp4');
	headers.set('Accept-Ranges', 'bytes');
	const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('range') ?? '');
	if (!range || (!range[1] && !range[2])) {
		headers.set('Content-Length', String(video.length));
		return new Response(new Uint8Array(video), { headers });
	}

	const start = range[1] ? Number(range[1]) : Math.max(0, video.length - Number(range[2]));
	const end = range[1] && range[2] ? Math.min(Number(range[2]), video.length - 1) : video.length - 1;
	if (start > end || start >= video.length) {
		headers.set('Content-Range', `bytes */${video.length}`);
		return new Response(null, { status: 416, headers });
	}
	const part = video.subarray(start, end + 1);
	headers.set('Content-Range', `bytes ${start}-${end}/${video.length}`);
	headers.set('Content-Length', String(part.length));
	return new Response(new Uint8Array(part), { status: 206, headers });
};
