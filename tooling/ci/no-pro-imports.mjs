/**
 * No Pro Imports
 *
 * The public repo never imports `@emforms-pro/*` (code) and never depends on it (manifests, tsconfig paths).
 */

/**
 * External Dependencies
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Internal Dependencies
 */
import { ROOT, cli, report, run } from './lib.mjs';

/** Source files that can hold an import. */
const CODE_FILE = /\.(?:[cm]?[jt]sx?|astro|vue|svelte)$/;

/** Import, re-export, dynamic import and require of the Pro scope. */
const IMPORT_RE =
  /(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*|\bimport\.meta\.resolve\s*\(\s*)["'`]@emforms-pro(?:\/|["'`])/;

/** Tracked plus new (not ignored) files, relative to `root`. */
function repoFiles(root) {
  return run('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: root })
    .split('\0')
    .filter(Boolean);
}

/** Line numbers in `text` that import the Pro scope. */
export function importLines(text) {
  return text.split('\n').flatMap((line, i) => (IMPORT_RE.test(line) ? [i + 1] : []));
}

/** Dependency fields of a manifest that name the Pro scope. */
export function manifestHits(pkg) {
  const fields = ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies', 'overrides'];
  return fields.flatMap((f) =>
    Object.keys(pkg[f] ?? {})
      .filter((name) => name.startsWith('@emforms-pro/'))
      .map((name) => `${f}.${name}`),
  );
}

/** Runs the scan over the repo at `root`. */
export function check({ root = ROOT } = {}) {
  const r = report('no @emforms-pro imports or dependencies in public');
  let scanned = 0;
  for (const file of repoFiles(root)) {
    const base = file.split('/').pop() ?? '';
    let text;
    try {
      text = readFileSync(join(root, file), 'utf8');
    } catch {
      continue;
    }
    if (CODE_FILE.test(file)) {
      scanned++;
      for (const line of importLines(text)) r.errors.push(`${file}:${line} imports @emforms-pro`);
    }
    if (base === 'package.json') {
      for (const hit of manifestHits(JSON.parse(text))) r.errors.push(`${file}: ${hit}`);
    }
    if (/^tsconfig.*\.json$/.test(base) && text.includes('@emforms-pro')) r.errors.push(`${file}: names @emforms-pro`);
  }
  r.notes.push(`${scanned} source files scanned`);
  return r;
}

await cli(import.meta.url, check);
