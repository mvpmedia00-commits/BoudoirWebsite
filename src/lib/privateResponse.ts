export const privateHeaders = {
	'Cache-Control': 'private, no-store',
	'X-Robots-Tag': 'noindex, nofollow',
	'X-Content-Type-Options': 'nosniff'
};

export const json = (data: unknown, status = 200) => Response.json(data, { status, headers: privateHeaders });
