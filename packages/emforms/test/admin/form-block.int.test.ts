/**
 * Form Block Picker (integration, Node: real EmDash runtime on SQLite)
 *
 * The PT block declares a Block Kit select filled from `forms/options`; the editor stores the pick as `node.form`.
 */

/**
 * External Dependencies
 */
import { beforeAll, describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { BLOCK_OPTIONS_ROUTE, PORTABLE_TEXT_BLOCK } from '@/plugin/meta';
import type { FormOption } from '@/routes/admin/forms/service';
import { bootSite, type TestSite } from '../harness';
import { callAdmin, ROUTES } from './admin-routes.fixture';

let site: TestSite;

beforeAll(async () => {
  site = await bootSite();
});

describe('PORTABLE_TEXT_BLOCK', () => {
  it('declares one select stored as `form`, filled by a real admin route', () => {
    expect(PORTABLE_TEXT_BLOCK.fields).toEqual([expect.objectContaining({ type: 'select', action_id: 'form' })]);
    expect(PORTABLE_TEXT_BLOCK.fields?.[0]).toMatchObject({ optionsRoute: BLOCK_OPTIONS_ROUTE });
    expect(ROUTES[BLOCK_OPTIONS_ROUTE]?.methods).toEqual(['POST']);
  });
});

describe('forms/options', () => {
  it('lists published forms first, marks the rest and is open to editors', async () => {
    const draft = await callAdmin<{ id: string }>(site, 'forms/create', {
      title: 'Zeta draft',
      template: 'core/contact',
    });
    const live = await callAdmin<{ id: string; revision: string }>(site, 'forms/create', {
      title: 'Alpha live',
      template: 'core/contact',
    });
    await callAdmin(site, 'forms/publish', { id: live.id, revision: live.revision });
    const out = await callAdmin<{ items: FormOption[] }>(site, BLOCK_OPTIONS_ROUTE, {}, 40);
    expect(out.items[0]).toEqual({ id: live.id, name: 'Alpha live' });
    expect(out.items).toContainEqual({ id: draft.id, name: 'Zeta draft (not published)' });
  });

  it('is not a public route (the editor calls it signed in)', async () => {
    const res = await site.call(BLOCK_OPTIONS_ROUTE, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-emdash-request': '1' },
      body: '{}',
    });
    expect(res.status).toBe(401);
  });
});
