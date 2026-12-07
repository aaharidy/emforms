/**
 * submitEntry (ARCHITECTURE §6.3)
 *
 * parse → token → form + revision → validate → submit.beforeAccept → spam → rate limit → Turnstile → uploads →
 * submit.validate → store → count → afterStore → outbox → respond. Forged tokens are dropped; spam is kept.
 */

/**
 * Internal Dependencies
 */
import { MAX_ENTRY_BYTES, TOKEN_MAX_AGE_MS } from '@emforms/schema';
import type { RollbackReason } from '@emforms/sdk';
import type { EngineDeps, RequestInfo } from '@/engine/deps';
import { chargeInlineFiles, quotaErrors, UPLOAD_QUOTA_CODE } from '@/engine/files';
import { allowHit } from '@/engine/limits/memory';
import { HOUR_MS, hourKey } from '@/engine/time';
import { ipHash, isIdemKey, signDoneRef, verifyToken, verifyTurnstile } from '@/security';
import type { SubmitContext } from './context';
import { endingOf } from './context';
import { saveDraft } from './draft';
import type { OutcomeError, RejectedOutcome, SubmitOutcome } from './outcome';
import { parseSubmit } from './parse';
import { entryIdFor, storeEntry, storeSpam } from './store';
import { validateSubmit } from './validate';

export type { AcceptedOutcome, OutcomeError, RejectedOutcome, SubmitOutcome } from './outcome';
export { type ParsedSubmit, parseSubmit, safeBack } from './parse';
export type { StoredDraft } from './draft';

/** Reject code when the token names another revision than the live one. */
export const FORM_CHANGED = 'FORM_CHANGED';

/** Per-isolate submits per form per hour when the IP is unknown (backstop for the skipped per-IP limit). */
const NO_IP_SUBMITS_PER_HOUR = 600;

/** A form-level error list. */
function formError(code: string): OutcomeError[] {
  return [{ fieldId: null, code }];
}

/** Builds a reject; no-JS rejects save a draft first. */
async function reject(
  ctx: SubmitContext,
  status: RejectedOutcome['status'],
  code: string,
  errors: OutcomeError[],
): Promise<RejectedOutcome> {
  const draftUrl = ctx.parsed.js ? null : await saveDraft(ctx, errors);
  return {
    kind: 'rejected',
    js: ctx.parsed.js,
    status,
    code,
    errors,
    formId: ctx.formId,
    draftUrl,
    back: ctx.parsed.back,
  };
}

/** A veto that shows an ending (form full or closed by an add-on) instead of an error; no draft is kept. */
function endedReject(ctx: SubmitContext, code: string, ending: string): RejectedOutcome {
  const { js, back } = ctx.parsed;
  return { kind: 'rejected', js, status: 409, code, errors: [], formId: ctx.formId, draftUrl: null, back, ending };
}

/** Accepted outcome with the ending; no JS + recall tokens in the ending → a signed ref to show the answers. */
async function accepted(ctx: SubmitContext, entryId: string): Promise<SubmitOutcome> {
  const { ending, redirect, picked } = endingOf(ctx.revision, ctx.validated.ending);
  const shown = ctx.revision.definition.endings.find((e) => e.id === ending);
  const recalls = !ctx.parsed.js && !redirect && shown && `${shown.title} ${shown.body}`.includes('{{answer:');
  const recall = recalls ? await signDoneRef(ctx.deps.keys, entryId) : null;
  const { js, back } = ctx.parsed;
  return { kind: 'accepted', js, formId: ctx.formId, ending, picked, redirect, back, recall };
}

/** Spam verdict from honeypot and fill time; null when clean. */
function spamReason(ctx: SubmitContext): 'honeypot' | 'too_fast' | null {
  const spam = ctx.revision.spam;
  if (spam.honeypot && ctx.parsed.hp) return 'honeypot';
  if (ctx.deps.clock.now() - ctx.token.issuedAt < spam.minFillMs) return 'too_fast';
  return null;
}

/** True when the caller is under the hourly submit limit. DB: 0 (no IP) or 2. */
async function underRateLimit(ctx: SubmitContext): Promise<boolean> {
  const now = ctx.deps.clock.now();
  if (!ctx.ipHash) return allowHit(`submit:form:${ctx.formId}`, NO_IP_SUBMITS_PER_HOUR, HOUR_MS, now);
  const n = await ctx.deps.repo.shortLived.hit(ctx.formId, ctx.ipHash, hourKey(now));
  return n <= ctx.deps.config.submitsPerHour;
}

/** Gives back `submit.beforeAccept` work (reserved slots) once, then returns the outcome. */
async function rolledBack<T>(ctx: SubmitContext, reason: RollbackReason, outcome: T | Promise<T>): Promise<T> {
  const value = await outcome;
  await ctx.deps.hooks.rollback(ctx.state, reason);
  return value;
}

/** True when the answers alone pass the entry cap (D1 rejects rows near 2 MB with a 500). */
function tooLarge(ctx: SubmitContext): boolean {
  return new TextEncoder().encode(JSON.stringify(ctx.validated.answers)).byteLength > MAX_ENTRY_BYTES;
}

