/**
 * Outbox Barrel
 *
 * First try in `after()`; retries from the `outbox_retry` cron (1 min … 24 h, then dead).
 */

/**
 * Internal Dependencies
 */
import type { EntryDoc, FormDoc, FormRevision, OutboxJob } from '@emforms/schema';
import type { EngineDeps } from '@/engine/deps';
import { DAY_MS, iso } from '@/engine/time';
import { createBudget, PLAN_LIMITS } from './budget';
import { deliverJob } from './deliver';

export {
  BACKOFF_MS,
  backoffAfter,
  createBudget,
  type DeliveryPlan,
  deliveryPlanFor,
  PLAN_LIMITS,
  retryAfterMs,
  type SubrequestBudget,
} from './budget';
export { deliverJob } from './deliver';
export { autoresponderMessage, notificationMessages } from './email';
export { buildTargets, enqueue, jobId } from './targets';
export { answerLines, labelsOf, recall } from './text';

/** Wall time a delivery run may use (cron hook timeout is 25 s). */
const RUN_MS = 20_000;

/** Due jobs read per query (the storage page cap). */
const PAGE = 100;

/** Recent window; due jobs older than it (a site stopped for weeks) are read first, in their own window. */
const RECENT_MS = 14 * DAY_MS;

/** Schedules the first delivery try in `after()`; `used` = subrequests the request already spent. */
export function deliverAfter(
  deps: EngineDeps,
  id: string,
  job: OutboxJob,
  docs: { entry: EntryDoc; form: FormDoc; revision: FormRevision },
  used: number,
): void {
  deps.defer(async () => {
    try {
      const limits = { budget: createBudget(deps.config.deliveryPlan, used), deadline: deps.clock.now() + RUN_MS };
      await deliverJob(deps, id, job, limits, docs);
    } catch {
      deps.log.error('outbox first try failed', { jobId: id });
    }
  });
}

/** Due jobs not yet seen, oldest first: anything older than 14 days, then the recent window. DB: 1–2. */
async function dueJobs(deps: EngineDeps, now: number, seen: Set<string>, limit: number) {
  const old = { from: iso(0), to: iso(now - RECENT_MS - 1) };
  const recent = { from: iso(now - RECENT_MS), to: iso(now) };
  const out = (await deps.repo.outbox.due(old, limit)).filter((j) => !seen.has(j.id));
  if (out.length < limit) out.push(...(await deps.repo.outbox.due(recent, limit)).filter((j) => !seen.has(j.id)));
  return out.slice(0, limit);
}

/** Cron: delivers due jobs inside the plan's budget and the run's wall time. DB: 1–2 per page + per job (1 save + 0–3 reads). */
export async function retryDueJobs(deps: EngineDeps): Promise<{ jobs: number; done: number }> {
  const now = deps.clock.now();
  const plan = PLAN_LIMITS[deps.config.deliveryPlan];
  const budget = createBudget(deps.config.deliveryPlan, 1);
  const limits = { budget, deadline: now + RUN_MS };
  const seen = new Set<string>();
  let done = 0;
  while (seen.size < plan.jobsPerRun) {
    const due = await dueJobs(deps, now, seen, Math.min(PAGE, plan.jobsPerRun - seen.size));
    if (due.length === 0) break;
    for (const { id, doc } of due) {
      if (deps.clock.now() > limits.deadline || !budget.spend(4)) return { jobs: seen.size, done };
      seen.add(id);
      const job = await deliverJob(deps, id, doc, limits);
      if (job.state !== 'pending') done += 1;
    }
  }
  return { jobs: seen.size, done };
}
