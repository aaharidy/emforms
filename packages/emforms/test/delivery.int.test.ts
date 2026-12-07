/**
 * Delivery Integration Tests (Node, real EmDash runtime, real `ctx.http` + SSRF guard over a fake network)
 *
 * Submit → signed delivery, retries with the same webhook-id, Retry-After deferrals, permanent failures, SSRF
 * refusals at delivery, no subrequest cap on Node, and the submit query budget.
 */

/**
 * External Dependencies
 */
import { describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import type { ConnectionView } from '@emforms/sdk';
import { verifyWebhook } from '@/integrations/builtins/webhook';
import { privateCall } from './admin-call';
import { tokenAged } from './fixtures';
import { setupIntegrationSite } from './integration-site';

const h = setupIntegrationSite();

describe('submit → delivery', () => {
  it('sends the entry signed (Standard Webhooks) and records it in recent deliveries', async () => {
    h.receiver('hooks.example.test', [202]);
    const c = await h.connect('https://hooks.example.test/in');
    const formId = await h.formWith([h.use('use_hook', c.id)]);
    const jobId = await h.submit(formId, 'Sam Example');
    expect((await h.job(jobId)).state).toBe('done');
    const req = h.net.seen[0];
    expect(req?.headers['webhook-id']).toBe(`${jobId}:use_hook`);
    const signed = await verifyWebhook(
      c.secret,
      {
        id: req?.headers['webhook-id'] ?? '',
        timestamp: req?.headers['webhook-timestamp'] ?? '',
        signature: req?.headers['webhook-signature'] ?? '',
      },
      req?.body ?? '',
    );
    expect(signed).toBe(true);
    expect(JSON.parse(req?.body ?? '{}')).toMatchObject({
      type: 'entry.completed',
      form: formId,
      answers: { q_name: 'Sam Example' },
    });
    const recent = await h.site.run((deps) => deps.repo.shortLived.recentDeliveries(formId));
    expect(recent[0]).toMatchObject({ useId: 'use_hook', ok: true });
  });

  it('drops personal-data answers when the use asks for it', async () => {
    h.receiver('hooks.example.test');
    const c = await h.connect('https://hooks.example.test/pii');
    const formId = await h.formWith([h.use('use_pii', c.id, { excludePii: true })]);
    await h.submit(formId, 'Pat Example');
    expect(JSON.parse(h.net.seen[0]?.body ?? '{}').answers).toEqual({ q_name: 'Pat Example' });
  });

  it('retries a 503 from cron with the same webhook-id', async () => {
    h.receiver('hooks.example.test', [503]);
    const c = await h.connect('https://hooks.example.test/flaky');
    const jobId = await h.submit(await h.formWith([h.use('use_flaky', c.id)]), 'Robin Example');
    expect((await h.job(jobId)).targets[0]).toMatchObject({
      state: 'pending',
      attempt: 1,
      lastError: { code: 'WEBHOOK_SERVER_ERROR' },
    });
    const done = (await h.retryNow(jobId)).targets[0];
    expect(done).toMatchObject({ state: 'done', attempt: 1 });
    expect(done?.log?.map((a) => [a.result, a.code])).toEqual([
      ['failed', 'WEBHOOK_SERVER_ERROR'],
      ['sent', undefined],
    ]);
    expect(h.net.seen.map((r) => r.headers['webhook-id'])).toEqual([`${jobId}:use_flaky`, `${jobId}:use_flaky`]);
  });

  it('defers a 429 with Retry-After without using an attempt', async () => {
    h.receiver('hooks.example.test', [[429, { 'retry-after': '120' }]]);
    const c = await h.connect('https://hooks.example.test/slow');
    const jobId = await h.submit(await h.formWith([h.use('use_slow', c.id)]), 'Kim Example');
    const j = await h.job(jobId);
    expect(j.targets[0]).toMatchObject({ state: 'pending', attempt: 0, deferrals: 1 });
    expect(j.targets[0]?.log).toEqual([{ at: expect.any(String), result: 'deferred', code: expect.any(String) }]);
    expect(Date.parse(j.runAt) - Date.now()).toBeGreaterThan(100_000);
  });

  it('fails a 410 for good and marks the connection', async () => {
    h.receiver('hooks.example.test', [410]);
    const c = await h.connect('https://hooks.example.test/gone');
    const jobId = await h.submit(await h.formWith([h.use('use_gone', c.id)]), 'Lee Example');
    expect((await h.job(jobId)).targets[0]).toMatchObject({ state: 'failed', lastError: { code: 'WEBHOOK_GONE' } });
    const list = await privateCall<{ connections: ConnectionView[] }>(h.site, 'integrations/connections');
    expect(list.data.connections.find((x) => x.id === c.id)).toMatchObject({
      status: 'error',
      lastError: { code: 'WEBHOOK_GONE' },
    });
  });

  it('respects the SSRF guard: a public name that resolves to a private IP is refused at delivery', async () => {
    h.net.dns.set('sneaky.example.test', '10.0.0.5');
    const c = await h.connect('https://sneaky.example.test/hook');
    const jobId = await h.submit(await h.formWith([h.use('use_ssrf', c.id)]), 'Ash Example');
    expect((await h.job(jobId)).targets[0]).toMatchObject({
      state: 'failed',
      lastError: { code: 'WEBHOOK_ADDRESS_REFUSED' },
    });
    expect(h.net.seen).toHaveLength(0);
  });
});

describe('subrequest budget (Node)', () => {
  it('sends every target in after(): Node has no per-invocation subrequest cap', async () => {
    h.receiver('hooks.example.test');
    const c = await h.connect('https://hooks.example.test/many');
    const uses = Array.from({ length: 12 }, (_, i) => h.use(`use_${i}`, c.id));
    const jobId = await h.submit(await h.formWith(uses), 'Max Example');
    const j = await h.job(jobId);
    expect(j.state).toBe('done');
    expect(h.net.seen).toHaveLength(12);
    expect(new Set(h.net.seen.map((r) => r.headers['webhook-id'])).size).toBe(12);
  });
});

describe('query budget', () => {
  it('keeps submit inside 16 plugin queries with two webhook uses', async () => {
    h.receiver('hooks.example.test');
    const c = await h.connect('https://hooks.example.test/q');
    const formId = await h.formWith([h.use('use_q1', c.id), h.use('use_q2', c.id)]);
    const token = await h.site.run((deps) => tokenAged(deps, formId, 10_000));
    const before = h.site.queries.count;
    await h.site.call('submit', {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        token,
        idemKey: 'idem-budget-0123456789',
        answers: { q_name: 'Q', q_email: 'q@example.test' },
      }),
      settle: true,
    });
    const total = h.site.queries.count - before;
    process.stderr.write(`[queries] submit + after() delivery of 2 webhooks: ${total} SQL statements\n`);
    expect(total).toBeLessThanOrEqual(16);
  });
});
