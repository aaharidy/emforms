/**
 * Vitest: Node 22
 */

/**
 * External Dependencies
 */
import { defineConfig } from 'vitest/config';

/**
 * Internal Dependencies
 */
import { nodeConfig } from '../../tooling/vitest-presets.ts';

export default defineConfig(nodeConfig(import.meta.url));
