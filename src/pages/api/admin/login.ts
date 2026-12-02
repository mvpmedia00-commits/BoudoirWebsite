import type { APIRoute } from 'astro';
import { ADMIN_PASSWORD } from 'astro:env/server';
import {
	clearLoginFailures,
	loginBlocked,
	passwordsMatch,
	recordLoginFailure,
	sleep
} from '../../../lib/adminAuth';
import { clientKey, grantImageAdminSession, imageAdminConfigured, sameSiteRequest } from '../../../lib/imageAdminAccess';
import { privateHeaders } from '../../../lib/privateResponse';

export const prerender = false;

const readAddress = (get: () => string) => {
	try {
		return get();
	} catch {
		return 'unknown';
	}
};

export const POST: APIRoute = async ({ request, cookies, url, redirect, clientAddress }) => {
	if (!sameSiteRequest(request, url)) {
		return new Response('Request blocked.', { status: 403, headers: privateHeaders });
	}
	const form = await request.formData().catch(() => null);
	const password = String(form?.get('password') ?? '');
	const key = clientKey(readAddress(() => clientAddress));

	if (!imageAdminConfigured()) {
		await sleep(750);
		return redirect('/admin?error=config', 303);
	}
	if (loginBlocked(key)) {
		await sleep(750);
		return redirect('/admin?error=rate', 303);
	}
	if (!passwordsMatch(password, ADMIN_PASSWORD ?? '')) {
		const delay = recordLoginFailure(key);
		await sleep(delay);
		return redirect(loginBlocked(key) ? '/admin?error=rate' : '/admin?error=credentials', 303);
	}

	clearLoginFailures(key);
	grantImageAdminSession(cookies, url);
	return redirect('/admin', 303);
};
