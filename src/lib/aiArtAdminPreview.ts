import type { AstroCookies } from 'astro';
import { ADMIN_SESSION_SECRET } from 'astro:env/server';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { IMAGE_ADMIN_COOKIE } from './adminAuth';
import { hasImageAdminSession, imageAdminConfigured } from './imageAdminAccess';
import { isAiArtId } from './aiArt';

export type PreviewKind = 'image' | 'video';
const COOKIE = 'mvp_ai_admin_preview';
const TTL = 15 * 60;

function signature(kind: PreviewKind, id: string, expiry: number, session: string) {
	return createHmac('sha256', ADMIN_SESSION_SECRET ?? '')
		.update(`ai-vault-preview-v1:${kind}:${id}:${expiry}:${session}`).digest('base64url');
}

export function grantAiAdminPreview(cookies: AstroCookies, url: URL, kind: PreviewKind, id: string) {
	const session = cookies.get(IMAGE_ADMIN_COOKIE)?.value;
	if (!session || !isAiArtId(id) || !imageAdminConfigured() || !hasImageAdminSession(cookies)) return false;
	const expiry = Math.floor(Date.now() / 1000) + TTL;
	cookies.set(COOKIE, [kind, id, expiry, signature(kind, id, expiry, session)].join('.'), {
		path: '/', httpOnly: true, sameSite: 'strict', secure: import.meta.env.PROD || url.protocol === 'https:', maxAge: TTL
	});
	return true;
}

export function hasAiAdminPreview(cookies: AstroCookies, kind: PreviewKind, id: string) {
	const session = cookies.get(IMAGE_ADMIN_COOKIE)?.value;
	if (!session || !isAiArtId(id) || !imageAdminConfigured() || !hasImageAdminSession(cookies)) return false;
	const fields = cookies.get(COOKIE)?.value.split('.') ?? [];
	const [type, file, time, sig] = fields;
	if (fields.length !== 4 || type !== kind || file !== id || !time || !/^\d{10}$/.test(time) || !sig || !/^[a-zA-Z0-9_-]{43}$/.test(sig)) return false;
	const expiry = Number(time);
	if (expiry <= Math.floor(Date.now() / 1000)) return false;
	return timingSafeEqual(Buffer.from(sig), Buffer.from(signature(kind, id, expiry, session)));
}
