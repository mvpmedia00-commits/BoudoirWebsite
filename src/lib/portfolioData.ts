import { GALLERY_CATEGORIES, getGalleryItemsByCategory, type GalleryCategory } from '../data/galleryMedia';
import { PORTFOLIO_PHOTOS, SAFE_GALLERY_PHOTOS, coverForSlug } from '../data/siteMedia';
import { galleryDimensions, galleryImageKey } from './galleryImages';

export const FREE_GALLERY_LIMIT = 20;
export const VAULT_TEASER_LIMIT = 3;

export const modes = ['safe', 'explicit'] as const;
export type Mode = typeof modes[number];
export type PortfolioPhoto = { id: string; image: string; category: GalleryCategory; mode: Mode; cover: boolean; width?: number; height?: number; title?: string };
export type PortfolioState = { revision: string; photos: PortfolioPhoto[] };
export const builtInPortfolio: PortfolioState = {
	revision: 'built-in',
	photos: GALLERY_CATEGORIES.flatMap(({ slug, label }) => modes.flatMap((mode) => {
		const images = mode === 'safe' ? SAFE_GALLERY_PHOTOS[slug] : getGalleryItemsByCategory(slug).map(({ image }) => image);
		const cover = slug === 'editorial-portrait' ? PORTFOLIO_PHOTOS.editorial[1] :
			mode === 'explicit' ? coverForSlug(slug) : images[0];
		// The removed first Artistic Nude photo leaves its ID reserved so saved card positions stay valid.
		const firstNumber = slug === 'artistic-nude' && mode === 'explicit' ? 2 : 1;
		return images.map((image, index) => {
			const [width, height] = galleryDimensions(image) ?? [];
			const number = String(index + firstNumber).padStart(2, '0');
			const title = firstNumber === 2 ? `${label} No. ${number}` : undefined;
			return { id: `${mode === 'safe' ? 'safe-' : ''}${slug}-${number}`, image, mode, category: slug, cover: index === images.indexOf(cover ?? ''), width, height, title };
		});
	}))
};

export const builtInImages = new Map(builtInPortfolio.photos.map(({ image }) => [galleryImageKey(image), image]));

export function freeGalleryPhotos(photos: PortfolioPhoto[]) {
	const counts = new Map<string, number>();
	return photos.filter(({ category, mode }) => {
		const key = `${category}:${mode}`;
		const count = (counts.get(key) ?? 0) + 1;
		counts.set(key, count);
		return count <= FREE_GALLERY_LIMIT;
	});
}

export const freeBuiltInImageKeys = new Set(
	freeGalleryPhotos(builtInPortfolio.photos).map(({ image }) => galleryImageKey(image))
);

/** Prefer locked photos and fill any remaining backdrop slots from the free gallery. */
export function vaultTeaserPhotos(category: string, mode: Mode) {
	const photos = builtInPortfolio.photos.filter((photo) => photo.category === category && photo.mode === mode);
	const locked = photos.slice(FREE_GALLERY_LIMIT, FREE_GALLERY_LIMIT + VAULT_TEASER_LIMIT);
	const remaining = VAULT_TEASER_LIMIT - locked.length;
	const free = photos.slice(0, FREE_GALLERY_LIMIT);
	return [...locked, ...(remaining > 0 ? free.slice(-remaining) : [])];
}
