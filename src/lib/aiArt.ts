import manifest from '../data/grokImagineManifest.json';
import { storageEndpoint } from './bunnyUpload';
import { parseAiArtImages, safeMediaName, type AiArtImage, type AiArtPoster, type AiArtVideo } from './aiArtParse';

export {
	aiArtEntryId,
	parseAiArtImages,
	parseAiArtPosters,
	parseAiArtVideos,
	posterFilenameFor,
	safeMediaName,
	type AiArtImage,
	type AiArtKind,
	type AiArtPoster,
	type AiArtVideo
} from './aiArtParse';

// Members-only AI art. The browser receives same-origin proxy paths, never a
// storage hostname, an API key, or a public pull-zone URL.

export const AI_ART_WIDTHS = [320, 640, 960, 1440] as const;
export const AI_ART_IMAGE_PAGE = 36;
export const AI_ART_VIDEO_PAGE = 36;
export const AI_ART_ZONE = 'boudoir123mvp';
export const AI_ART_REGION = 'ny';
export const AI_ART_FOLDER = 'grok-imagine';
export const AI_ART_VIDEO_FOLDER = 'grok-imagine-videos';
export const AI_ART_THUMB_FOLDER = 'grok-imagine-video-thumbs';

const ID = /^[0-9a-f]{64}$/;
const OBJECT_PATH = /^(grok-imagine|grok-imagine-videos|grok-imagine-video-thumbs)\/([^/]+)$/;
const PREVIEW_WIDTHS = [320, 640, 960] as const;
const LIGHTBOX_WIDTH = 1440;

export type AiArtCard = {
	id: string;
	width: number;
	height: number;
	alt: string;
	thumb: string;
	srcset: string;
	full: string;
};

export type AiArtVideoCard = {
	id: string;
	label: string;
	src: string;
	poster: string;
	width: number;
	height: number;
	size: number;
};

export function isAiArtId(id: string | undefined): id is string {
	return typeof id === 'string' && ID.test(id);
}

export function aiArtWidth(value: string | undefined) {
	return AI_ART_WIDTHS.find((width) => String(width) === value);
}

export function committedAiArtImages() {
	return parseAiArtImages(manifest);
}

export function aiArtImagePath(id: string, width: number) {
	if (!isAiArtId(id) || !AI_ART_WIDTHS.some((allowed) => allowed === width)) {
		throw new Error('AI art image is not in the allowlist');
	}
	return `/api/vault/ai-art/${id}/${width}`;
}

export function aiArtVideoPath(id: string) {
	if (!isAiArtId(id)) throw new Error('AI art video is not in the allowlist');
	return `/api/vault/ai-art/video/${id}`;
}

export function aiArtPosterPath(id: string) {
	if (!isAiArtId(id)) throw new Error('AI art poster is not in the allowlist');
	return `/api/vault/ai-art/video-poster/${id}`;
}

export function aiArtImageCard(item: AiArtImage, total: number): AiArtCard {
	const known = item.width > 0;
	const previews = (known ? PREVIEW_WIDTHS.filter((width) => width <= item.width) : [...PREVIEW_WIDTHS]).slice();
	if (previews.length === 0) previews.push(320);
	const thumbWidth = previews.includes(640) ? 640 : (previews[previews.length - 1] ?? 320);
	return {
		id: item.id,
		width: item.width,
		height: item.height,
		alt: `AI art ${item.index + 1} of ${total}`,
		thumb: aiArtImagePath(item.id, thumbWidth),
		srcset: previews.map((width) => `${aiArtImagePath(item.id, width)} ${width}w`).join(', '),
		full: aiArtImagePath(item.id, LIGHTBOX_WIDTH)
	};
}

export function aiArtVideoCard(item: AiArtVideo, total: number, poster?: AiArtPoster): AiArtVideoCard {
	return {
		id: item.id,
		label: `AI video ${item.index + 1} of ${total}`,
		src: aiArtVideoPath(item.id),
		poster: aiArtPosterPath(item.id),
		width: poster?.width || 480,
		height: poster?.height || 270,
		size: item.size
	};
}

/** encodeURIComponent leaves parentheses alone. These stills use both spaces and parentheses. */
function encodeStoragePath(objectPath: string) {
	return objectPath
		.split('/')
		.map((part) => encodeURIComponent(part).replace(/[!'()*]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`))
		.join('/');
}

/** Encoded Bunny storage URL for one allowlisted object. The filename is one path segment. */
export function aiArtStorageUrl(objectPath: string) {
	const match = OBJECT_PATH.exec(objectPath);
	if (!match) throw new Error('AI art storage address was rejected');
	const filename = match[2];
	const kind = objectPath.startsWith(`${AI_ART_VIDEO_FOLDER}/`) ? 'video' : 'image';
	const manifest = filename === 'manifest.json' || filename === 'manifest-all.json';
	if (!manifest && !safeMediaName(filename, kind)) throw new Error('AI art storage address was rejected');
	const endpoint = `https://${new URL(storageEndpoint(AI_ART_ZONE, AI_ART_REGION, 'x')).host}/${AI_ART_ZONE}/${encodeStoragePath(objectPath)}`;
	const url = new URL(endpoint);
	const storageHost = url.hostname === 'storage.bunnycdn.com' || url.hostname.endsWith('.storage.bunnycdn.com');
	if (url.protocol !== 'https:' || !storageHost || url.username || url.password || url.search || url.hash) {
		throw new Error('AI art storage address was rejected');
	}
	let path = url.pathname;
	try {
		path = decodeURIComponent(url.pathname);
	} catch {
		throw new Error('AI art storage address was rejected');
	}
	if (!path.endsWith(`/${filename}`) || path.includes('/../')) throw new Error('AI art storage address was rejected');
	return endpoint;
}
