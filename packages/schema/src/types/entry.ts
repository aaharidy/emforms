/**
 * Entry and Answer Types
 *
 * Doc in collection `entries`. Typical 1-3 KB, hard cap 256 KB. No IP, no full user agent.
 */

/**
 * Internal Dependencies
 */
import type { FormId, Id, IsoDateTime } from '../ids';

/** Reference to a stored private file. */
export interface FileRef {
  /** Private store key, e.g. `emforms/frm_../ent_../01J...pdf`. */
  key: string;
  /** Original file name (never logged). */
  filename: string;
  /** MIME type checked by magic bytes. */
  contentType: string;
  /** Size in bytes. */
  size: number;
  /** Hex SHA-256 of the bytes. */
  sha256: string;
}

/** One answer value as stored. */
export type AnswerValue = string | number | boolean | string[] | FileRef[] | null;

/** Answers keyed by field id. */
export type Answers = Record<Id, AnswerValue>;

/** Core entry statuses; add-ons may add their own (e.g. `over_cap`, `pending_payment`). */
export type CoreEntryStatus = 'new' | 'read' | 'spam' | 'trash';

/** Entry status (core or add-on). */
export type EntryStatus = CoreEntryStatus | (string & {});

/** Why an entry is in the Spam folder. */
export type SpamReason = 'honeypot' | 'too_fast' | 'manual';

/** Where the entry came from. */
export type EntrySource = 'block' | 'component' | 'page' | 'import' | 'api';

/** A file attached to an entry. */
export interface EntryFile extends FileRef {
  /** Field the file belongs to. */
  fieldId: Id;
}

/** Non-personal meta about a submit. */
export interface EntryMeta {
  /** ISO 3166-1 alpha-2 country from the edge, when known. */
  country?: string;
  /** Rough device class. */
  device?: 'mobile' | 'tablet' | 'desktop';
  /** Fill time in ms (from the token). */
  durationMs?: number;
  /** Where the form was shown. */
  source?: EntrySource;
  /** Language the form was shown in. */
  lang?: string;
}

/** Proof of a consent checkbox. */
export interface ConsentRecord {
  /** The `core/consent` field. */
  fieldId: Id;
  /** SHA-256 of the consent text the visitor saw. */
  textHash: string;
  /** When it was given. */
  at: IsoDateTime;
}

/** Doc in collection `entries`, id `ent_<...>` (ARCHITECTURE §6.2). */
export interface EntryDoc {
  /** Stored schema version of the entry shape; missing means 1 (written from v1 on). */
  schemaVersion?: number;
  /** Owning form. */
  formId: FormId;
  /** Revision the visitor answered. */
  formRev: number;
  /** Inbox status. */
  status: EntryStatus;
  /** Set when status is `spam`. */
  spamReason: SpamReason | null;
  /** Starred in the inbox. */
  starred: boolean;
  /** Stored at (indexed with formId + status). */
  createdAt: IsoDateTime;
  /** Retention deadline, or null to keep. */
  expiresAt: IsoDateTime | null;
  /** HMAC-SHA256 of the lower-cased email, for "find my data"; null without an email field. */
  subjectHash: string | null;
  /** Answers by field id (read through `decodeAnswer()` only). */
  answers: Answers;
  /** Attached files. */
  files: EntryFile[];
  /** Non-personal meta. */
  meta: EntryMeta;
  /** Consent proofs. */
  consents: ConsentRecord[];
  /** Add-on data keyed by add-on id. */
  ext: Record<string, unknown>;
}
