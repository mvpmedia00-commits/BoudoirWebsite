import { createHash, randomBytes } from 'node:crypto';
import { BUNNY_STORAGE_API_KEY } from 'astro:env/server';
import { AI_ART_FOLDER, AI_ART_REGION, AI_ART_ZONE, isAiArtId } from './aiArt';
import { storageEndpoint } from './bunnyUpload';

// One place to rename, add, or remove the member tabs.
export const AI_VAULT_TAGS = [
	{ id: 'mvpmedia', label: 'MVPmedia' },
	{ id: 'collab-expert', label: 'Collab.expert' },
	{ id: 'art', label: 'Art' },
	{ id: 'nudes', label: 'Nudes' },
	{ id: 'damages', label: 'Damages' }
] as const;

export const AI_VAULT_REPORT_REASONS = [
	{ id: 'inappropriate', label: 'Inappropriate' },
	{ id: 'broken', label: 'Broken or damaged' },
	{ id: 'duplicate', label: 'Duplicate' },
	{ id: 'other', label: 'Other' }
] as const;

export type VaultTagId = (typeof AI_VAULT_TAGS)[number]['id'];
export type VaultReportReason = (typeof AI_VAULT_REPORT_REASONS)[number]['id'] | '';

const TAG_IDS = new Set<string>(AI_VAULT_TAGS.map((tag) => tag.id));
const REASONS = new Set<string>(['', ...AI_VAULT_REPORT_REASONS.map((reason) => reason.id)]);
const FOLDER = `${AI_ART_FOLDER}/member-v1/`;
const TAG_FILE = /^tag-([a-f0-9]{64})-([a-z0-9-]+)\.txt$/;
const REPORT_FILE = /^report-([a-z0-9]{8,40})\.txt$/;
const NOTE_LIMIT = 400;

export type VaultReport = {
	id: string;
	itemId: string;
	kind: 'image' | 'video';
	filename: string;
	reason: VaultReportReason;
	note: string;
	at: string;
};

export function isVaultTag(value: string | null | undefined): value is VaultTagId {
	return typeof value === 'string' && TAG_IDS.has(value);
}

export function vaultTagLabel(id: string) {
	return AI_VAULT_TAGS.find((tag) => tag.id === id)?.label ?? id;
}

export function vaultReasonLabel(id: string) {
	if (!id) return 'No reason given';
	return AI_VAULT_REPORT_REASONS.find((reason) => reason.id === id)?.label ?? 'No reason given';
}

export function cleanReportReason(value: unknown): VaultReportReason | null {
	return typeof value === 'string' && REASONS.has(value) ? value as VaultReportReason : null;
}

export function cleanReportNote(value: unknown) {
	if (value == null || value === '') return '';
	if (typeof value !== 'string') return null;
	const note = value.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
	return note.length <= NOTE_LIMIT ? note : null;
}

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

type Listed = { tags: Map<string, VaultTagId[]>; reportIds: string[] };

let cached: { at: number; value: Listed } | undefined;
let pending: Promise<Listed> | undefined;
let pendingGeneration = 0;
let generation = 0;

function remember(value: Listed, seen: number) {
	if (generation === seen) cached = { at: Date.now(), value };
	return value;
}

async function listFolder(): Promise<Listed> {
	const response = await storage(FOLDER, { headers: { Accept: 'application/json' } });
	const tags = new Map<string, VaultTagId[]>();
	const reportIds: string[] = [];
	if (response.status === 404) {
		await response.body?.cancel();
		return { tags, reportIds };
	}
	if (!response.ok) {
		await response.body?.cancel();
		throw new Error('Vault tags unavailable');
	}
	const payload: unknown = await response.json();
	if (!Array.isArray(payload)) throw new Error('Invalid Vault tag directory');
	for (const row of payload) {
		const name = row?.ObjectName;
		if (typeof name !== 'string' || row?.IsDirectory) continue;
		const tag = TAG_FILE.exec(name);
		if (tag && isVaultTag(tag[2])) {
			const current = tags.get(tag[1]!) ?? [];
			if (!current.includes(tag[2])) current.push(tag[2]);
			tags.set(tag[1]!, current);
			continue;
		}
		const report = REPORT_FILE.exec(name);
		if (report) reportIds.push(report[1]!);
	}
	for (const [id, names] of tags) {
		tags.set(id, AI_VAULT_TAGS.map((tag) => tag.id).filter((tag) => names.includes(tag)));
	}
	reportIds.sort().reverse();
	return { tags, reportIds };
}

async function listed() {
	if (cached && Date.now() - cached.at < 20_000) return cached.value;
	const seen = generation;
	if (!pending || pendingGeneration !== seen) {
		pendingGeneration = seen;
		pending = listFolder().finally(() => {
			if (pendingGeneration === seen) pending = undefined;
		});
	}
	return remember(await pending, seen);
}

