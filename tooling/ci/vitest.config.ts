/**
 * Vitest: CI check scripts (Node only, pure functions; no network, no builds)
 */

/**
 * External Dependencies
 */
import { defineConfig } from 'vitest/config';

/**
 * Internal Dependencies
 */
import { TEST_TIMEOUTS } from '../vitest-presets.ts';

export default defineConfig({
  test: { root: import.meta.dirname, include: ['test/**/*.test.mjs'], environment: 'node', ...TEST_TIMEOUTS },
});
