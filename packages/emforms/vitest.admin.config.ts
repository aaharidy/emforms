/**
 * Vitest: admin components (jsdom + Testing Library)
 *
 * EmDash host modules are swapped for small test stubs (`src/admin/test/`).
 */

/**
 * External Dependencies
 */
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

/**
 * Internal Dependencies
 */
import { srcAlias, TEST_TIMEOUTS } from '../../tooling/vitest-presets.ts';

/** Absolute path of a test stub. */
const stub = (name: string): string => fileURLToPath(new URL(`./src/admin/test/${name}`, import.meta.url));

export default defineConfig({
  resolve: {
    alias: [
      { find: /^@emdash-cms\/admin$/, replacement: stub('emdash-admin.stub.tsx') },
      { find: /^emdash\/plugin-utils$/, replacement: stub('plugin-utils.stub.ts') },
      { find: /^emforms\/admin\.css$/, replacement: stub('empty.css') },
      ...srcAlias(import.meta.url),
    ],
  },
  test: {
    name: 'admin',
    environment: 'jsdom',
    include: ['src/admin/**/*.test.tsx'],
    setupFiles: [stub('setup.ts')],
    css: false,
    // Half the cores: one jsdom per core overloads the CPU and builder tests miss the 2 s budget.
    maxWorkers: '50%',
    ...TEST_TIMEOUTS,
  },
});
