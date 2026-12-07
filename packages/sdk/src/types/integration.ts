/**
 * Integration Definition (defineIntegration, ARCHITECTURE §9.5)
 *
 * A module owns only the provider API calls. Core owns connections, the vault, the outbox and rate limits.
 */

/**
 * Internal Dependencies
 */
import type { Answers, Condition, FieldMap, IntegrationUse } from '@emforms/schema';
import type { AddonHttp, AddonLog } from './context';
import type { MappingConcept, SuggestField } from './mapping';

/** A secret input (stored in the vault, write-only in the UI). */
export interface SecretFieldDef {
  /** Marks a secret. */
  kind: 'secret';
  /** Label. */
  label: string;
  /** Where to find it. */
  help?: string;
  /** Link to the provider page that shows it. */
  helpUrl?: string;
  /** Input hint, e.g. `https://hooks.zapier.com/hooks/catch/…`. */
  placeholder?: string;
}

/** A non-secret input (account URL, data centre). */
export interface ConfigFieldDef {
  /** Marks plain config. */
  kind: 'config';
  /** Label. */
  label: string;
  /** Help text. */
  help?: string;
  /** Fixed choices (e.g. data centres). */
  options?: Option[];
}

/** A secret the core generates on connect and shows once (e.g. a webhook signing secret). */
export interface GeneratedSecretDef {
  /** Label. */
  label: string;
  /** Prefix of the generated value, e.g. `whsec_`. */
  prefix: string;
  /** Random bytes, 24–64. */
  bytes: number;
  /** Help text shown next to the one-time value. */
  help?: string;
}

/** One picker option. */
export interface Option {
  /** Value. */
  value: string;
  /** Label. */
  label: string;
}

/** A target field of a provider resource, for the mapping UI. */
export interface TargetField {
  /** Provider field key. */
  key: string;
  /** Label. */
  label: string;
  /** Must be mapped. */
  required: boolean;
  /** Provider type hint. */
  type: 'string' | 'email' | 'number' | 'boolean' | 'date' | 'list';
  /** What the field holds, so `suggestMapping()` can match it to a question (SDK 1.1). */
  suggest?: MappingConcept;
}

/** Input of an OAuth code exchange (the module calls its broker or token endpoint). */
export interface OAuthExchangeInput {
  /** Authorization code from the return route. */
  code: string;
  /** PKCE verifier (S256). */
  verifier: string;
  /** Redirect URI used at start (built from `siteUrl`). */
  redirectUri: string;
}

/** Result of an OAuth code exchange. */
export type OAuthExchangeResult =
  | { ok: true; account: string; secrets: Record<string, string>; config?: Record<string, string> }
  | { ok: false; error: string };

/** OAuth 2 auth (v1.2, through our broker). */
export interface OAuth2Auth {
  /** Marks OAuth. */
  type: 'oauth2';
  /** Provider family. */
  provider: 'google' | 'hubspot' | 'zoho' | (string & {});
  /** Scopes asked for. */
  scopes: string[];
  /** Authorize URL (the broker's, for a site without client secrets). */
  authorizeUrl?: string;
  /** Public client id sent to the authorize URL. */
  clientId?: string;
  /** Swaps the code for tokens server to server (through `io.http`). */
  exchange?(input: OAuthExchangeInput, io: IntegrationIO): Promise<OAuthExchangeResult>;
}

/** How a connection authenticates. */
export type IntegrationAuth =
  | { type: 'none' }
  | {
      type: 'url';
      /** The URL field (stored as the secret `url`). */
      field: SecretFieldDef;
      /** Signing secret the core generates on connect (stored as the secret `signingSecret`). */
      signing?: GeneratedSecretDef;
    }
  | { type: 'apiKey'; fields: Record<string, SecretFieldDef | ConfigFieldDef> }
  | OAuth2Auth;

/** A decrypted connection, given only to the module's own calls. */
export interface Conn {
  /** Connection id. */
  id: string;
  /** Non-secret config. */
  config: Record<string, string>;
  /** Decrypted secrets (never logged, never returned). */
  secrets: Record<string, string>;
}

/** I/O the core gives a module. No storage handle. */
export interface IntegrationIO {
  /** Core `ctx.http` with the module's timeout (host check + SSRF guard). */
  http: AddonHttp;
  /** Logger (ids only). */
  log: AddonLog;
}

