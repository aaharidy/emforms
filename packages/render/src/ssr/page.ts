/**
 * Standalone Page Heading
 *
 * The `/f/[slug]` page names the form with an `<h1>` inside the form root, so it takes the theme's font and colours.
 */

/**
 * Internal Dependencies
 */
import { h } from './html';

/** Opening tag of a rendered form root (`<form class="emf" ...>` or `<div class="emf emf--done" ...>`). */
const ROOT = /^\s*<(form|div) class="emf[^"]*"[^>]*>/;

/**
 * Adds a page `<h1>` as the first child of the form root; the form is named by it. Attribute values from `h` never
 * hold a raw `>`, so the first `>` closes the root tag. Unknown HTML comes back unchanged.
 */
export function withPageHeading(html: string, title: string): string {
  const root = ROOT.exec(html);
  const name = title.trim();
  if (!root || !name) return html;
  const id = /\sid="([^"]+)"/.exec(root[0])?.[1] ?? 'emf-page';
  const headingId = `${id}-title`;
  const heading = h`<h1 class="emf-heading emf-heading--page" id="${headingId}">${name}</h1>`.__html;
  const open = root[0];
  const named =
    root[1] === 'form' && !open.includes('aria-labelledby=')
      ? `${open.slice(0, -1)} aria-labelledby="${headingId}">`
      : open;
  return `${named}${heading}${html.slice(open.length)}`;
}
