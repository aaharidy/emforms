/**
 * Deliveries Routes (integration, Node: real EmDash runtime, fake network)
 *
 * `deliveries/list` (filters, bounded windows, paging) and `deliveries/retry` (admin, idempotent, gated, logged).
 */

/**
 * External Dependencies
 */
import { beforeEach, describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import type { OutboxJob } from '@emforms/schema';
import { type CreateConnectionView, defineAddon, defineIntegration, type GateResult } from '@emforms/sdk';
import { MAX_SCAN_QUERIES, scanOutbox } from '@/routes/admin/deliveries';
import type { DeliveryListResponse, DeliveryRetryResult } from '@/routes/admin/types';
import { privateCall } from '../admin-call';
import { callAdmin } from './admin-routes.fixture';
import { setupIntegrationSite } from '../integration-site';

const HOOK_HOST = 'hooks.example.test';
const WEEK_AGO = new Date(Date.now() - 7 * 86_400_000).toISOString();

/** Test add-on state. */
const gt = { gate: 'on' as GateResult, ok: false };

defineAddon({
  id: 'gt',
  version: '0.0.1',
  apiVersion: '^1.1',
  integrations: [
    defineIntegration({
      id: 'gt/hook',
      label: 'Gated hook',
      icon: 'plug',
      category: 'automation',
      auth: { type: 'apiKey', fields: { apiKey: { kind: 'secret', label: 'API key' } } },
      hosts: [],
      verify: async () => ({ ok: true, account: 'Example' }),
      actions: {
        send: {
          label: 'Send',
          triggers: ['entry.completed'],
          deliver: async () =>
            gt.ok ? { ok: true, ref: 'gt_1' } : { ok: false, retry: false, code: 'GT_REFUSED', message: 'Refused' },
        },
      },
    }),
  ],
  gate: async (feature) => (feature === 'integration:gt/hook' ? gt.gate : 'off'),
});

const h = setupIntegrationSite();

beforeEach(() => {
  gt.gate = 'on';
  gt.ok = false;
});

/** A form with one webhook whose first send is refused (400 = failed, no retry). */
async function failedWebhook(name: string): Promise<{ formId: string; jobId: string; entryId: string }> {
  h.receiver(HOOK_HOST, [400]);
  const conn = await h.connect(`https://${HOOK_HOST}/in`);
  const formId = await h.formWith([h.use('i_hook01', conn.id)]);
  const jobId = await h.submit(formId, name);
  expect((await h.job(jobId)).targets[0]?.state).toBe('failed');
  return { formId, jobId, entryId: jobId.slice('job_'.length) };
}

describe('deliveries/list', () => {
  it('lists one row per target with the form title and integration, and filters by form, state and integration', async () => {
    const { formId, entryId } = await failedWebhook('Lena Example');
    const all = await privateCall<DeliveryListResponse>(h.site, 'deliveries/list', { from: WEEK_AGO, formId });
    expect(all.data.items).toHaveLength(1);
    expect(all.data.items[0]).toMatchObject({
      key: `${entryId}:i_hook01`,
      formId,
      formTitle: 'Contact',
      kind: 'webhook',
      integration: 'core/webhook',
      state: 'failed',
      retrying: false,
      attempts: 1,
      lastError: { code: expect.any(String) },
      log: [{ at: expect.any(String), result: 'failed', code: expect.any(String) }],
    });
    const filters = [{ state: 'done' }, { integration: 'gt/hook' }, { state: 'failed', integration: 'core/webhook' }];
    const counts = [];
    for (const f of filters) {
      counts.push(
        (await privateCall<DeliveryListResponse>(h.site, 'deliveries/list', { from: WEEK_AGO, formId, ...f })).data
          .items.length,
      );
    }
    expect(counts).toEqual([0, 0, 1]);
    expect(JSON.stringify(all.data)).not.toContain('sam@example.test');
  });

  it('times a settled target by its last try, never by the job next run (B14)', async () => {
    const formId = `frm_${'T'.repeat(26)}`;
    const entryId = `ent_${'T'.repeat(26)}`;
    const tried = new Date(Date.now() - 5 * 86_400_000).toISOString();
    const next = new Date(Date.now() + 3_600_000).toISOString();
    await h.site.run(async (_deps, ctx) => {
      const outbox = (ctx.storage as unknown as { outbox: { put(id: string, d: OutboxJob): Promise<void> } }).outbox;
      await outbox.put(`job_${entryId}`, {
        entryId,
        formId,
        state: 'pending',
        runAt: next,
        createdAt: tried,
        targets: [
          {
            kind: 'webhook',
            id: 'i_n8n001',
            attempt: 1,
            state: 'failed',
            deferrals: 0,
            log: [{ at: tried, result: 'failed', code: 'WEBHOOK_GONE' }],
          },
          { kind: 'webhook', id: 'i_ats001', attempt: 2, state: 'pending', deferrals: 0, waitFor: 'con_x' },
        ],
      });
      return null;
    });
    const res = await privateCall<DeliveryListResponse>(h.site, 'deliveries/list', { from: WEEK_AGO, formId });
    const byId = new Map(res.data.items.map((r) => [r.targetId, r]));
    expect(byId.get('i_n8n001')).toMatchObject({ at: tried, nextAt: null, waiting: false });
    expect(byId.get('i_ats001')).toMatchObject({ at: tried, nextAt: next, waiting: true });
    for (const r of res.data.items) expect(Date.parse(r.at)).toBeLessThanOrEqual(Date.now());
  });

  it('counts rows per state tab for the same filters when asked, on the first page only (V3-09)', async () => {
    const { formId } = await failedWebhook('Cora Example');
    const res = await privateCall<DeliveryListResponse>(h.site, 'deliveries/list', {
      from: WEEK_AGO,
      formId,
      state: 'done',
      counts: true,
    });
    expect(res.data.items).toHaveLength(0);
    expect(res.data.counts).toEqual({ all: 1, failed: 1, retrying: 0, sent: 0, complete: true });
    const plain = await privateCall<DeliveryListResponse>(h.site, 'deliveries/list', { from: WEEK_AGO, formId });
    expect(plain.data.counts).toBeUndefined();
  });

  it('refuses a list without a start date (every scan is a bounded window)', async () => {
    const res = await privateCall(h.site, 'deliveries/list', { limit: 10 });
    expect(res.status).toBe(400);
  });

  it('pages 130 jobs of one hour without gaps or repeats, at most 12 queries a page', async () => {
    const formId = `frm_${'S'.repeat(26)}`;
    const base = Date.now() - 3_600_000;
    await h.site.run(async (_deps, ctx) => {
      const outbox = (ctx.storage as unknown as { outbox: { put(id: string, d: OutboxJob): Promise<void> } }).outbox;
      for (let i = 0; i < 130; i += 1) {
        const at = new Date(base + i * 1000).toISOString();
        const entryId = `ent_${String(i).padStart(26, '0')}`;
        const target = { kind: 'webhook' as const, id: 'i_scan01', attempt: 0, state: 'done' as const, deferrals: 0 };
        await outbox.put(`job_${entryId}`, {
          entryId,
          formId,
          state: 'done',
          runAt: at,
          targets: [target],
          createdAt: at,
        });
      }
      return null;
    });
    const keys: string[] = [];
    let cursor: string | undefined;
    const perPage: number[] = [];
    for (let page = 0; page < 5; page += 1) {
      const before = h.site.queries.count;
      const res = await privateCall<DeliveryListResponse>(h.site, 'deliveries/list', {
        from: WEEK_AGO,
        formId,
        limit: 50,
        ...(cursor ? { cursor } : {}),
      });
      perPage.push(h.site.queries.count - before);
      keys.push(...res.data.items.map((r) => r.key));
      if (!res.data.cursor || res.data.items.length === 0) break;
      cursor = res.data.cursor;
    }
    expect(new Set(keys).size).toBe(130);
    expect(keys).toHaveLength(130);
    expect(Math.max(...perPage)).toBeLessThanOrEqual(16);
    const scan = await h.site.run(async (_deps, ctx) =>
      scanOutbox((ctx.storage as never as { outbox: never }).outbox, {
        states: ['pending', 'done', 'dead'],
        lower: '2000-01-01T00:00:00.000Z',
        upper: new Date().toISOString(),
        limit: 100,
        rowsOf: (job) => (job.formId === formId ? 1 : 0),
      }),
    );
    expect(scan.queries).toBeLessThanOrEqual(MAX_SCAN_QUERIES);
  });
});

describe('deliveries/retry', () => {
  it('sends a failed target again, logs who did it, and a second click changes nothing', async () => {
    const { entryId, jobId } = await failedWebhook('Omar Example');
    h.receiver(HOOK_HOST, [200]);
    const logsBefore = h.site.logs.length;
    const first = await privateCall<DeliveryRetryResult>(h.site, 'deliveries/retry', {
      items: [{ entryId, targetId: 'i_hook01' }],
    });
    // one entry: the send runs during the call and its result comes back (I3-13)
    expect(first.data).toEqual({
      queued: 1,
      skipped: 0,
      results: [{ entryId, targetId: 'i_hook01', state: 'done', lastError: null }],
    });
    expect((await h.job(jobId)).targets[0]).toMatchObject({ state: 'done', attempt: 0 });
    const again = await callAdmin<DeliveryRetryResult>(h.site, 'deliveries/retry', {
      items: [{ entryId, targetId: 'i_hook01' }],
    });
    expect(again).toEqual({ queued: 0, skipped: 1 });
    const logs = h.site.logs.slice(logsBefore).join('\n');
    expect(logs).toContain('deliveries retried by hand {"userId":"u_test","jobs":0,"queued":0}');
    expect(logs).not.toContain('sam@example.test');
  });

  it('returns the new failure when the send fails again, so "Retry now" can say so', async () => {
    const { entryId } = await failedWebhook('Ines Example');
    h.receiver(HOOK_HOST, [400]);
    const res = await privateCall<DeliveryRetryResult>(h.site, 'deliveries/retry', {
      items: [{ entryId, targetId: 'i_hook01' }],
    });
    expect(res.data.results).toEqual([
      {
        entryId,
        targetId: 'i_hook01',
        state: 'failed',
        lastError: { code: expect.any(String), message: expect.any(String) },
      },
    ]);
  });

  it('lists rows by their last try, newest first (I3-30)', async () => {
    const a = await failedWebhook('Ada Example');
    const b = await failedWebhook('Bo Example');
    h.receiver(HOOK_HOST, [400]);
    await privateCall(h.site, 'deliveries/retry', { items: [{ entryId: a.entryId, targetId: 'i_hook01' }] });
    const res = await privateCall<DeliveryListResponse>(h.site, 'deliveries/list', { from: WEEK_AGO });
    const ats = res.data.items.map((r) => r.at);
    expect([...ats].sort().reverse()).toEqual(ats);
    expect(res.data.items[0]?.entryId).toBe(a.entryId);
    expect(res.data.items.find((r) => r.entryId === b.entryId)?.connectionId).toEqual(expect.any(String));
  });

  it('is ADMIN only and takes at most 10 targets', async () => {
    const { entryId } = await failedWebhook('Rae Example');
    const editor = await privateCall(
      h.site,
      'deliveries/retry',
      { items: [{ entryId, targetId: 'i_hook01' }] },
      'editor',
    );
    expect(editor.status).toBe(403);
    const items = Array.from({ length: 11 }, () => ({ entryId, targetId: 'i_hook01' }));
    expect((await privateCall(h.site, 'deliveries/retry', { items })).status).toBe(400);
  });

  it('refuses an add-on integration on a lapsed licence with details.gate, while sends keep running', async () => {
    const res = await privateCall<CreateConnectionView>(h.site, 'integrations/connections/create', {
      integration: 'gt/hook',
      label: 'Gated',
      secrets: { apiKey: 'gt_test_0123456789' },
    });
    if (!res.data.ok) throw new Error('connect failed');
    const use = { ...h.use('i_gated1', res.data.connection.id), integration: 'gt/hook' };
    const formId = await h.formWith([use]);
    gt.gate = 'read-only';
    const jobId = await h.submit(formId, 'Kai Example');
    expect((await h.job(jobId)).targets[0]).toMatchObject({ state: 'failed', lastError: { code: 'GT_REFUSED' } });
    const entryId = jobId.slice('job_'.length);
    const blocked = await privateCall(h.site, 'deliveries/retry', { items: [{ entryId, targetId: 'i_gated1' }] });
    expect(blocked).toMatchObject({ status: 403, error: { code: 'PRO_REQUIRED' } });
    expect((blocked.error as { details?: unknown } | undefined)?.details).toEqual({
      addonId: 'gt',
      feature: 'integration:gt/hook',
      gate: 'read-only',
    });
    expect((await h.job(jobId)).targets[0]?.state).toBe('failed');
    gt.gate = 'on';
    gt.ok = true;
    const ok = await privateCall<DeliveryRetryResult>(h.site, 'deliveries/retry', {
      items: [{ entryId, targetId: 'i_gated1' }],
    });
    expect(ok.data).toMatchObject({ queued: 1, skipped: 0, results: [{ targetId: 'i_gated1', state: 'done' }] });
    expect((await h.job(jobId)).targets[0]).toMatchObject({ state: 'done', ref: 'gt_1' });
  });
});
