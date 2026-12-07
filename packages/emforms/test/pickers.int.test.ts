/**
 * Picker Routes Integration Tests (Node, real runtime, fake network)
 *
 * `integrations/resources` and `integrations/target-fields` through a test-only add-on: admin only, 5-minute cache,
 * refresh, suggested mapping (module's own and the SDK fallback), gate off, and auth failures → reconnect.
 */

/**
 * External Dependencies
 */
import { beforeEach, describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import {
  type ConnectionView,
  type CreateConnectionView,
  defineAddon,
  defineIntegration,
  type IntegrationSummary,
  type ResourceListView,
  type TargetFieldsView,
} from '@emforms/sdk';
import { resetPickerCache } from '@/integrations/connections/pickers';
import { privateCall } from './admin-call';
import { setupIntegrationSite } from './integration-site';

const HOST = 'api.lists.example.test';

/** Whether the test add-on's gate answers `off`. */
const gateState = { off: false };

/** A provider error with a stable code (as Pro modules throw from pickers). */
class ListsError extends Error {
  /** Creates the error. */
  constructor(readonly code: string) {
    super('Refused');
  }
}

/** Builds one test integration; `own` adds a module-level suggestMapping. */
function listsIntegration(id: string, own: boolean) {
  return defineIntegration({
    id,
    label: 'Lists',
    icon: 'plug',
    category: 'email',
    auth: { type: 'apiKey', fields: { apiKey: { kind: 'secret', label: 'API key' } } },
    hosts: [HOST],
    verify: async () => ({ ok: true, account: 'Example Lists' }),
    resources: {
      /** Audiences from the fake API. */
      audiences: async (conn, io) => {
        const res = await io.http.fetch(`https://${HOST}/audiences`, {
          headers: { 'x-key': conn.secrets.apiKey ?? '' },
        });
        if (res.status === 401) throw new ListsError('LISTS_AUTH_FAILED');
        if (!res.ok) throw new Error('sam@example.test is not allowed');
        return (await res.json()) as Array<{ value: string; label: string }>;
      },
    },
    /** Fields of one audience. */
    targetFields: async (_conn, io, resource) => {
      await io.http.fetch(`https://${HOST}/audiences/${resource}/fields`);
      return [
        { key: 'EMAIL', label: 'Email', required: true, type: 'email' as const },
        { key: 'FNAME', label: 'Your name', required: false, type: 'string' as const },
        { key: 'NOTES', label: 'Notes', required: false, type: 'string' as const },
      ];
    },
    ...(own ? { suggestMapping: () => ({ NOTES: { field: 'q_msg' } }) } : {}),
    actions: { subscribe: { label: 'Subscribe', triggers: ['entry.completed'], deliver: async () => ({ ok: true }) } },
  });
}

defineAddon({
  id: 'lists',
  version: '0.0.1',
  apiVersion: '^1.1',
  integrations: [listsIntegration('lists/basic', false), listsIntegration('lists/own', true)],
  gate: async () => (gateState.off ? 'off' : 'on'),
});

const h = setupIntegrationSite();

/** Fake API: audiences answer `status`; counts calls. */
const api = { status: 200, calls: 0 };

/** Connects one test integration as admin. */
async function connect(integration: string): Promise<string> {
  const res = await privateCall<CreateConnectionView>(h.site, 'integrations/connections/create', {
    integration,
    label: 'Lists',
    secrets: { apiKey: 'lk_test_0123456789' },
  });
  if (!res.data?.ok) throw new Error(`connect failed: ${JSON.stringify(res)}`);
  return res.data.connection.id;
}

beforeEach(() => {
  resetPickerCache();
  gateState.off = false;
  api.status = 200;
  api.calls = 0;
  h.net.receivers.set(HOST, (req) => {
    api.calls += 1;
    if (new URL(req.url).pathname === '/audiences' && api.status !== 200)
      return new Response('{}', { status: api.status });
    return Response.json([{ value: 'aud_1', label: 'Newsletter' }]);
  });
});

describe('integrations/resources', () => {
  it('lists a picker for admins, caches it 5 minutes, refresh refetches; editors read the cache', async () => {
    const id = await connect('lists/basic');
    const cat = await privateCall<{ integrations: IntegrationSummary[] }>(h.site, 'integrations/catalog');
    expect(cat.data.integrations.find((i) => i.id === 'lists/basic')).toMatchObject({
      pickers: ['audiences'],
      targetFields: true,
    });
    const first = await privateCall<ResourceListView>(h.site, 'integrations/resources', {
      connectionId: id,
      picker: 'audiences',
    });
    expect(first.data).toEqual({ ok: true, items: [{ value: 'aud_1', label: 'Newsletter' }], cached: false });
    const again = await privateCall<ResourceListView>(h.site, 'integrations/resources', {
      connectionId: id,
      picker: 'audiences',
    });
    expect(again.data).toMatchObject({ ok: true, cached: true });
    expect(api.calls).toBe(1);
    const fresh = await privateCall<ResourceListView>(h.site, 'integrations/resources', {
      connectionId: id,
      picker: 'audiences',
      refresh: true,
    });
    expect(fresh.data).toMatchObject({ ok: true, cached: false });
    expect(api.calls).toBe(2);
    const editor = await privateCall<ResourceListView>(
      h.site,
      'integrations/resources',
      { connectionId: id, picker: 'audiences', refresh: true },
      'editor',
    );
    expect(editor.data).toMatchObject({ ok: true, cached: true });
    expect(api.calls).toBe(2);
  });

  it('lets an editor load a cold picker but never marks the connection', async () => {
    const id = await connect('lists/basic');
    const cold = await privateCall<ResourceListView>(
      h.site,
      'integrations/resources',
      { connectionId: id, picker: 'audiences' },
      'editor',
    );
    expect(cold.data).toMatchObject({ ok: true, cached: false });
    resetPickerCache();
    api.status = 401;
    const refused = await privateCall<ResourceListView>(
      h.site,
      'integrations/resources',
      { connectionId: id, picker: 'audiences' },
      'editor',
    );
    expect(refused.data).toMatchObject({ ok: false, code: 'LISTS_AUTH_FAILED' });
    const list = await privateCall<{ connections: ConnectionView[] }>(h.site, 'integrations/connections');
    expect(list.data.connections.find((c) => c.id === id)?.status).toBe('ok');
  });

  it('refuses an unknown picker or connection with stable codes', async () => {
    const id = await connect('lists/basic');
    const none = await privateCall(h.site, 'integrations/resources', { connectionId: id, picker: 'pipelines' });
    expect(none).toMatchObject({ status: 404, error: { code: 'PICKER_NOT_FOUND' } });
    const gone = await privateCall(h.site, 'integrations/resources', {
      connectionId: 'con_01JTEST0000000000000000000',
      picker: 'audiences',
    });
    expect(gone).toMatchObject({ status: 404, error: { code: 'CONNECTION_NOT_FOUND' } });
  });

  it('marks the connection "Reconnect needed" when the provider refuses the key', async () => {
    const id = await connect('lists/basic');
    api.status = 401;
    const res = await privateCall<ResourceListView>(h.site, 'integrations/resources', {
      connectionId: id,
      picker: 'audiences',
    });
    expect(res.data).toMatchObject({ ok: false, code: 'LISTS_AUTH_FAILED' });
    const list = await privateCall<{ connections: ConnectionView[] }>(h.site, 'integrations/connections');
    expect(list.data.connections.find((c) => c.id === id)).toMatchObject({
      status: 'reconnect',
      lastError: { code: 'LISTS_AUTH_FAILED' },
    });
    const vault = await privateCall<{ state: string; needsReconnect: number }>(h.site, 'integrations/vault');
    expect(vault.data).toMatchObject({ needsReconnect: 0 });
    expect(vault.data.state).not.toBe('reconnect');
  });

  it('passes no provider text on other failures, and pauses when the add-on gate is off', async () => {
    const id = await connect('lists/basic');
    api.status = 500;
    const res = await privateCall<ResourceListView>(h.site, 'integrations/resources', {
      connectionId: id,
      picker: 'audiences',
    });
    expect(res.data).toMatchObject({ ok: false, code: 'PICKER_FAILED' });
    expect(JSON.stringify(res)).not.toContain('sam@example.test');
    gateState.off = true;
    const off = await privateCall<ResourceListView>(h.site, 'integrations/resources', {
      connectionId: id,
      picker: 'audiences',
      refresh: true,
    });
    expect(off.data).toMatchObject({ ok: false, code: 'PRO_REQUIRED' });
    expect((off.data as { details?: unknown }).details).toMatchObject({ gate: 'off' });
  });
});

describe('integrations/target-fields', () => {
  it('lists fields and suggests a mapping for the form (SDK matcher)', async () => {
    const id = await connect('lists/basic');
    const formId = await h.formWith([]);
    const res = await privateCall<TargetFieldsView>(h.site, 'integrations/target-fields', {
      connectionId: id,
      resource: 'aud_1',
      formId,
    });
    if (!res.data.ok) throw new Error(res.data.code);
    expect(res.data.fields.map((f) => f.key)).toEqual(['EMAIL', 'FNAME', 'NOTES']);
    expect(res.data.suggested).toEqual({ EMAIL: { field: 'q_email' }, FNAME: { field: 'q_name' } });
    const again = await privateCall<TargetFieldsView>(h.site, 'integrations/target-fields', {
      connectionId: id,
      resource: 'aud_1',
    });
    expect(again.data).toMatchObject({ ok: true, cached: true, suggested: null });
  });

  it("uses the module's own suggestMapping when it has one", async () => {
    const id = await connect('lists/own');
    const formId = await h.formWith([]);
    const res = await privateCall<TargetFieldsView>(h.site, 'integrations/target-fields', {
      connectionId: id,
      resource: 'aud_1',
      formId,
    });
    expect(res.data).toMatchObject({ ok: true, suggested: { NOTES: { field: 'q_msg' } } });
  });
});
