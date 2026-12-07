/**
 * Theme Tokens on the Root
 *
 * Per-form token overrides become `--emf-*` custom properties; anything that could load or inject CSS is dropped.
 */

/**
 * Internal Dependencies
 */
import type { ThemeToken } from '@emforms/schema';
import { THEME_TOKENS } from '@emforms/schema/client';

/** CSS custom property per theme token. */
export const TOKEN_PROPERTY: Readonly<Record<ThemeToken, string>> = {
  accent: '--emf-accent',
  bg: '--emf-bg',
  text: '--emf-text',
  muted: '--emf-muted',
  radius: '--emf-radius',
  font: '--emf-font',
  fieldBg: '--emf-field-bg',
  error: '--emf-error',
};

/** Characters a token value may use (colours, lengths, font lists). */
const SAFE_VALUE = /^[#\w\s.,%()'"+-]{1,120}$/;

/** Functions and words that could fetch or run something. */
const BLOCKED = /url|expression|image|attr|@|javascript|\\|\/\*/i;

/** True when a token value is safe to put in a `style` attribute. */
export function isSafeTokenValue(value: string): boolean {
  return SAFE_VALUE.test(value) && !BLOCKED.test(value);
}

/** Dark button text (same as the dark scheme's). */
const DARK_TEXT = '#10131a';

/** Relative luminance of `#rgb` / `#rrggbb`, or null for other colour syntaxes. */
function luminance(hex: string): number | null {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m?.[1]) return null;
  const h = m[1].length === 3 ? [...m[1]].map((c) => c + c).join('') : m[1];
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = Number.parseInt(h.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Button text on a custom hex accent: white when it passes 4.5:1 (what the builder checks), else dark. */
export function accentTextFor(accent: string): string | null {
  const l = luminance(accent);
  if (l === null) return null;
  const onWhite = 1.05 / (l + 0.05);
  const onDark = (l + 0.05) / ((luminance(DARK_TEXT) ?? 0) + 0.05);
  return onWhite >= 4.5 || onWhite >= onDark ? '#ffffff' : DARK_TEXT;
}

/** Builds the root `style` value from token overrides, or null when none are safe. */
export function tokenStyle(tokens: Partial<Record<ThemeToken, string>> | undefined): string | null {
  if (!tokens) return null;
  const parts: string[] = [];
  for (const token of THEME_TOKENS) {
    const value = tokens[token];
    if (typeof value !== 'string' || !isSafeTokenValue(value)) continue;
    parts.push(`${TOKEN_PROPERTY[token]}:${value.trim()}`);
    // a custom accent must not take its button text from the scheme (dark text on a dark accent)
    const text = token === 'accent' ? accentTextFor(value) : null;
    if (text) parts.push(`--emf-accent-text:${text}`);
  }
  return parts.length ? parts.join(';') : null;
}
