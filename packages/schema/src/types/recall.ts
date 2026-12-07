/**
 * Recall Tokens and Inline Markup
 *
 * Labels are plain strings with a tiny markup, never raw HTML.
 */

/**
 * Internal Dependencies
 */
import type { Id } from '../ids';

/**
 * Matches one recall token: `{{answer:q_name}}` or `{{answer:q_name|fallback}}`.
 * Group 1 = kind, group 2 = id, group 3 = fallback (≤ 60 plain characters: no braces, `|`, `*_[]\`, line breaks).
 */
export const RECALL_TOKEN_PATTERN = /\{\{(answer):([a-z][a-z0-9_]{0,30})(?:\|([^{}|\r\n*_[\]\\]{1,60}))?\}\}/g;

/** Kinds of recall tokens in v1 (only answers). */
export type RecallKind = 'answer';

/** One parsed recall token. */
export interface RecallToken {
  /** What is recalled. */
  kind: RecallKind;
  /** Field id whose answer is shown. */
  fieldId: Id;
  /** Text shown when the answer is empty (`{{answer:q_name|there}}`). */
  fallback?: string;
  /** Raw token text, e.g. `{{answer:q_name}}`. */
  raw: string;
}

/** Inline markup nodes the label parser produces. */
export type InlineNode =
  | {
      /** Plain text (escaped on output). */
      type: 'text';
      /** The text. */
      text: string;
    }
  | {
      /** `**bold**`. */
      type: 'bold';
      /** Child nodes. */
      children: InlineNode[];
    }
  | {
      /** `_italic_`. */
      type: 'italic';
      /** Child nodes. */
      children: InlineNode[];
    }
  | {
      /** `[text](url)`; only http(s), mailto and relative URLs. */
      type: 'link';
      /** Target URL. */
      href: string;
      /** Child nodes. */
      children: InlineNode[];
    }
  | {
      /** A recall token, replaced by the escaped answer text. */
      type: 'recall';
      /** The token. */
      token: RecallToken;
    };
