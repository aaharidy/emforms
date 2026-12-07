/**
 * Free/Pro Seam Grep
 *
 * Every file a Free package ships (`pnpm pack` list) must hold no Pro ids or strings. Comments are stripped first,
 * so JSDoc that names Pro as an example is fine. Bare `analytics` is a core page; only `pro/analytics` is Pro.
 */

/**
 * External Dependencies
 */
import { existsSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

/**
 * Internal Dependencies
 */
import { ROOT, cli, packedFiles, publishedPackages, report, stripComments } from './lib.mjs';

/** Pro ids and strings that must never ship in Free (ARCHITECTURE §9.2). */
export const PRO_PATTERNS = [
  { id: 'pro-scope', re: /@emforms-pro\b/, why: 'Pro package scope' },
  { id: 'pro-plugin-id', re: /["'`]emforms-pro["'`]/, why: 'Pro plugin id' },
  { id: 'pro-analytics', re: /pro\/analytics/, why: 'Pro analytics route/page id' },
  { id: 'pro-namespaced-id', re: /["'`]pro(?:\/|_{1,2})[a-z]/, why: 'Pro route, field, collection or cron id' },
  {
    id: 'pro-feature-id',
    re: /["'](?:partials?|rollups?|caps|integrations_pro|themes_premium)["']/,
    why: 'Pro feature id',
  },
  { id: 'is-pro-flag', re: /\b(?:isPro|hasPro|IS_PRO|proEnabled)\b/, why: 'Pro flag in Free' },
  { id: 'licensing', re: /\b(?:[Ff]reemius|MockFreemius|TEST_SEEDS)\b/, why: 'licensing code belongs to Pro' },
];

/** File types worth scanning (text the package ships). */
const TEXT_FILE = /\.(?:m?js|cjs|d\.ts|d\.mts|ts|tsx|astro|css|json|html)$/;

/** Findings for one shipped file's text: `[{ id, why, line, excerpt }]`. */
export function scanText(text, patterns = PRO_PATTERNS) {
  const code = stripComments(text);
  const findings = [];
  const lines = code.split('\n');
  for (const p of patterns) {
    lines.forEach((line, i) => {
      const m = p.re.exec(line);
      if (!m) return;
      const at = Math.max(0, m.index - 30);
      findings.push({ id: p.id, why: p.why, line: i + 1, excerpt: line.slice(at, m.index + m[0].length + 30).trim() });
    });
  }
  return findings;
}

/** Runs the seam grep over every published Free package. */
export function check({ root = ROOT } = {}) {
  const r = report('seam: Free packed files hold no Pro ids');
  let scanned = 0;
  for (const { dir, pkg } of publishedPackages(root)) {
    const name = pkg.name;
    if (!existsSync(join(dir, 'dist'))) {
      r.errors.push(`${name}: no dist/ (run \`pnpm build\` first)`);
      continue;
    }
    for (const file of packedFiles(dir)) {
      if (!TEXT_FILE.test(file)) continue;
      scanned++;
      const text = readFileSync(join(dir, file), 'utf8');
      const where = relative(root, join(dir, file)).split('\\').join('/');
      for (const f of scanText(text)) r.errors.push(`${where}:${f.line} ${f.id} (${f.why}): ${f.excerpt}`);
    }
  }
  r.notes.push(`${scanned} shipped files scanned`);
  return r;
}

await cli(import.meta.url, check);
