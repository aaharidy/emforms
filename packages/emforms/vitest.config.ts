/**
 * Vitest: Node 22
 *
 * Integration tests boot a real EmDash runtime (`emdash/internal/plugin-test-runtime`) on SQLite, so EmDash is
 * inlined and its `virtual:` modules point at stubs.
 */

/**
 * External Dependencies
 */
import { fileURLToPath } from 'node:url';
import { defineConfig, mergeConfig } from 'vitest/config';

/**
 * Internal Dependencies
 */
import { nodeConfig } from '../../tooling/vitest-presets.ts';

/** Turns Windows path separators into `/`. */
const slashes = (p: string): string => p.split('\\').join('/');

/** The SDK docs examples (`docs/sdk/examples`), run by `test/docs-examples.node.test.ts`. */
const DOCS_EXAMPLES = slashes(fileURLToPath(new URL('../../docs/sdk/examples/', import.meta.url)));

/** A file inside this package, used as the importer for the docs examples' package imports. */
const PACKAGE_IMPORTER = fileURLToPath(new URL('./src/index.ts', import.meta.url));

/** Resolves bare imports of the docs examples as if this package imported them (the docs folder has no node_modules). */
const docsExamples = {
  name: 'emforms-docs-examples',
  /** Re-resolves `@emforms/*`, `zod` and `emdash` imported from the docs examples. */
  async resolveId(
    this: { resolve(id: string, importer: string, o: { skipSelf: boolean }): Promise<unknown> },
    id: string,
    importer: string | undefined,
  ) {
    if (!importer || !slashes(importer).startsWith(DOCS_EXAMPLES)) return null;
    if (!/^(@emforms\/|zod$|emdash$)/.test(id)) return null;
    return this.resolve(id, PACKAGE_IMPORTER, { skipSelf: true });
  },
};

/** Absolute path of a stub file. */
const stub = (name: string) => fileURLToPath(new URL(`./test/stubs/${name}.ts`, import.meta.url));

export default defineConfig(
  mergeConfig(nodeConfig(import.meta.url), {
    plugins: [docsExamples],
    resolve: {
      alias: [
        { find: 'virtual:emdash/config', replacement: stub('virtual-config') },
        { find: /^virtual:emdash\/.*/, replacement: stub('virtual-empty') },
      ],
    },
    test: { server: { deps: { inline: [/emdash/] } } },
  }),
);
