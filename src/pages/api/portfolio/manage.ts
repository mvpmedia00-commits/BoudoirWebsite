import type { APIRoute } from 'astro';
import sharp from 'sharp';
import { randomUUID } from 'node:crypto';
import { hasAdminAccess } from '../../../lib/access';
import { GALLERY_CATEGORIES } from '../../../data/galleryMedia';
import { previewWidths } from '../../../lib/galleryImages';
import { modes, type PortfolioPhoto } from '../../../lib/portfolioData';
import { portfolioConfigured, portfolioStorage, readPortfolio } from '../../../lib/portfolioStorage';

export const prerender = false;

const headers = { 'Cache-Control': 'no-store' };
const json = (data: unknown, status = 200) => Response.json(data, { status, headers });
const maxBytes = 4 * 1024 * 1024;

export const POST: APIRoute = async ({ request, cookies, url }) => {
	if (!hasAdminAccess(cookies) || request.headers.get('origin') !== url.origin) return json({ error: 'Access denied.' }, 403);
	if (!portfolioConfigured()) return json({ error: 'Connect Bunny Storage to enable publishing and uploads.' }, 503);

	try {
		const draft = await readPortfolio('draft');
		const action = url.searchParams.get('action');
		let photos = draft.photos;
		if (action === 'upload') {
			const form = await request.formData();
			if (form.get('revision') !== draft.revision) return json({ error: 'The draft changed. Reload and try again.' }, 409);
			const file = form.get('photo');
			const mode = modes.find((value) => value === form.get('mode'));
			const category = GALLERY_CATEGORIES.find(({ slug }) => slug === form.get('category'))?.slug;
			if (!(file instanceof File) || !file.size || file.size > maxBytes || !mode || !category) {
				return json({ error: 'Choose a gallery, a mode, and an image up to 4 MiB.' }, 400);
			}
			if (photos.length >= 500) return json({ error: 'The manager supports up to 500 photos.' }, 400);
			const input = new Uint8Array(await file.arrayBuffer());
			const source = sharp(input, { limitInputPixels: 65_000_000 });
			const metadata = await source.metadata().catch(() => null);
			if (!metadata?.autoOrient.width || !metadata.autoOrient.height || (metadata.pages ?? 1) > 1 ||
				!['jpeg', 'png', 'webp'].includes(metadata.format ?? '')) {
				return json({ error: 'Choose a static JPEG, PNG, or WebP image.' }, 400);
			}
			const id = randomUUID();
			const type = metadata.format === 'jpeg' ? 'image/jpeg' : `image/${metadata.format}`;
			await Promise.all([
				portfolioStorage(`assets/${id}/original`, 'PUT', input, type),
				...previewWidths.map(async (width) => {
					const output = await source.clone().autoOrient().resize({ width, withoutEnlargement: true }).webp({ quality: 78 }).toBuffer();
					await portfolioStorage(`assets/${id}/${width}`, 'PUT', new Uint8Array(output), 'image/webp');
				})
			]);
			photos = [...photos, { id, image: `/api/portfolio/asset/${id}`, mode, category, cover: false,
				width: metadata.autoOrient.width, height: metadata.autoOrient.height }];
		} else if (action === 'save' || action === 'publish') {
			const body = await request.json().catch(() => null);
			if (!body || body.revision !== draft.revision) return json({ error: 'The draft changed. Reload and try again.' }, 409);
			if (action === 'publish') {
				await portfolioStorage('published.json', 'PUT', JSON.stringify(draft));
				return json(draft);
			}
			if (!Array.isArray(body.photos) || body.photos.length > draft.photos.length) return json({ error: 'Invalid photo list.' }, 400);
			const existing = new Map(draft.photos.map((photo) => [photo.id, photo]));
			const edited: PortfolioPhoto[] = [];
			const covers = new Set<string>();
			for (const change of body.photos) {
				const photo = existing.get(change?.id);
				if (!photo || !modes.includes(change.mode) || !GALLERY_CATEGORIES.some(({ slug }) => slug === change.category) ||
					typeof change.cover !== 'boolean' || typeof change.title !== 'string' || change.title.length > 120) {
					return json({ error: 'Invalid photo changes.' }, 400);
				}
				const group = `${change.mode}/${change.category}`;
				if (change.cover && covers.has(group)) return json({ error: 'Each gallery can have one cover.' }, 400);
				if (change.cover) covers.add(group);
				existing.delete(photo.id);
				edited.push({ ...photo, mode: change.mode, category: change.category, cover: change.cover, title: change.title.trim() });
			}
			photos = edited;
		} else {
			return json({ error: 'Unknown action.' }, 400);
		}
		const state = { revision: randomUUID(), photos };
		await portfolioStorage('draft.json', 'PUT', JSON.stringify(state));
		return json(state);
	} catch (error) {
		console.error('Portfolio write failed', error);
		return json({ error: 'Could not complete the operation. Check the storage connection and try again.' }, 502);
	}
};
