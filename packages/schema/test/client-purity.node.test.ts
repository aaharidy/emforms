/**
 * Client Entry Purity Test (Node only: reads source files)
 *
 * `@emforms/schema/client` and `/logic` ship to browsers; they must never pull in Zod.
 */

/**
 * External Dependencies
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const SRC = resolve(dirname(fileURLToPath(import.meta.url)), '../src');

/** Relative imports (values only) of one source file, resolved to absolute paths. */
function importsOf(file: string): { zod: boolean; files: string[] } {
  const text = readFileSync(file, 'utf8');
  const specs = [...text.matchAll(/^(?:import|export)\s+(?!type\b)[^'"]*?from\s+'([^']+)'/gm)].map((m) => m[1] ?? '');
  const files = specs
    .filter((s) => s.startsWith('.') || s.startsWith('@/'))
    .map((s) => (s.startsWith('@/') ? resolve(SRC, s.slice(2)) : resolve(dirname(file), s)))
    .map((p) => {
      for (const candidate of [`${p}.ts`, resolve(p, 'index.ts')]) {
        try {
          readFileSync(candidate);
          return candidate;
        } catch {}
      }
      return p;
    });
  return { zod: specs.some((s) => s === 'zod' || s.startsWith('zod/')), files };
}

/** Every file reachable by value imports from an entry, and whether any imports Zod. */
function graph(entry: string): { files: Set<string>; zodIn: string[] } {
  const files = new Set<string>();
  const zodIn: string[] = [];
  const stack = [resolve(SRC, entry)];
  while (stack.length > 0) {
    const file = stack.pop() as string;
    if (files.has(file)) continue;
    files.add(file);
    const { zod, files: next } = importsOf(file);
    if (zod) zodIn.push(file);
    stack.push(...next);
  }
  return { files, zodIn };
}

describe('browser entries', () => {
  it('client.ts reaches no Zod import', () => {
    const g = graph('client.ts');
    expect(g.files.size).toBeGreaterThan(10);
    expect(g.zodIn).toEqual([]);
  });

  it('logic/index.ts reaches no Zod import', () => {
    expect(graph('logic/index.ts').zodIn).toEqual([]);
  });

  it('detects Zod in the main entry (the check itself works)', () => {
    expect(graph('index.ts').zodIn.length).toBeGreaterThan(0);
  });
});
