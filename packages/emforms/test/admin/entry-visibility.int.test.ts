/**
 * Entry Visibility = Admin (Node, real EmDash runtime)
 *
 * With Settings → "Who may see entries: admins", an editor may still build forms, but may not change what sends
 * entry data out (notification rules, integration uses). Same 403 `FORBIDDEN_ROLE` as the entries routes.
 */

/**
 * External Dependencies
 */
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import type { FormDetail, SaveResult } from '@/routes/admin/types';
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

/** Sets who may see entries. */
async function entriesRole(role: 'editor' | 'admin'): Promise<void> {
  await site.run(async (_d, ctx) => ctx.kv.set(SETTINGS_KEY, { general: { entriesRole: role } }));
}

/** Creates a form as admin; returns id, revision and the stored doc. */
async function newForm(title: string) {
  const { id, revision } = await callAdmin<{ id: string; revision: string }>(site, 'forms/create', {
    title,
    template: 'core/contact',
  });
  const detail = await callAdmin<FormDetail>(site, 'forms/get', { id });
  return { id, revision, doc: detail.doc };
}

const RULE = { to: ['me@example.test'], subject: 'Copy', includeAnswers: true };

describe('forms/save-draft when only admins may see entries', () => {
  it('refuses an editor who adds a notification rule', async () => {
    const { id, revision, doc } = await newForm('Notify lock');
    await entriesRole('admin');
    const settings = { ...doc.settings, notify: [...doc.settings.notify, RULE] };
    await expect(callAdmin(site, 'forms/save-draft', { id, revision, settings }, 40)).rejects.toMatchObject({
      code: 'FORBIDDEN_ROLE',
      status: 403,
    });
  });

  it('refuses an editor who adds an integration use', async () => {
    const { id, revision, doc } = await newForm('Integration lock');
    await entriesRole('admin');
    const use = { id: 'use_x', integration: 'core/webhook', connectionId: null, action: 'send', enabled: true };
    const settings = { ...doc.settings, integrations: [use] };
    await expect(callAdmin(site, 'forms/save-draft', { id, revision, settings }, 40)).rejects.toMatchObject({
      code: 'FORBIDDEN_ROLE',
      status: 403,
    });
  });

  it('still lets that editor save other settings and the draft (notify rules unchanged)', async () => {
    const { id, revision, doc } = await newForm('Editor still builds');
    await entriesRole('admin');
    const settings = { ...doc.settings, retentionDays: 90 };
    const out = await callAdmin<SaveResult>(site, 'forms/save-draft', { id, revision, settings, title: 'Renamed' }, 40);
    expect(out.revision).toBeTruthy();
  });

  it('lets editors change notification rules when editors may see entries', async () => {
    const { id, revision, doc } = await newForm('Editor allowed');
    await entriesRole('editor');
    const settings = { ...doc.settings, notify: [RULE] };
    const out = await callAdmin<SaveResult>(site, 'forms/save-draft', { id, revision, settings }, 40);
    expect(out.revision).toBeTruthy();
  });
});
