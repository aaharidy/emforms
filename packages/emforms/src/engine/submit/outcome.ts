/**
 * Submit Outcome
 *
 * What `submitEntry` returns; the route turns it into a 303 (no JS) or JSON (JS). Relative URLs only.
 */

/**
 * Internal Dependencies
 */
import type { Id } from '@emforms/schema';

/** One error the client shows; `fieldId: null` = form-level. */
export interface OutcomeError {
  /** Field id or null. */
  fieldId: Id | null;
  /** Stable code. */
  code: string;
}

/** Stored (or kept as spam, or a JS duplicate): the visitor sees the ending. */
export interface AcceptedOutcome {
  /** Kind. */
  kind: 'accepted';
  /** JS path. */
  js: boolean;
  /** Form id. */
  formId: string;
  /** Ending id (null = default). */
  ending: Id | null;
  /** True when logic picked an ending other than the first (no-JS 303 then carries `emf_e`). */
  picked: boolean;
  /** Relative redirect of the ending, when set. */
  redirect: string | null;
  /** Where the visitor came from. */
  back: string;
  /** No JS: signed `emf_r` ref so the ending page can show this entry's answers (recall); else null. */
  recall: string | null;
}

/** Rejected: errors in place (JS) or a draft + 303 to `/f/<slug>` (no JS). */
export interface RejectedOutcome {
  /** Kind. */
  kind: 'rejected';
  /** JS path. */
  js: boolean;
  /** HTTP status for the JS reply. */
  status: 403 | 404 | 409 | 422 | 429;
  /** Main code. */
  code: string;
  /** Errors. */
  errors: OutcomeError[];
  /** Form id, when known. */
  formId: string | null;
  /** `/f/<slug>?emf_d=<ref>` when a draft was saved; null = back to `_back?emf=err`. */
  draftUrl: string | null;
  /** Ending to show instead of an error (an add-on veto such as `FORM_FULL`). */
  ending?: Id;
  /** Where the visitor came from. */
  back: string;
}

/** Any submit outcome. */
export type SubmitOutcome = AcceptedOutcome | RejectedOutcome;
