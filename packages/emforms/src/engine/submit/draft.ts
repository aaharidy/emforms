/**
 * No-JS Draft (ARCHITECTURE §6.6)
 *
 * A rejected no-JS submit never loses answers: text values + passing files go to a 30-minute KV draft and the visitor
 * gets a 303 to `/f/<slug>?emf_d=<ref>`. Abuse limits: valid token only, ≤ 256 KB, ≤ 20 drafts per IP hash per hour.
 */

/**
 * Internal Dependencies
 */
import { DRAFT_TTL_MS, type DraftValue, type Id, MAX_DRAFT_BYTES } from '@emforms/schema';
import { chargeInlineFiles, quotaErrors, type StoredUpload, storeInlineFiles } from '@/engine/files';
import { allowHit } from '@/engine/limits/memory';
import { HOUR_MS, hourKey, iso } from '@/engine/time';
import { newDraftId, signDraftRef } from '@/security';
import type { SubmitContext } from './context';
import type { OutcomeError } from './outcome';

/** Max drafts per IP hash (or per form when the IP is unknown) per hour. */
const DRAFTS_PER_HOUR = 20;

/** Draft as stored: contract value + kept file names for the page (schema lane to add `kept`). */
export interface StoredDraft extends DraftValue {
  /** Kept files by field id. */
  kept: Record<Id, Array<{ uploadId: string; filename: string }>>;
}

/** Text values of the posted answers (strings only; files never). */
function textValues(ctx: SubmitContext): Record<string, string | string[]> {
  const out: Record<string, string | string[]> = {};
  for (const [k, v] of Object.entries(ctx.parsed.answers)) {
    if (typeof v === 'string') out[k] = v.slice(0, 10_000);
    else if (Array.isArray(v))
      out[k] = (v as unknown[]).filter((x): x is string => typeof x === 'string').slice(0, 100);
  }
  for (const [k, v] of Object.entries(ctx.parsed.others)) out[`_other.${k}`] = v.slice(0, 255);
  return out;
}

/** Adds one kept file to the map. */
function keep(kept: StoredDraft['kept'], fieldId: Id, uploadId: string, filename: string): void {
  const list = kept[fieldId] ?? [];
  list.push({ uploadId, filename });
  kept[fieldId] = list;
}

/** True while this caller may write another draft. DB: 0–2. */
async function underDraftCap(ctx: SubmitContext): Promise<boolean> {
  const now = ctx.deps.clock.now();
  if (!ctx.ipHash) return allowHit(`draft:form:${ctx.formId}`, DRAFTS_PER_HOUR * 5, HOUR_MS, now);
  const n = await ctx.deps.repo.shortLived.hitDraft(ctx.formId, ctx.ipHash, hourKey(now));
  return n <= DRAFTS_PER_HOUR;
}

/** Saves the draft; returns the relative `/f/<slug>?emf_d=` URL, or null (over a cap). DB: 1–3 + 1 per kept file. */
export async function saveDraft(ctx: SubmitContext, errors: OutcomeError[]): Promise<string | null> {
  if (!(await underDraftCap(ctx))) return null;
  const { deps } = ctx;
  const now = deps.clock.now();
  const kept: StoredDraft['kept'] = {};
  for (const [fieldId, ids] of Object.entries(ctx.parsed.uploads)) {
    for (const uploadId of ids.slice(0, 20)) {
      const hit = await deps.repo.shortLived.getUpload(uploadId);
      const doc = hit?.doc as StoredUpload | undefined;
      if (doc && doc.formId === ctx.formId && doc.fieldId === fieldId && doc.claimedBy === null) {
        keep(kept, fieldId, uploadId, doc.filename);
      }
    }
  }
  const failed = new Set(errors.map((e) => e.fieldId));
  const passing = ctx.validated.files.filter((f) => !failed.has(f.fieldId));
  // Kept files count against the daily byte cap like any upload; over it, the visitor picks them again.
  const charged = await chargeInlineFiles(deps, ctx.formId, passing);
  for (const s of await storeInlineFiles(deps, ctx.formId, charged ? passing : [], true))
    keep(kept, s.file.fieldId, s.uploadId, s.file.filename);
  const all = charged ? errors : [...errors, ...quotaErrors(passing)];
  const draft: StoredDraft = {
    formId: ctx.formId,
    values: textValues(ctx),
    errors: all.map((e) => ({ fieldId: e.fieldId ?? '_form', code: e.code })),
    uploadIds: Object.values(kept).flatMap((list) => list.map((k) => k.uploadId)),
    kept,
    back: ctx.parsed.back,
    expiresAt: iso(now + DRAFT_TTL_MS),
  };
  if (JSON.stringify(draft).length > MAX_DRAFT_BYTES) return null;
  const draftId = newDraftId(now);
  await deps.repo.shortLived.putDraft(draftId, draft);
  const ref = await signDraftRef(deps.keys, draftId);
  return `/f/${encodeURIComponent(ctx.form.slug)}?emf_d=${encodeURIComponent(ref)}`;
}
