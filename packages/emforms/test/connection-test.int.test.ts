/**
 * Connection Test Integration Tests (Node, real `ctx.http` + SSRF guard over a fake network)
 *
 * "Test connection" sends one signed sample: a new webhook stays "Not tested" until a test passes.
 */

/**
 * External Dependencies
 */
import { describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import type { CheckView, ConnectionView } from '@emforms/sdk';
import { privateCall } from './admin-call';
import { setupIntegrationSite } from './integration-site';

const h = setupIntegrationSite();

/** Reads one connection as the admin list shows it. */
async function view(id: string): Promise<ConnectionView | undefined> {
  const list = await privateCall<{ connections: ConnectionView[] }>(h.site, 'integrations/connections');
  return list.data.connections.find((c) => c.id === id);
}

describe('test connection', () => {
  it('is not tested after save, then delivered with status and time', async () => {
    h.receiver('hooks.example.test');
    const c = await h.connect('https://hooks.example.test/in/ok');
    expect(await view(c.id)).toMatchObject({ status: 'ok', lastTestAt: null });
    expect(h.net.seen).toHaveLength(0);
    const res = await privateCall<CheckView>(h.site, 'integrations/connections/verify', { id: c.id });
    expect(res.data).toMatchObject({ ok: true, account: 'hooks.example.test', status: 200 });
    expect(res.data.ok && typeof res.data.ms).toBe('number');
    expect(JSON.parse(h.net.seen[0]?.body ?? '{}').type).toBe('emforms.test');
    expect(h.net.seen[0]?.headers['webhook-signature']).toMatch(/^v1,/);
    expect((await view(c.id))?.lastTestAt).not.toBeNull();
  });

  it('reports a host name that does not resolve and marks the connection', async () => {
    const c = await h.connect('https://nowhere.example.test/in');
    const res = await privateCall<CheckView>(h.site, 'integrations/connections/verify', { id: c.id });
    expect(res.data).toMatchObject({ ok: false, code: 'WEBHOOK_DNS_FAILED' });
    expect(!res.data.ok && res.data.message).toContain("Couldn't reach nowhere.example.test");
    expect(await view(c.id)).toMatchObject({ status: 'error', lastError: { code: 'WEBHOOK_DNS_FAILED' } });
  });

  it('names a non-2xx answer', async () => {
    h.receiver('hooks.example.test', [404]);
    const c = await h.connect('https://hooks.example.test/in/gone');
    const res = await privateCall<CheckView>(h.site, 'integrations/connections/verify', { id: c.id });
    expect(res.data).toMatchObject({
      ok: false,
      status: 404,
      message: 'The URL answered 404 Not Found. Check the URL in your receiver.',
    });
    expect((await view(c.id))?.status).toBe('error');
  });
});
