import manifest from '../data/grokImagineManifest.json';

// Members-only AI art. The browser receives same-origin proxy paths, never a
// storage hostname, an API key, or a public pull-zone URL.

export const AI_ART_WIDTHS = [320, 640, 960, 1440] as const;
export const AI_ART_ZONE = 'boudoir123mvp';
export const AI_ART_REGION = 'ny';
export const AI_ART_FOLDER = 'grok-imagine';

const FILENAME =
	/^(?:grok-image-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg|imagine-[0-9a-f]{8}(?: \(\d{1,2}\))?\.(?:jpg|png))$/;
const SHA = /^[0-9a-f]{64}$/;

export type AiArtItem = {
	filename: string;
	width: number;
	height: number;
	sha256: string;
};

export type AiArtCard = {
	id: string;
	width: number;
	height: number;
	alt: string;
	thumb: string;
	srcset: string;
	full: string;
};

type Manifest = {
	zone?: unknown;
	folder?: unknown;
	images?: unknown;
};

export function loadAiArtManifest(raw: Manifest): readonly AiArtItem[] {
	const folder = typeof raw.folder === 'string' ? raw.folder.replace(/\/$/, '') : '';
	if (raw.zone !== AI_ART_ZONE || folder !== AI_ART_FOLDER || !Array.isArray(raw.images)) {
		throw new Error('AI art manifest is invalid');
	}
	const seen = new Set<string>();
	return raw.images.map((entry, index) => {
		if (!entry || typeof entry !== 'object') throw new Error(`AI art manifest entry ${index} is invalid`);
		const item = entry as Partial<AiArtItem>;
		if (typeof item.filename !== 'string' || !FILENAME.test(item.filename)) {
			throw new Error(`AI art manifest entry ${index} is invalid`);
		}
		if (typeof item.sha256 !== 'string' || !SHA.test(item.sha256)) {
			throw new Error(`AI art manifest entry ${index} is invalid`);
		}
		if (!Number.isInteger(item.width) || !Number.isInteger(item.height) || item.width! < 1 || item.height! < 1 || item.width! > 8000 || item.height! > 8000) {
			throw new Error(`AI art manifest entry ${index} is invalid`);
		}
		if (seen.has(item.filename) || seen.has(item.sha256)) throw new Error(`AI art manifest entry ${index} is invalid`);
		seen.add(item.filename);
		seen.add(item.sha256);
		return { filename: item.filename, width: item.width!, height: item.height!, sha256: item.sha256 };
	});
}

const items = loadAiArtManifest(manifest);
const byId = new Map(items.map((item) => [item.sha256, item]));

export function listAiArt() {
	return items;
}

export function aiArtById(id: string | undefined) {
	if (!id || !SHA.test(id)) return undefined;
	return byId.get(id);
}

export function aiArtWidth(value: string | undefined) {
	return AI_ART_WIDTHS.find((width) => String(width) === value);
}

export function aiArtImagePath(id: string, width: number) {
	if (!aiArtById(id) || !AI_ART_WIDTHS.some((allowed) => allowed === width)) {
		throw new Error('AI art image is not in the allowlist');
	}
	return `/api/vault/ai-art/${id}/${width}`;
}

const PREVIEW_WIDTHS = [320, 640, 960] as const;
const LIGHTBOX_WIDTH = 1440;

export function aiArtCards(): AiArtCard[] {
	return items.map((item, index) => {
		const previews = PREVIEW_WIDTHS.filter((width) => width <= item.width);
		const thumbWidth = previews.includes(640) ? 640 : (previews[previews.length - 1] ?? 320);
		return {
			id: item.sha256,
			width: item.width,
			height: item.height,
			alt: `AI art ${index + 1} of ${items.length}`,
			thumb: aiArtImagePath(item.sha256, thumbWidth),
			srcset: previews.map((width) => `${aiArtImagePath(item.sha256, width)} ${width}w`).join(', '),
			full: aiArtImagePath(item.sha256, LIGHTBOX_WIDTH)
		};
	});
}
