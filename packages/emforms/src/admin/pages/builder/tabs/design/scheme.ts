/**
 * Fixed Scheme
 *
 * Some themes have one look only (Midnight is always dark). The builder then hides the Light / Dark / Follow the
 * visitor choice instead of offering options that do nothing.
 */

/**
 * Internal Dependencies
 */
import type { ThemeDef } from '@emforms/sdk';
import { parseHex } from '@/admin/lib/contrast';

/** Relative luminance of a hex colour (0 black … 1 white), or null. */
function luminance(hex: string): number | null {
  const rgb = parseHex(hex);
  if (!rgb) return null;
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** The one scheme a theme always shows, or null when visitors can get light and dark. */
export function fixedScheme(theme: Pick<ThemeDef, 'schemes' | 'tokens'> | undefined): 'light' | 'dark' | null {
  if (!theme) return null;
  if (theme.schemes?.length === 1) return theme.schemes[0] ?? null;
  if (theme.schemes?.length) return null;
  // no flag: a theme whose base background is dark is a dark-only theme
  const lum = luminance(theme.tokens?.bg ?? '');
  return lum !== null && lum < 0.05 ? 'dark' : null;
}
