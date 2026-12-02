import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

export const IMAGE_ADMIN_COOKIE = 'mvp_image_admin';
export const SESSION_MAX_AGE = 60 * 60 * 12;
const MIN_SECRET_LENGTH = 16;
const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILURES = 8;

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
	const payload = `v1.${exp}`;
	const sig = createHmac('sha256', secret).update(payload).digest('base64url');
	return `${payload}.${sig}`;
}

export function verifySession(token: string | undefined, secret: string | undefined, now = Date.now()) {
	if (!token || !secret || secret.length < MIN_SECRET_LENGTH) return false;
	const parts = token.split('.');
	if (parts.length !== 3) return false;
	const [version, exp, sig] = parts;
	if (version !== 'v1' || !exp || !/^\d+$/.test(exp) || !sig || !/^[A-Za-z0-9_-]+$/.test(sig)) return false;
	const expected = createHmac('sha256', secret).update(`${version}.${exp}`).digest('base64url');
	const left = Buffer.from(sig);
	const right = Buffer.from(expected);
	if (left.length !== right.length || !timingSafeEqual(left, right)) return false;
	return Number(exp) * 1000 > now;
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
