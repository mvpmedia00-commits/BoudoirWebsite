// @ts-check


import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import { defineConfig, envField } from 'astro/config';
import vercel from '@astrojs/vercel';

const isPrivatePath = (/** @type {string} */ page) => {
	try {
		const path = new URL(page).pathname;
		return (
			path === '/admin' ||
			path.startsWith('/admin/') ||
			path.startsWith('/api/') ||
			path === '/vault' ||
			path.startsWith('/vault/')
		);
	} catch {
		return false;
	}
};

const site = process.env.PUBLIC_SITE_URL || 'https://boudoir-website.vercel.app';

// https://astro.build/config
export default defineConfig({
  site,
  integrations: [mdx(), sitemap({ filter: (page) => !isPrivatePath(page) })],
  adapter: vercel(),
  // Static by default. Routes that check a cookie or a secret set `prerender = false`.
  output: 'static',
  redirects: {
    '/hub': '/films',
    '/magazine': '/store/mvp-media-magazine',
  },
  security: {
    // Astro only trusts the request Host header for these domains. Without them every
    // request looks like it came from localhost, so same-site form posts (the vault
    // login) fail Astro's cross-site check with a 403.
    allowedDomains: [
      { hostname: new URL(site).hostname },
      { hostname: '*.vercel.app' },
      { hostname: 'mvp-media.b-cdn.net' },
      { hostname: '*.b-cdn.net' },
    ],
  },
  env: {
    // Secrets are read from the environment on every request (not baked in at build time),
    // so changing them in Vercel takes effect without a rebuild.
    schema: {
      POCKETBASE_URL: envField.string({ context: 'server', access: 'secret', optional: true }),
      POCKETBASE_ADMIN_TOKEN: envField.string({ context: 'server', access: 'secret', optional: true }),
      ADMIN_DASH_TOKEN: envField.string({ context: 'server', access: 'secret', optional: true }),
      AI_VAULT_REVIEW_REQUIRED: envField.string({ context: 'server', access: 'secret', optional: true }),
      VAULT_ACCESS_CODE: envField.string({ context: 'server', access: 'secret', optional: true }),
      ADMIN_PASSWORD: envField.string({ context: 'server', access: 'secret', optional: true }),
      ADMIN_SESSION_SECRET: envField.string({ context: 'server', access: 'secret', optional: true }),
      BUNNY_STORAGE_ZONE: envField.string({ context: 'server', access: 'secret', optional: true }),
      BUNNY_STORAGE_API_KEY: envField.string({ context: 'server', access: 'secret', optional: true }),
      BUNNY_STORAGE_REGION: envField.string({ context: 'server', access: 'secret', optional: true }),
      BUNNY_CDN_BASE_URL: envField.string({ context: 'server', access: 'secret', optional: true }),
      GITHUB_CONTENT_TOKEN: envField.string({ context: 'server', access: 'secret', optional: true }),
      GITHUB_REPO: envField.string({ context: 'server', access: 'secret', optional: true }),
    },
  },
  vite: {
    // Keep the Vite cache out of node_modules; on Windows, locked files there break `astro dev`.
    cacheDir: '.cache/vite',
  },
});
