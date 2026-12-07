/**
 * KV Value Types
 *
 * Short-lived data lives in KV (no index rows). Every value carries `expiresAt`; sweeps use `kv.list(prefix)`.
 */

/**
 * Internal Dependencies
 */
import type { FormId, Id, IsoDateTime } from '../ids';
import type { DeliveryError } from './operations';

/** `rl:<formId>:<ipHash>:<hour>`: approximate rate-limit counts. */
export interface RateLimitValue {
  /** Submits in this hour. */
  count: number;
  /** No-JS drafts written in this hour (max 20). */
  drafts: number;
  /** Delete after. */
  expiresAt: IsoDateTime;
}

/** One field error saved with a draft. */
export interface DraftFieldError {
  /** Field id. */
  fieldId: Id;
  /** Stable code, e.g. `REQUIRED`, `FILE_TOO_LARGE`. */
  code: string;
}

/** `drf:<draftId>`: a rejected no-JS submit, max 256 KB, 30 min (§6.6). */
export interface DraftValue {
  /** Form the draft belongs to. */
  formId: FormId;
  /** Text values only. */
  values: Record<Id, string | string[]>;
  /** Errors to show. */
  errors: DraftFieldError[];
  /** Files that passed checks, kept as pending uploads. */
  uploadIds: string[];
  /** Where "Back to the page you came from" goes (relative). */
  back: string;
  /** Delete after. */
  expiresAt: IsoDateTime;
}

/** `upl:<uploadId>`: a file stored but not yet claimed by a submit (24 h). */
export interface PendingUploadValue {
  /** Form the upload belongs to. */
  formId: FormId;
  /** Field it was sent for. */
  fieldId: Id;
  /** Private store key. */
  key: string;
  /** Size in bytes. */
  size: number;
  /** Stored at. */
  createdAt: IsoDateTime;
  /** Entry that claimed it, or null. */
  claimedBy: string | null;
  /** Delete (with the file) after. */
  expiresAt: IsoDateTime;
}

/** One row of `dlv:<formId>` (last 5 deliveries, Free). */
export interface RecentDelivery {
  /** Integration use id. */
  useId: string;
  /** Entry id. */
  entryId: string;
  /** Result. */
  ok: boolean;
  /** Error, when not ok. */
  error?: DeliveryError;
  /** When. */
  at: IsoDateTime;
}
