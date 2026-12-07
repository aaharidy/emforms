/**
 * Admin Forms Routes (integration, Node: real EmDash runtime on SQLite)
 */

/**
 * External Dependencies
 */
import { beforeAll, describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { createField } from '@emforms/schema';
import type { FormDetail, FormRow, SaveResult, VersionRow } from '@/routes/admin/types';
import { bootSite, type TestSite } from '../harness';
import { callAdmin } from './admin-routes.fixture';
import { checkForm } from '@/routes/admin/forms/validate';
import { coreTemplates } from '@/routes/admin/forms/catalog';

let site: TestSite;

beforeAll(async () => {
  site = await bootSite();
});

/** Creates a form from the contact template. */
async function contact(title = 'Contact us'): Promise<{ id: string; revision: string }> {
  return callAdmin(site, 'forms/create', { title, template: 'core/contact' });
}

describe('forms/create + forms/list', () => {
  it('copies a schema template, picks unique slugs and lists the form', async () => {
    const a = await contact('Support desk');
    await contact('Support desk');
    const rows = await callAdmin<FormRow[]>(site, 'forms/list', {});
    const mine = rows
      .filter((r) => r.title === 'Support desk')
      .map((r) => r.slug)
      .sort();
    expect(mine).toEqual(['support-desk', 'support-desk-2']);
    expect(rows.find((r) => r.id === a.id)?.status).toBe('draft');
  });

  it('refuses an unknown template with NOT_FOUND', async () => {
    await expect(callAdmin(site, 'forms/create', { title: 'X', template: 'pro/none' })).rejects.toMatchObject({
      code: 'NOT_FOUND',
      status: 404,
    });
  });
});

describe('forms/save-draft', () => {
  it('saves, then refuses a stale revision with DRAFT_CONFLICT', async () => {
    const { id, revision } = await contact('Conflict check');
    const saved = await callAdmin<SaveResult>(site, 'forms/save-draft', { id, revision, title: 'Renamed' });
    expect(saved.revision).not.toBe(revision);
    await expect(callAdmin(site, 'forms/save-draft', { id, revision, title: 'Again' })).rejects.toMatchObject({
      code: 'DRAFT_CONFLICT',
    });
  });

  it('keeps an unfinished jump as a draft but blocks publishing with AT_REQUIRED', async () => {
    const { id, revision } = await contact('Jump check');
    const detail = await callAdmin<FormDetail>(site, 'forms/get', { id });
    const draft = {
      ...detail.doc.draft,
      logic: [{ id: 'r_a', when: { op: 'filled', left: { field: 'q_name' } }, then: [{ jump: 'q_message' }] }],
    };
    const saved = await callAdmin<SaveResult>(site, 'forms/save-draft', { id, revision, draft });
    const err = await callAdmin(site, 'forms/publish', { id, revision: saved.revision }).catch((e: unknown) => e);
    expect(err).toMatchObject({ code: 'VALIDATION_FAILED', status: 422 });
    const codes = (err as { details: { errors: Array<{ code: string; path: string }> } }).details.errors.map(
      (e) => e.code,
    );
    expect(codes).toContain('AT_REQUIRED');
  });

  it('refuses a draft with a reserved field id', async () => {
    const { id, revision } = await contact('Reserved id');
    const detail = await callAdmin<FormDetail>(site, 'forms/get', { id });
    const draft = {
      ...detail.doc.draft,
      fields: [...detail.doc.draft.fields, createField('core/short_text', 'end', 'End')],
    };
    await expect(callAdmin(site, 'forms/save-draft', { id, revision, draft })).rejects.toMatchObject({ status: 422 });
  });
});

describe('forms/publish, versions, set-status, delete', () => {
  it('publishes through the engine, lists the version and closes the form', async () => {
    const { id, revision } = await contact('Publish check');
    const out = await callAdmin<SaveResult>(site, 'forms/publish', { id, revision });
    expect(out.rev).toBe(1);
    const detail = await callAdmin<FormDetail>(site, 'forms/get', { id });
    expect(detail.doc.status).toBe('published');
    expect(detail.unpublishedChanges).toBe(false);
    expect((await callAdmin<VersionRow[]>(site, 'forms/versions', { id }))[0]).toMatchObject({ rev: 1 });
    await callAdmin(site, 'forms/set-status', { id, status: 'closed' });
    expect((await callAdmin<FormDetail>(site, 'forms/get', { id })).doc.status).toBe('closed');
  });

  it('refuses to close a draft and deletes a form with its slug', async () => {
    const { id, revision } = await contact('Delete check');
    await expect(callAdmin(site, 'forms/set-status', { id, status: 'closed' })).rejects.toMatchObject({ status: 422 });
    await callAdmin(site, 'forms/publish', { id, revision });
    expect(await callAdmin(site, 'forms/delete', { id })).toEqual({ removed: 0, done: true });
    expect(await site.run((deps) => deps.repo.forms.idForSlug('delete-check'))).toBeNull();
  });
});

describe('roles and errors', () => {
  it('lets an editor build but not delete, and maps a missing form to NOT_FOUND', async () => {
    const { id } = await contact('Role check');
    await expect(callAdmin(site, 'forms/delete', { id }, 40)).rejects.toMatchObject({
      code: 'FORBIDDEN_ROLE',
      status: 403,
    });
    await expect(callAdmin(site, 'forms/get', { id: `frm_${'Z'.repeat(26)}` }, 40)).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
  });
});

describe('checkForm', () => {
  it('passes every core template in publish mode', () => {
    for (const tpl of coreTemplates())
      expect(checkForm(tpl.definition, tpl.settings ?? ({} as never), 'publish').errors).toEqual([]);
  });
});
