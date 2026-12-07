/**
 * Size Budget
 *
 * Bundles the client the way a site does (`dev/demo-entry.ts` = what `FormEmbed.astro`'s script runs), minified,
 * and checks gzip sizes against the budgets (DECISIONS D16 update: core <= 12 KB gz, conversational <= 8 KB gz,
 * every other lazy chunk <= 4 KB gz, base.css <= 6 KB gz).
 * Core = the entry chunk plus every chunk it imports statically; everything reached only by `import()` is lazy.
 * `--modules` also lists the modules in each chunk (rendered bytes before minify).
 */

/**
 * External Dependencies
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { build } from 'tsdown';

const root = fileURLToPath(new URL('..', import.meta.url));
const out = fileURLToPath(new URL('./.out/size', import.meta.url));
const KB = 1024;

/** Lazy chunk budgets by chunk name; unknown lazy chunks get `LAZY_DEFAULT`. */
const LAZY_BUDGETS = { conversational: 8 * KB };
const LAZY_DEFAULT = 4 * KB;

/** Chunk metadata collected while bundling. */
const chunks = new Map();

/** Records static imports, dynamic-entry flag and modules of every chunk. */
const collect = {
  name: 'emforms:size',
  /** Copies what the budget needs from the bundle. */
  generateBundle(_options, bundle) {
    for (const c of Object.values(bundle)) {
      if (c.type !== 'chunk') continue;
      const modules = Object.entries(c.modules).map(([id, m]) => [id, m.renderedLength]);
      chunks.set(c.fileName, { name: c.name, entry: c.isEntry, imports: c.imports, modules });
    }
  },
};

/** Gzip size in bytes of one file. */
function gz(file) {
  return gzipSync(readFileSync(file), { level: 9 }).length;
}

/** Builds the minified browser bundle. */
async function bundle() {
  await build({
    cwd: root,
    entry: { client: 'dev/demo-entry.ts' },
    outDir: out,
    format: 'esm',
    platform: 'browser',
    minify: true,
    dts: false,
    clean: true,
    logLevel: 'error',
    config: false,
    plugins: [collect],
    deps: { alwaysBundle: [/./] },
  });
}

/** File names reachable from the entry through static imports. */
function coreFiles() {
  const seen = new Set();
  const walk = (file) => {
    if (seen.has(file)) return;
    seen.add(file);
    for (const dep of chunks.get(file)?.imports ?? []) walk(dep);
  };
  for (const [file, c] of chunks) if (c.entry) walk(file);
  return seen;
}

/** Short module path for the listing. */
function shortId(id) {
  return id.replace(/\\/g, '/').replace(/^.*\/packages\//, '');
}

/** Writes one line to stdout. */
const line = (text) => process.stdout.write(`${text}\n`);
/** Formats bytes as KB with two decimals. */
const kb = (n) => `${(n / KB).toFixed(2)} KB`;

await bundle();
const core = coreFiles();
const rows = [...chunks].map(([file, c]) => ({ file, name: c.name, core: core.has(file), gz: gz(`${out}/${file}`) }));
rows.sort((a, b) => Number(b.core) - Number(a.core) || b.gz - a.gz);
const coreGz = rows.filter((r) => r.core).reduce((n, r) => n + r.gz, 0);
const css = ['base', 'paper', 'contrast'].map((t) => [t, gz(`${root}/src/themes/${t}.css`)]);

line('chunk                          kind   gz');
for (const r of rows) {
  line(`${r.file.padEnd(30)} ${r.core ? 'core' : 'lazy'}   ${kb(r.gz)}`);
  if (!process.argv.includes('--modules')) continue;
  const mods = [...(chunks.get(r.file)?.modules ?? [])].sort((a, b) => b[1] - a[1]);
  for (const [id, len] of mods) line(`    ${String(len).padStart(6)} B  ${shortId(id)}`);
}
line(`css: ${css.map(([t, n]) => `${t} ${kb(n)}`).join(', ')}`);

const budgets = [['core (all core chunks)', coreGz, 12 * KB]];
for (const r of rows) if (!r.core) budgets.push([r.name, r.gz, LAZY_BUDGETS[r.name] ?? LAZY_DEFAULT]);
budgets.push(['base.css', Object.fromEntries(css).base, 6 * KB]);
let failed = false;
for (const [name, size, max] of budgets) {
  const ok = size <= max;
  failed ||= !ok;
  line(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${kb(size)} gz (budget ${(max / KB).toFixed(0)} KB)`);
}
process.exit(failed ? 1 : 0);
