/**
 * Short-Text Contrast
 *
 * axe skips text it finds too short to judge (one-digit counts, "×"), so this measures it in the page: colour and the
 * first solid background behind it, both resolved through a canvas (any CSS colour syntax), WCAG ratio 4.5:1.
 */

/**
 * External Dependencies
 */
import type { Page } from '@playwright/test';

/** Readable failures for text of 1-3 characters inside `roots`. */
export async function shortTextContrast(page: Page, roots: readonly string[]): Promise<string[]> {
  return page.evaluate((selectors) => {
    const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    if (!ctx) return ['no canvas'];
    /** Any CSS colour to [r, g, b, a] (0-255, a 0-1). */
    const rgba = (css: string): [number, number, number, number] => {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = css;
      ctx.fillRect(0, 0, 1, 1);
      const d = ctx.getImageData(0, 0, 1, 1).data;
      return [d[0] ?? 0, d[1] ?? 0, d[2] ?? 0, (d[3] ?? 0) / 255];
    };
    /** Relative luminance. */
    const lum = ([r, g, b]: number[]): number => {
      const [x, y, z] = [r, g, b].map((v) => {
        const c = (v ?? 0) / 255;
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      }) as [number, number, number];
      return 0.2126 * x + 0.7152 * y + 0.0722 * z;
    };
    /** First solid background at or above an element (page white if none). */
    const background = (el: Element): [number, number, number, number] => {
      for (let n: Element | null = el; n; n = n.parentElement) {
        const c = rgba(getComputedStyle(n).backgroundColor);
        if (c[3] > 0.9) return c;
      }
      return rgba(getComputedStyle(document.body).backgroundColor || '#fff');
    };
    const out: string[] = [];
    for (const root of selectors.flatMap((s) => [...document.querySelectorAll(s)])) {
      for (const el of root.querySelectorAll('*')) {
        const own = [...el.childNodes]
          .filter((c) => c.nodeType === 3)
          .map((c) => c.textContent ?? '')
          .join('')
          .trim();
        const box = el.getBoundingClientRect();
        if (!own || own.length > 3 || box.width === 0 || el.closest('[aria-hidden="true"], .emf-admin-sr')) continue;
        const cs = getComputedStyle(el);
        if (cs.visibility === 'hidden' || Number(cs.opacity) < 0.5) continue;
        const [fg, bg] = [rgba(cs.color), background(el)];
        const [hi, lo] = [lum(fg), lum(bg)].sort((a, b) => b - a) as [number, number];
        const ratio = (hi + 0.05) / (lo + 0.05);
        const large =
          Number.parseFloat(cs.fontSize) >= 24 ||
          (Number.parseFloat(cs.fontSize) >= 18.66 && Number(cs.fontWeight) >= 700);
        if (ratio < (large ? 3 : 4.5))
          out.push(`short-text-contrast: ${el.className || el.tagName} "${own}" ${ratio.toFixed(2)}:1`);
      }
    }
    return out;
  }, roots);
}

/** Closes EmDash's first-run welcome dialog whenever it appears (it can open after the page has loaded). */
export async function dismissWelcome(page: Page): Promise<void> {
  const welcome = page.getByRole('button', { name: 'Get Started' });
  await page.addLocatorHandler(welcome, async () => {
    await welcome.click();
  });
}
