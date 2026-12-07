/**
 * Shared Vitest Presets
 *
 * One place for timeouts, the `@/` alias and the workerd runner, used by every package config.
 */

/**
 * External Dependencies
 */
import { fileURLToPath } from 'node:url';
import type { ViteUserConfig } from 'vitest/config';

/** House timeouts: a slow test is a bug. */
export const TEST_TIMEOUTS = { testTimeout: 2000, hookTimeout: 5000 } as const;

/** Compatibility date used for every workerd test run. */
export const WORKERD_COMPAT_DATE = '2026-11-01';

/** Builds the `@/` alias for a package (only `@/`, never `@emforms/*`). */
export function srcAlias(configUrl: string): Array<{ find: RegExp; replacement: string }> {
  const src = fileURLToPath(new URL('./src/', configUrl));
  return [{ find: /^@\//, replacement: src.replace(/\\/g, '/') }];
}

/** Node 22 project config for one package. */
export function nodeConfig(
  configUrl: string,
  include: string[] = ['src/**/*.test.ts', 'test/**/*.test.ts'],
): ViteUserConfig {
  return {
    resolve: { alias: srcAlias(configUrl) },
    test: { name: 'node', include, exclude: ['**/*.workerd.test.ts', '**/node_modules/**'], ...TEST_TIMEOUTS },
  };
}

/** workerd project config for one package; runs the same tests through @cloudflare/vitest-plugin. */
export async function workerdConfig(
  configUrl: string,
  include: string[] = ['src/**/*.test.ts', 'test/**/*.test.ts'],
): Promise<ViteUserConfig> {
  const { cloudflareTest } = await import('@cloudflare/vitest-plugin');
  return {
    plugins: [
      cloudflareTest({
        miniflare: { compatibilityDate: WORKERD_COMPAT_DATE, compatibilityFlags: ['nodejs_compat'] },
      }),
    ],
    resolve: { alias: srcAlias(configUrl) },
    test: { name: 'workerd', include, exclude: ['**/*.node.test.ts', '**/node_modules/**'], ...TEST_TIMEOUTS },
  };
}
