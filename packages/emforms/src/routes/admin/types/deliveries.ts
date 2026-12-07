/**
 * Admin Route Contract: deliveries (outbox list + manual retry)
 */

/**
 * Internal Dependencies
 */
import type { DeliveryAttempt, DeliveryError, OutboxTargetKind, OutboxTargetState } from '@emforms/schema';

/** One delivery: one target of one entry's outbox job. */
export interface DeliveryRow {
  /** Row key `<entryId>:<targetId>`. */
  key: string;
  /** Entry id. */
  entryId: string;
  /** Form id. */
  formId: string;
  /** Form title ('' when the form is gone). */
  formTitle: string;
  /** Target id (integration use id, `notify_<n>`, `autoresponder`). */
  targetId: string;
  /** Email, webhook or integration. */
  kind: OutboxTargetKind;
  /** Integration id of the use (`core/webhook`, `pro/mailchimp`), or null for emails and removed uses. */
  integration: string | null;
  /** Connection id of the use (the admin shows the connection's name), or null for emails and removed uses. */
  connectionId?: string | null;
  /** Target state. */
  state: OutboxTargetState;
  /** Pending after at least one failed attempt (waiting for the next backoff step). */
  retrying: boolean;
  /** Attempts made. */
  attempts: number;
  /** Rate-limit deferrals so far. */
  deferrals: number;
  /** Last error. */
  lastError: DeliveryError | null;
  /** Provider reference on success. */
  ref: string | null;
  /** This target's last try, or when it was queued when it has not run yet (ISO; never in the future). */
  at: string;
  /** Next try when the target is pending (the job's `runAt`), else null. */
  nextAt: string | null;
  /** Pending and waiting for its connection to be fixed (refused key, unreadable secret). */
  waiting: boolean;
  /** Job created at (ISO). */
  createdAt: string;
  /** Recent tries, oldest first (max 8; empty for jobs from before the history existed). */
  log: DeliveryAttempt[];
}

/** `deliveries/list`: newest `runAt` first, in bounded windows. */
export interface DeliveryListResponse {
  /** Rows, newest first (whole jobs: a page may hold a few more rows than `limit`). */
  items: DeliveryRow[];
  /** Next upper bound (ISO), or null at the start of the range. */
  cursor: string | null;
  /** More rows may exist below the cursor. */
  hasMore: boolean;
  /** Rows per state tab for the same filters (asked with `counts: true` on the first page). */
  counts?: DeliveryCounts;
}

/** Rows per state tab. Counting reads at most `COUNT_CAP` rows; past that `complete` is false ("500+"). */
export interface DeliveryCounts {
  /** Every row. */
  all: number;
  /** Failed and failed after every retry. */
  failed: number;
  /** Pending: waiting for a retry, for a fix, or for their first try. */
  retrying: number;
  /** Sent. */
  sent: number;
  /** False when there were more rows than were counted. */
  complete: boolean;
}

/** `deliveries/retry`. */
export interface DeliveryRetryResult {
  /** Targets now due (failed/dead set back to pending, or a waiting retry moved to now). */
  queued: number;
  /** Targets left as they were (already sent, already due, gone, or the entry's job is missing). */
  skipped: number;
  /**
   * Set when the send ran during the call (one entry): each asked target's state afterwards. Absent when the send
   * runs in the background (it starts right after the call, or within a minute).
   */
  results?: DeliveryRetryOutcome[];
}

/** One asked target after a retry that ran during the call. */
export interface DeliveryRetryOutcome {
  /** Entry id. */
  entryId: string;
  /** Target id. */
  targetId: string;
  /** State now (`pending` = it failed again and will retry, or it did not fit in this call). */
  state: OutboxTargetState;
  /** Last error, when it failed again. */
  lastError: DeliveryError | null;
}
