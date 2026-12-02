import raw from '../content/images.json';
import { normalizeImageDocument, type ImageDocument } from './imageContent';
import type { ImageSectionId } from './imageSections';

export const siteImages: ImageDocument = normalizeImageDocument(raw);

export function sectionImages(id: ImageSectionId) {
	return siteImages.sections[id].images;
}

export function sectionSrcs(id: ImageSectionId) {
	return sectionImages(id).map((image) => image.src);
}

export function slotSrc(sectionId: ImageSectionId, slotId: string) {
	const image = sectionImages(sectionId).find((item) => item.id === slotId);
	if (!image) throw new Error(`Missing image slot ${sectionId}.${slotId}`);
	return image.src;
}
