/**
 * Vitest: workerd (same unit test files as Node)
 *
 * `*.int.test.ts` boot EmDash on `node:sqlite`, so they run on Node only.
 */

/**
 * External Dependencies
 */
import { defineConfig, mergeConfig } from 'vitest/config';

/**
 * Internal Dependencies
 */
import { workerdConfig } from '../../tooling/vitest-presets.ts';

const base = await workerdConfig(import.meta.url);

export default defineConfig(
  mergeConfig(base, { test: { exclude: [...(base.test?.exclude ?? []), '**/*.int.test.ts'] } }),
);
