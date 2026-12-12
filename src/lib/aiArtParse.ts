import { createHash } from 'node:crypto';

// Pure manifest parsing. Content hashes are not ids: the owner is keeping
// duplicate files, so each manifest row stays even when sha256 repeats.
// Public pull-zone URLs are never copied onto these records.

const ID_SOURCE = ['image', 'video'] as const;
export type AiArtKind = (typeof ID_SOURCE)[number];

export type AiArtImage = {
	id: string;
	index: number;
	filename: string;
	width: number;
	height: number;
};

export type AiArtVideo = {
	id: string;
	index: number;
	filename: string;
	size: number;
};

export function aiArtEntryId(kind: AiArtKind, index: number, filename: string) {
	return createHash('sha256').update(`${kind}\n${index}\n${filename}`).digest('hex');
}

export function safeMediaName(filename: string, kind: AiArtKind) {
	if (filename.length < 5 || filename.length > 240) return false;
	if (filename !== filename.trim()) return false;
	if (/[\\/\u0000-\u001f]/.test(filename)) return false;
	if (kind === 'image') return /\.(jpe?g|png|webp|avif)$/i.test(filename);
	return /\.mp4$/i.test(filename);
}

function record(entry: unknown) {
	return entry && typeof entry === 'object' ? (entry as Record<string, unknown>) : undefined;
}

function readFilename(entry: unknown) {
	const item = record(entry);
	if (!item) return undefined;
	const raw = item.filename ?? item.fileName ?? item.name ?? item.file ?? item.path;
	if (typeof raw !== 'string') return undefined;
	const trimmed = raw.trim();
	if (trimmed.includes('..') || trimmed.includes('\\')) return undefined;
	if (!trimmed.includes('/')) return trimmed;
	const parts = trimmed.split('/');
	if (
		parts.length === 2 &&
		(parts[0] === 'grok-imagine' || parts[0] === 'grok-imagine-videos' || parts[0] === 'grok-imagine-video-thumbs') &&
		parts[1]
	) {
		return parts[1];
	}
	return undefined;
}

function readPositiveInt(value: unknown, max: number) {
	return typeof value === 'number' && Number.isInteger(value) && value > 0 && value <= max ? value : 0;
}

function entryList(raw: unknown, keys: string[]) {
	if (Array.isArray(raw)) return raw;
	const item = record(raw);
	if (!item) return [];
	for (const key of keys) {
		if (Array.isArray(item[key])) return item[key] as unknown[];
	}
	const arrays = Object.values(item).filter((value) => Array.isArray(value));
	return arrays.length === 1 ? (arrays[0] as unknown[]) : [];
}

export function parseAiArtImages(raw: unknown): AiArtImage[] {
	return entryList(raw, ['images', 'files', 'items']).flatMap((entry, index) => {
		const filename = readFilename(entry);
		if (!filename || !safeMediaName(filename, 'image')) return [];
		const item = record(entry);
		return [
			{
				id: aiArtEntryId('image', index, filename),
				index,
				filename,
				width: readPositiveInt(item?.width, 8000),
				height: readPositiveInt(item?.height, 8000)
			}
		];
	});
}

export function parseAiArtVideos(raw: unknown): AiArtVideo[] {
	return entryList(raw, ['videos', 'files', 'items']).flatMap((entry, index) => {
		const filename = readFilename(entry);
		if (!filename || !safeMediaName(filename, 'video')) return [];
		const item = record(entry);
		const size = readPositiveInt(item?.size ?? item?.bytes ?? item?.length, Number.MAX_SAFE_INTEGER);
		return [{ id: aiArtEntryId('video', index, filename), index, filename, size }];
	});
}

export type AiArtPoster = {
	filename: string;
	width: number;
	height: number;
};

/** `<basename>.jpg` beside each video, including names that contain spaces. */
export function posterFilenameFor(videoFilename: string) {
	const thumb = videoFilename.replace(/\.mp4$/i, '') + '.jpg';
	return safeMediaName(thumb, 'image') ? thumb : undefined;
}

function decodeFileKey(value: string) {
	const trimmed = value.trim();
	if (!trimmed.includes('%')) return trimmed;
	try {
		return decodeURIComponent(trimmed);
	} catch {
		return trimmed;
	}
}

function jpegName(value: unknown) {
	if (typeof value !== 'string' || /^https?:/i.test(value)) return undefined;
	const name = readFilename({ filename: decodeFileKey(value) });
	return name && safeMediaName(name, 'image') ? name : undefined;
}

function addPoster(map: Map<string, AiArtPoster>, entry: unknown, key?: string) {
	const item = record(entry);
	let videoName = key ? decodeFileKey(key) : undefined;
	let thumbName: string | undefined;
	let width = 0;
	let height = 0;
	if (typeof entry === 'string') thumbName = jpegName(entry);
	if (item) {
		const videoRaw = item.video ?? item.videoFilename ?? item.source ?? item.mp4;
		if (typeof videoRaw === 'string') videoName = decodeFileKey(readFilename({ filename: videoRaw }) ?? videoRaw);
		for (const field of ['thumb', 'poster', 'thumbFilename', 'thumb_filename', 'image', 'jpg', 'file', 'filename']) {
			thumbName = jpegName(item[field]) ?? thumbName;
		}
		width = readPositiveInt(item.width, 8000);
		height = readPositiveInt(item.height, 8000);
	}
	if (!videoName || !safeMediaName(videoName, 'video')) return;
	thumbName = thumbName ?? posterFilenameFor(videoName);
	if (!thumbName) return;
	map.set(videoName, { filename: thumbName, width: width || 480, height: height || 270 });
}

function consumePosterMap(map: Map<string, AiArtPoster>, value: Record<string, unknown>) {
	for (const [key, entry] of Object.entries(value)) {
		if (key === 'zone' || key === 'folder' || key === 'count' || key === 'generated') continue;
		if (/\.mp4$/i.test(decodeFileKey(key))) addPoster(map, entry, key);
	}
}

/** Video filename → poster file. CDN URLs in the manifest are ignored. */
export function parseAiArtPosters(raw: unknown) {
	const map = new Map<string, AiArtPoster>();
	const item = record(raw);
	if (!item) return map;
	for (const key of ['posters', 'thumbs', 'files', 'items', 'mappings']) {
		const value = item[key];
		if (Array.isArray(value)) {
			for (const entry of value) addPoster(map, entry);
			return map;
		}
		if (value && typeof value === 'object') {
			consumePosterMap(map, value as Record<string, unknown>);
			if (map.size) return map;
		}
	}
	consumePosterMap(map, item);
	return map;
}
