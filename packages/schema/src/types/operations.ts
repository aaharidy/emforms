/**
 * Operational Document Types
 *
 * Counters, outbox jobs, connections and long admin jobs (ARCHITECTURE §5, §6.4, §9.5).
 */

/**
 * Internal Dependencies
 */
import type { EntryId, FormId, IsoDateTime } from '../ids';

/** Doc in `counters`, id `${formId}:${yyyymmdd}`. Flat integer keys; add-ons add their own keys. */
export interface CounterDoc {
  /** Owning form. */
  formId: FormId;
  /** Day as `yyyymmdd` (UTC). */
  day: string;
  /** Form 50% visible, once per page load. */
  views: number;
  /** First interaction. */
  starts: number;
  /** Stored non-spam entries. */
  completes: number;
  /** Stored spam entries (guarded by the daily spam cap). */
  spam: number;
  /** Add-on counter keys (identifier-safe, e.g. `r_q_name`). */
  [key: string]: string | number;
}

/** Kind of outbox target. */
export type OutboxTargetKind = 'email' | 'webhook' | 'integration';

/** State of one target. */
export type OutboxTargetState = 'pending' | 'done' | 'failed' | 'dead';

/** State of the whole job (the `[state, runAt]` index drives the cron). */
export type OutboxJobState = 'pending' | 'done' | 'dead';

/** Safe error kept on a target (never answer values). */
export interface DeliveryError {
  /** Stable code, e.g. `MAILCHIMP_LIST_NOT_FOUND`. */
  code: string;
  /** Short generic message. */
  message: string;
}

/** One try of a target (Deliveries' attempt history; the last 8 are kept). */
export interface DeliveryAttempt {
  /** When it ran. */
  at: IsoDateTime;
  /** Sent, failed, or put off by the provider (rate limit, no attempt used). */
  result: 'sent' | 'failed' | 'deferred';
  /** Error code when it did not send. */
  code?: string;
}

/** One side effect of an entry. */
export interface OutboxTarget {
  /** Email, webhook or integration. */
  kind: OutboxTargetKind;
  /** Target id: notify rule index, `autoresponder` or the `IntegrationUse` id. */
  id: string;
  /** Attempts made so far. */
  attempt: number;
  /** Target state. */
  state: OutboxTargetState;
  /** Rate-limit / Retry-After deferrals so far (max 10, no attempt used). */
  deferrals: number;
  /** Provider reference on success (shown in Deliveries). */
  ref?: string;
  /** Last error, if any. */
  lastError?: DeliveryError;
  /** Recent tries, oldest first (max 8). */
  log?: DeliveryAttempt[];
  /** Connection id this paused target waits on (refused key, unreadable secret); due again once it is fixed. */
  waitFor?: string;
}

/** Doc in `outbox`, id `job_<entryId>`. One doc per entry, never one per target. */
export interface OutboxJob {
  /** Entry this job belongs to. */
  entryId: EntryId;
  /** Owning form. */
  formId: FormId;
  /** Job state (indexed). */
  state: OutboxJobState;
  /** Next run time (indexed). */
  runAt: IsoDateTime;
  /** Targets and their states. */
  targets: OutboxTarget[];
  /** Created at. */
  createdAt: IsoDateTime;
}

/** AES-256-GCM envelope of connection secrets (AAD `emforms:conn:v1:<connectionId>`). */
export interface SecretEnvelope {
  /** Vault key id. */
  kid: number;
  /** base64url IV. */
  iv: string;
  /** base64url ciphertext. */
  ct: string;
}

/** Health of a connected account. */
export type ConnectionStatus = 'ok' | 'error' | 'reconnect';

/** Doc in `connections`, id `con_<ulid>`. Secrets are write-only. */
export interface ConnectionDoc {
  /** Integration id, e.g. `pro/mailchimp`. */
  integration: string;
  /** Admin label. */
  label: string;
  /** Non-secret config (account URL, data centre). */
  config: Record<string, string>;
  /** Encrypted secrets. */
  secrets: SecretEnvelope;
  /** Last 4 characters of each secret, for the UI. */
  secretHints: Record<string, string>;
  /** Health. */
  status: ConnectionStatus;
  /** Account label from `verify()`, e.g. "Acme Ltd". */
  account: string | null;
  /** Last verify or test send. */
  lastTestAt: IsoDateTime | null;
  /** Last error. */
  lastError: DeliveryError | null;
  /** Created at. */
  createdAt: IsoDateTime;
  /** Last change. */
  updatedAt: IsoDateTime;
}

/** State of a long admin job. */
export type JobState = 'queued' | 'running' | 'done' | 'failed' | 'cancelled';

/** Doc in `jobs`, id `${kind}:${id}`: imports, rebuilds, retention watermarks. */
export interface JobDoc {
  /** Job kind, e.g. `import`, `retention`, `<addonId>__fold`. */
  kind: string;
  /** Job state. */
  state: JobState;
  /** Items done so far. */
  done: number;
  /** Items in total, when known. */
  total: number | null;
  /** Resume point (a `createdAt` or a cursor). */
  watermark: string | null;
  /** Last error code. */
  error: string | null;
  /** Last change. */
  updatedAt: IsoDateTime;
}
