/**
 * Engine Dependencies
 *
 * What every use case gets: ports, config and the add-on runners. Built per request by `routes/ports.ts`.
 */

/**
 * Internal Dependencies
 */
import type { AnswerValidators, Ending, FormMode, FormRevision, IntegrationUse, RenderDraft } from '@emforms/schema';
import type {
  DeliveryJob,
  DeliveryResult,
  EntryRef,
  EventBatch,
  FieldErrors,
  Reject,
  RenderState,
  RollbackReason,
  SettingsValidateInput,
  SubmitState,
  UnavailableReason,
} from '@emforms/sdk';
import type { KeyRing } from '@/security';
import type { DeliveryPlan } from './outbox/budget';
import type { Clock, Defer, FileStore, FormsRepository, Http, Logger, Mailer } from './ports';

/** Resolved runtime settings (plugin options + admin settings). */
export interface EngineConfig {
  /** Runtime plan; Workers Free caps outbound calls per invocation (D35), Node does not. */
  deliveryPlan: DeliveryPlan;
  /** Submits per IP hash per form per hour. */
  submitsPerHour: number;
  /** Stored spam entries per form per day (flood guard). */
  spamPerDay: number;
  /** Days spam entries are kept. */
  spamRetentionDays: number;
  /** Upload bytes per form per day. */
  uploadBytesPerDay: number;
  /** Events per form per minute per isolate before sampling. */
  eventsPerMinute: number;
  /** Turnstile secret (null = Turnstile off). */
  turnstileSecret: string | null;
  /** Turnstile site key (public). */
  turnstileSiteKey: string | null;
  /** Site name for email subjects. */
  siteName: string;
  /** Reply-to of autoresponder emails (Forms → Settings → Email), or null. */
  replyTo: string | null;
  /** Admin URL of the entries page (for notification links). */
  adminUrl: string;
}

/** One settings problem reported by an add-on; `path` is relative to `settings` (e.g. `ext.acme.limit`). */
export interface AddonSettingsIssue {
  /** Add-on that reported it. */
  addonId: string;
  /** Dotted path from `settings`. */
  path: string;
  /** Stable code. */
  code: string;
  /** Safe message. */
  message: string;
}

/** Runs add-on hooks through the on/off dispatcher (add-ons gate their own features inside hooks). */
export interface AddonHookRunner {
  /** `submit.beforeAccept`: first reject wins; a throwing hook fails closed. */
  beforeAccept(state: SubmitState): Promise<Reject | null>;
  /** `submit.validate`: merged field errors. */
  validate(state: SubmitState): Promise<FieldErrors>;
  /** `submit.afterStore` (not for spam). */
  afterStore(state: SubmitState): Promise<void>;
  /** `submit.rollback`: once, when a submit that passed `beforeAccept` stores no non-spam entry. Never throws. */
  rollback(state: SubmitState, reason: RollbackReason): Promise<void>;
  /** `render.form` (1.0 sync hooks and 1.1 async hooks, all awaited). */
  renderForm(state: RenderState): Promise<void>;
  /** `events.accept`. */
  eventsAccept(batch: EventBatch): Promise<void>;
  /** `entry.beforeDelete` (delete, retention, mark as spam, move to trash). */
  beforeDelete(ref: EntryRef): Promise<void>;
  /** `entry.afterRestore` (back to new/read from spam or trash). */
  afterRestore(ref: EntryRef): Promise<void>;
  /** `settings.validate` of every add-on, before form settings are saved. */
  validateSettings(input: Omit<SettingsValidateInput, 'ext'>): Promise<AddonSettingsIssue[]>;
}

/** A delivery result; `paused` = wait without using an attempt, `waitFor` = until this connection is fixed. */
export type DeliveryOutcome = DeliveryResult & { paused?: boolean; waitFor?: string };

/** Delivers one integration target (wave 2 adds connections + vault). */
export interface IntegrationRunner {
  /** Outbound calls one delivery makes (each = 3 subrequests). */
  calls(use: IntegrationUse): number;
  /** Delivers once; never throws for provider errors. */
  deliver(job: DeliveryJob): Promise<DeliveryOutcome>;
}

/** What the form renderer gets (render lane's `renderForm` replaces the fallback behind this port). */
export interface FormRenderInput {
  /** Published revision. */
  revision: FormRevision;
  /** Signed token for the hidden input. */
  token: string;
  /** Mode to show. */
  mode: FormMode;
  /** Submit URL (relative). */
  action: string;
  /** Page path for `_back`. */
  back: string;
  /** Saved no-JS draft to fill in. */
  draft: RenderDraft | null;
  /** Signed draft ref (posted back as `_draft`). */
  draftRef: string | null;
  /** Ending to show instead of the form (after a no-JS success or an add-on override). */
  ending: Ending | null;
  /** The form is closed. */
  closed: boolean;
  /** Why (picks the closed note): the form's status, or a `render.form` veto. */
  closedReason: UnavailableReason;
  /** Turnstile site key when the form uses Turnstile. */
  turnstileSiteKey: string | null;
  /** Extra `data-*` attributes from `render.form` hooks. */
  attributes: Record<string, string>;
  /** Query parameters of the page (fills `core/hidden` fields with `source: query` without JS). */
  query: Record<string, string>;
}

/** Pure HTML renderer of a whole form. */
export interface FormRenderer {
  /** Returns safe HTML. */
  render(input: FormRenderInput): string;
}

/** Request facts the engine may use (never stored in entries). */
export interface RequestInfo {
  /** Client IP, or null off Cloudflare without `trustedProxyHeaders`. */
  ip: string | null;
  /** User agent (bot filter and device class only). */
  userAgent: string | null;
  /** Country from the edge, when known. */
  country: string | null;
}

/** Everything a use case needs. */
export interface EngineDeps {
  /** Storage. */
  repo: FormsRepository;
  /** HMAC keys. */
  keys: KeyRing;
  /** Time. */
  clock: Clock;
  /** Logger (ids only). */
  log: Logger;
  /** Private file store, or null (file fields disabled). */
  files: FileStore | null;
  /** Email. */
  mailer: Mailer;
  /** Outbound HTTP, or null without `network:request`. */
  http: Http | null;
  /** `after()`. */
  defer: Defer;
  /** Settings. */
  config: EngineConfig;
  /** Add-on hooks. */
  hooks: AddonHookRunner;
  /** Answer validators of add-on field types (core types are built into `validateSubmission`). */
  validators: AnswerValidators;
  /** Integration delivery. */
  integrations: IntegrationRunner;
  /** Form renderer. */
  renderer: FormRenderer;
}
