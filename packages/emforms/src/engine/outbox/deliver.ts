/**
 * Deliver One Outbox Job
 *
 * Runs due targets inside the subrequest and wall-time budget, applies backoff, saves the job. Idempotent per target.
 */

/**
 * Internal Dependencies
 */
import type { DeliveryAttempt, EntryDoc, FormDoc, FormRevision, OutboxJob, OutboxTarget } from '@emforms/schema';
import type { DeliveryOutcome, EngineDeps } from '@/engine/deps';
import { iso, MINUTE_MS } from '@/engine/time';
import {
  backoffAfter,
  MAX_DEFERRALS,
  PAUSE_LIMIT_MS,
  PAUSE_MS,
  retryAfterMs,
  SUBREQUESTS_PER_CALL,
  type SubrequestBudget,
} from './budget';
import { runTarget, type TargetScope, targetCalls } from './run-target';

/** Known docs, so the after() run needs no reads. */
export interface DeliverDocs {
  /** Entry, when already loaded. */
  entry?: EntryDoc | null;
  /** Form, when already loaded. */
  form?: FormDoc | null;
  /** Revision, when already loaded. */
  revision?: FormRevision | null;
}

/** Limits of one run. */
export interface DeliverLimits {
  /** Subrequest budget shared by the invocation. */
  budget: SubrequestBudget;
  /** Stop starting targets after this time (ms). */
  deadline: number;
}

/** Tries kept per target for the attempt history. */
export const ATTEMPT_LOG_MAX = 8;

/** Adds one try to the target's history (oldest dropped). */
export function logAttempt(t: OutboxTarget, r: DeliveryOutcome, now: number): void {
  const deferred = !r.ok && (r.paused === true || (r.retryAfterMs !== undefined && t.deferrals < MAX_DEFERRALS));
  const item: DeliveryAttempt = r.ok
    ? { at: iso(now), result: 'sent' }
    : { at: iso(now), result: deferred ? 'deferred' : 'failed', code: r.code.slice(0, 64) };
  t.log = [...(t.log ?? []), item].slice(-ATTEMPT_LOG_MAX);
}

/** Applies one result to a target; returns its next wait in ms (null = settled). `since` = job created (ms). */
function apply(t: OutboxTarget, r: DeliveryOutcome, now: number, since: number): number | null {
  logAttempt(t, r, now);
  delete t.waitFor;
  if (r.ok) {
    t.state = 'done';
    if (r.ref) t.ref = r.ref.slice(0, 200);
    delete t.lastError;
    return null;
  }
  t.lastError = { code: r.code.slice(0, 64), message: r.message.slice(0, 200) };
  if (r.paused) {
    if (now - since > PAUSE_LIMIT_MS) {
      t.state = 'failed';
      return null;
    }
    if (r.waitFor) t.waitFor = r.waitFor;
    return PAUSE_MS;
  }
  if (r.retryAfterMs !== undefined && t.deferrals < MAX_DEFERRALS) {
    t.deferrals += 1;
    return retryAfterMs(String(Math.ceil(r.retryAfterMs / 1000)), now);
  }
  t.attempt += 1;
  if (!r.retry) {
    t.state = 'failed';
    return null;
  }
  const wait = backoffAfter(t.attempt);
  if (wait === null) t.state = 'dead';
  return wait;
}

/** Loads what the job needs; null when the entry or form is gone. DB: 0–3. */
async function scope(deps: EngineDeps, id: string, job: OutboxJob, docs: DeliverDocs): Promise<TargetScope | null> {
  const entry = docs.entry ?? (await deps.repo.entries.get(job.entryId));
  const form = docs.form ?? (await deps.repo.forms.get(job.formId));
  if (!entry || !form) return null;
  const revision = docs.revision ?? (await deps.repo.revisions.get(entry.formId, entry.formRev));
  return revision ? { jobId: id, entryId: job.entryId, entry, form, revision } : null;
}

/** Delivers the pending targets of one job and saves it. DB: 1 save (+0–3 reads, +2 per webhook/integration result). */
export async function deliverJob(
  deps: EngineDeps,
  id: string,
  job: OutboxJob,
  limits: DeliverLimits,
  docs: DeliverDocs = {},
): Promise<OutboxJob> {
  const s = await scope(deps, id, job, docs);
  const waits: number[] = [];
  for (const t of job.targets) {
    if (t.state !== 'pending') continue;
    if (!s) {
      t.state = 'failed';
      t.lastError = { code: 'ENTRY_GONE', message: 'The entry or form was deleted' };
      continue;
    }
    const cost = targetCalls(deps, t, s.form) * SUBREQUESTS_PER_CALL;
    if (deps.clock.now() > limits.deadline || !limits.budget.spend(cost)) {
      waits.push(MINUTE_MS);
      continue;
    }
    const result = await runTarget(deps, t, s);
    const wait = apply(t, result, deps.clock.now(), Date.parse(job.createdAt));
    if (wait !== null && t.state === 'pending') waits.push(wait);
    if (t.kind !== 'email' && limits.budget.spend(2)) {
      await deps.repo.shortLived.pushDelivery(job.formId, {
        useId: t.id,
        entryId: job.entryId,
        ok: result.ok,
        ...(result.ok ? {} : { error: { code: result.code, message: result.message } }),
        at: iso(deps.clock.now()),
      });
    }
    if (!result.ok) deps.log.warn('outbox target failed', { jobId: id, code: result.code });
  }
  const pending = job.targets.some((t) => t.state === 'pending');
  job.state = pending ? 'pending' : job.targets.some((t) => t.state === 'dead') ? 'dead' : 'done';
  if (pending) job.runAt = iso(deps.clock.now() + Math.min(...waits, 24 * 60 * MINUTE_MS));
  if (job.state === 'dead') deps.log.error('outbox job dead', { jobId: id });
  await deps.repo.outbox.save(id, job);
  return job;
}
