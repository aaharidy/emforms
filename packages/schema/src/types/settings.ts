/**
 * Private Form Settings
 *
 * PRIVATE: never sent to the browser and never returned from a public route.
 */

/**
 * Internal Dependencies
 */
import type { Id } from '../ids';
import type { Condition } from './logic';

/** One notification email rule. */
export interface NotifyRule {
  /** Recipient addresses. */
  to: string[];
  /** Subject (recall tokens allowed). */
  subject: string;
  /** Email field whose answer becomes Reply-To. */
  replyToField?: Id;
  /** Include answers in the email (off = "link only"). */
  includeAnswers: boolean;
}

/** Confirmation email to the visitor. */
export interface Autoresponder {
  /** Email field that holds the visitor's address. */
  toField: Id;
  /** Subject (recall tokens allowed). */
  subject: string;
  /** Body (inline markup + recall tokens). */
  body: string;
}

/** Where a mapped target value comes from (Pro `fieldMappers`). */
export type MapSource =
  | {
      /** Answer of a form field. */
      field: Id;
    }
  | {
      /** Fixed value. */
      value: string;
    }
  | {
      /** Text with recall tokens / merge tags. */
      template: string;
    };

/** Target field id of the provider → source of its value. */
export type FieldMap = Record<string, MapSource>;

/** One integration used by a form; becomes one outbox target per entry (§9.5). */
export interface IntegrationUse {
  /** Stable id per form. */
  id: Id;
  /** Integration id, e.g. `core/webhook`, `pro/mailchimp`. */
  integration: string;
  /** Connection doc id; null for auth `none`. */
  connectionId: string | null;
  /** Action id of the integration, e.g. `subscribe`. */
  action: string;
  /** Provider resource (list, pipeline, table) when the action needs one. */
  resource?: string;
  /** Field mapping (Pro); without it the full payload is sent. */
  mapping?: FieldMap;
  /** Send only when this holds (Pro); same logic AST as the form. */
  when?: Condition;
  /** Drop fields with `pii: true` from the payload. */
  excludePii?: boolean;
  /** Turned on. */
  enabled: boolean;
}

/** Spam layers of one form; copied into each published revision (public-safe). */
export interface SpamSettings {
  /** Cloudflare Turnstile on (site key/secret live in plugin settings). */
  turnstile: boolean;
  /** Hidden honeypot input on. */
  honeypot: boolean;
  /** Fill time below this counts as spam. */
  minFillMs: number;
}

/** Private settings of one form. */
export interface FormSettings {
  /** Notification email rules. */
  notify: NotifyRule[];
  /** Optional confirmation email. */
  autoresponder?: Autoresponder;
  /** Integrations this form sends to. */
  integrations: IntegrationUse[];
  /** Spam layers for this form. */
  spam: SpamSettings;
  /** Days to keep entries; null = forever. */
  retentionDays: number | null;
  /** Add-on settings keyed by add-on id (Pro: caps, schedule, partials...). */
  ext?: Record<string, unknown>;
}
