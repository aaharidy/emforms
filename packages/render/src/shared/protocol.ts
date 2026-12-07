/**
 * Wire Protocol
 *
 * Shapes the client sends to and reads from the public routes. The engine lane implements the server side.
 */

/**
 * Internal Dependencies
 */
import type { AnswerValue, FormDefinition, Id } from '@emforms/schema';

/** Default route base of the core plugin. */
export const DEFAULT_API_BASE = '/_emdash/api/plugins/emforms';

/** Header every `fetch` to our routes sends (passes EmDash's CSRF check even with `Origin: null`). */
export const REQUEST_HEADER = 'x-emdash-request';

/** Header that carries the form token on `upload`. */
export const TOKEN_HEADER = 'x-emforms-token';

/** Header that carries the URI-encoded file name on `upload` (never in the URL). */
export const FILENAME_HEADER = 'x-emforms-filename';

/** No-JS form field names (multipart). */
export const FORM_FIELDS = {
  /** Signed form token. */
  token: '_token',
  /** Relative URL to return to. */
  back: '_back',
  /** Signed draft ref of a rejected no-JS submit. */
  draft: '_draft',
  /** Honeypot (must stay empty). */
  honeypot: '_hp',
  /** Language the form was shown in. */
  lang: '_lang',
  /** Prefix of kept-file inputs: `_kept.<fieldId>` = uploadId. */
  kept: '_kept.',
  /** Prefix of "Other" text inputs: `_other.<fieldId>` = text (radio value `_other`). */
  other: '_other.',
  /** Turnstile response (set by the widget). */
  turnstile: 'cf-turnstile-response',
} as const;

/** Value of the "Other" radio / checkbox / option. */
export const OTHER_VALUE = '_other';

/** JSON body of `submit` on the JS path (`content-type: application/json`). */
export interface SubmitBody {
  /** Fresh token from `token` (or the SSR token when that call failed). */
  token: string;
  /** Random per form instance; same on retries, so the server keeps one entry. */
  idemKey: string;
  /** Relative URL of the page. */
  back: string;
  /** Honeypot value. */
  hp: string;
  /** Language shown. */
  lang: string;
  /** Visible answers by field id: typed values; files as upload ids; "Other" as `other:<text>`. */
  answers: Record<Id, AnswerValue | string[]>;
  /** Draft ref, when the page came from a no-JS reject. */
  draft?: string;
  /** Turnstile response. */
  turnstile?: string;
  /** Add-on data added by `submit` listeners. */
  ext?: Record<string, unknown>;
}

/** One error in a JSON reply; `fieldId: null` = form-level. */
export interface ReplyError {
  /** Field id, or null for the whole form. */
  fieldId: Id | null;
  /** Stable code, e.g. `REQUIRED`, `TOKEN_EXPIRED`. */
  code: string;
}

/** JSON reply of `submit`. */
export type SubmitReply =
  | {
      /** Stored. */
      ok: true;
      /** Ending id picked by logic or a hook; default ending when absent. */
      ending?: Id | null;
      /** Same-site redirect of that ending, when it has one. */
      redirect?: string | null;
    }
  | {
      /** Rejected. */
      ok: false;
      /** Errors to show in place (may be empty for a form-level reject). */
      errors: ReplyError[];
      /** Form-level code (e.g. `TOKEN_EXPIRED`, `RATE_LIMITED`), shown when `errors` is empty. */
      code?: string;
      /** Ending to show instead of the error (`FORM_FULL`, `FORM_CLOSED` from an add-on). */
      ending?: Id;
    };

/** JSON body of `token`. */
export interface TokenBody {
  /** Form id. */
  form: string;
  /** Revision shown. */
  rev: number;
}

/** JSON reply of `token`. */
export interface TokenReply {
  /** Fresh signed token. */
  token: string;
}

/** JSON reply of `upload`. */
export interface UploadReply {
  /** Pending upload id. */
  uploadId: string;
}

/** Unwraps EmDash's `{ success, data }` route envelope; other bodies pass through. */
export function unwrapReply<T>(body: unknown): T | null {
  if (body && typeof body === 'object' && 'success' in body && 'data' in body) {
    return (body as { data: T | null }).data ?? null;
  }
  return (body ?? null) as T | null;
}

/** Text body of an `events` beacon (max 4 KB). */
export interface EventsBody {
  /** SSR token (proves the form; never an identity). */
  token: string;
  /** Events: `view`, `start`, or add-on names. */
  events: Array<{
    /** Event name. */
    name: string;
    /** Form id. */
    formId: string;
    /** Optional small number. */
    value?: number;
  }>;
}

/** JSON config the renderer puts in `<script type="application/json" data-emf-config>`. */
export interface ClientConfig {
  /** Config version. */
  v: 1;
  /** Form id. */
  form: string;
  /** Revision. */
  rev: number;
  /** Route base. */
  api: string;
  /** Slim public definition for the evaluator (labels stripped). */
  def: FormDefinition;
  /** Visitor messages the client needs (already translated). */
  msg: Record<string, string>;
}
