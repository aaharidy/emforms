/**
 * CI Check Helpers
 *
 * Shared by every script in tooling/ci: repo paths, bounded child processes, packed file lists and the report shape.
 */

/**
 * External Dependencies
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

/** Repo root (two levels above this file). */
export const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));

/** Default timeout for one child process (ms). */
const CHILD_TIMEOUT = 90_000;

/** Runs a command and returns stdout; throws with stderr on a non-zero exit unless `allowFail`. */
export function run(cmd, args, { cwd = ROOT, allowFail = false, timeout = CHILD_TIMEOUT } = {}) {
  try {
    return execFileSync(cmd, args, {
      cwd,
      encoding: 'utf8',
      timeout,
      maxBuffer: 64 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe'],
      shell: process.platform === 'win32',
    });
  } catch (error) {
    if (allowFail && typeof error.stdout === 'string') return error.stdout;
    const stderr = String(error.stderr ?? '').trim();
    throw new Error(`${cmd} ${args.join(' ')} failed: ${stderr || error.message}`);
  }
}

/** Reads and parses a JSON file. */
export function readJson(file) {
  return JSON.parse(readFileSync(file, 'utf8'));
}

/** Workspace package dirs under `packages/` (relative to `root`). */
export function packageDirs(root = ROOT) {
  const base = join(root, 'packages');
  if (!existsSync(base)) return [];
  return readdirSync(base, { withFileTypes: true })
    .filter((d) => d.isDirectory() && existsSync(join(base, d.name, 'package.json')))
    .map((d) => join(base, d.name));
}

/** Packages that publish (not `private`), with their manifest. */
export function publishedPackages(root = ROOT) {
  return packageDirs(root)
    .map((dir) => ({ dir, pkg: readJson(join(dir, 'package.json')) }))
    .filter(({ pkg }) => pkg.private !== true);
}

/** Files `pnpm pack` would put in the tarball (paths relative to the package dir). */
export function packedFiles(dir) {
  const out = run('pnpm', ['pack', '--dry-run', '--json'], { cwd: dir });
  const start = out.indexOf('{');
  const json = JSON.parse(out.slice(start));
  return json.files.map((f) => f.path);
}

/** Blanks block comments (line numbers kept) and whole-line `//` comments; strings with `//` stay intact. */
export function stripComments(text) {
  return text.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, '')).replace(/^[ \t]*\/\/[^\n]*/gm, '');
}

/** Tracked files of a git repo (relative paths), optionally only below `sub`. */
export function trackedFiles(root = ROOT, sub = '.') {
  return run('git', ['ls-files', '-z', '--', sub], { cwd: root }).split('\0').filter(Boolean);
}

/** Parses `--name value`, `--name=value` and bare `--flag` arguments. */
export function parseArgs(argv = process.argv.slice(2)) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (!arg?.startsWith('--')) continue;
    const [key, inline] = arg.slice(2).split('=', 2);
    const nextArg = argv[i + 1];
    if (inline !== undefined) out[key] = inline;
    else if (nextArg && !nextArg.startsWith('--')) out[key] = argv[++i];
    else out[key] = true;
  }
  return out;
}

/** True for `1`, `true`, `yes` (env values and workflow inputs). */
export function truthy(value) {
  return /^(1|true|yes)$/i.test(String(value ?? '').trim());
}

/** A fresh check report. `gate` holds findings that block a release only. */
export function report(name) {
  return { name, errors: [], warnings: [], gate: [], notes: [] };
}

/** Prints a report; returns the exit code (release mode turns gate findings into errors). */
export function printReport(r, { release = false } = {}) {
  const log = (line) => process.stdout.write(`${line}\n`);
  const blocked = release ? r.gate : [];
  const fails = [...r.errors, ...blocked];
  log(`${fails.length ? 'FAIL' : 'ok  '} ${r.name}`);
  for (const e of r.errors) log(`  error: ${e}`);
  for (const g of r.gate) log(`  ${release ? 'error' : 'release-gate'}: ${g}`);
  for (const w of r.warnings) log(`  warn: ${w}`);
  for (const n of r.notes) log(`  ${n}`);
  return fails.length ? 1 : 0;
}

/** True when the module at `metaUrl` is the script node was started with. */
export function isMain(metaUrl) {
  return Boolean(process.argv[1]) && metaUrl === pathToFileURL(resolve(process.argv[1])).href;
}

/** Standard CLI wrapper: runs `check(args)`, prints it, exits with its code. */
export async function cli(metaUrl, check) {
  if (!isMain(metaUrl)) return;
  const args = parseArgs();
  const release = Boolean(args.release) || process.env.EMFORMS_CI_MODE === 'release';
  try {
    const r = await check({ ...args, release });
    process.exitCode = printReport(r, { release });
  } catch (error) {
    process.stdout.write(`FAIL ${metaUrl.split('/').pop()}\n  error: ${error.message}\n`);
    process.exitCode = 1;
  }
}
