/**
 * tsdown Build: @emforms/schema
 */

/**
 * External Dependencies
 */
import { defineConfig } from 'tsdown';

export default defineConfig({
  entry: { index: 'src/index.ts', logic: 'src/logic/index.ts', client: 'src/client.ts' },
  format: 'esm',
  dts: true,
  platform: 'neutral',
  clean: true,
});
