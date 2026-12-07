/**
 * tsdown Build: emforms
 *
 * One entry per package export. `.astro` files and CSS ship as source; peers stay external.
 */

/**
 * External Dependencies
 */
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { defineConfig } from 'tsdown';

/** Suffix of CSS imported as a string (builder preview theme sheets). */
const INLINE = '?inline';

/** Bundles `*.css?inline` imports as a default-exported string, like Vite does. */
const inlineCss = {
  name: 'emforms:inline-css',
  /** Resolves the CSS path (package exports) from the importer, then marks it. */
  resolveId(id: string, importer?: string) {
    if (!id.endsWith(`.css${INLINE}`) || !importer) return null;
    return `${createRequire(importer).resolve(id.slice(0, -INLINE.length))}${INLINE}`;
  },
  /** Loads the marked CSS file as a JS string module. */
  async load(id: string) {
    if (!id.endsWith(`.css${INLINE}`)) return null;
    return `export default ${JSON.stringify(await readFile(id.slice(0, -INLINE.length), 'utf8'))};`;
  },
};

export default defineConfig({
  entry: {
    index: 'src/index.ts',
    plugin: 'src/plugin/entry.ts',
    'plugin-cf': 'src/plugin/entry-cf.ts',
    admin: 'src/admin/index.tsx',
    astro: 'src/astro/index.ts',
    'astro-helpers': 'src/astro/helpers.ts',
    client: 'src/client.ts',
  },
  format: 'esm',
  dts: true,
  platform: 'neutral',
  clean: true,
  plugins: [inlineCss],
  deps: {
    alwaysBundle: [/\.css\?inline$/],
    neverBundle: [
      /\.astro$/,
      /\.css$/,
      /^emdash/,
      /^@emdash-cms\//,
      /^react/,
      /^cloudflare:/,
      /^virtual:/,
      /^@cloudflare\/kumo/,
      /^@dnd-kit\//,
      /^@phosphor-icons\//,
      /^@tanstack\//,
    ],
  },
});
