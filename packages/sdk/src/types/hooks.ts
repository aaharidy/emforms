/**
 * Add-on Hook Types (v1 hook list, BACKEND_STANDARDS "Hook list")
 */

/**
 * Internal Dependencies
 */
import type { Answers, EntryDoc, FormDoc, FormRevision, FormSettings, Id } from '@emforms/schema';
import type { AddonContext } from './context';

/** Why a form takes no answers right now (`render.form` veto): closed, full, or not open yet. apiVersion 1.4. */
export type UnavailableReason = 'closed' | 'full' | 'not_open';

/** Mutable render state for `render.form`. */
export interface RenderState {
  /** Published revision being rendered. */
  revision: FormRevision;
  /** Private form settings (server only; never rendered or sent to the browser). apiVersion 1.1. */
  settings: FormSettings;
  /** Extra `data-*` attributes for the `.emf` root (names without `data-`). */
  attributes: Record<string, string>;
  /** Client chunk ids the page must load. */
  needs: string[];
  /** Ending id to show instead of the form (e.g. "form is full"), or null. */
  endingOverride: Id | null;
  /** Show the built-in "full" / "closed" / "not open yet" note instead of the form (when no ending is set). apiVersion 1.4. */
  unavailable?: UnavailableReason | null;
}

/** One client event in an `events` batch. */
export interface ClientEventItem {
  /** Event name: `view`, `start`, or an add-on name like `reach:<fieldId>`. */
  name: string;
  /** Form id. */
  formId: string;
  /** Small numeric value (e.g. bucketed seconds). */
  value?: number;
}

/** Batch for `events.accept`; hooks add counter deltas (identifier-safe keys, ≤ 30 per call). */
export interface EventBatch {
  /** Events received. */
  events: ClientEventItem[];
  /** Counter deltas to apply per form and day: `formId` → key → increment. */
  deltas: Record<string, Record<string, number>>;
  /** Field ids of the published revision per form in the batch (drop events for unknown fields). apiVersion 1.1. */
  fieldIds: Record<string, readonly string[]>;
}

/** State shared by the submit hooks. */
export interface SubmitState {
  /** Form doc (includes private settings). */
  form: FormDoc;
  /** Published revision answered. */
  revision: FormRevision;
  /** Answers after validation (hidden fields removed). */
  answers: Answers;
  /** True when the visitor's browser ran JS. */
  js: boolean;
  /** The JS client's per-form-instance `idemKey`; null for no-JS. apiVersion 1.1. */
  idemKey: string | null;
  /** Entry, set from `submit.afterStore` on. */
  entry?: { id: string; doc: EntryDoc };
  /** Computed values an add-on adds in `submit.validate` (stored under `ext`). */
  computed: Record<string, unknown>;
  /** Extra outbox target ids an add-on adds in `submit.afterStore`. */
  extraTargets: string[];
}

/** A reject from `submit.beforeAccept` (closed, full, outside schedule). */
export interface Reject {
  /** Stable code, e.g. `FORM_CLOSED`, `FORM_FULL`. */
  code: string;
  /** Safe message. */
  message: string;
  /** Ending to show instead of an error, when set. */
  ending?: Id;
}

/** Field errors from `submit.validate`: field id → stable code. */
export type FieldErrors = Record<Id, string>;

/** Reference to an entry for `entry.beforeDelete`. */
export interface EntryRef {
  /** Entry id. */
  id: string;
  /** Form id. */
  formId: string;
  /** Why the hook runs: delete, retention, mark as spam, move to trash, or (for `entry.afterRestore`) restore. */
  reason: 'delete' | 'retention' | 'spam' | 'trash' | 'restore';
}

/** Why a submit that passed `submit.beforeAccept` ended without a stored non-spam entry. */
export type RollbackReason = 'rejected' | 'invalid' | 'spam' | 'duplicate' | 'error';

/** Input of `settings.validate`: the settings about to be saved for one form. */
export interface SettingsValidateInput {
  /** Form id. */
  formId: string;
  /** Draft definition saved with them (endings, fields). */
  definition: FormRevision['definition'];
  /** Full private settings about to be saved. */
  settings: FormSettings;
  /** This add-on's part, `settings.ext[addonId]` (undefined when absent). */
  ext: unknown;
}

/** One settings problem; `path` is relative to `settings.ext[addonId]`. */
export interface SettingsIssue {
  /** Dotted path, e.g. `caps.total`. */
  path: string;
  /** Stable code, e.g. `INVALID`. */
  code: string;
  /** Safe message. */
  message: string;
}

/**
 * Hooks an add-on may register. Awaited in plugin order; keep them fast.
 * The core checks only the add-on's on/off state before a hook; an add-on gates its own features inside hooks.
 */
export interface AddonHooks {
  /** Adds attributes, client chunks or an ending override; may be async (1.1: `c` is passed and awaited). */
  'render.form'?(state: RenderState, c: AddonContext): void | Promise<void>;
  /** Adds counter deltas for an events batch. */
  'events.accept'?(batch: EventBatch, c: AddonContext): Promise<void>;
  /** Rejects before spam checks; fails closed when it throws. */
  'submit.beforeAccept'?(state: SubmitState, c: AddonContext): Promise<undefined | Reject>;
  /** Adds field errors or computed values after field validation. */
  'submit.validate'?(state: SubmitState, c: AddonContext): Promise<undefined | FieldErrors>;
  /** Writes add-on docs or outbox targets after the entry insert (skipped for spam). */
  'submit.afterStore'?(state: SubmitState, c: AddonContext): Promise<void>;
  /** Undoes work of `submit.beforeAccept` (e.g. cap slots). Runs at most once per submit. apiVersion 1.1. */
  'submit.rollback'?(state: SubmitState, reason: RollbackReason, c: AddonContext): Promise<void>;
  /** Undoes add-on aggregates before delete, mark-as-spam or move-to-trash (entry still has its old status). */
  'entry.beforeDelete'?(entry: EntryRef, c: AddonContext): Promise<void>;
  /** An entry went back to `new` or `read` from spam or trash (reason `restore`). apiVersion 1.1. */
  'entry.afterRestore'?(entry: EntryRef, c: AddonContext): Promise<void>;
  /** Checks `settings.ext[addonId]` before the core saves form settings. apiVersion 1.1. */
  'settings.validate'?(input: SettingsValidateInput, c: AddonContext): Promise<undefined | SettingsIssue[]>;
}

/** One hook name. */
export type AddonHookName = keyof AddonHooks;
