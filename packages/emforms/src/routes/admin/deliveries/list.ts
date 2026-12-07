/**
 * Deliveries: List Use Case
 *
 * One row per outbox target, newest `runAt` first, filtered by form, integration and target state in memory inside
 * the bounded windows of `scanOutbox`. Forms are few, so their titles and uses come from one list-all read.
 */

/**
 * EmDash / Astro Dependencies
 */
import type { StorageCollection } from 'emdash';

/**
 * Internal Dependencies
 */
import type { FormDoc, OutboxJob, OutboxJobState, OutboxTarget, OutboxTargetState } from '@emforms/schema';
import type { AdminRepository } from '@/routes/admin/shared/repo-types';
import type { DeliveryCounts, DeliveryListResponse, DeliveryRow } from '@/routes/admin/types';
import type { DeliveryListInput } from './inputs';
import { scanOutbox } from './scan';

/** Pending jobs may run up to a day ahead (backoff cap 24 h, plus Retry-After slack). */
const AHEAD_MS = 2 * 86_400_000;

/** Job states that can hold a target in each target state. */
const JOB_STATES: Record<OutboxTargetState | 'any', OutboxJobState[]> = {
  pending: ['pending'],
  dead: ['pending', 'dead'],
  done: ['pending', 'done', 'dead'],
  failed: ['pending', 'done', 'dead'],
  any: ['pending', 'done', 'dead'],
};

/** Form title and use → integration and connection ids. */
interface FormFacts {
  /** Title. */
  title: string;
  /** Integration and connection id per use id. */
  uses: Map<string, { integration: string; connectionId: string | null }>;
}

/** Facts of every form. DB: 1. */
async function formFacts(repo: AdminRepository): Promise<Map<string, FormFacts>> {
  const all = await repo.forms.listAll();
  return new Map(all.map(({ id, doc }) => [id, factsOf(doc)]));
}

/** Facts of one form doc. */
function factsOf(doc: FormDoc): FormFacts {
  return {
    title: doc.title,
    uses: new Map(
      doc.settings.integrations.map((u) => [u.id, { integration: u.integration, connectionId: u.connectionId }]),
    ),
  };
}

/** Builds one row: `at` is this target's last try (or when it was queued), never the job's next run. */
function toRow(job: OutboxJob, t: OutboxTarget, facts: FormFacts | undefined): DeliveryRow {
  return {
    key: `${job.entryId}:${t.id}`,
    entryId: job.entryId,
    formId: job.formId,
    formTitle: facts?.title ?? '',
    targetId: t.id,
    kind: t.kind,
    integration: t.kind === 'email' ? null : (facts?.uses.get(t.id)?.integration ?? null),
    connectionId: t.kind === 'email' ? null : (facts?.uses.get(t.id)?.connectionId ?? null),
    state: t.state,
    retrying: t.state === 'pending' && t.attempt > 0,
    attempts: t.attempt,
    deferrals: t.deferrals,
    lastError: t.lastError ?? null,
    ref: t.ref ?? null,
    at: t.log?.[t.log.length - 1]?.at ?? job.createdAt,
    nextAt: t.state === 'pending' ? job.runAt : null,
    waiting: t.state === 'pending' && Boolean(t.waitFor),
    createdAt: job.createdAt,
    log: t.log ?? [],
  };
}

/** Rows of one job after the filters. */
function rowsOf(job: OutboxJob, input: DeliveryListInput, facts: Map<string, FormFacts>): DeliveryRow[] {
  if (input.formId && job.formId !== input.formId) return [];
  const f = facts.get(job.formId);
  return job.targets
    .map((t) => toRow(job, t, f))
    .filter(
      (r) => (!input.state || r.state === input.state) && (!input.integration || r.integration === input.integration),
    );
}

/** Rows counted at most for the tab counts (one more bounded scan). */
export const COUNT_CAP = 500;

/** Tab counts for the filters other than state. DB: ≤ 12 window queries. */
async function countRows(
  outbox: StorageCollection,
  input: DeliveryListInput,
  facts: Map<string, FormFacts>,
  upper: string,
): Promise<DeliveryCounts> {
  const any = { ...input, state: undefined };
  const page = await scanOutbox(outbox, {
    states: JOB_STATES.any,
    lower: input.from,
    upper,
    limit: COUNT_CAP,
    rowsOf: (job) => rowsOf(job, any, facts).length,
  });
  const counts: DeliveryCounts = { all: 0, failed: 0, retrying: 0, sent: 0, complete: !page.hasMore };
  for (const j of page.jobs) {
    for (const r of rowsOf(j.doc, any, facts)) {
      counts.all += 1;
      if (r.state === 'done') counts.sent += 1;
      else if (r.state === 'pending') counts.retrying += 1;
      else counts.failed += 1;
    }
  }
  return counts;
}

/** One page of deliveries. DB: 1 + ≤ 12 window queries (+ ≤ 12 with `counts`). */
export async function listDeliveries(
  repo: AdminRepository,
  outbox: StorageCollection,
  input: DeliveryListInput,
  now: Date,
): Promise<DeliveryListResponse> {
  const facts = await formFacts(repo);
  const ceiling = new Date(now.getTime() + AHEAD_MS).toISOString();
  const upper = [input.cursor ?? input.to ?? ceiling, ceiling].sort()[0] ?? ceiling;
  const page = await scanOutbox(outbox, {
    states: JOB_STATES[input.state ?? 'any'],
    lower: input.from,
    upper,
    limit: input.limit,
    rowsOf: (job) => rowsOf(job, input, facts).length,
  });
  // newest try first, so the Time column reads in order within the page (I3-30)
  const items = page.jobs.flatMap((j) => rowsOf(j.doc, input, facts)).sort((a, b) => b.at.localeCompare(a.at));
  const counts = input.counts && !input.cursor ? await countRows(outbox, input, facts, upper) : undefined;
  return { items, cursor: page.cursor, hasMore: page.hasMore, ...(counts ? { counts } : {}) };
}
