/**
 * tsdown Build: @emforms/sdk
 */

/**
 * External Dependencies
 */
import { defineConfig } from 'tsdown';

export default defineConfig({
  entry: { index: 'src/index.ts', admin: 'src/admin/index.ts', 'admin-ui': 'src/admin-ui/index.ts' },
  format: 'esm',
  dts: true,
  platform: 'neutral',
  clean: true,
  deps: { neverBundle: [/^react/, /^@cloudflare\/kumo/, /^@phosphor-icons\//] },
});
