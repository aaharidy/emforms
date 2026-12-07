/**
 * Refused-Key Integration Tests (Node, real runtime, fake network)
 *
 * A provider refuses the key → the delivery waits (no attempt used, no more provider calls) and the connection asks
 * for a reconnect. A new key re-queues it and the next cron run sends it. A wait past 30 days settles as failed.
 */

/**
 * External Dependencies
 */
import { beforeEach, describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import type { ConnectionView, CreateConnectionView } from '@emforms/sdk';
import { defineAddon, defineIntegration } from '@emforms/sdk';
import { privateCall } from './admin-call';
import { setupIntegrationSite } from './integration-site';

const HOST = 'api.keys.example.test';

/** Fake provider: the key it accepts, and how often it was called. */
const api = { good: 'key_good_0123456789', calls: 0 };

defineAddon({
  id: 'keys',
  version: '0.0.1',
  apiVersion: '^1.1',
  integrations: [
    defineIntegration({
      id: 'keys/crm',
      label: 'Keys CRM',
      icon: 'plug',
      category: 'crm',
      auth: { type: 'apiKey', fields: { apiKey: { kind: 'secret', label: 'API key' } } },
      hosts: [HOST],
      verify: async (conn) =>
        conn.secrets.apiKey === api.good
          ? { ok: true, account: 'Example CRM' }
          : { ok: false, code: 'KEYS_AUTH_FAILED', error: 'Keys CRM refused the API key.' },
      actions: {
        send: {
          label: 'Send',
          triggers: ['entry.completed'],
          /** Posts to the fake API with the key. */
          deliver: async (_job, conn, io) => {
            const res = await io.http.fetch(`https://${HOST}/contacts`, {
              method: 'POST',
              headers: { 'x-key': conn.secrets.apiKey ?? '' },
            });
            if (res.status === 401) {
              return { ok: false, retry: false, code: 'KEYS_AUTH_FAILED', message: 'Keys CRM refused the API key.' };
            }
            return { ok: true, ref: 'contact_1' };
          },
        },
      },
    }),
  ],
  gate: async () => 'on',
});

const h = setupIntegrationSite();

/** Connects with the good key, then the provider starts refusing it (as when a key is revoked). */
async function revokedConnection(): Promise<string> {
  const res = await privateCall<CreateConnectionView>(h.site, 'integrations/connections/create', {
    integration: 'keys/crm',
    label: 'CRM',
    secrets: { apiKey: api.good },
  });
  if (!res.data?.ok) throw new Error(`connect failed: ${JSON.stringify(res)}`);
  api.good = 'key_new_9876543210';
  return res.data.connection.id;
}

beforeEach(() => {
  api.good = 'key_good_0123456789';
  api.calls = 0;
  h.net.receivers.set(HOST, (req) => {
    api.calls += 1;
    return new Response('{}', { status: req.headers.get('x-key') === api.good ? 200 : 401 });
  });
});

describe('refused key', () => {
  it('waits instead of failing, makes no provider calls while it waits, and sends after the key is fixed', async () => {
    const connectionId = await revokedConnection();
    const formId = await h.formWith([h.use('i_keys01', connectionId, { integration: 'keys/crm', action: 'send' })]);
    const jobId = await h.submit(formId, 'Nora Example');
    const paused = await h.job(jobId);
    expect(paused.state).toBe('pending');
    expect(paused.targets[0]).toMatchObject({
      state: 'pending',
      attempt: 0,
      waitFor: connectionId,
      lastError: { code: 'KEYS_AUTH_FAILED' },
    });
    expect(Date.parse(paused.runAt) - Date.now()).toBeGreaterThan(50 * 60_000);
    const list = await privateCall<{ connections: ConnectionView[] }>(h.site, 'integrations/connections');
    expect(list.data.connections.find((c) => c.id === connectionId)?.status).toBe('reconnect');

    const calls = api.calls;
    expect((await h.retryNow(jobId)).targets[0]).toMatchObject({ state: 'pending', attempt: 0 });
    expect(api.calls).toBe(calls);

    const fixed = await privateCall<CreateConnectionView>(h.site, 'integrations/connections/update', {
      id: connectionId,
      secrets: { apiKey: api.good },
    });
    expect(fixed.data.ok).toBe(true);
    expect(Date.parse((await h.job(jobId)).runAt)).toBeLessThanOrEqual(Date.now());
    await h.site.cron('outbox_retry');
    const sent = await h.job(jobId);
    expect(sent.state).toBe('done');
    expect(sent.targets[0]).toMatchObject({ state: 'done', ref: 'contact_1' });
    expect(sent.targets[0]?.waitFor).toBeUndefined();
  });

  it('settles as failed when the wait passes 30 days', async () => {
    const connectionId = await revokedConnection();
    const formId = await h.formWith([h.use('i_keys02', connectionId, { integration: 'keys/crm', action: 'send' })]);
    const jobId = await h.submit(formId, 'Omar Example');
    await h.site.run(async (deps) => {
      const j = await deps.repo.outbox.get(jobId);
      if (j)
        await deps.repo.outbox.save(jobId, { ...j, createdAt: new Date(Date.now() - 31 * 86_400_000).toISOString() });
      return null;
    });
    const job = await h.retryNow(jobId);
    expect(job.targets[0]).toMatchObject({ state: 'failed', lastError: { code: 'KEYS_AUTH_FAILED' } });
  });
});