/** Payload of one delivery. */
export interface DeliveryJob {
  /** Idempotency id = job id + target id (`webhook-id`). */
  deliveryId: string;
  /** Entry id. */
  entryId: string;
  /** Form id. */
  formId: string;
  /** Revision answered. */
  formRev: number;
  /** The form's integration use. */
  use: IntegrationUse;
  /** Answers by field id (PII removed when `excludePii`). */
  answers: Answers;
  /** Field labels by id. */
  labels: Record<string, string>;
  /** Mapped values when Pro mapping is set; null = full payload. */
  mapped: Record<string, unknown> | null;
  /** Event that caused the delivery (default `entry.completed`). */
  trigger?: IntegrationTrigger;
}

/** Result of one delivery. Messages never carry personal data. */
export type DeliveryResult =
  | { ok: true; ref?: string }
  | {
      ok: false;
      retry: boolean;
      retryAfterMs?: number;
      code: string;
      message: string;
      /** The credentials were refused: the connection shows "Reconnect needed" (SDK 1.1; also `<ID>_AUTH_FAILED`). */
      reconnect?: boolean;
    };

/** Events that can trigger an action. */
export type IntegrationTrigger = 'entry.completed' | 'entry.restored' | 'partial.saved' | 'payment.succeeded';

/** One action of an integration. */
export interface IntegrationAction {
  /** Label. */
  label: string;
  /** Triggers it listens to. */
  triggers: IntegrationTrigger[];
  /** Outbound calls one delivery makes (each = 3 subrequests); default 1. */
  calls?: number;
  /** Delivers once; returns a result, never throws for provider errors. Never branches on "is this a test". */
  deliver(job: DeliveryJob, conn: Conn, io: IntegrationIO): Promise<DeliveryResult>;
}

/** Setup guide shown in the connect dialog (presets like Zapier, Make, n8n). */
export interface IntegrationSetup {
  /** Short steps, in order. */
  steps: string[];
  /** Provider docs link. */
  helpUrl?: string;
  /** Code the user pastes on the provider's side (e.g. an Apps Script), shown with a Copy button. */
  code?: IntegrationSetupCode;
}

/** A setup snippet: the connect dialog shows it read-only with Copy. */
export interface IntegrationSetupCode {
  /** Heading, e.g. "Apps Script". */
  label: string;
  /** The exact text to copy. */
  text: string;
}

/** Result of `verify()`. */
export type VerifyResult = { ok: true; account: string } | { ok: false; error: string; code?: string };

/** Result of `test()`: one real request; `status` and `ms` describe the answer. */
export type ConnectionTestResult =
  | { ok: true; account: string; status: number; ms: number }
  | { ok: false; error: string; code?: string; status?: number };

/** What `defineIntegration()` takes. */
export interface IntegrationDef {
  /** Namespaced id, e.g. `core/webhook`, `pro/mailchimp`. */
  id: string;
  /** Label. */
  label: string;
  /** Icon name. */
  icon: string;
  /** Catalog group. */
  category: 'automation' | 'email' | 'crm' | 'payments' | 'database' | 'notify';
  /** One line for the catalog, e.g. "Catch Hook URL". */
  summary?: string;
  /** Auth type. */
  auth: IntegrationAuth;
  /** Hosts merged into core `allowedHosts` (exact or `*.domain`). */
  hosts: string[];
  /** Setup guide for the connect dialog. */
  setup?: IntegrationSetup;
  /** Cheap "who am I" check; may make no call at all. */
  verify(conn: Conn, io: IntegrationIO): Promise<VerifyResult>;
  /** "Test connection": sends one real sample request; the core falls back to `verify()` when absent. */
  test?(conn: Conn, io: IntegrationIO): Promise<ConnectionTestResult>;
  /** Pickers: lists, pipelines, tables. */
  resources?: Record<string, (conn: Conn, io: IntegrationIO) => Promise<Option[]>>;
  /** Target fields of a resource, for the mapping UI. */
  targetFields?(conn: Conn, io: IntegrationIO, resource: string): Promise<TargetField[]>;
  /** Suggests a mapping from form fields to `targetFields()` keys (SDK 1.1); the core falls back to `suggestMapping()`. */
  suggestMapping?(fields: SuggestField[], targets?: TargetField[]): FieldMap;
  /** Actions by id. */
  actions: Record<string, IntegrationAction>;
  /** Per-connection rate limit (core enforces it; a module never sleeps). */
  rateLimit?: { perMinute: number; perSecond?: number };
  /** Call timeout, default 10,000, max 15,000 ms. */
  timeoutMs?: number;
}

/** Mapping + conditions provider (Pro registers one). */
export interface FieldMapperDef {
  /** Mapper id. */
  id: string;
  /** Applies a mapping to answers; returns provider values. */
  map(mapping: FieldMap, answers: Answers, labels: Record<string, string>): Record<string, unknown>;
  /** True when the use's send condition holds; core skips the send otherwise. */
  matches?(when: Condition, answers: Answers): boolean;
}
