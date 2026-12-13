import { BUNNY_STORAGE_API_KEY } from 'astro:env/server';
import {
	AI_ART_FOLDER,
	AI_ART_IMAGE_PAGE,
	AI_ART_THUMB_FOLDER,
	AI_ART_VIDEO_FOLDER,
	AI_ART_VIDEO_PAGE,
	aiArtImageCard,
	aiArtStorageUrl,
	aiArtVideoCard,
	committedAiArtImages,
	type AiArtCard,
	type AiArtImage,
	type AiArtVideo,
	type AiArtVideoCard
} from './aiArt';
import { parseAiArtImages, parseAiArtPosters, parseAiArtVideos, type AiArtPoster } from './aiArtParse';
import { getAiArtReviewState, memberMaySeeReviewKey, reviewHoldsEnabled, reviewStatus } from './aiArtReview';
import { isVaultTag, listTagIndex, type VaultTagId } from './aiVaultTags';
import { publicFailureDetail } from './bunnyUpload';

// The full catalogs live in Bunny storage. They are the allowlists. A warm
// instance keeps the parsed rows in memory; pull-zone URLs are not retained.

const FRESH_MS = 10 * 60 * 1000;
const RETRY_MS = 30 * 1000;
const MAX_MANIFEST_CHARS = 12_000_000;

export type AiArtCatalog = {
	images: readonly AiArtImage[];
	videos: readonly AiArtVideo[];
	imageById: ReadonlyMap<string, AiArtImage>;
	videoById: ReadonlyMap<string, AiArtVideo>;
	posterByVideo: ReadonlyMap<string, AiArtPoster>;
	complete: boolean;
};

type Cache = { at: number; catalog: AiArtCatalog };
let cache: Cache | null = null;
let pending: Promise<AiArtCatalog> | null = null;

function indexById<T extends { id: string }>(items: readonly T[]) {
	return new Map(items.map((item) => [item.id, item]));
}

async function readManifest(objectPath: string, label: string) {
	const apiKey = BUNNY_STORAGE_API_KEY?.trim();
	if (!apiKey) {
		console.error(`ai art manifest ${label} skipped: storage is not configured`);
		return null;
	}
	try {
		const response = await fetch(aiArtStorageUrl(objectPath), {
			headers: { AccessKey: apiKey, Accept: 'application/json' },
			redirect: 'error',
			signal: AbortSignal.timeout(20000)
		});
		if (!response.ok) {
			await response.body?.cancel();
			console.error(`ai art manifest ${label} status ${response.status}`);
			return null;
		}
		const text = await response.text();
		if (text.length > MAX_MANIFEST_CHARS) {
			console.error(`ai art manifest ${label} is too large`);
			return null;
		}
		return JSON.parse(text) as unknown;
	} catch (error) {
		console.error(`ai art manifest ${label} failed: ${publicFailureDetail(error instanceof Error ? error.message : 'error')}`);
		return null;
	}
}

async function loadImages() {
	const all = await readManifest(`${AI_ART_FOLDER}/manifest-all.json`, 'images-all');
	if (all) {
		const images = parseAiArtImages(all);
		if (images.length > 0) return { images, source: 'all' as const };
		console.error('ai art manifest images-all had no usable files');
	}
	const partial = await readManifest(`${AI_ART_FOLDER}/manifest.json`, 'images');
	if (partial) {
		const images = parseAiArtImages(partial);
		if (images.length > 0) return { images, source: 'partial' as const };
	}
	return { images: committedAiArtImages(), source: 'committed' as const };
}

async function loadPosters() {
	const raw = await readManifest(`${AI_ART_THUMB_FOLDER}/manifest.json`, 'posters');
	if (!raw) return new Map<string, AiArtPoster>();
	const posters = parseAiArtPosters(raw);
	if (posters.size === 0) console.error('ai art manifest posters had no usable files');
	return posters;
}

async function loadVideos() {
	const raw = await readManifest(`${AI_ART_VIDEO_FOLDER}/manifest.json`, 'videos');
	if (!raw) return { videos: [] as AiArtVideo[], source: 'missing' as const };
	const videos = parseAiArtVideos(raw);
	if (videos.length === 0) console.error('ai art manifest videos had no usable files');
	return { videos, source: 'bunny' as const };
}

async function buildCatalog(): Promise<AiArtCatalog> {
	const [imagesResult, videosResult, posters] = await Promise.all([loadImages(), loadVideos(), loadPosters()]);
	const catalog: AiArtCatalog = {
		images: imagesResult.images,
		videos: videosResult.videos,
		imageById: indexById(imagesResult.images),
		videoById: indexById(videosResult.videos),
		posterByVideo: posters,
		complete: imagesResult.source === 'all' && videosResult.source === 'bunny' && videosResult.videos.length > 0
	};
	console.error(
		`ai art catalog images=${catalog.images.length} videos=${catalog.videos.length} source=${imagesResult.source}/${videosResult.source}`
	);
	return catalog;
}

