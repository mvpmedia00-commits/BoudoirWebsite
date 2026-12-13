import { createHash } from 'node:crypto';
import { AI_VAULT_REVIEW_REQUIRED, BUNNY_STORAGE_API_KEY } from 'astro:env/server';
import { AI_ART_FOLDER, AI_ART_REGION, AI_ART_ZONE, aiArtStorageUrl, safeMediaName } from './aiArt';
import { sniffImage, storageEndpoint } from './bunnyUpload';

const REVIEW_FOLDER = AI_ART_FOLDER + '/review-v1/';
const KEY = /^[a-f0-9]{64}$/;
const MAX_BYTES = 32 * 1024 * 1024;
export type ReviewStatus = 'pending' | 'approved' | 'removed';
type ReviewState = { approved: Set<string>; removed: Set<string>; queued: Set<string>; queueEnabled: boolean };
const QUEUE_SETTING = 'queue-enabled.txt';
type Decision = 'approve' | 'hide' | 'remove' | 'restore';

// Removal always applies. Requiring approval for all stills is a separate opt-in.
export const reviewHoldsEnabled = () => AI_VAULT_REVIEW_REQUIRED === 'true';

export const aiReviewKey = (filename: string) => createHash('sha256').update(filename).digest('hex');
export const aiImageDigest = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');

function storage(path: string, init: RequestInit = {}) {
	const key = BUNNY_STORAGE_API_KEY?.trim();
	if (!key) throw new Error('Vault storage is not configured');
	return fetch(storageEndpoint(AI_ART_ZONE, AI_ART_REGION, path), {
		...init,
		headers: { ...init.headers, AccessKey: key },
		cache: 'no-store',
		redirect: 'error',
		signal: AbortSignal.timeout(10000)
	});
}

async function readState(): Promise<ReviewState> {
	const response = await storage(REVIEW_FOLDER, { headers: { Accept: 'application/json' } });
	const approved = new Set<string>();
	const removed = new Set<string>();
	const queued = new Set<string>();
	let queueEnabled = false;
	if (response.status === 404) {
		await response.body?.cancel();
		return { approved, removed, queued, queueEnabled };
	}
	if (!response.ok) {
		await response.body?.cancel();
		throw new Error('Vault review status unavailable');
	}
	const payload: unknown = await response.json();
	if (!Array.isArray(payload)) throw new Error('Invalid Vault review directory');
	for (const row of payload) {
		const name = row?.ObjectName;
		if (typeof name !== 'string' || row?.IsDirectory) continue;
		if (name === QUEUE_SETTING) queueEnabled = true;
		const entry = /^(approved|removed|queued)-([a-f0-9]{64})\.txt$/.exec(name);
		if (!entry) continue;
		const key = entry[2]!;
		if (entry[1] === 'approved') approved.add(key);
		else {
			removed.add(key);
			if (entry[1] === 'queued') queued.add(key);
		}
	}
	return { approved, removed, queued, queueEnabled };
}

// Coalesce only in-flight reads; never reuse a stale approval across requests.
let pending: Promise<ReviewState> | undefined;
export function getAiArtReviewState() {
	return pending ??= readState().finally(() => { pending = undefined; });
}

export function reviewStatusForKey(state: ReviewState, key: string): ReviewStatus {
	return state.removed.has(key) ? 'removed' : state.approved.has(key) ? 'approved' : 'pending';
}

export function reviewStatus(state: ReviewState, filename: string): ReviewStatus {
	return reviewStatusForKey(state, aiReviewKey(filename));
}

export function isQueuedForBunnyDeletion(state: ReviewState, filename: string) {
	return state.queued.has(aiReviewKey(filename));
}

export function isQueuedReviewKey(state: ReviewState, key: string) {
	return state.queued.has(key);
}

/** Removed videos stay off the members vault. With review holds on, unapproved videos do too. */
export function memberMaySeeReviewKey(state: ReviewState, key: string) {
	if (state.removed.has(key)) return false;
	if (reviewHoldsEnabled() && !state.approved.has(key)) return false;
	return true;
}

export async function memberMayViewVideo(id: string) {
	if (!KEY.test(id)) return false;
	try {
		return memberMaySeeReviewKey(await getAiArtReviewState(), id);
	} catch {
		return false;
	}
}

