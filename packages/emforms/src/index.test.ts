/**
 * Descriptor and Options Tests (Node + workerd)
 */

/**
 * External Dependencies
 */
import { describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { emforms, emformsPages, pickEntrypoint } from './index';
import { parseOptions } from './options';

describe('emforms()', () => {
  it('returns a native descriptor with JSON options', () => {
    const d = emforms({ files: { driver: 'local', dir: './private/forms' } });
    expect(d.id).toBe('emforms');
    expect(d.format).toBe('native');
    expect(d.entrypoint).toBe('emforms/plugin');
    expect(d.adminEntry).toBe('emforms/admin');
    expect(d.componentsEntry).toBe('emforms/astro');
    expect(JSON.parse(JSON.stringify(d.options))).toEqual(d.options);
  });

  it('picks the Workers-only entry for R2 (D36)', () => {
    expect(pickEntrypoint({ files: { driver: 'r2', binding: 'FORMS_FILES' } })).toBe('emforms/plugin-cf');
    expect(pickEntrypoint({})).toBe('emforms/plugin');
  });
});

describe('parseOptions', () => {
  it('applies defaults', () => {
    expect(parseOptions(undefined)).toEqual({ workersPlan: 'free', eventsPerMinute: 600 });
  });

  it('refuses a bad driver with a readable message', () => {
    expect(() => parseOptions({ files: { driver: 's3' } })).toThrow(/invalid options at "files.driver"/);
  });
});

/** Setup hook options the integration uses. */
interface SetupArgs {
  config: { srcDir: URL };
  injectRoute(r: unknown): void;
  updateConfig(c: { vite?: { plugins?: unknown[] } }): void;
  logger: { warn(message: string): void };
}

/** A source folder that does not exist (no own /f/ page). */
const NO_SRC = new URL('file:///emforms-test-missing/src/');

/** Runs the setup hook; returns injected routes and the Vite plugin's `config()` result for a user config. */
function runSetup(integration: ReturnType<typeof emformsPages>, userConfig: Record<string, unknown> = {}) {
  const routes: unknown[] = [];
  const plugins: Array<{ config?(c: unknown): { server: { fs: { deny: string[] } } } }> = [];
  const setup = integration.hooks['astro:config:setup'] as unknown as (o: SetupArgs) => void;
  setup({
    config: { srcDir: NO_SRC },
    injectRoute: (r) => routes.push(r),
    updateConfig: (c) => plugins.push(...((c.vite?.plugins ?? []) as typeof plugins)),
    logger: { warn: () => undefined },
  });
  return { routes, deny: plugins[0]?.config?.(userConfig).server.fs.deny ?? [] };
}

describe('emformsPages()', () => {
  it('injects the never-prerendered /f/[slug] page', () => {
    const { routes } = runSetup(emformsPages());
    expect(routes).toEqual([{ pattern: '/f/[slug]', entrypoint: 'emforms/astro/FormRoute.astro', prerender: false }]);
  });

  it('keeps the dev server from serving the private file store and SQLite files (Vite defaults kept)', () => {
    const { deny } = runSetup(emformsPages());
    expect(deny).toEqual(expect.arrayContaining(['.env', '**/.git/**', '**/private/forms/**', '*.db', '*.db-*']));
  });

  it('denies a custom store folder, and only adds to a deny list the site already set', () => {
    const { deny } = runSetup(emformsPages({ filesDir: './data/uploads-private/' }), {
      server: { fs: { deny: ['secret.txt'] } },
    });
    expect(deny).toContain('**/data/uploads-private/**');
    expect(deny).not.toContain('.env');
  });
});