/** Steps after `submit.beforeAccept`: size cap, spam, rate limit, Turnstile, `submit.validate`, store. */
async function afterAccept(ctx: SubmitContext, entryId: string): Promise<SubmitOutcome> {
  const { deps, parsed, request } = ctx;
  if (tooLarge(ctx))
    return rolledBack(ctx, 'invalid', reject(ctx, 422, 'ENTRY_TOO_LARGE', formError('ENTRY_TOO_LARGE')));
  const spam = spamReason(ctx);
  if (spam) {
    await storeSpam(ctx, entryId, spam);
    return rolledBack(ctx, 'spam', accepted(ctx, entryId));
  }
  if (!(await underRateLimit(ctx)))
    return rolledBack(ctx, 'rejected', reject(ctx, 429, 'RATE_LIMITED', formError('RATE_LIMITED')));
  if (ctx.revision.spam.turnstile && deps.config.turnstileSecret) {
    const ok = await verifyTurnstile(deps.http, deps.config.turnstileSecret, parsed.turnstile, request.ip);
    if (!ok) return rolledBack(ctx, 'rejected', reject(ctx, 422, 'TURNSTILE_FAILED', formError('TURNSTILE_FAILED')));
  }
  const errors = { ...ctx.validated.errors, ...(await deps.hooks.validate(ctx.state)) };
  const list = Object.entries(errors).map(([fieldId, code]) => ({ fieldId, code }));
  if (list.length) return rolledBack(ctx, 'invalid', reject(ctx, 422, 'VALIDATION_FAILED', list));
  if (!(await chargeInlineFiles(deps, ctx.formId, ctx.validated.files))) {
    return rolledBack(ctx, 'rejected', reject(ctx, 429, UPLOAD_QUOTA_CODE, quotaErrors(ctx.validated.files)));
  }
  if (await storeEntry(ctx, entryId)) return accepted(ctx, entryId);
  deps.log.info('duplicate submit kept once', { formId: ctx.formId, entryId });
  return rolledBack(ctx, 'duplicate', accepted(ctx, entryId));
}

/**
 * Accepts one submission. Throws `InvalidRequestError` for an unreadable body.
 * Once `submit.beforeAccept` ran, every path that stores no non-spam entry runs `submit.rollback` once.
 * DB: typical 6–9 plugin queries; ≤ 16 with drafts, files and add-ons (`spent` counts them).
 */
export async function submitEntry(
  deps: EngineDeps,
  body: Uint8Array,
  contentType: string,
  request: RequestInfo,
  spent: () => number,
): Promise<SubmitOutcome> {
  const parsed = parseSubmit(body, contentType);
  const token = await verifyToken(deps.keys, parsed.token);
  const dropped = (status: 403 | 404, code: string): RejectedOutcome => ({
    kind: 'rejected',
    js: parsed.js,
    status,
    code,
    errors: [{ fieldId: null, code }],
    formId: token?.formId ?? null,
    draftUrl: null,
    back: parsed.back,
  });
  if (!token) return dropped(403, 'TOKEN_INVALID');
  const form = await deps.repo.forms.get(token.formId);
  // Answers and spam checks always use the live revision: the token route signs any revision number.
  const rev = form?.publishedRev ?? 0;
  const revision = form && rev ? await deps.repo.revisions.get(token.formId, rev) : null;
  if (!form || !revision || form.status === 'draft') return dropped(404, 'FORM_NOT_FOUND');
  const entryId = await entryIdFor(deps, parsed, token.formId);
  const validated = await validateSubmit(deps, token.formId, revision.definition, parsed, entryId);
  const ctx: SubmitContext = {
    deps,
    parsed,
    token,
    form,
    formId: token.formId,
    revision,
    validated,
    request,
    ipHash: await ipHash(deps.keys, request.ip),
    spent,
    state: {
      form,
      revision,
      answers: validated.answers,
      js: parsed.js,
      idemKey: parsed.js && parsed.idemKey && isIdemKey(parsed.idemKey) ? parsed.idemKey : null,
      computed: {},
      extraTargets: [],
    },
  };
  if (form.status === 'closed') return reject(ctx, 409, 'FORM_CLOSED', formError('FORM_CLOSED'));
  if (deps.clock.now() - token.issuedAt > TOKEN_MAX_AGE_MS)
    return reject(ctx, 409, 'TOKEN_EXPIRED', formError('TOKEN_EXPIRED'));
  // Over the parser's part cap: keep what was read in a draft, never store a partial entry.
  if (parsed.dropped > 0) return reject(ctx, 422, 'TOO_MANY_ANSWERS', formError('TOO_MANY_ANSWERS'));
  // The page showed another revision: JS reloads the form, no-JS gets the draft page (answers kept by field id).
  if (token.rev && token.rev !== revision.rev) return reject(ctx, 409, FORM_CHANGED, formError(FORM_CHANGED));
  try {
    const veto = await deps.hooks.beforeAccept(ctx.state);
    if (veto) {
      const ending = ctx.revision.definition.endings.some((e) => e.id === veto.ending) ? veto.ending : undefined;
      const out = ending ? endedReject(ctx, veto.code, ending) : reject(ctx, 409, veto.code, formError(veto.code));
      return await rolledBack(ctx, 'rejected', out);
    }
    return await afterAccept(ctx, entryId);
  } catch (error) {
    await deps.hooks.rollback(ctx.state, 'error');
    throw error;
  }
}
