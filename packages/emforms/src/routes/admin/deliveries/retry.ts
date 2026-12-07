/**
 * Deliveries: Manual Retry Use Case
 *
 * Sets failed or dead targets back to pending (fresh attempts) and moves waiting retries to now, with a revision
 * check per job. Already-sent and already-due targets are left alone, so a second click changes nothing. Targets of
 * an add-on integration need its gate for a write (a lapsed licence refuses the whole call). For one entry the
 * send runs during the call and the result comes back ("Retry now" means now); for more it runs in `after()`. What
 * does not fit the subrequest budget or the time waits for `outbox_retry` (next minute).
 */

/**
 * EmDash / Astro Dependencies
 */
import type { StorageCollection } from 'emdash';

/**
 * Internal Dependencies
 */
import { DOC_ID_PREFIX, type FormDoc, type OutboxJob, type OutboxTarget } from '@emforms/schema';
import type { GateBlockDetails } from '@emforms/sdk';
import type { EngineDeps } from '@/engine/deps';
import { DomainError } from '@/engine/errors';
import { createBudget, deliverJob } from '@/engine/outbox';
import { iso } from '@/engine/time';
import { buildCatalog } from '@/integrations/runner';
import { boundAddon, type RouteCtx, runAddon } from '@/registry';
import type { AdminRepository } from '@/routes/admin/shared/repo-types';
import type { DeliveryRetryOutcome, DeliveryRetryResult } from '@/routes/admin/types';
import type { DeliveryRetryInput } from './inputs';

/** Wall time the after() run may use. */
const RUN_MS = 20_000;

/** Wall time a send during the call may use (a webhook call times out after 10 s). */
const INLINE_MS = 12_000;

/** Revision-check attempts per job. */
const CAS_TRIES = 3;

/** The add-on gate refused a retry (`PRO_REQUIRED` with `details.gate`, or `ADDON_DISABLED`). */
export class RetryBlockedError extends DomainError {
  readonly status = 403;

  /** Builds the error. */
  constructor(
    readonly code: 'PRO_REQUIRED' | 'ADDON_DISABLED',
    details: GateBlockDetails | undefined,
  ) {
    super('Renew your licence to retry this delivery by hand. Automatic retries keep running.', { ...details });
  }
}

/** What the retry needs besides the repository. */
export interface RetryPorts {
  /** Engine deps (deliverJob, defer, clock, config). */
  deps: EngineDeps;
  /** Raw `outbox` collection (revision checks). */
  outbox: StorageCollection;
  /** Route ctx (add-on gate). */
  ctx: RouteCtx;
  /** Active add-on ids. */
  addonIds: readonly string[];
  /** Caller id (logged). */
  userId: string;
}

/** Target ids asked for, per entry. */
function groupByEntry(items: DeliveryRetryInput['items']): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  for (const { entryId, targetId } of items) out.set(entryId, (out.get(entryId) ?? new Set()).add(targetId));
  return out;
}

/** Applies the retry to one job's asked targets; returns how many became due. */
function applyRetry(job: OutboxJob, asked: Set<string>, now: number): number {
  let queued = 0;
  const waiting = Date.parse(job.runAt) > now;
  for (const t of job.targets) {
    if (!asked.has(t.id)) continue;
    if (t.state === 'failed' || t.state === 'dead') {
      Object.assign(t, { state: 'pending', attempt: 0, deferrals: 0 } satisfies Partial<OutboxTarget>);
      queued += 1;
    } else if (t.state === 'pending' && waiting) queued += 1;
  }
  if (queued > 0) {
    job.state = 'pending';
    job.runAt = iso(now);
  }
  return queued;
}

/** Refuses the call when an asked add-on integration target is gated for writes. DB: 0–1 per add-on (gate). */
async function checkGates(
  p: RetryPorts,
  forms: Map<string, FormDoc>,
  jobs: OutboxJob[],
  asked: Map<string, Set<string>>,
) {
  const catalog = buildCatalog(p.addonIds.map((id) => boundAddon(id)).filter((a) => a !== undefined));
  const seen = new Set<string>();
  for (const job of jobs) {
    const uses = forms.get(job.formId)?.settings.integrations ?? [];
    for (const t of job.targets) {
      if (t.kind !== 'integration' || !asked.get(job.entryId)?.has(t.id)) continue;
      const integration = uses.find((u) => u.id === t.id)?.integration;
      const entry = integration ? catalog.byId.get(integration) : undefined;
      if (!entry?.addon || seen.has(entry.def.id)) continue;
      seen.add(entry.def.id);
      const run = await runAddon(entry.addon, `integration:${entry.def.id}`, true, p.ctx, () => true);
      if (!run.ran) throw new RetryBlockedError(run.code, run.details);
    }
  }
}