export async function setBunnyDeletionQueueEnabled(enabled: boolean) {
	const response = await storage(REVIEW_FOLDER + QUEUE_SETTING, enabled
		? { method: 'PUT', headers: { 'Content-Type': 'text/plain' }, body: 'on' }
		: { method: 'DELETE' });
	await response.body?.cancel();
	if (!response.ok && !(!enabled && response.status === 404)) throw new Error('Queue setting was not saved');
}

function marker(type: 'approved' | 'removed' | 'queued', key: string) {
	if (!KEY.test(key)) throw new Error('Invalid review key');
	return REVIEW_FOLDER + type + '-' + key + '.txt';
}

export async function aiVaultImagePermission(filename: string): Promise<{ digest?: string } | null> {
	const state = await getAiArtReviewState();
	const status = reviewStatus(state, filename);
	if (status === 'removed') return null;
	if (!reviewHoldsEnabled()) return {};
	if (status !== 'approved') return null;
	const found = await storage(marker('approved', aiReviewKey(filename)));
	if (!found.ok) {
		await found.body?.cancel();
		return null;
	}
	const digest = (await found.text()).trim();
	return KEY.test(digest) ? { digest } : null;
}

export async function readAiVaultOriginal(filename: string) {
	if (!safeMediaName(filename, 'image')) throw new Error('Invalid Vault image name');
	const key = BUNNY_STORAGE_API_KEY?.trim();
	if (!key) throw new Error('Vault storage is not configured');
	const response = await fetch(aiArtStorageUrl(AI_ART_FOLDER + '/' + filename), {
		headers: { AccessKey: key },
		cache: 'no-store',
		redirect: 'error',
		signal: AbortSignal.timeout(12000)
	});
	if (!response.ok || !response.body) {
		await response.body?.cancel();
		throw new Error('Vault image unavailable');
	}
	const parts: Uint8Array[] = [];
	const reader = response.body.getReader();
	let bytes = 0;
	try {
		for (;;) {
			const next = await reader.read();
			if (next.done) break;
			bytes += next.value.byteLength;
			if (bytes > MAX_BYTES) throw new Error('Vault image exceeds the review size limit');
			parts.push(next.value);
		}
	} finally {
		await reader.cancel();
	}
	const raw = Buffer.concat(parts);
	if (!sniffImage(raw)) throw new Error('Vault file is not a supported image');
	return raw;
}

async function deleteMarker(type: 'approved' | 'removed' | 'queued', key: string) {
	const response = await storage(marker(type, key), { method: 'DELETE' });
	await response.body?.cancel();
	if (!response.ok && response.status !== 404) throw new Error('Vault review decision was not saved');
}

async function applyReview(key: string, decision: Decision, options: {
	filename: string;
	videoId?: string;
	approveBody: () => Promise<string>;
}) {
	if (!KEY.test(key)) return false;
	if (decision !== 'remove' && decision !== 'restore' && !reviewHoldsEnabled()) return false;
	// Fresh read prevents a recently removed item from being republished by a stale tab.
	const state = await readState();
	if (decision === 'approve' && state.removed.has(key)) return false;
	if (decision === 'hide' && !state.approved.has(key)) return true;
	if (decision === 'restore') {
		await deleteMarker('removed', key);
		await deleteMarker('queued', key);
		return true;
	}
	const queued = decision === 'remove' && state.queueEnabled;
	const object = marker(decision === 'remove' ? queued ? 'queued' : 'removed' : 'approved', key);
	const response = decision === 'hide'
		? await storage(object, { method: 'DELETE' })
		: await storage(object, {
			method: 'PUT',
			headers: { 'Content-Type': 'text/plain' },
			body: decision === 'approve' ? await options.approveBody()
				: queued ? JSON.stringify({
					filename: options.filename,
					...(options.videoId ? { videoId: options.videoId } : {}),
					queuedAt: new Date().toISOString()
				}) : 'removed'
		});
	await response.body?.cancel();
	if (!response.ok && !(decision === 'hide' && response.status === 404)) throw new Error('Vault review decision was not saved');
	return queued ? 'queued' as const : true;
}

export function setAiArtReview(filename: string, decision: Decision) {
	return applyReview(aiReviewKey(filename), decision, {
		filename,
		approveBody: async () => aiImageDigest(await readAiVaultOriginal(filename))
	});
}

/** Same review markers as images. The key is the catalog video id, not a new store. */
export function setAiArtVideoReview(videoId: string, filename: string, decision: Decision) {
	return applyReview(videoId, decision, {
		filename,
		videoId,
		approveBody: async () => 'video'
	});
}
