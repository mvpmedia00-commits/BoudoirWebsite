import type { AstroCookies } from 'astro';
import { ADMIN_PASSWORD, ADMIN_SESSION_SECRET } from 'astro:env/server';
import {
	IMAGE_ADMIN_COOKIE,
	SESSION_MAX_AGE,
	adminSecretsReady,
	issueSession,
	verifySession
} from './adminAuth';

export const imageAdminConfigured = () => adminSecretsReady(ADMIN_PASSWORD, ADMIN_SESSION_SECRET);

const secureCookie = (url: URL) => import.meta.env.PROD || url.protocol === 'https:';

const cookieOptions = (url: URL) => ({
	path: '/',
	httpOnly: true,
	sameSite: 'lax' as const,
	secure: secureCookie(url),
	maxAge: SESSION_MAX_AGE
});

export function hasImageAdminSession(cookies: AstroCookies) {
	return verifySession(cookies.get(IMAGE_ADMIN_COOKIE)?.value, ADMIN_SESSION_SECRET);
}

export function grantImageAdminSession(cookies: AstroCookies, url: URL) {
	const secret = ADMIN_SESSION_SECRET ?? '';
	cookies.set(IMAGE_ADMIN_COOKIE, issueSession(secret), cookieOptions(url));
}

export function clearImageAdminSession(cookies: AstroCookies, url: URL) {
	cookies.set(IMAGE_ADMIN_COOKIE, '', { ...cookieOptions(url), maxAge: 0 });
}

export function sameSiteRequest(request: Request, url: URL) {
	const origin = request.headers.get('origin');
	if (origin) return origin === url.origin;
	const referer = request.headers.get('referer');
	if (!referer) return false;
	try {
		return new URL(referer).origin === url.origin;
	} catch {
		return false;
	}
}

export function clientKey(address: string | undefined) {
	const value = (address || 'unknown').slice(0, 200);
	return value;
}