export function getAiArtCatalog() {
	const now = Date.now();
	if (cache && now - cache.at < (cache.catalog.complete ? FRESH_MS : RETRY_MS)) return Promise.resolve(cache.catalog);
	if (!pending) {
		pending = buildCatalog()
			.then((catalog) => {
				cache = { at: Date.now(), catalog };
				return catalog;
			})
			.finally(() => {
				pending = null;
			});
	}
	return pending;
}

async function visibleVideos(catalog: AiArtCatalog) {
	try {
		const review = await getAiArtReviewState();
		return { videos: catalog.videos.filter((item) => memberMaySeeReviewKey(review, item.id)), available: true };
	} catch {
		return { videos: [], available: false };
	}
}

async function visibleImages(catalog: AiArtCatalog) {
	try {
		const review = await getAiArtReviewState();
		const hold = reviewHoldsEnabled();
		return { images: catalog.images.filter((item) => {
			const status = reviewStatus(review, item.filename);
			return status === 'approved' || (!hold && status !== 'removed');
		}), available: true };
	} catch {
		return { images: [], available: false };
	}
}

export async function aiArtImagePage(offset: number): Promise<{ total: number; offset: number; complete: boolean; items: AiArtCard[] }> {
	const catalog = await getAiArtCatalog();
	const { images, available } = await visibleImages(catalog);
	const start = Math.min(offset, images.length);
	return {
		total: images.length,
		offset: start,
		complete: catalog.complete && available,
		items: images.slice(start, start + AI_ART_IMAGE_PAGE).map((item) => aiArtImageCard(item, images.length))
	};
}

export async function aiArtVideoPage(offset: number): Promise<{ total: number; offset: number; complete: boolean; items: AiArtVideoCard[] }> {
	const catalog = await getAiArtCatalog();
	const { videos, available } = await visibleVideos(catalog);
	const start = Math.min(offset, videos.length);
	return {
		total: videos.length,
		offset: start,
		complete: catalog.complete && available,
		items: videos.slice(start, start + AI_ART_VIDEO_PAGE).map((item) =>
			aiArtVideoCard(item, videos.length, catalog.posterByVideo.get(item.filename))
		)
	};
}

export const AI_ART_MIXED_PAGE = 24;

type AiArtMixedCard = (AiArtCard & { kind: 'image' }) | (AiArtVideoCard & { kind: 'video' });

/** Browse the existing manifest order, interleaving one film per three stills. */
export async function aiArtMixedPage(offset: number): Promise<{
	total: number; offset: number; complete: boolean; items: AiArtMixedCard[];
}> {
	const catalog = await getAiArtCatalog();
	const { images, available } = await visibleImages(catalog);
	const { videos, available: videosAvailable } = await visibleVideos(catalog);
	const total = images.length + videos.length;
	const start = Math.min(offset, total);
	const items: AiArtMixedCard[] = [];
	let imageIndex = 0;
	let videoIndex = 0;
	for (let index = 0; index < Math.min(start + AI_ART_MIXED_PAGE, total); index++) {
		const isVideo = videoIndex < videos.length && (imageIndex >= images.length || (index + 1) % 4 === 0);
		if (isVideo) {
			const item = videos[videoIndex++]!;
			if (index >= start) items.push({ ...aiArtVideoCard(item, videos.length, catalog.posterByVideo.get(item.filename)), kind: 'video' });
		} else {
			const item = images[imageIndex++]!;
			if (index >= start) items.push({ ...aiArtImageCard(item, images.length), kind: 'image' });
		}
	}
	return { total, offset: start, complete: catalog.complete && available && videosAvailable, items };
}

const TAGGED_PAGE = 36;

export async function aiArtTaggedPage(tag: string, offset: number): Promise<{
	total: number; offset: number; complete: boolean; items: (AiArtMixedCard & { tags: VaultTagId[] })[];
}> {
	if (!isVaultTag(tag)) return { total: 0, offset: 0, complete: true, items: [] };
	const catalog = await getAiArtCatalog();
	const { images, available } = await visibleImages(catalog);
	const { videos, available: videosAvailable } = await visibleVideos(catalog);
	const index = await listTagIndex();
	const tagged = [
		...images.filter((item) => index.get(item.id)?.includes(tag)),
		...videos.filter((item) => index.get(item.id)?.includes(tag))
	];
	const start = Math.min(Math.max(0, offset), tagged.length);
	const items = tagged.slice(start, start + TAGGED_PAGE).map((item) => {
		const tags = index.get(item.id) ?? [];
		return 'size' in item
			? { ...aiArtVideoCard(item, tagged.length, catalog.posterByVideo.get(item.filename)), kind: 'video' as const, tags }
			: { ...aiArtImageCard(item, tagged.length), kind: 'image' as const, tags };
	});
	return { total: tagged.length, offset: start, complete: catalog.complete && available && videosAvailable, items };
}
