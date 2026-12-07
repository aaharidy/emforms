/**
 * Render Contract Types
 *
 * Shared by `@emforms/render` (implements) and `@emforms/sdk` (field definitions). Lives here so neither imports the other.
 */

/**
 * Internal Dependencies
 */
import type { Id } from '../ids';
import type { AnswerValue } from './entry';
import type { Field } from './field';

/** Branded string that is already safe HTML (made only by the `h` tag or `raw()`). */
export interface Html {
  /** The safe HTML text. */
  readonly __html: string;
}

/** Per-render context a field renderer receives. */
export interface FieldRenderContext<TSettings extends object = Record<string, unknown>> {
  /** The field to render (public definition only). */
  field: Field<TSettings>;
  /** Unique input id for this render instance (several forms per page must not clash). */
  inputId: string;
  /** Space-separated ids for `aria-describedby`. */
  describedBy: string;
  /** Value to pre-fill (no-JS draft or hidden default). */
  value?: AnswerValue;
  /** Error code to show under the field (no-JS draft). */
  error?: string;
  /** Language the form is rendered in. */
  lang: string;
  /** Hidden by logic at render time (still output for no-JS, marked `data-hidden`). */
  hidden: boolean;
  /** Translated text lookup with fallback to the given default. */
  t(key: string, fallback: string): string;
}

/** Render output of a whole form (the `render` route returns it). */
export interface RenderResult {
  /** Form HTML. */
  html: string;
  /** Signed form token for the hidden input (null for placeholders). */
  token: string | null;
  /** Client chunk ids the page needs (turnstile, conversational, add-on chunks). */
  needs: string[];
}

/** Draft data passed to the renderer (no-JS reject comes back pre-filled). */
export interface RenderDraft {
  /** Values by field id. */
  values: Record<Id, string | string[]>;
  /** Error code by field id. */
  errors: Record<Id, string>;
  /** Kept files by field id. */
  keptFiles: Record<Id, Array<{ uploadId: string; filename: string }>>;
}
