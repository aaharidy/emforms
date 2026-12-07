/**
 * Inline Markup
 *
 * Renders the schema's inline nodes (`**bold**`, `_italic_`, `[text](url)`, `{{answer:id}}`). Never raw HTML.
 */

/**
 * Internal Dependencies
 */
import type { InlineNode } from '@emforms/schema';
import { isSafeLinkUrl, markupToText, parseInline, resolveRecall } from '@emforms/schema/client';
import { h, type Html } from './html';

/** True for http(s), mailto, same-site paths and `#` anchors (the schema's rule for links). */
export function isSafeHref(href: string): boolean {
  return isSafeLinkUrl(href.trim());
}

/** Renders nodes; `recall(id)` gives the known answer text (empty until the client fills it). */
export function renderInline(nodes: InlineNode[], recall: (id: string) => string, newTab: string): Html {
  return h`${nodes.map((n): Html => {
    switch (n.type) {
      case 'text':
        return h`${n.text}`;
      case 'bold':
        return h`<strong>${renderInline(n.children, recall, newTab)}</strong>`;
      case 'italic':
        return h`<em>${renderInline(n.children, recall, newTab)}</em>`;
      case 'link':
        return h`<a href="${n.href}" target="_blank" rel="noopener noreferrer">${renderInline(n.children, recall, newTab)}<span class="emf-sr"> ${newTab}</span></a>`;
      default: {
        const fallback = n.token.fallback;
        const attr = fallback ? h` data-emf-fallback="${fallback}"` : '';
        return h`<span class="emf-recall" data-emf-recall="${n.token.fieldId}"${attr}>${recall(n.token.fieldId) || fallback || ''}</span>`;
      }
    }
  })}`;
}

/** Inline marks a recalled answer must not turn into markup. */
const MARKS = /[*_[\](){}\\]/g;

/**
 * Renders text whose answers are final (the no-JS done page): recall resolved first, so an empty token takes its
 * separator with it ("Thanks, !" → "Thanks!") instead of leaving an empty placeholder.
 */
export function markupResolved(src: string, recall: (id: string) => string, newTab: string): Html {
  return markup(
    resolveRecall(src, (id) => recall(id).replace(MARKS, '\\$&')),
    () => '',
    newTab,
  );
}

/** Parses and renders one label or body. */
export function markup(src: string, recall: (id: string) => string, newTab: string): Html {
  return renderInline(parseInline(src), recall, newTab);
}

/** Plain text of inline markup (for summary links and `aria-label`s). */
export function plainInline(src: string, recall: (id: string) => string = () => ''): string {
  return markupToText(src, recall);
}

export { parseInline };
