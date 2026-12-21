import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

export const IMAGE_ADMIN_COOKIE = 'mvp_image_admin';
export const SESSION_MAX_AGE = 60 * 60 * 12;
const MIN_SECRET_LENGTH = 16;
const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILURES = 8;
const MAX_TRACKED_CLIENTS = 4096;

type Failure = { count: number; resetAt: number };

const failures = new Map<string, Failure>();

export const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function adminSecretsReady(password: string | undefined, secret: string | undefined) {
	return Boolean(password && password.length > 0 && secret && secret.length >= MIN_SECRET_LENGTH);
}

export function passwordsMatch(entered: string, expected: string) {
	const digest = (value: string) => createHash('sha256').update(value).digest();
	const candidate = entered.length > 500 ? '' : entered;
	const left = digest(candidate);
	const right = digest(expected || ' ');
	return expected.length > 0 && timingSafeEqual(left, right);
}

export function issueSession(secret: string, now = Date.now()) {
	const exp = Math.floor(now / 1000) + SESSION_MAX_AGE;
	const payload = `v2.${exp}.${randomBytes(16).toString('base64url')}`;
	const sig = createHmac('sha256', secret).update(payload).digest('base64url');
	return `${payload}.${sig}`;
}

export function verifySession(token: string | undefined, secret: string | undefined, now = Date.now()) {
	if (!token || !secret || secret.length < MIN_SECRET_LENGTH) return false;
	const parts = token.split('.');
	if (parts.length !== 4) return false;
	const [version, exp, nonce, sig] = parts;
	if (version !== 'v2' || !exp || !/^\d{1,12}$/.test(exp) || !nonce || !/^[A-Za-z0-9_-]{22}$/.test(nonce) || !sig || !/^[A-Za-z0-9_-]{43}$/.test(sig)) return false;
	const expected = createHmac('sha256', secret).update(`${version}.${exp}.${nonce}`).digest('base64url');
	const left = Buffer.from(sig);
	const right = Buffer.from(expected);
	if (left.length !== right.length || !timingSafeEqual(left, right)) return false;
	const expires = Number(exp) * 1000;
	return expires > now && expires <= now + SESSION_MAX_AGE * 1000;
}

export function failureDelay(count: number) {
	return Math.min(8000, 750 * 2 ** Math.max(0, count - 1));
}

/** Per-process lockout plus a delay. Serverless instances do not share the counter; the delay still applies to every failure. */
export function loginBlocked(key: string, now = Date.now()) {
	const entry = failures.get(key);
	if (!entry || entry.resetAt <= now) return false;
	return entry.count >= MAX_FAILURES;
}

export function recordLoginFailure(key: string, now = Date.now()) {
	const entry = failures.get(key);
	if (!entry || entry.resetAt <= now) {
		for (const [client, failure] of failures) {
			if (failure.resetAt <= now) failures.delete(client);
		}
		if (failures.size >= MAX_TRACKED_CLIENTS && !failures.has(key)) return 8000;
		failures.set(key, { count: 1, resetAt: now + WINDOW_MS });
		return failureDelay(1);
	}
	entry.count += 1;
	return failureDelay(entry.count);
}

export function clearLoginFailures(key: string) {
	failures.delete(key);
}

export function retryAfterSeconds(key: string, now = Date.now()) {
	const entry = failures.get(key);
	if (!entry || entry.resetAt <= now) return 1;
	return Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
}
