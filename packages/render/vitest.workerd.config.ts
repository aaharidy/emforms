/**
 * Vitest: workerd (same test files as Node)
 */

/**
 * External Dependencies
 */
import { defineConfig } from 'vitest/config';

/**
 * Internal Dependencies
 */
import { workerdConfig } from '../../tooling/vitest-presets.ts';

export default defineConfig(await workerdConfig(import.meta.url));
