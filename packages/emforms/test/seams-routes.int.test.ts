/**
 * Add-on Seams: routes, context and catalog (apiVersion 1.1; Node, real EmDash runtime)
 *
 * `token: 'required'`, `c.core`, `c.secrets`, `c.site`, `{ code, status }` error mapping, gated writes, templates.
 */

/**
 * External Dependencies
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { defaultFormSettings } from '@emforms/schema';
import { getRegistry } from '@emforms/sdk';
import { addonSecretKey, canApply, listTemplates, type RouteCtx } from '@/registry';
import { privateCall } from './admin-call';
import { ORIGIN, bootSite, type TestSite } from './harness';
import { TEST_SITE_KEY } from './fake-net';
import { seedContact, tokenAged } from './fixtures';
import { registerSeamAddon, resetSeam, SEAM_ADDON_ID, seam, unregisterSeamAddon } from './seam-addon';

let site: TestSite;
let formId: string;

beforeAll(async () => {
  process.env.EMDASH_ENCRYPTION_KEY = TEST_SITE_KEY;
  registerSeamAddon();
  site = await bootSite();
  formId = await site.run((deps) => seedContact(deps));
});

afterAll(() => unregisterSeamAddon());

beforeEach(() => resetSeam());

/** POSTs JSON to an add-on route. */
function post(route: string, body: unknown): Promise<Response> {
  return site.call(`${SEAM_ADDON_ID}/${route}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe("route token: 'required'", () => {
  it('verifies the form token and gives c.token, c.site, c.core and c.secrets', async () => {
    const token = await site.run((deps) => tokenAged(deps, formId, 5_000));
    const res = await post('peek', { token, secret: 'sk_live_example_0001' });
    expect(res.status).toBe(200);
    const { data } = (await res.json()) as { data: Record<string, unknown> };
    expect(data.token).toMatchObject({ formId, rev: 1 });
    expect(data.origin).toBe(ORIGIN);
    expect([data.title, data.fields, data.forms, data.secret]).toEqual(['Contact', 5, 1, 'sk_live_example_0001']);
  });

  it('answers 403 TOKEN_INVALID for a forged, missing or too old token, before the handler runs', async () => {
    const old = await site.run((deps) => tokenAged(deps, formId, 25 * 3_600_000));
    for (const token of ['forged.token', old]) {
      const res = await post('peek', { token });
      expect(res.status).toBe(403);
      expect(((await res.json()) as { error: { code: string } }).error.code).toBe('TOKEN_INVALID');
    }
    expect((await post('peek', {})).status).toBe(400);
  });
});

describe('c.secrets', () => {
  it('stores a sealed envelope in core KV, never the plain text', async () => {
    const token = await site.run((deps) => tokenAged(deps, formId, 5_000));
    await post('peek', { token, secret: 'plain-secret-value-0002' });
    const raw = await site.run(async (_deps, ctx) => ctx.kv.get(addonSecretKey(SEAM_ADDON_ID, 'apiKey')));
    expect(JSON.stringify(raw)).not.toContain('plain-secret-value-0002');
    expect(raw).toMatchObject({ kid: 1 });
  });
});

describe('c.core.entries.window', () => {
  it('reads oldest first inside the bounded window', async () => {
    for (const name of ['First', 'Second']) {
      const token = await site.run((deps) => tokenAged(deps, formId, 5_000));
      await site.call('submit', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          token,
          idemKey: crypto.randomUUID(),
          answers: { q_name: name, q_email: 'w@example.test' },
        }),
        settle: true,
      });
    }
    const token = await site.run((deps) => tokenAged(deps, formId, 5_000));
    const { data } = (await (await post('peek', { token })).json()) as { data: { windowCreated: string[] } };
    expect(data.windowCreated.length).toBeGreaterThanOrEqual(2);
    expect([...data.windowCreated].sort()).toEqual(data.windowCreated);
  });
});

describe('add-on errors', () => {
  it('maps { code, status, details } to the route error', async () => {
    const res = await post('fail', {});
    expect(res.status).toBe(409);
    const body = (await res.json()) as { error: { code: string; message: string } };
    expect(body.error).toMatchObject({ code: 'SEAM_FULL', message: 'This is full.' });
  });

  it('blocks a gated write on read-only and runs it on', async () => {
    seam.gate = 'read-only';
    expect((await post('write', {})).status).toBe(403);
    seam.gate = 'on';
    expect((await post('write', {})).status).toBe(200);
  });

  it('says which feature and gate state blocked it in details', async () => {
    for (const gate of ['read-only', 'off'] as const) {
      seam.gate = gate;
      const body = (await (await post('write', {})).json()) as { error: { code: string; details?: unknown } };
      expect(body.error).toMatchObject({ code: 'PRO_REQUIRED' });
      expect(body.error.details).toEqual({ addonId: SEAM_ADDON_ID, feature: 'seam_feature', gate });
    }
  });
});

describe('add-on on/off switch (Settings → Add-ons)', () => {
  it('turns the add-on routes and render hook off and back on, keeping its data', async () => {
    const renderHtml = async () =>
      ((await (await site.call('render?form=contact')).json()) as { data: { html: string } }).data.html;
    expect(await renderHtml()).toContain('data-seam-renders');
    const off = await privateCall(site, 'addons/state', { id: SEAM_ADDON_ID, enabled: false });
    expect(off.data).toEqual({ id: SEAM_ADDON_ID, enabled: false });
    const listed = await privateCall<Array<{ id: string; enabled: boolean }>>(site, 'addons/list');
    expect(listed.data.find((a) => a.id === SEAM_ADDON_ID)?.enabled).toBe(false);
    const blocked = await post('fail', {});
    expect(blocked.status).toBe(404);
    expect(((await blocked.json()) as { error: { code: string } }).error.code).toBe('ADDON_DISABLED');
    expect(await renderHtml()).not.toContain('data-seam-renders');
    await privateCall(site, 'addons/state', { id: SEAM_ADDON_ID, enabled: true });
    expect((await post('fail', {})).status).toBe(409);
    expect(await renderHtml()).toContain('data-seam-renders');
  });

  it('refuses an add-on that is not installed and an editor', async () => {
    expect((await privateCall(site, 'addons/state', { id: 'nothere', enabled: false })).status).toBe(404);
    expect((await privateCall(site, 'addons/state', { id: SEAM_ADDON_ID, enabled: false }, 'editor')).status).toBe(403);
  });
});

describe('template catalog', () => {
  it('lists core templates, maps 1.0 templates and gates featured ones', async () => {
    const addons = [...getRegistry().addons.values()];
    seam.gate = 'off';
    const off = await site.run((_d, ctx) => listTemplates(addons, ctx as RouteCtx, defaultFormSettings()));
    const legacy = off.find((t) => t.item.id === 'seamtest/legacy');
    expect(legacy?.item).toMatchObject({ title: 'Legacy', category: 'events', suggested: { slug: 'legacy' } });
    expect(off.find((t) => t.item.id === 'seamtest/premium')).toMatchObject({ available: false, gate: 'off' });
    expect(off.filter((t) => t.source === 'core')).toHaveLength(4);
    seam.gate = 'read-only';
    const ro = await site.run((_d, ctx) => listTemplates(addons, ctx as RouteCtx, defaultFormSettings()));
    const premium = ro.find((t) => t.item.id === 'seamtest/premium');
    expect([premium?.available, premium ? canApply(premium) : null]).toEqual([true, false]);
  });
});
