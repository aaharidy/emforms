/**
 * Default Team Notification (integration, Node: real EmDash runtime on SQLite)
 *
 * New forms email each entry to the person who made them, when that person may read entries.
 */

/**
 * External Dependencies
 */
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import type { FormDetail } from '@/routes/admin/types';
import { SETTINGS_KEY } from '@/routes/admin/shared/settings';
import { bootSite, type TestSite } from '../harness';
import { callAdmin } from './admin-routes.fixture';

let site: TestSite;

beforeAll(async () => {
  site = await bootSite();
});

afterEach(async () => {
  await site.run(async (_d, ctx) => ctx.kv.set(SETTINGS_KEY, {}));
});

/** Creates a form with a role and returns its stored notify rules. */
async function notifyOf(input: { title: string; template: string | null }, role = 50) {
  const { id } = await callAdmin<{ id: string }>(site, 'forms/create', input, role);
  return (await callAdmin<FormDetail>(site, 'forms/get', { id })).doc.settings.notify;
}

describe('forms/create default team notification', () => {
  it('is on for a blank form', async () => {
    expect(await notifyOf({ title: 'Blank one', template: null })).toEqual([
      { to: ['admin@example.test'], subject: 'New entry: Blank one', includeAnswers: true },
    ]);
  });

  it('is on for a template form', async () => {
    expect(await notifyOf({ title: 'Support desk', template: 'core/contact' })).toEqual([
      { to: ['admin@example.test'], subject: 'New entry: Support desk', includeAnswers: true },
    ]);
  });

  it('is off when the maker may not read entries', async () => {
    await site.run(async (_d, ctx) => ctx.kv.set(SETTINGS_KEY, { general: { entriesRole: 'admin' } }));
    expect(await notifyOf({ title: 'Editor form', template: null }, 40)).toEqual([]);
  });

  it('keeps the source rules on duplicate', async () => {
    const { id } = await callAdmin<{ id: string }>(site, 'forms/create', { title: 'Original', template: null });
    const copy = await callAdmin<{ id: string }>(site, 'forms/duplicate', { id });
    const doc = (await callAdmin<FormDetail>(site, 'forms/get', { id: copy.id })).doc;
    expect(doc.settings.notify[0]?.subject).toBe('New entry: Original');
  });
});
