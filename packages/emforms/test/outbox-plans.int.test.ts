/**
 * Outbox Plan Integration Tests (Node, real runtime): one cron run works off a backlog on Node, stays inside the
 * subrequest budget on Workers Free, and still picks up due jobs older than 14 days.
 */

/**
 * External Dependencies
 */
import { beforeAll, describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { DOC_ID_PREFIX, type EntryDoc, type OutboxJob } from '@emforms/schema';
import type { EngineDeps } from '@/engine/deps';
import { type DeliveryPlan, retryDueJobs } from '@/engine/outbox';
import { DAY_MS, iso } from '@/engine/time';
import { newEntryId } from '@/security';
import { contactSettings, seedContact } from './fixtures';
import { bootSite, type TestSite } from './harness';

let site: TestSite;
let formId: string;

beforeAll(async () => {
  site = await bootSite();
  formId = await site.run((deps) => seedContact(deps, 'plans', contactSettings()));
});

/** A stored entry. */
function entry(): EntryDoc {
  return {
    schemaVersion: 1,
    formId,
    formRev: 1,
    status: 'new',
    spamReason: null,
    starred: false,
    createdAt: iso(Date.now()),
    expiresAt: null,
    subjectHash: null,
    answers: { q_name: 'Pat Example', q_email: 'pat@example.test' },
    files: [],
    meta: {},
    consents: [],
    ext: {},
  };
}

/** Seeds `n` due jobs (one team email each) with `runAt` `ageMs` ago; returns their ids. */
async function seedDue(deps: EngineDeps, n: number, ageMs = 1000): Promise<string[]> {
  const ids: string[] = [];
  for (let i = 0; i < n; i += 1) {
    const id = newEntryId(Date.now());
    await deps.repo.entries.insertOnce(id, entry());
    const job: OutboxJob = {
      entryId: id,
      formId,
      state: 'pending',
      runAt: iso(Date.now() - ageMs),
      createdAt: iso(Date.now() - ageMs),
      targets: [{ kind: 'email', id: 'notify_0', attempt: 1, state: 'pending', deferrals: 0 }],
    };
    await deps.repo.outbox.put(`${DOC_ID_PREFIX.job}${id}`, job);
    ids.push(`${DOC_ID_PREFIX.job}${id}`);
  }
  return ids;
}

/** Runs one cron pass with a plan; returns how many of `ids` are done. */
async function runWith(plan: DeliveryPlan, ids: string[]): Promise<number> {
  return site.run(async (deps) => {
    await retryDueJobs({ ...deps, config: { ...deps.config, deliveryPlan: plan } });
    const jobs = await Promise.all(ids.map((id) => deps.repo.outbox.get(id)));
    return jobs.filter((j) => j?.state === 'done').length;
  });
}

describe('retryDueJobs plans', () => {
  it('works off a 40-job backlog in one run on Node, but only a few on Workers Free', async () => {
    const free = await site.run((deps) => seedDue(deps, 12));
    const freeDone = await runWith('workers-free', free);
    expect(freeDone).toBeGreaterThan(0);
    expect(freeDone).toBeLessThanOrEqual(6);
    const node = await site.run((deps) => seedDue(deps, 40));
    expect(await runWith('node', node)).toBe(40);
    process.stderr.write(`[plans] one cron run: workers-free ${freeDone}/12 jobs, node 40/40 jobs\n`);
  });

  it('picks up due jobs older than 14 days', async () => {
    const old = await site.run((deps) => seedDue(deps, 2, 20 * DAY_MS));
    expect(await runWith('node', old)).toBe(2);
  });
});
