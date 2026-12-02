import type { APIRoute } from 'astro';
import { clearImageAdminSession, sameSiteRequest } from '../../../lib/imageAdminAccess';
import { privateHeaders } from '../../../lib/privateResponse';

export const prerender = false;

export const POST: APIRoute = async ({ request, cookies, url, redirect }) => {
	if (!sameSiteRequest(request, url)) {
		return new Response('Request blocked.', { status: 403, headers: privateHeaders });
	}
	clearImageAdminSession(cookies, url);
	return redirect('/admin', 303);
};
