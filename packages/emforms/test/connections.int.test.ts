/**
 * Connections Integration Tests (Node, real EmDash runtime, real `ctx.http` + SSRF guard over a fake network)
 *
 * Catalog and roles, connecting webhooks (local checks, sealed secrets), and test send.
 */

/**
 * External Dependencies
 */
import { describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import type { ConnectionView, CreateConnectionView, IntegrationSummary } from '@emforms/sdk';
import { SETTINGS_KEY } from '@/routes/admin/shared/settings';
import { privateCall } from './admin-call';
import { setupIntegrationSite } from './integration-site';

const h = setupIntegrationSite();

/** Reads a raw connection doc as stored. */
async function rawConnection(id: string): Promise<string> {
  return h.site.run(async (_d, ctx) => {
    const storage = ctx.storage as never as { connections: { get(id: string): Promise<unknown> } };
    return JSON.stringify(await storage.connections.get(id));
  });
}

describe('catalog + roles', () => {
  it('lists the 4 Free integrations for editors; only admins add connections', async () => {
    const cat = await privateCall<{ integrations: IntegrationSummary[] }>(
      h.site,
      'integrations/catalog',
      undefined,
      'editor',
    );
    expect(cat.data.integrations.map((i) => i.id)).toEqual(['core/webhook', 'core/zapier', 'core/make', 'core/n8n']);
    const denied = await privateCall(
      h.site,
      'integrations/connections/create',
      { integration: 'core/webhook', secrets: { url: 'https://hooks.example.test/x' } },
      'editor',
    );
    expect(denied.status).toBe(403);
  });
});

describe('connect a webhook', () => {
  it('verifies locally, seals the URL, and shows the signing secret once', async () => {
    const created = await privateCall<CreateConnectionView>(h.site, 'integrations/connections/create', {
      integration: 'core/webhook',
      label: 'CRM sync',
      secrets: { url: 'https://hooks.example.test/in/7f2a' },
    });
    if (!created.data.ok) throw new Error(created.data.code);
    expect(created.data.generated.signingSecret).toMatch(/^whsec_/);
    expect(created.data.connection).toMatchObject({
      account: 'hooks.example.test',
      status: 'ok',
      secretHints: { url: '7f2a' },
    });
    expect(h.net.seen).toHaveLength(0);
    const raw = await rawConnection(created.data.connection.id);
    expect(raw).not.toContain('/in/7f2a');
    expect(raw).not.toContain('whsec_');
    const list = await privateCall<{ connections: ConnectionView[] }>(
      h.site,
      'integrations/connections',
      undefined,
      'editor',
    );
    expect(list.data.connections[0]?.secretHints).toEqual({});
  });

  it('refuses http://, private addresses and a wrong preset host before saving', async () => {
    for (const [url, code] of [
      ['http://hooks.example.test/x', 'WEBHOOK_URL_NOT_HTTPS'],
      ['https://192.168.1.20/hook', 'WEBHOOK_ADDRESS_REFUSED'],
    ]) {
      const res = await privateCall<CreateConnectionView>(h.site, 'integrations/connections/create', {
        integration: 'core/webhook',
        secrets: { url },
      });
      expect(res.data).toMatchObject({ ok: false, code, field: 'url' });
    }
    const zap = await privateCall<CreateConnectionView>(h.site, 'integrations/connections/create', {
      integration: 'core/zapier',
      secrets: { url: 'https://hooks.example.test/x' },
    });
    expect(zap.data).toMatchObject({ ok: false, code: 'WEBHOOK_URL_WRONG_HOST' });
  });

  it('renames, deletes, and reports the forms that used a connection', async () => {
    const c = await h.connect('https://hooks.example.test/old');
    await h.formWith([h.use('use_x', c.id)]);
    const renamed = await privateCall<CreateConnectionView>(h.site, 'integrations/connections/update', {
      id: c.id,
      label: 'Renamed hook',
    });
    expect(renamed.data).toMatchObject({ ok: true, connection: { label: 'Renamed hook' } });
    const list = await privateCall<{ connections: ConnectionView[] }>(h.site, 'integrations/connections');
    expect(list.data.connections.find((x) => x.id === c.id)?.usedBy).toHaveLength(1);
    const del = await privateCall<{ deleted: boolean }>(h.site, 'integrations/connections/delete', { id: c.id });
    expect(del.data.deleted).toBe(true);
  });
});

describe('test send', () => {
  it('sends a sample (no entries yet) without storing anything, then the latest real entry', async () => {
    h.receiver('hooks.example.test');
    const c = await h.connect('https://hooks.example.test/test');
    const formId = await h.formWith([h.use('use_t', c.id)]);
    const sample = await privateCall<{ ok: boolean; ref?: string; sample: boolean }>(
      h.site,
      'integrations/test',
      { formId, useId: 'use_t' },
      'editor',
    );
    expect(sample.data).toMatchObject({ ok: true, ref: 'HTTP 200', sample: true });
    expect(JSON.parse(h.net.seen[0]?.body ?? '{}').answers.q_email).toBe('sam@example.test');
    expect(h.net.seen[0]?.headers['webhook-id']).toMatch(/^test_/);
    expect(await h.site.run((deps) => deps.repo.shortLived.recentDeliveries(formId))).toEqual([]);
    await h.submit(formId, 'Jo Example');
    h.net.seen = [];
    const real = await privateCall<{ ok: boolean; sample: boolean }>(h.site, 'integrations/test', {
      formId,
      use: h.use('use_draft', c.id, { excludePii: true }),
    });
    expect(real.data).toMatchObject({ ok: true, sample: false });
    expect(JSON.parse(h.net.seen[0]?.body ?? '{}').answers).toEqual({ q_name: 'Jo Example' });
  });

  it('sends only sample answers for editors when only admins may see entries', async () => {
    h.receiver('hooks.example.test');
    const c = await h.connect('https://hooks.example.test/role');
    const formId = await h.formWith([h.use('use_role', c.id)]);
    await h.submit(formId, 'Real Person');
    await h.site.run(async (_d, ctx) => ctx.kv.set(SETTINGS_KEY, { general: { entriesRole: 'admin' } }));
    h.net.seen = [];
    const editor = await privateCall<{ ok: boolean; sample: boolean }>(
      h.site,
      'integrations/test',
      { formId, useId: 'use_role' },
      'editor',
    );
    expect(editor.data).toMatchObject({ ok: true, sample: true });
    expect(h.net.seen[0]?.body ?? '').not.toContain('Real Person');
    h.net.seen = [];
    const admin = await privateCall<{ ok: boolean; sample: boolean }>(h.site, 'integrations/test', {
      formId,
      useId: 'use_role',
    });
    expect(admin.data).toMatchObject({ ok: true, sample: false });
    expect(h.net.seen[0]?.body ?? '').toContain('Real Person');
    await h.site.run(async (_d, ctx) => ctx.kv.set(SETTINGS_KEY, {}));
  });

  it('shows the error for an address the SSRF guard refuses', async () => {
    h.net.dns.set('lan.example.test', '192.168.0.9');
    const c = await h.connect('https://lan.example.test/hook');
    const formId = await h.formWith([h.use('use_lan', c.id)]);
    const res = await privateCall<{ ok: boolean; code: string }>(h.site, 'integrations/test', {
      formId,
      useId: 'use_lan',
    });
    expect(res.data).toMatchObject({ ok: false, code: 'WEBHOOK_ADDRESS_REFUSED' });
  });
});