/** Saves one job with a revision check, re-applying on a conflict. DB: 1–6. */
async function saveRetried(outbox: StorageCollection, id: string, asked: Set<string>, now: number): Promise<number> {
  for (let i = 0; i < CAS_TRIES; i += 1) {
    const hit = await outbox.getVersioned(id);
    if (!hit) return 0;
    const job = hit.value as OutboxJob;
    const queued = applyRetry(job, asked, now);
    if (queued === 0) return 0;
    if ((await outbox.compareAndSet(id, hit.revision, job)).applied) return queued;
  }
  return 0;
}

/** Retries up to 10 targets now. DB: 1 + 1 per entry (+ 1–2 per job written) + gate reads. */
export async function retryDeliveries(
  repo: AdminRepository,
  p: RetryPorts,
  input: DeliveryRetryInput,
): Promise<DeliveryRetryResult> {
  const asked = groupByEntry(input.items);
  const now = p.deps.clock.now();
  const forms = new Map((await repo.forms.listAll()).map(({ id, doc }) => [id, doc]));
  const jobs = (await Promise.all([...asked.keys()].map((entryId) => repo.outbox.get(entryId)))).filter(
    (j): j is OutboxJob => j !== null,
  );
  await checkGates(p, forms, jobs, asked);
  let queued = 0;
  const due: string[] = [];
  for (const job of jobs) {
    const id = `${DOC_ID_PREFIX.job}${job.entryId}`;
    const n = await saveRetried(p.outbox, id, asked.get(job.entryId) ?? new Set(), now);
    if (n > 0) due.push(id);
    queued += n;
  }
  const total = [...asked.values()].reduce((sum, s) => sum + s.size, 0);
  p.deps.log.info('deliveries retried by hand', { userId: p.userId, jobs: due.length, queued });
  const used = 2 + asked.size + 2 * due.length;
  if (due.length === 1 && due[0]) {
    const job = await deliverNow(p, due[0], used);
    if (job) return { queued, skipped: total - queued, results: outcomes(job, asked.get(job.entryId)) };
  } else if (due.length) deliverSoon(p, due, used);
  return { queued, skipped: total - queued };
}

/** Each asked target of a job after the send. */
function outcomes(job: OutboxJob, asked: Set<string> | undefined): DeliveryRetryOutcome[] {
  return job.targets
    .filter((t) => asked?.has(t.id))
    .map((t) => ({ entryId: job.entryId, targetId: t.id, state: t.state, lastError: t.lastError ?? null }));
}

/** Sends one retried job during the call, inside the budget and a short deadline; null when it could not run. */
async function deliverNow(p: RetryPorts, id: string, used: number): Promise<OutboxJob | null> {
  const { deps } = p;
  const limits = { budget: createBudget(deps.config.deliveryPlan, used), deadline: deps.clock.now() + INLINE_MS };
  try {
    const hit = await p.outbox.get(id);
    return hit ? await deliverJob(deps, id, hit as OutboxJob, limits) : null;
  } catch {
    deps.log.error('manual retry failed', { jobId: id });
    return null;
  }
}

/** First try of the retried jobs in `after()`, inside one subrequest budget. */
function deliverSoon(p: RetryPorts, ids: string[], used: number): void {
  const { deps } = p;
  deps.defer(async () => {
    const limits = { budget: createBudget(deps.config.deliveryPlan, used), deadline: deps.clock.now() + RUN_MS };
    for (const id of ids) {
      if (deps.clock.now() > limits.deadline || !limits.budget.spend(4)) break;
      try {
        const hit = await p.outbox.get(id);
        if (hit) await deliverJob(deps, id, hit as OutboxJob, limits);
      } catch {
        deps.log.error('manual retry failed', { jobId: id });
      }
    }
  });
}
