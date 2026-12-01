import { GALLERY_CATEGORIES, getGalleryItemsByCategory, type GalleryCategory } from '../data/galleryMedia';
import { PORTFOLIO_PHOTOS, SAFE_GALLERY_PHOTOS, coverForSlug } from '../data/siteMedia';
import { galleryDimensions, galleryImageKey } from './galleryImages';

export const modes = ['safe', 'explicit'] as const;
export type Mode = typeof modes[number];
export type PortfolioPhoto = { id: string; image: string; category: GalleryCategory; mode: Mode; cover: boolean; width?: number; height?: number; title?: string };
export type PortfolioState = { revision: string; photos: PortfolioPhoto[] };
export const builtInPortfolio: PortfolioState = {
	revision: 'built-in',
	photos: GALLERY_CATEGORIES.flatMap(({ slug }) => modes.flatMap((mode) => {
		const images = mode === 'safe' ? SAFE_GALLERY_PHOTOS[slug] : getGalleryItemsByCategory(slug).map(({ image }) => image);
		const cover = slug === 'editorial-portrait' ? PORTFOLIO_PHOTOS.editorial[1] :
			mode === 'explicit' ? coverForSlug(slug) : images[0];
		return images.map((image, index) => {
			const [width, height] = galleryDimensions(image) ?? [];
			return { id: `${mode === 'safe' ? 'safe-' : ''}${slug}-${String(index + 1).padStart(2, '0')}`, image, mode, category: slug, cover: index === images.indexOf(cover ?? ''), width, height };
		});
	}))
};

export const builtInImages = new Map(builtInPortfolio.photos.map(({ image }) => [galleryImageKey(image), image]));
