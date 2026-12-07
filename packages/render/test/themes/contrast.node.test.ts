/**
 * Theme Contrast Tests (Node only: reads the CSS files)
 *
 * WCAG 2.2 AA: text pairs ≥ 4.5:1, focus ring and input borders ≥ 3:1, in every Free theme, light and dark.
 */

/**
 * External Dependencies
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/** Reads one theme file. */
function css(name: string): string {
  return readFileSync(new URL(`../../src/themes/${name}.css`, import.meta.url), 'utf8');
}

const base = css('base');
const contrast = css('contrast');
const paper = css('paper');

/** Token map of one CSS block (first match of the selector). */
function tokens(css: string, selector: string): Record<string, string> {
  const start = css.indexOf(`${selector} {`);
  if (start === -1) return {};
  const block = css.slice(start, css.indexOf('}', start));
  return Object.fromEntries(
    [...block.matchAll(/--emf-([\w-]+):\s*([^;]+);/g)].map((m) => [m[1] ?? '', (m[2] ?? '').trim()]),
  );
}

/** sRGB hex to [r, g, b] in 0..1. */
function rgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? [...h].map((c) => c + c).join('') : h;
  return [0, 2, 4].map((i) => Number.parseInt(full.slice(i, i + 2), 16) / 255) as [number, number, number];
}

/** Relative luminance. */
function lum(hex: string): number {
  const [r, g, b] = rgb(hex).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)) as [
    number,
    number,
    number,
  ];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio. */
function ratio(a: string, b: string): number {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p) as [number, number];
  return (x + 0.05) / (y + 0.05);
}

const light = tokens(base, '.emf');
const dark = { ...light, ...tokens(base, '.emf[data-scheme="dark"]') };

/** Every Free theme, light and dark, as resolved token maps. */
const THEMES: Record<string, Record<string, string>> = {
  'base light': light,
  'base dark': dark,
  'paper light': { ...light, ...tokens(paper, '.emf[data-theme="core/paper"]') },
  'paper dark': {
    ...dark,
    ...tokens(paper, '.emf[data-theme="core/paper"]'),
    ...tokens(paper, '.emf[data-theme="core/paper"][data-scheme="dark"]'),
  },
  'contrast light': { ...light, ...tokens(contrast, '.emf[data-theme="core/contrast"]') },
  'contrast dark': {
    ...dark,
    ...tokens(contrast, '.emf[data-theme="core/contrast"]'),
    ...tokens(contrast, '.emf[data-theme="core/contrast"][data-scheme="dark"]'),
  },
  // colorScheme 'auto' on a dark OS: base auto block, then the theme's own blocks win
  'paper auto (dark OS)': {
    ...light,
    ...tokens(base, '.emf[data-scheme="auto"]'),
    ...tokens(paper, '.emf[data-theme="core/paper"]'),
    ...tokens(paper, '.emf[data-theme="core/paper"][data-scheme="auto"]'),
  },
  'contrast auto (dark OS)': {
    ...light,
    ...tokens(base, '.emf[data-scheme="auto"]'),
    ...tokens(contrast, '.emf[data-theme="core/contrast"]'),
    ...tokens(contrast, '.emf[data-theme="core/contrast"][data-scheme="auto"]'),
  },
};

describe('theme contrast', () => {
  for (const [name, t] of Object.entries(THEMES)) {
    it(`${name} passes AA`, () => {
      const page = t.bg === 'transparent' || !t.bg ? '#ffffff' : t.bg;
      const field = t['field-bg'] ?? '#ffffff';
      const text: Array<[string, string, string]> = [
        ['text/page', t.text ?? '', page],
        ['text/field', t.text ?? '', field],
        ['muted/page', t.muted ?? '', page],
        ['muted/field', t.muted ?? '', field],
        ['error/page', t.error ?? '', page],
        ['error/field', t.error ?? '', field],
        ['button', t['accent-text'] ?? '', t.accent ?? ''],
      ];
      for (const [pair, a, b] of text) expect(ratio(a, b), `${name} ${pair}`).toBeGreaterThanOrEqual(4.5);
      const ui: Array<[string, string, string]> = [
        ['accent/page', t.accent ?? '', page],
        ['accent/field', t.accent ?? '', field],
        ['line/field', t.line ?? '', field],
        ['line/page', t.line ?? '', page],
      ];
      for (const [pair, a, b] of ui) expect(ratio(a, b), `${name} ${pair}`).toBeGreaterThanOrEqual(3);
    });
  }
});
