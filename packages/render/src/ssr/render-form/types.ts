/**
 * renderForm Options
 */

/**
 * Internal Dependencies
 */
import type { FormMode, Id, RenderDraft } from '@emforms/schema';
import type { FieldRenderer } from '../fields';
import type { MessageOverrides } from '../messages';

/** Options of one `renderForm` call. Everything here is public-safe. */
export interface RenderFormOptions {
  /** Signed form token for the hidden input (null in the builder preview). */
  token: string | null;
  /** Relative URL of the embedding page (`_back`). Anything else becomes `/`. */
  back?: string;
  /** Unique per render on the page; ids are `emf-<instance>-<fieldId>`. Defaults to the form id. */
  instance?: string;
  /** Language to render (overlay key). Defaults to the definition's default language, then `en`. */
  lang?: string;
  /** Text direction; derived from `lang` when omitted. */
  dir?: 'ltr' | 'rtl';
  /** Mode override (e.g. `<Form mode="conversational">`). */
  mode?: FormMode;
  /** Route base. @default the `action` without `/submit`, else '/_emdash/api/plugins/emforms' */
  apiBase?: string;
  /** Submit URL (relative); the route base is derived from it when `apiBase` is not set. */
  action?: string;
  /** The form takes no answers: the closed note instead of the form; with `ending`, that ending gets a clock or lock icon. */
  closed?: boolean;
  /** Why it is closed, which picks the note ("closed", "full", "not open yet"). @default 'closed' */
  closedReason?: 'closed' | 'full' | 'not_open';
  /** A rejected no-JS submit to show again (values, errors, kept files) and its signed ref. */
  draft?: {
    /** Signed draft ref sent back as `_draft`. */
    ref: string;
    /** Saved values and errors. */
    data: RenderDraft;
  } | null;
  /** Render this ending instead of the form (no-JS success, `endingOverride`); `default` = first ending. */
  ending?: Id | 'default' | null;
  /** Turnstile site key (public); the widget renders only when the revision has Turnstile on. */
  turnstileSiteKey?: string | null;
  /** Extra `data-*` attributes from the `render.form` hook (names without `data-`). */
  attributes?: Readonly<Record<string, string>>;
  /** Extra client chunk ids from the `render.form` hook. */
  needs?: readonly string[];
  /** Optional visible heading above the form. */
  heading?: string;
  /** Heading level of `heading` (page titles use the next level). @default 2 */
  headingLevel?: 2 | 3 | 4;
  /** Visitor message overrides (site translations). */
  messages?: MessageOverrides;
  /** Colour scheme: follow the visitor (`auto`) or force one. @default the theme's `scheme`, else 'light' */
  colorScheme?: 'light' | 'dark' | 'auto';
  /** Query parameters of the page (fills `core/hidden` fields with `source: query`). */
  query?: Readonly<Record<string, string>>;
  /** Add-on field renderers keyed by type id. */
  fieldRenderers?: Readonly<Record<string, FieldRenderer>>;
}
