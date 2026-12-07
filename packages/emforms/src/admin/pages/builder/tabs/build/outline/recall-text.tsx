/**
 * Recall Text
 *
 * A label with recall tokens shown as spine chips ("Thanks, 01!"), markup markers dropped.
 */

/**
 * External Dependencies
 */
import type { ReactElement } from 'react';

/**
 * Internal Dependencies
 */
import { labelText } from '@/admin/lib/spine';

/** A recall token with an optional fallback. */
const TOKEN = /\{\{answer:([a-z][a-z0-9_]{0,30})(?:\|[^{}|\r\n]*)?\}\}/g;

/**
 * Recall Text Props
 */
export interface RecallTextProps {
  /**
   * Raw label (may hold `{{answer:id}}` tokens and light markup).
   */
  text: string;

  /**
   * Spine numbers by field id.
   */
  numbers: ReadonlyMap<string, string>;
}

/** Renders the label with chips for recalled answers. */
export function RecallText({ text, numbers }: RecallTextProps): ReactElement {
  const parts: Array<string | { num: string }> = [];
  let last = 0;
  for (const m of text.matchAll(TOKEN)) {
    parts.push(text.slice(last, m.index));
    parts.push({ num: numbers.get(m[1] ?? '') ?? '?' });
    last = (m.index ?? 0) + m[0].length;
  }
  parts.push(text.slice(last));
  return (
    <>
      {parts.map((p, i) =>
        typeof p === 'string' ? (
          // biome-ignore lint/suspicious/noArrayIndexKey: parts of one string, fixed order
          <span key={i}>{labelText(p, numbers)}</span>
        ) : (
          // biome-ignore lint/suspicious/noArrayIndexKey: parts of one string, fixed order
          <span key={i} className="emf-admin-recall-chip">
            {p.num}
          </span>
        ),
      )}
    </>
  );
}

export default RecallText;
