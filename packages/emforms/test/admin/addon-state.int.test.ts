/**
 * Add-on On/Off in `admin/me` (integration, Node: real EmDash runtime on SQLite)
 *
 * The admin hides the slots of add-ons that are off (Pro QA F6), so `admin/me` names each add-on's state.
 */

/**
 * External Dependencies
 */
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { parseOptions } from '@/options';
import { saveAddonEnabled } from '@/registry';
import { adminRoutes } from '@/routes/admin';
import type { MeResponse } from '@/routes/admin/types';
import { bootSite, type TestSite } from '../harness';
import { callRoute } from './admin-routes.fixture';

/** Admin routes built with one active and one skipped add-on. */
const ROUTES = adminRoutes(
  {
    active: [{ id: 'acme', version: '1.0.0', apiVersion: '^1' }],
    skipped: [{ id: 'oldie', code: 'ADDON_API_MISMATCH' }],
    storage: {},
    routes: {},
    settings: {},
    allowedHosts: [],
    cron: {},
  } as never,
  parseOptions({}),
);

let site: TestSite;

beforeAll(async () => {
  site = await bootSite();
});

afterEach(() => site.run(async (_d, ctx) => saveAddonEnabled(ctx.kv, 'acme', true)));

describe('admin/me add-on states', () => {
  it('names active add-ons as on and skipped ones as off, for editors too', async () => {
    const me = await callRoute<MeResponse>(site, ROUTES, 'admin/me', {}, 40);
    expect(me.addons).toEqual({ acme: true, oldie: false });
  });

  it('follows the core copy when an add-on is turned off', async () => {
    await site.run(async (_d, ctx) => saveAddonEnabled(ctx.kv, 'acme', false));
    const me = await callRoute<MeResponse>(site, ROUTES, 'admin/me', {});
    expect(me.addons?.acme).toBe(false);
  });
});
