/**
 * emformsPages() Astro Integration
 *
 * A plugin cannot add pages, so the `/f/[slug]` page (required for no-JS rejects, §6.6) ships as a one-line
 * integration: `integrations: [emformsPages()]`. Uses Astro's `injectRoute`, and skips it when the site has its own
 * `src/pages/f/[slug].astro` (both at once is an Astro route collision).
 * It also stops `astro dev` (Vite serves the whole project folder) from serving the private file store and SQLite
 * files. Never expose `astro dev` publicly anyway.
 */

/**
 * EmDash / Astro Dependencies
 */
import type { AstroIntegration } from 'astro';

/**
 * External Dependencies
 */
import { existsSync, readdirSync } from 'node:fs';

/** Route pattern every no-JS redirect points at. Fixed: the submit route builds `/f/<slug>` URLs. */
export const FORM_PAGE_PATTERN = '/f/[slug]';

/** Default folder of the `local` file store (as in the install docs). */
export const DEFAULT_FILES_DIR = './private/forms';

/** Vite's own `server.fs.deny` defaults (Vite 8): setting `deny` replaces them, so we keep them. */
export const VITE_DEFAULT_DENY = [
  '.env',
  '.env.*',
  '*.{crt,pem,key,p12,pfx,cer,der}',
  '.npmrc',
  '.yarnrc.yml',
  '**/.git/**',
];

/** SQLite database files (EmDash on Node keeps entries, sessions and settings in them). */
export const SQLITE_DENY = ['*.db', '*.db-*', '*.sqlite', '*.sqlite-*', '*.sqlite3', '*.sqlite3-*'];

/** Options of `emformsPages()`. */
export interface EmformsPagesOptions {
  /** Folder of the `local` file store, same as `emforms({ files: { dir } })`. Default `./private/forms`. */
  filesDir?: string;
}

/** Deny glob for a folder relative to the project (`./private/forms/` → `**\/private/forms/**`). */
export function folderGlob(dir: string): string {
  const clean = dir
    .replace(/\\/g, '/')
    .replace(/^(\.\/)+/, '')
    .replace(/\/+$/, '');
  return `**/${clean}/**`;
}

/** Vite plugin adding our deny patterns; keeps Vite's defaults unless the site set its own list. */
function denyPlugin(filesDir: string) {
  const ours = [folderGlob(filesDir), ...SQLITE_DENY];
  return {
    name: 'emforms:dev-fs-deny',
    /** Returns the deny list to merge (Vite concatenates arrays from plugin `config()` results). */
    config(user: { server?: { fs?: { deny?: string[] } } }) {
      const own = user.server?.fs?.deny;
      return { server: { fs: { deny: own ? ours : [...VITE_DEFAULT_DENY, ...ours] } } };
    },
  };
}

/** A page file Astro maps to `/f/[param]` (`[slug].astro`, `[id].ts`, `[slug]/index.astro`...); spreads excluded. */
const OWN_PAGE =
  /^\[(?!\.\.\.)[^\]/]+\](?:\.(?:astro|md|mdx|html|js|ts|mjs|mts)|\/index\.(?:astro|md|mdx|html|js|ts|mjs|mts))$/;

/** The site's own `/f/[param]` page under `srcDir/pages/f/`, or null. */
export function findOwnFormPage(srcDir: URL): string | null {
  const dir = new URL('pages/f/', srcDir);
  if (!existsSync(dir)) return null;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const names = entry.isDirectory()
      ? readdirSync(new URL(`${entry.name}/`, dir)).map((child) => `${entry.name}/${child}`)
      : [entry.name];
    const hit = names.find((name) => OWN_PAGE.test(name));
    if (hit) return `pages/f/${hit}`;
  }
  return null;
}

/** Returns the integration that injects `/f/[slug]` and guards the dev server. */
export function emformsPages(options: EmformsPagesOptions = {}): AstroIntegration {
  return {
    name: 'emforms-pages',
    hooks: {
      /** Adds the page (server-rendered, never prerendered) unless the site has its own, and the dev-server deny list. */
      'astro:config:setup': ({ config, injectRoute, updateConfig, logger }) => {
        const own = findOwnFormPage(config.srcDir);
        if (own) {
          // Same pattern twice is an Astro route collision; the site's file is the one that should answer.
          logger.warn(
            `Using your src/${own} for /f/[slug], so emformsPages() does not add its own page. It must render <FormPage slug={Astro.params.slug} />.`,
          );
        } else {
          injectRoute({ pattern: FORM_PAGE_PATTERN, entrypoint: 'emforms/astro/FormRoute.astro', prerender: false });
        }
        updateConfig({ vite: { plugins: [denyPlugin(options.filesDir ?? DEFAULT_FILES_DIR)] } });
      },
    },
  };
}
