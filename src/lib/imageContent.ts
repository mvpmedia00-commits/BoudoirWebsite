import {
	IMAGE_SECTIONS,
	MAX_ALT_LENGTH,
	MAX_IMAGES_PER_SECTION,
	type ImageItem,
	type ImageSectionId,
	type ImageSectionSpec
} from './imageSections';

export class ImageContentError extends Error {
	constructor(message: string) {
		super(message);
		this.name = 'ImageContentError';
	}
}

export type ImageDocument = {
	version: 1;
	sections: Record<ImageSectionId, { images: ImageItem[] }>;
};

const IMAGE_PATH = /\.(jpe?g|png|webp|avif)$/i;
const VIDEO_PATH = /\.(mp4|webm)$/i;

const sectionById = new Map(IMAGE_SECTIONS.map((section) => [section.id, section]));

const isRecord = (value: unknown): value is Record<string, unknown> =>
	typeof value === 'object' && value !== null && !Array.isArray(value);

const bad = (message: string): never => {
	throw new ImageContentError(message);
};

export function isImageAddress(src: string) {
	return addressMatches(src, IMAGE_PATH);
}

export function isVideoAddress(src: string) {
	return addressMatches(src, VIDEO_PATH);
}

function addressMatches(src: string, pattern: RegExp) {
	if (src.length === 0 || src.length > 2000 || /\s/.test(src)) return false;
	if (src.startsWith('/') && !src.startsWith('//') && !src.startsWith('/\\')) {
		const path = src.split('?')[0] ?? '';
		return pattern.test(path);
	}
	try {
		const url = new URL(src);
		if (url.protocol !== 'https:' || url.username || url.password) return false;
		return pattern.test(url.pathname);
	} catch {
		return false;
	}
}

function cleanAlt(value: unknown, where: string) {
	if (value === undefined) return undefined;
	if (typeof value !== 'string') return bad(`${where} has an alt caption that is not text.`);
	const alt = value.trim();
	if (alt.length > MAX_ALT_LENGTH) bad(`${where} has an alt caption longer than ${MAX_ALT_LENGTH} characters.`);
	if (/[\u0000-\u001F]/.test(alt)) bad(`${where} has an alt caption with a line break or control character.`);
	return alt || undefined;
}

function cleanDimension(value: unknown, where: string, name: string) {
	if (value === undefined) return undefined;
	if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > 20000) {
		return bad(`${where} has a ${name} that is not a whole number of pixels.`);
	}
	return value;
}

function normalizeItem(section: ImageSectionSpec, value: unknown, index: number): ImageItem {
	const where = `${section.title}, image ${index + 1}`;
	if (!isRecord(value)) return bad(`${where} is missing.`);
	const rawKind = value.kind === undefined ? 'image' : value.kind;
	if (rawKind !== 'image' && rawKind !== 'video') return bad(`${where} is not a photo or a clip.`);
	const kind = rawKind;
	if (section.kind !== 'strip' && kind === 'video') bad(`${section.title} only holds photos.`);
	if (typeof value.src !== 'string') return bad(`${where} is missing its address.`);
	const src = value.src.trim();
	if (kind === 'video') {
		if (!isVideoAddress(src)) bad(`${where} is not an https clip address.`);
	} else if (!isImageAddress(src)) {
		bad(`${where} is not a JPEG, PNG, WebP, or AVIF address.`);
	}

	let poster: string | undefined;
	if (kind === 'video') {
		if (typeof value.poster !== 'string' || !isImageAddress(value.poster.trim())) {
			return bad(`${where} is a clip without a poster image.`);
		}
		poster = value.poster.trim();
	}

	const item: ImageItem = { src };
	if (section.kind === 'strip') item.kind = kind;
	if (kind === 'video' && poster) item.poster = poster;
	const alt = cleanAlt(value.alt, where);
	if (alt && section.editableAlt) item.alt = alt;
	if (value.mature === true && section.kind === 'strip') item.mature = true;
	const width = cleanDimension(value.width, where, 'width');
	const height = cleanDimension(value.height, where, 'height');
	if (width && height) {
		item.width = width;
		item.height = height;
	}
	if (section.kind === 'slots') {
		if (typeof value.id !== 'string') return bad(`${where} is missing its slot.`);
		item.id = value.id;
	}
	return item;
}

export function normalizeImageDocument(input: unknown): ImageDocument {
	if (!isRecord(input)) return bad('The image file is not a document.');
	if (input.version !== 1) return bad('The image file version is not supported.');
	const sectionInput = input.sections;
	if (!isRecord(sectionInput)) return bad('The image file has no sections.');

	const sections = {} as ImageDocument['sections'];
	for (const section of IMAGE_SECTIONS) {
		const raw = sectionInput[section.id];
		if (!isRecord(raw) || !Array.isArray(raw.images)) return bad(`${section.title} is missing its image list.`);
		if (raw.images.length > MAX_IMAGES_PER_SECTION) {
			bad(`${section.title} has more than ${MAX_IMAGES_PER_SECTION} images.`);
		}
		let images = raw.images.map((image, index) => normalizeItem(section, image, index));
		if (section.id.startsWith('gallery-') && images.length === 0) {
			bad(`${section.title} needs at least one photo to keep the gallery and its cover available.`);
		}
		if (section.kind === 'single' && images.length !== 1) bad(`${section.title} needs exactly one photo.`);
		if (section.kind === 'slots') {
			const slots = section.slots ?? [];
			if (images.length !== slots.length) bad(`${section.title} is missing a photo.`);
			images = slots.map((slot) => {
				const image = images.find((item) => item.id === slot.id);
				if (!image) return bad(`${section.title} is missing ${slot.label}.`);
				return image;
			});
		}
		sections[section.id] = { images };
	}
	return { version: 1, sections };
}

function compact(section: ImageSectionSpec, image: ImageItem) {
	const record: Record<string, unknown> = {};
	if (section.kind === 'strip') record.kind = image.kind ?? 'image';
	if (image.id) record.id = image.id;
	record.src = image.src;
	if (image.alt) record.alt = image.alt;
	if (image.poster) record.poster = image.poster;
	if (image.mature) record.mature = true;
	if (image.width && image.height) {
		record.width = image.width;
		record.height = image.height;
	}
	return record;
}

export function serializeImageDocument(document: ImageDocument) {
	const sections: Record<string, { images: Record<string, unknown>[] }> = {};
	for (const section of IMAGE_SECTIONS) {
		sections[section.id] = {
			images: document.sections[section.id].images.map((image) => compact(section, image))
		};
	}
	return `${JSON.stringify({ version: 1, sections }, null, 2)}\n`;
}

export function sectionSpec(id: string) {
	return sectionById.get(id as ImageSectionId);
}