export function invalidateVaultTags() {
	generation += 1;
	cached = undefined;
}

export async function listTagIndex() {
	try {
		return (await listed()).tags;
	} catch {
		return new Map<string, VaultTagId[]>();
	}
}

export async function tagsForItem(id: string): Promise<VaultTagId[]> {
	if (!isAiArtId(id)) return [];
	return (await listTagIndex()).get(id) ?? [];
}

export async function reportCount() {
	try {
		return (await listed()).reportIds.length;
	} catch {
		return 0;
	}
}

function tagPath(id: string, tag: VaultTagId) {
	if (!isAiArtId(id) || !isVaultTag(tag)) throw new Error('Invalid Vault tag');
	return `${FOLDER}tag-${id}-${tag}.txt`;
}

export async function setItemTag(id: string, tag: VaultTagId, on: boolean) {
	const response = await storage(tagPath(id, tag), on
		? { method: 'PUT', headers: { 'Content-Type': 'text/plain' }, body: '1' }
		: { method: 'DELETE' });
	await response.body?.cancel();
	if (!response.ok && !( !on && response.status === 404)) throw new Error('Vault tag was not saved');
	invalidateVaultTags();
}

const hits = new Map<string, { count: number; reset: number }>();

export function allowVaultWrite(actor: string, limit: number, windowMs: number) {
	const now = Date.now();
	if (hits.size > 4000) {
		for (const [key, row] of hits) if (row.reset <= now) hits.delete(key);
	}
	const row = hits.get(actor);
	if (!row || row.reset <= now) {
		hits.set(actor, { count: 1, reset: now + windowMs });
		return true;
	}
	if (row.count >= limit) return false;
	row.count += 1;
	return true;
}

export function vaultActor(cookie: string | undefined) {
	return createHash('sha256').update(cookie || 'anonymous').digest('hex').slice(0, 24);
}

export async function saveVaultReport(input: Omit<VaultReport, 'id'>) {
	const id = `${Date.now().toString(36)}${randomBytes(4).toString('hex')}`;
	const body = JSON.stringify({
		itemId: input.itemId,
		kind: input.kind,
		filename: input.filename,
		reason: input.reason,
		note: input.note,
		at: input.at
	});
	if (body.length > 1200) throw new Error('Vault report is too long');
	const response = await storage(`${FOLDER}report-${id}.txt`, {
		method: 'PUT',
		headers: { 'Content-Type': 'application/json' },
		body
	});
	await response.body?.cancel();
	if (!response.ok) throw new Error('Vault report was not saved');
	invalidateVaultTags();
	return id;
}

function readReport(id: string, raw: string): VaultReport | null {
	if (!REPORT_FILE.test(`report-${id}.txt`)) return null;
	let parsed: unknown;
	try {
		parsed = JSON.parse(raw);
	} catch {
		return null;
	}
	if (!parsed || typeof parsed !== 'object') return null;
	const row = parsed as Record<string, unknown>;
	const itemId = typeof row.itemId === 'string' ? row.itemId : '';
	const reason = cleanReportReason(row.reason);
	const note = cleanReportNote(row.note);
	if (!isAiArtId(itemId) || (row.kind !== 'image' && row.kind !== 'video')) return null;
	if (reason === null || note === null || typeof row.filename !== 'string' || row.filename.length > 240) return null;
	if (typeof row.at !== 'string' || !/^\d{4}-\d{2}-\d{2}T/.test(row.at)) return null;
	return { id, itemId, kind: row.kind, filename: row.filename, reason, note, at: row.at };
}

export async function listVaultReports(limit = 80): Promise<VaultReport[]> {
	const ids = (await listed()).reportIds.slice(0, limit);
	const reports: VaultReport[] = [];
	for (let index = 0; index < ids.length; index += 8) {
		const batch = await Promise.all(ids.slice(index, index + 8).map(async (id) => {
			const response = await storage(`${FOLDER}report-${id}.txt`);
			if (!response.ok) {
				await response.body?.cancel();
				return null;
			}
			return readReport(id, await response.text());
		}));
		for (const report of batch) if (report) reports.push(report);
	}
	return reports.sort((a, b) => (a.at < b.at ? 1 : -1));
}

export async function dismissVaultReport(id: string) {
	if (!REPORT_FILE.test(`report-${id}.txt`)) return false;
	const response = await storage(`${FOLDER}report-${id}.txt`, { method: 'DELETE' });
	await response.body?.cancel();
	if (!response.ok && response.status !== 404) throw new Error('Vault report was not dismissed');
	invalidateVaultTags();
	return true;
}
