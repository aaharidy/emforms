/**
 * Entry Builder
 *
 * Builds the entry doc: answers, files, non-personal meta, consent proofs, subject hash. No IP, no full user agent.
 */

/**
 * Internal Dependencies
 */
import {
  type Answers,
  CURRENT_SCHEMA_VERSION,
  type ConsentRecord,
  type ConsentSettings,
  type EntryDoc,
  type EntryFile,
  type EntryMeta,
  type EntrySource,
  type FormDoc,
  type FormRevision,
} from '@emforms/schema';
import type { EngineDeps, RequestInfo } from '@/engine/deps';
import { DAY_MS, iso } from '@/engine/time';
import { sha256Hex } from '@/security';

/** Inputs of one entry. */
export interface EntryInput {
  /** Form doc (private settings). */
  form: FormDoc;
  /** Revision answered. */
  revision: FormRevision;
  /** Clean answers. */
  answers: Answers;
  /** Files. */
  files: EntryFile[];
  /** Status (`new` or `spam`). */
  status: 'new' | 'spam';
  /** Spam reason. */
  spamReason: 'honeypot' | 'too_fast' | null;
  /** Token issue time (fill time). */
  issuedAt: number;
  /** Request facts. */
  request: RequestInfo;
  /** Language shown. */
  lang: string;
  /** Where the form was shown. */
  source: EntrySource;
  /** Add-on computed values (stored under `ext`). */
  ext: Record<string, unknown>;
}

/** Rough device class from the user agent (never stored itself). */
export function deviceOf(ua: string | null): EntryMeta['device'] {
  if (!ua) return undefined;
  if (/iPad|Tablet/i.test(ua)) return 'tablet';
  if (/Mobi|Android|iPhone/i.test(ua)) return 'mobile';
  return 'desktop';
}

/** HMAC of the first email answer, for "find my data"; null without one. */
async function subjectHash(deps: EngineDeps, revision: FormRevision, answers: Answers): Promise<string | null> {
  const field = revision.definition.fields.find((f) => f.type === 'core/email' && typeof answers[f.id] === 'string');
  if (!field) return null;
  return deps.keys.sign('hmacKey', `subj:${String(answers[field.id]).trim().toLowerCase()}`);
}

/** Subject hash of an email address (same function as entries use). */
export function subjectHashOf(deps: EngineDeps, email: string): Promise<string> {
  return deps.keys.sign('hmacKey', `subj:${email.trim().toLowerCase()}`);
}

/** Consent proofs of ticked consent fields. */
async function consents(revision: FormRevision, answers: Answers, at: string): Promise<ConsentRecord[]> {
  const out: ConsentRecord[] = [];
  for (const f of revision.definition.fields) {
    if (f.type !== 'core/consent' || answers[f.id] !== true) continue;
    out.push({ fieldId: f.id, textHash: await sha256Hex((f.settings as unknown as ConsentSettings).text ?? ''), at });
  }
  return out;
}

/** Builds the entry doc. */
export async function buildEntry(deps: EngineDeps, input: EntryInput): Promise<EntryDoc> {
  const now = deps.clock.now();
  const createdAt = iso(now);
  const days = input.status === 'spam' ? deps.config.spamRetentionDays : input.form.settings.retentionDays;
  const meta: EntryMeta = { durationMs: Math.max(0, now - input.issuedAt), source: input.source };
  const device = deviceOf(input.request.userAgent);
  if (device) meta.device = device;
  if (input.request.country) meta.country = input.request.country.slice(0, 2);
  if (input.lang) meta.lang = input.lang;
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    formId: input.revision.formId,
    formRev: input.revision.rev,
    status: input.status,
    spamReason: input.spamReason,
    starred: false,
    createdAt,
    expiresAt: days ? iso(now + days * DAY_MS) : null,
    subjectHash: await subjectHash(deps, input.revision, input.answers),
    answers: input.answers,
    files: input.files,
    meta,
    consents: await consents(input.revision, input.answers, createdAt),
    ext: input.ext,
  };
}

/** Stable JSON of answers (sorted keys), for the no-JS duplicate check. */
export function answersFingerprint(answers: Answers): string {
  return JSON.stringify(
    Object.keys(answers)
      .sort()
      .map((k) => [k, answers[k]]),
  );
}
