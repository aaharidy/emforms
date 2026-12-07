/**
 * Builder Saves Run settings.validate (integration, Node: real EmDash runtime on SQLite)
 *
 * `forms/save-draft` and `forms/publish` ask every add-on's `settings.validate` hook; issues refuse the call with
 * `INVALID_SETTINGS` (422) and paths from the input root (`settings.ext.<addonId>.<path>`).
 */

/**
 * External Dependencies
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import type { FormDetail, SaveResult } from '@/routes/admin/types';
import { bootSite, type TestSite } from '../harness';
import { registerSeamAddon, unregisterSeamAddon } from '../seam-addon';
import { callAdmin } from './admin-routes.fixture';

let site: TestSite;

beforeAll(async () => {
  registerSeamAddon();
  site = await bootSite();
});

afterAll(() => unregisterSeamAddon());

/** Creates a contact form and returns its detail. */
async function newForm(): Promise<FormDetail> {
  const { id } = await callAdmin<{ id: string }>(site, 'forms/create', { title: 'Hooks', template: 'core/contact' });
  return callAdmin<FormDetail>(site, 'forms/get', { id });
}

describe('forms/save-draft + settings.validate', () => {
  it('refuses bad add-on settings with INVALID_SETTINGS and the full path, and stores nothing', async () => {
    const form = await newForm();
    const settings = { ...form.doc.settings, ext: { seamtest: { limit: -1 } } };
    const err = await callAdmin(site, 'forms/save-draft', { id: form.id, revision: form.revision, settings }).catch(
      (e: unknown) => e,
    );
    expect(err).toMatchObject({
      code: 'INVALID_SETTINGS',
      status: 422,
      details: { errors: [{ path: 'settings.ext.seamtest.limit', code: 'INVALID' }] },
    });
    const after = await callAdmin<FormDetail>(site, 'forms/get', { id: form.id });
    expect(after.doc.settings.ext?.seamtest).toBeUndefined();
  });

  it('saves good add-on settings', async () => {
    const form = await newForm();
    const settings = { ...form.doc.settings, ext: { seamtest: { limit: 5 } } };
    const out = await callAdmin<SaveResult>(site, 'forms/save-draft', {
      id: form.id,
      revision: form.revision,
      settings,
    });
    expect(out.revision).not.toBe(form.revision);
  });
});

describe('forms/publish + settings.validate', () => {
  it('refuses to publish while stored add-on settings are bad', async () => {
    const form = await newForm();
    // stored straight through the repo, as an older version could have saved it
    await site.run(async (deps) => {
      const doc = await deps.repo.forms.get(form.id);
      if (!doc) throw new Error('missing');
      doc.settings = { ...doc.settings, ext: { seamtest: { limit: 0 } } };
      const v = await deps.repo.forms.getVersioned(form.id);
      await deps.repo.forms.save(form.id, doc, v?.revision ?? null);
    });
    const fresh = await callAdmin<FormDetail>(site, 'forms/get', { id: form.id });
    const err = await callAdmin(site, 'forms/publish', { id: form.id, revision: fresh.revision }).catch(
      (e: unknown) => e,
    );
    expect(err).toMatchObject({ code: 'INVALID_SETTINGS', status: 422 });
  });
});
