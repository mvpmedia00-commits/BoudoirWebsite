import { createHash } from 'node:crypto';
import { BUNNY_STORAGE_ORIGIN } from '../data/siteMedia';
import dimensions from '../data/photoDimensions.json';

export const previewWidths = [320, 640, 960] as const;
export const galleryImageKey = (url: string) => createHash('sha256').update(url).digest('hex').slice(0, 24);

export function galleryDimensions(url: string): [number, number] | undefined {
	const name = url.startsWith(BUNNY_STORAGE_ORIGIN + '/') ? url.slice(BUNNY_STORAGE_ORIGIN.length + 1).split('?')[0] : undefined;
	const size = name && (dimensions as Record<string, number[]>)[name];
	return size ? [size[0], size[1]] : undefined;
}

export function galleryPreview(url: string, width: number) {
	if (url.startsWith('/api/portfolio/asset/')) return `${url}/${width}`;
	if (!url.startsWith(BUNNY_STORAGE_ORIGIN + '/')) return url;
	return `/api/portfolio/image/${galleryImageKey(url)}/${width}`;
}

export function gallerySrcset(url: string, originalWidth?: number) {
	if (galleryPreview(url, 320) === url) return undefined;
	const widths = previewWidths.filter((width) => !originalWidth || width < originalWidth);
	return [...widths.map((width) => `${galleryPreview(url, width)} ${width}w`),
		...(originalWidth && originalWidth <= 960 ? [`${galleryPreview(url, 960)} ${originalWidth}w`] : [])].join(', ');
}
