/**
 * Add-on Access Facts (integration, Node: real EmDash runtime)
 *
 * `c.access.entries` tells an add-on route whether the signed-in user may see entry answers (Settings → "Who can
 * see entries" + role), so add-on views follow the same rule as the core inbox. Public routes, hooks and cron: false.
 */

/**
 * External Dependencies
 */
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { defineAddon } from '@emforms/sdk';
import { SETTINGS_KEY } from '@/routes/admin/shared/settings';
import { privateCall } from './admin-call';
import { bootSite, type TestSite } from './harness';

defineAddon({
  id: 'acc',
  version: '0.0.1',
  apiVersion: '^1.2',
  routes: {
    /** Echoes what the core told the add-on. */
    facts: { permission: 'plugins:read', handler: async (c) => ({ access: c.access ?? null }) },
  },
});

let site: TestSite;

beforeAll(async () => {
  site = await bootSite();
});

afterEach(async () => {
  await site.run(async (_d, ctx) => ctx.kv.set(SETTINGS_KEY, {}));
});

/** Sets who may see entries. */
async function entriesRole(role: 'editor' | 'admin'): Promise<void> {
  await site.run(async (_d, ctx) => ctx.kv.set(SETTINGS_KEY, { general: { entriesRole: role } }));
}

/** Calls the test route as one user; returns the access facts. */
async function factsAs(user: 'admin' | 'editor'): Promise<unknown> {
  const res = await privateCall<{ access: unknown }>(site, 'acc/facts', {}, user);
  expect(res.status).toBe(200);
  return res.data.access;
}

describe('AddonContext.access.entries', () => {
  it('follows "Who can see entries": editors and admins by default', async () => {
    expect(await factsAs('admin')).toEqual({ entries: true });
    expect(await factsAs('editor')).toEqual({ entries: true });
  });

  it('is false for an editor when only admins may see entries', async () => {
    await entriesRole('admin');
    expect(await factsAs('admin')).toEqual({ entries: true });
    expect(await factsAs('editor')).toEqual({ entries: false });
  });
});
