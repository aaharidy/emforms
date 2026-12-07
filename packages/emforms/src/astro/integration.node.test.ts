/**
 * emformsPages(): the site's own /f/ page (Node only: real folders)
 */

/**
 * External Dependencies
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { emformsPages, findOwnFormPage } from './integration';

/** Temp site roots made by a test. */
const made: string[] = [];

afterEach(() => {
  for (const dir of made.splice(0)) rmSync(dir, { recursive: true, force: true });
});

/** A temp `src/` with the given files under `src/pages/`; returns its URL. */
function site(files: string[]): URL {
  const root = mkdtempSync(join(tmpdir(), 'emforms-pages-'));
  made.push(root);
  for (const file of files) {
    const path = join(root, 'src', 'pages', file);
    mkdirSync(join(path, '..'), { recursive: true });
    writeFileSync(path, '---\n---\n');
  }
  return pathToFileURL(`${join(root, 'src')}/`);
}

/** Runs the setup hook on a site; returns injected routes and warnings. */
function setup(srcDir: URL): { routes: unknown[]; warnings: string[] } {
  const routes: unknown[] = [];
  const warnings: string[] = [];
  const hook = emformsPages().hooks['astro:config:setup'] as unknown as (o: unknown) => void;
  hook({
    config: { srcDir },
    injectRoute: (r: unknown) => routes.push(r),
    updateConfig: () => undefined,
    logger: { warn: (m: string) => warnings.push(m) },
  });
  return { routes, warnings };
}

describe('findOwnFormPage', () => {
  it('finds [slug].astro, any one-param name and [x]/index files', () => {
    expect(findOwnFormPage(site(['f/[slug].astro']))).toBe('pages/f/[slug].astro');
    expect(findOwnFormPage(site(['f/[id].ts']))).toBe('pages/f/[id].ts');
    expect(findOwnFormPage(site(['f/[slug]/index.astro']))).toBe('pages/f/[slug]/index.astro');
  });

  it('ignores other pages, rest params and a missing folder', () => {
    expect(findOwnFormPage(site(['f/contact.astro', 'f/[...all].astro', 'index.astro']))).toBeNull();
    expect(findOwnFormPage(site([]))).toBeNull();
  });
});

describe('emformsPages() with the site’s own page', () => {
  it('does not inject /f/[slug] and says which file answers', () => {
    const { routes, warnings } = setup(site(['f/[slug].astro']));
    expect(routes).toEqual([]);
    expect(warnings).toEqual([expect.stringContaining('src/pages/f/[slug].astro')]);
  });

  it('injects its page when the site has none', () => {
    expect(setup(site(['about.astro'])).routes).toHaveLength(1);
  });
});
