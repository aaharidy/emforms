/**
 * tsdown Build: @emforms/render
 */

/**
 * External Dependencies
 */
import { defineConfig } from 'tsdown';

export default defineConfig({
  entry: { index: 'src/index.ts', ssr: 'src/ssr/index.ts', client: 'src/client/index.ts' },
  format: 'esm',
  dts: true,
  platform: 'neutral',
  clean: true,
  deps: { neverBundle: [/\.css$/] },
});
