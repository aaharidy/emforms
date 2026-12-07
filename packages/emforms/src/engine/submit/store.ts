/**
 * Submit Store Steps
 *
 * Insert once (JS retries keep one entry), count, run `submit.afterStore`, write the one outbox doc, hand delivery to
 * `after()`. Spam is stored under the daily cap with no outbox, no completes and no add-on hooks.
 */

/**
 * Internal Dependencies
 */
import type { EntryDoc } from '@emforms/schema';
import type { EngineDeps } from '@/engine/deps';
import { claimUploads, storeInlineFiles } from '@/engine/files';
import { buildTargets, deliverAfter, enqueue } from '@/engine/outbox';
import { dayKey, iso, MINUTE_MS } from '@/engine/time';
import { isIdemKey, jsEntryId, newEntryId, readDraftRef } from '@/security';
import type { SubmitContext } from './context';
import { answersFingerprint, buildEntry } from './entry';
import type { ParsedSubmit } from './parse';

/** Window of the no-JS "possible duplicate" check. */
const DUPLICATE_WINDOW_MS = 2 * MINUTE_MS;

/** Entry id per §6.2: JS = HMAC of the idemKey, no-JS = new ULID. */
export async function entryIdFor(deps: EngineDeps, parsed: ParsedSubmit, formId: string): Promise<string> {
  if (parsed.js && parsed.idemKey && isIdemKey(parsed.idemKey)) return jsEntryId(deps.keys, formId, parsed.idemKey);
  return newEntryId(deps.clock.now());
}

/** Newest no-JS entry of the last 2 minutes with the same answers. DB: 1 (bounded window). */
async function possibleDuplicate(ctx: SubmitContext): Promise<string | null> {
  const now = ctx.deps.clock.now();
  const page = await ctx.deps.repo.entries.page({
    formId: ctx.formId,
    status: 'new',
    from: iso(now - DUPLICATE_WINDOW_MS),
    to: iso(now + 1000),
    limit: 5,
  });
  const mine = answersFingerprint(ctx.validated.answers);
  return page.items.find((i) => answersFingerprint(i.doc.answers) === mine)?.id ?? null;
}

/** Stores a clean entry. Returns false for a JS duplicate (first result wins). DB: typical 5–8. */
export async function storeEntry(ctx: SubmitContext, entryId: string): Promise<boolean> {
  const uploads = ctx.validated.uploads;
  const { deps, form, revision, validated, state } = ctx;
  const dup = ctx.parsed.js ? null : await possibleDuplicate(ctx);
  const inline = await storeInlineFiles(deps, ctx.formId, validated.files, false);
  const ext: Record<string, unknown> = { ...state.computed };
  if (dup) ext.core = { possibleDuplicateOf: dup };
  const entry: EntryDoc = await buildEntry(deps, {
    form,
    revision,
    answers: validated.answers,
    files: [...inline.map((s) => s.file), ...uploads.files],
    status: 'new',
    spamReason: null,
    issuedAt: ctx.token.issuedAt,
    request: ctx.request,
    lang: ctx.parsed.lang,
    source: ctx.parsed.back.startsWith('/f/') ? 'page' : 'component',
    ext,
  });
  if (!(await deps.repo.entries.insertOnce(entryId, entry))) return false;
  await claimUploads(deps, uploads.claims, entryId);
  await deps.repo.counters.increment(ctx.formId, dayKey(deps.clock.now()), { completes: 1, e_new: 1 });
  state.entry = { id: entryId, doc: entry };
  await deps.hooks.afterStore(state);
  const queued = await enqueue(
    deps,
    entryId,
    ctx.formId,
    buildTargets(form, revision, entry.answers, state.extraTargets),
  );
  await deleteUsedDraft(ctx);
  if (queued) deliverAfter(deps, queued.id, queued.job, { entry, form, revision }, ctx.spent());
  if (dup) deps.log.info('possible duplicate entry', { formId: ctx.formId, entryId });
  return true;
}

/** Deletes the draft the submit came from (success only). DB: 0–1. */
async function deleteUsedDraft(ctx: SubmitContext): Promise<void> {
  if (!ctx.parsed.draftRef) return;
  const id = await readDraftRef(ctx.deps.keys, ctx.parsed.draftRef);
  if (id) await ctx.deps.repo.shortLived.deleteDraft(id);
}

/** Answers without file refs (spam keeps no files). */
function withoutFiles(ctx: SubmitContext): SubmitContext['validated']['answers'] {
  const files = new Set(ctx.revision.definition.fields.filter((f) => f.type === 'core/file').map((f) => f.id));
  return Object.fromEntries(Object.entries(ctx.validated.answers).filter(([k]) => !files.has(k)));
}

/** Stores suspected spam under the daily cap (no files, no outbox), under the id the ending ref signs. DB: 2 (1 over the cap). */
export async function storeSpam(ctx: SubmitContext, entryId: string, reason: 'honeypot' | 'too_fast'): Promise<void> {
  const { deps } = ctx;
  const under = await deps.repo.counters.incrementIfBelow(
    ctx.formId,
    dayKey(deps.clock.now()),
    'spam',
    deps.config.spamPerDay,
  );
  if (!under) {
    deps.log.warn('spam cap reached today', { formId: ctx.formId });
    return;
  }
  const entry = await buildEntry(deps, {
    form: ctx.form,
    revision: ctx.revision,
    answers: withoutFiles(ctx),
    files: [],
    status: 'spam',
    spamReason: reason,
    issuedAt: ctx.token.issuedAt,
    request: ctx.request,
    lang: ctx.parsed.lang,
    source: ctx.parsed.back.startsWith('/f/') ? 'page' : 'component',
    ext: {},
  });
  await deps.repo.entries.insertOnce(entryId, entry);
  deps.log.info('spam stored', { formId: ctx.formId, entryId, code: reason });
}
