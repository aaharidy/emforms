/**
 * Entry Mapping (official submission → emforms entry)
 *
 * Answers are keyed by the new field ids; choice values become option ids. IP, user agent, referer and notes are
 * never imported; file answers stay in the media library (the entry keeps a count in `ext.core.import`).
 */

/**
 * Internal Dependencies
 */
import {
  type AnswerValue,
  type Answers,
  CURRENT_SCHEMA_VERSION,
  type EntryDoc,
  MAX_LONG_TEXT_CHARS,
} from '@emforms/schema';
import type { FieldMap } from './map-form';
import { OFFICIAL_PLUGIN_ID, type OfficialSubmission } from './source';

/** What did not come over for one submission. */
export interface EntryLeftovers {
  /** File answers left in the media library. */
  files: number;
  /** Answers of fields that were not imported. */
  unmapped: number;
  /** A note on the submission was dropped. */
  note: boolean;
}

/** Text answer, cut to the long-text limit. */
function text(v: unknown): string | null {
  if (v === undefined || v === null) return null;
  const s = (typeof v === 'string' ? v : String(v)).slice(0, MAX_LONG_TEXT_CHARS);
  return s === '' ? null : s;
}

/** One answer in the emforms shape; null = no answer. */
function answerFor(type: string, raw: unknown, options: Record<string, string> | undefined): AnswerValue | null {
  if (type === 'core/number') {
    const n = typeof raw === 'number' ? raw : Number(raw);
    return Number.isFinite(n) ? n : null;
  }
  if (type === 'core/consent') return raw === true || raw === 'true' || raw === 'on' || raw === '1' ? true : null;
  if (type === 'core/choice') {
    const pick = (v: unknown) => options?.[String(v)] ?? String(v);
    if (Array.isArray(raw)) return raw.length ? raw.map(pick) : null;
    return raw === undefined || raw === null || raw === '' ? null : pick(raw);
  }
  return text(raw);
}

/** Inbox folder of an official status (`archived` has no twin: it lands in Read). */
export function statusFor(status: string): 'new' | 'read' {
  return status === 'new' ? 'new' : 'read';
}

/** Maps one submission. `retentionDays` sets `expiresAt` like a fresh entry would. */
export function mapEntry(
  sub: OfficialSubmission,
  formId: string,
  map: FieldMap,
  retentionDays: number | null,
): { doc: EntryDoc; left: EntryLeftovers } {
  const answers: Answers = {};
  const left: EntryLeftovers = { files: sub.files?.length ?? 0, unmapped: 0, note: Boolean(sub.notes) };
  for (const [name, raw] of Object.entries(sub.data)) {
    const id = map.ids[name];
    const type = map.types[name];
    if (!id || !type) {
      left.unmapped += 1;
      continue;
    }
    if (type === 'core/file') continue;
    const value = answerFor(type, raw, map.options[name]);
    if (value !== null) answers[id] = value;
  }
  const created = Number.isNaN(Date.parse(sub.createdAt)) ? new Date(0) : new Date(sub.createdAt);
  const country = sub.meta?.country ?? null;
  return {
    doc: {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      formId,
      formRev: 1,
      status: statusFor(sub.status),
      spamReason: null,
      starred: sub.starred,
      createdAt: created.toISOString(),
      expiresAt: retentionDays ? new Date(created.getTime() + retentionDays * 86_400_000).toISOString() : null,
      subjectHash: null,
      answers,
      files: [],
      meta: { source: 'import', ...(country && /^[A-Z]{2}$/.test(country) ? { country } : {}) },
      consents: [],
      ext: { core: { import: { from: OFFICIAL_PLUGIN_ID, sourceId: sub.id, filesLeft: left.files } } },
    },
    left,
  };
}
