/**
 * Loopback-Only Servers
 *
 * Dev, test and mock servers listen on 127.0.0.1 only (an all-interfaces bind opens a firewall prompt and exposes
 * the dev server). Fails on a `.listen(` call without an explicit loopback host, a `--host`/`--ip` of 0.0.0.0 or
 * `::` (or `--host` with no value), and `host: true` / `host: '0.0.0.0'` in configs. Comments are ignored.
 */

/**
 * External Dependencies
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Internal Dependencies
 */
import { ROOT, cli, report, run, stripComments } from './lib.mjs';

/** Files that can start a server or hold its flags. */
const SCANNED = /(?:\.(?:[cm]?[jt]sx?|astro)|(?:^|\/)package\.json|(?:^|\/)wrangler\.(?:toml|jsonc?))$/;

/** Host values that mean "every interface". */
const ANY_HOST = String.raw`(?:0\.0\.0\.0|::|\[::\])`;

/** Line-level rules (`--host`, `--ip`, config `host`, wrangler `ip`). */
export const LINE_RULES = [
  { id: 'cli-any-host', re: new RegExp(String.raw`--(?:host|ip)(?:=|\s+|["']\s*,\s*)["']?${ANY_HOST}(?![\w.:])`) },
  { id: 'cli-bare-host', re: /\b(?:astro|vite|wrangler|preview|serve)\b[^"'`]*--host(?=\s*(?:$|["'`]|--|&&|\|))/ },
  {
    id: 'config-any-host',
    re: new RegExp(String.raw`\b(?:host|hostname|ip)["']?\s*[:=]\s*(?:true\b|["']${ANY_HOST}["'])`),
  },
];

/** A host argument we accept: a loopback literal or a variable/property named like a host. */
const LOOPBACK_ARG = /^(?:["'`](?:127\.0\.0\.1|localhost|::1)["'`]|[\w.]*host[\w.]*)$/i;

/** Splits a call's argument text on top-level commas. */
function splitArgs(text) {
  const out = [];
  let depth = 0;
  let cur = '';
  for (const ch of text) {
    if ('([{'.includes(ch)) depth++;
    if (')]}'.includes(ch)) depth--;
    if (ch === ',' && depth === 0) {
      out.push(cur.trim());
      cur = '';
    } else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

/** Problems for every `.listen(` call in `code`: `[{ line, why }]`. */
export function listenProblems(code) {
  const out = [];
  for (const m of code.matchAll(/\.listen\(/g)) {
    let depth = 1;
    let i = m.index + m[0].length;
    const start = i;
    while (i < code.length && depth > 0) {
      if (code[i] === '(') depth++;
      if (code[i] === ')') depth--;
      i++;
    }
    const args = splitArgs(code.slice(start, i - 1));
    const line = code.slice(0, m.index).split('\n').length;
    const first = args[0] ?? '';
    if (first.startsWith('{')) {
      const host = /\bhost\s*:\s*([^,}]+)/.exec(first)?.[1]?.trim();
      if (!host || !LOOPBACK_ARG.test(host)) out.push({ line, why: 'listen({ … }) without a loopback host' });
    } else if (!args[1] || !LOOPBACK_ARG.test(args[1])) {
      out.push({ line, why: `listen(${args.join(', ').slice(0, 60)}) without an explicit 127.0.0.1 host` });
    }
  }
  return out;
}

/** All problems in one file's text. */
export function scanFile(text) {
  const code = stripComments(text);
  const out = listenProblems(code);
  code.split('\n').forEach((l, i) => {
    for (const r of LINE_RULES) if (r.re.test(l)) out.push({ line: i + 1, why: `${r.id}: ${l.trim().slice(0, 80)}` });
  });
  return out;
}

/** Runs the scan over tracked and new files (not node_modules, dist or the oss submodule). */
export function check({ root = ROOT } = {}) {
  const r = report('servers: loopback-only listen and --host');
  const files = run('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: root })
    .split('\0')
    .filter((f) => f && SCANNED.test(f) && !/(?:^|\/)(?:dist|node_modules)\//.test(f));
  let scanned = 0;
  for (const file of files) {
    let text;
    try {
      text = readFileSync(join(root, file), 'utf8');
    } catch {
      continue;
    }
    scanned++;
    for (const p of scanFile(text)) r.errors.push(`${file}:${p.line} ${p.why}`);
  }
  r.notes.push(`${scanned} files scanned`);
  return r;
}

await cli(import.meta.url, check);
