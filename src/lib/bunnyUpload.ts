import { randomBytes } from 'node:crypto';
import { MAX_UPLOAD_BYTES } from './imageSections';

export class BunnyError extends Error {
	constructor(message: string) {
		super(message);
		this.name = 'BunnyError';
	}
}

const REGIONS = new Set(['uk', 'ny', 'la', 'sg', 'se', 'br', 'jh', 'syd']);

const MIME_EXT = {
	'image/jpeg': 'jpg',
	'image/png': 'png',
	'image/webp': 'webp',
	'image/avif': 'avif'
} as const;

export type ImageMime = keyof typeof MIME_EXT;

export function storageHostname(region: string | undefined) {
	const value = (region ?? '').trim().toLowerCase();
	if (!value || value === 'de' || value === 'falkenstein' || value === 'main') return 'storage.bunnycdn.com';
	if (REGIONS.has(value)) return `${value}.storage.bunnycdn.com`;
	if (/^[a-z0-9.-]+\.storage\.bunnycdn\.com$/.test(value)) return value;
	throw new BunnyError('BUNNY_STORAGE_REGION is not a recognized Bunny storage region.');
}

/** https://ny.storage.bunnycdn.com/<zone>/<path> for region "ny". */
export function storageEndpoint(zone: string, region: string | undefined, objectPath: string) {
	const name = assertZoneName(zone.trim());
	const host = storageHostname(region);
	const path = objectPath.split('/').map((part) => encodeURIComponent(part)).join('/');
	return `https://${host}/${name}/${path}`;
}

export function publicFailureDetail(value: string) {
	return value
		.replace(/accesskey\s*[:=]\s*\S+/gi, 'accesskey=[hidden]')
		.replace(/\b(?:ghp_|github_pat_|Bearer\s+)[A-Za-z0-9._-]{8,}/gi, '[hidden]')
		.replace(/\s+/g, ' ')
		.trim()
		.slice(0, 300);
}

export function sniffImage(bytes: Uint8Array): ImageMime | null {
	if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
	if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
		return 'image/png';
	}
	if (
		bytes.length >= 12 &&
		bytes[0] === 0x52 &&
		bytes[1] === 0x49 &&
		bytes[2] === 0x46 &&
		bytes[3] === 0x46 &&
		bytes[8] === 0x57 &&
		bytes[9] === 0x45 &&
		bytes[10] === 0x42 &&
		bytes[11] === 0x50
	) {
		return 'image/webp';
	}
	if (bytes.length >= 12 && String.fromCharCode(bytes[4], bytes[5], bytes[6], bytes[7]) === 'ftyp') {
		const brand = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]);
		if (brand === 'avif' || brand === 'avis') return 'image/avif';
	}
	return null;
}

export function extensionAgrees(filename: string, mime: ImageMime) {
	const match = /\.([a-z0-9]+)$/i.exec(filename);
	const ext = match?.[1]?.toLowerCase();
	if (!ext) return true;
	if (mime === 'image/jpeg') return ext === 'jpg' || ext === 'jpeg';
	return ext === MIME_EXT[mime];
}

export function imageObjectPath(originalName: string, mime: ImageMime, now = new Date()) {
	const stem = originalName
		.replace(/\.[^.]+$/, '')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '')
		.slice(0, 40);
	const yyyy = now.getUTCFullYear();
	const mm = String(now.getUTCMonth() + 1).padStart(2, '0');
	return `site/${yyyy}/${mm}/${randomBytes(6).toString('hex')}-${stem || 'image'}.${MIME_EXT[mime]}`;
}

export function publicImageUrl(cdnBase: string, objectPath: string) {
	let url: URL;
	try {
		url = new URL(cdnBase);
	} catch {
		throw new BunnyError('BUNNY_CDN_BASE_URL must be an https address.');
	}
	if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) {
		throw new BunnyError('BUNNY_CDN_BASE_URL must be an https address.');
	}
	const prefix = `${url.origin}${url.pathname.replace(/\/$/, '')}`;
	return `${prefix}/${objectPath}`;
}

export function assertZoneName(zone: string) {
	if (!/^[A-Za-z0-9_-]+$/.test(zone)) throw new BunnyError('BUNNY_STORAGE_ZONE is not a valid zone name.');
	return zone;
}

export async function uploadImageToBunny(options: {
	zone: string;
	apiKey: string;
	region: string | undefined;
	cdnBase: string;
	filename: string;
	bytes: Uint8Array;
	declaredType: string;
}) {
	if (options.bytes.byteLength === 0) throw new BunnyError('That file is empty.');
	if (options.bytes.byteLength > MAX_UPLOAD_BYTES) throw new BunnyError('That image is larger than 20 MB.');
	const mime = sniffImage(options.bytes);
	if (!mime) throw new BunnyError('Upload a JPEG, PNG, WebP, or AVIF image.');
	const declared = options.declaredType.toLowerCase() === 'image/jpg' ? 'image/jpeg' : options.declaredType.toLowerCase();
	if (declared && declared !== 'application/octet-stream' && declared !== mime) {
		throw new BunnyError(`That file’s type (${declared}) does not match its contents (${mime}).`);
	}
	if (!extensionAgrees(options.filename, mime)) throw new BunnyError('That file’s extension does not match its contents.');

	const objectPath = imageObjectPath(options.filename, mime);
	const endpoint = storageEndpoint(options.zone, options.region, objectPath);
	const bytes = Uint8Array.from(options.bytes);
	let response: Response;
	try {
		response = await fetch(endpoint, {
			method: 'PUT',
			headers: {
				AccessKey: options.apiKey,
				'Content-Type': mime,
				'Content-Length': String(bytes.byteLength)
			},
			body: bytes,
			redirect: 'error',
			signal: AbortSignal.timeout(30_000)
		});
	} catch (error) {
		const detail = publicFailureDetail(error instanceof Error ? error.message : 'network error');
		console.error(`admin upload bunny request failed: ${detail}`);
		throw new BunnyError(`Bunny storage could not store the image (${detail}).`);
	}
	if (!response.ok) {
		const detail = publicFailureDetail(await response.text().catch(() => ''));
		console.error(`admin upload bunny response ${response.status} for ${endpoint}: ${detail || '(empty body)'}`);
		if (response.status === 401) throw new BunnyError(`Bunny storage rejected the API key (${response.status}).`);
		if (response.status === 404) throw new BunnyError(`The Bunny storage zone was not found (${response.status}).`);
		throw new BunnyError(`Bunny storage returned ${response.status}${detail ? `: ${detail}` : ''}.`);
	}
	return { url: publicImageUrl(options.cdnBase, objectPath), path: objectPath };
}
