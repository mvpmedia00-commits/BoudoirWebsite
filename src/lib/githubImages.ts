import { GITHUB_CONTENT_TOKEN, GITHUB_REPO } from 'astro:env/server';
import { ImageContentError, normalizeImageDocument, serializeImageDocument, type ImageDocument } from './imageContent';
import { siteImages } from './siteImages';

export const DEFAULT_GITHUB_REPO = 'mvpmedia00-commits/BoudoirWebsite';
export const IMAGES_PATH = 'src/content/images.json';
const COMMIT_IDENTITY = { name: 'mvpmedia00-commits', email: 'mvpmedia00@gmail.com' };

export class GithubError extends Error {
	constructor(message: string) {
		super(message);
		this.name = 'GithubError';
	}
}

export function githubRepo() {
	const repo = (GITHUB_REPO || DEFAULT_GITHUB_REPO).trim();
	if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)) {
		throw new GithubError('GITHUB_REPO must look like owner/name.');
	}
	return repo;
}

function headers(token: string) {
	return {
		Accept: 'application/vnd.github+json',
		Authorization: `Bearer ${token}`,
		'X-GitHub-Api-Version': '2022-11-28',
		'User-Agent': 'mvp-media-image-admin'
	};
}

async function safeGithubMessage(response: Response) {
	const body = (await response.json().catch(() => null)) as { message?: unknown } | null;
	const message = typeof body?.message === 'string' ? body.message.slice(0, 180) : '';
	if (!message || /ghp_|github_pat|bearer|token/i.test(message)) return '';
	return message;
}

async function githubFailure(response: Response, fallback: string) {
	const detail = await safeGithubMessage(response);
	if (response.status === 401 || response.status === 403) {
		throw new GithubError('GitHub rejected the token. It needs permission to write repository contents.');
	}
	if (response.status === 409) {
		throw new GithubError('The image file changed on main. Reload this page and save again.');
	}
	throw new GithubError(detail ? `${fallback} ${detail}` : fallback);
}

export async function readRepoFile(token: string, repo: string) {
	const response = await fetch(`https://api.github.com/repos/${repo}/contents/${IMAGES_PATH}?ref=main`, {
		headers: headers(token),
		redirect: 'error',
		signal: AbortSignal.timeout(15_000)
	});
	if (response.status === 404) return null;
	if (!response.ok) await githubFailure(response, 'GitHub could not read the image file.');
	const body = (await response.json()) as { content?: unknown; sha?: unknown };
	if (typeof body.content !== 'string' || typeof body.sha !== 'string') {
		throw new GithubError('GitHub returned an unexpected image file.');
	}
	const text = Buffer.from(body.content.replace(/\s/g, ''), 'base64').toString('utf8');
	if (text.length > 1_500_000) throw new GithubError('The image file is too large to edit here.');
	return { text, sha: body.sha };
}

export async function loadEditableImages(): Promise<{ document: ImageDocument; note: string; revision: string | null }> {
	const token = GITHUB_CONTENT_TOKEN?.trim();
	if (!token) {
		return {
			document: siteImages,
			revision: null,
			note: 'Showing the images in this deployment. Saving needs GITHUB_CONTENT_TOKEN on the server.'
		};
	}
	try {
		const remote = await readRepoFile(token, githubRepo());
		if (!remote) {
			return {
				document: siteImages,
				revision: null,
				note: 'main does not have the image file yet. Showing the images in this deployment.'
			};
		}
		return {
			document: normalizeImageDocument(JSON.parse(remote.text) as unknown),
			revision: remote.sha,
			note: 'Showing the latest images on main. Save commits them, then Vercel rebuilds the site.'
		};
	} catch (error) {
		if (error instanceof ImageContentError) {
			return { document: siteImages,
				revision: null, note: `${error.message} Showing the images in this deployment.` };
		}
		const message = error instanceof GithubError ? error.message : 'Could not read the repository.';
		return { document: siteImages,
				revision: null, note: `${message} Showing the images in this deployment.` };
	}
}

export async function commitImageDocument(document: ImageDocument, expectedRevision: string) {
	const token = GITHUB_CONTENT_TOKEN?.trim();
	if (!token) throw new GithubError('Saving is not configured. Set GITHUB_CONTENT_TOKEN on the server.');
	const repo = githubRepo();
	const text = serializeImageDocument(document);
	const current = await readRepoFile(token, repo);
	if (current?.text === text) return { unchanged: true, revision: current.sha };
	if (!current || current.sha !== expectedRevision) throw new GithubError('The image file changed on main. Reload before saving to avoid overwriting newer changes.');
	const response = await fetch(`https://api.github.com/repos/${repo}/contents/${IMAGES_PATH}`, {
		method: 'PUT',
		headers: { ...headers(token), 'Content-Type': 'application/json' },
		body: JSON.stringify({
			message: 'chore: update site images',
			content: Buffer.from(text, 'utf8').toString('base64'),
			branch: 'main',
			...(current ? { sha: current.sha } : {}),
			author: COMMIT_IDENTITY,
			committer: COMMIT_IDENTITY
		}),
		redirect: 'error',
		signal: AbortSignal.timeout(20_000)
	});
	if (!response.ok) await githubFailure(response, 'GitHub could not save the image file.');
	const saved = await response.json() as { content?: { sha?: string } };
	if (!saved.content?.sha) throw new GithubError('Save response was incomplete. Reload to check the saved images.');
	return { unchanged: false, revision: saved.content.sha };
}
