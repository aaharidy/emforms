/**
 * Field Types
 *
 * One flat ordered field list; `core/page_break` groups pages in classic mode.
 */

/**
 * Internal Dependencies
 */
import type { FieldTypeId, Id } from '../ids';

/** Classic-mode width of a field. */
export type FieldWidth = 'full' | 'half';

/**
 * One field of a form definition.
 *
 * `label` and `description` use the inline markup (`**bold**`, `_italic_`, `[link](url)`) and recall tokens.
 */
export interface Field<TSettings extends object = Record<string, unknown>> {
  /** Stable id, `^[a-z][a-z0-9_]{0,30}$`, frozen after the first publish. */
  id: Id;
  /** Namespaced type id, e.g. `core/email`. */
  type: FieldTypeId;
  /** Version of the type's settings shape (settings migrators key on it). */
  typeVersion: number;
  /** Visitor-facing question text. */
  label: string;
  /** Optional help text under the label. */
  description?: string;
  /** Answer required (ignored when the field is hidden by logic). */
  required?: boolean;
  /** Classic-mode width. */
  width?: FieldWidth;
  /** Hidden until a logic rule shows it. */
  hiddenByDefault?: boolean;
  /** Holds personal data; the default comes from the field type. */
  pii?: boolean;
  /** Type-specific settings, validated by the field type's Zod schema. */
  settings: TSettings;
  /** Add-on data keyed by add-on id; core never reads it. */
  ext?: Record<string, unknown>;
}
