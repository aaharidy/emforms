/**
 * Escaping `h` Tag
 *
 * Every visitor-facing string goes through `h`. `raw()` is only for output that already came from `h`.
 */

/**
 * Internal Dependencies
 */
import type { Html } from '@emforms/schema';

export type { Html };

/** Value allowed inside an `h` template. */
export type HtmlValue = Html | string | number | boolean | null | undefined | readonly HtmlValue[];

/** Escapes text for HTML text and attribute output. */
export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

/** Marks a string as safe HTML (only for output that already came from `h`). */
export function raw(s: string): Html {
  return { __html: s };
}

/** True when the value is already safe HTML. */
export function isHtml(v: unknown): v is Html {
  return typeof v === 'object' && v !== null && '__html' in v && typeof (v as Html).__html === 'string';
}

/** Turns one template value into safe HTML text. */
function toHtml(v: HtmlValue): string {
  if (v === null || v === undefined || v === false) return '';
  if (Array.isArray(v)) return v.map(toHtml).join('');
  if (isHtml(v)) return v.__html;
  return escapeHtml(String(v));
}

/** Tagged template: escapes every value unless it is `Html`. */
export function h(strings: TemplateStringsArray, ...values: HtmlValue[]): Html {
  let out = strings[0] ?? '';
  values.forEach((v, i) => {
    out += toHtml(v) + (strings[i + 1] ?? '');
  });
  return raw(out);
}
