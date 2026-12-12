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
	if (parts.length === 2 && (parts[0] === 'grok-imagine' || parts[0] === 'grok-imagine-videos') && parts[1]) return parts[1];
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
