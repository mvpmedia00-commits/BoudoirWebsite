import { getSecret } from 'astro:env/server';
import { builtInPortfolio, type PortfolioState } from './portfolioData';

export function portfolioConfigured() {
	return Boolean(getSecret('BUNNY_PORTFOLIO_ACCESS_KEY') &&
		/^https:\/\/(?:[a-z]{2}\.)?storage\.bunnycdn\.com\/[a-z0-9-]+\/?$/.test(getSecret('BUNNY_PORTFOLIO_STORAGE_URL') ?? ''));
}

export async function portfolioStorage(path: string, method = 'GET', body?: Uint8Array<ArrayBuffer> | string, type = 'application/json') {
	if (!portfolioConfigured()) throw new Error('Portfolio storage is unavailable');
	const base = getSecret('BUNNY_PORTFOLIO_STORAGE_URL')!.replace(/\/$/, '');
	const response = await fetch(`${base}/portfolio-manager/${path}`, {
		method, body, redirect: 'error', signal: AbortSignal.timeout(8000),
		headers: { AccessKey: getSecret('BUNNY_PORTFOLIO_ACCESS_KEY')!, 'Content-Type': type }
	});
	if (!response.ok && !(method === 'GET' && response.status === 404)) throw new Error(`Storage returned ${response.status}`);
	return response;
}

export async function readPortfolio(kind: 'draft' | 'published'): Promise<PortfolioState> {
	if (!portfolioConfigured()) return builtInPortfolio;
	const response = await portfolioStorage(`${kind}.json`);
	if (response.ok) return response.json();
	return kind === 'draft' ? readPortfolio('published') : builtInPortfolio;
}

export async function publicPortfolio() {
	try {
		return await readPortfolio('published');
	} catch (error) {
		console.error('Portfolio unavailable', error);
		return builtInPortfolio;
	}
}
