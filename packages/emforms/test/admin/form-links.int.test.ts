/**
 * Form Link Redirects (integration, Node: real EmDash runtime on SQLite with the `redirects:write` capability)
 */

/**
 * External Dependencies
 */
import { beforeAll, describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import type { SaveResult } from '@/routes/admin/types';
import { createLinkRedirects, LINK_REDIRECT_GROUP } from '@/routes/admin/shared/link-redirects';
import { bootSite, type TestSite } from '../harness';
import { callAdmin } from './admin-routes.fixture';

let site: TestSite;

beforeAll(async () => {
  site = await bootSite();
});

/** Our redirect rows as `source -> destination (type)`. */
async function rules(): Promise<string[]> {
  return site.run(async (_deps, ctx) => {
    const res = await ctx.redirects?.list({ group: LINK_REDIRECT_GROUP, limit: 100 });
    return (res?.items ?? []).map((r) => `${r.source} -> ${r.destination} (${r.type})`).sort();
  });
}

/** A published form; returns its id and current revision. */
async function liveForm(title: string): Promise<{ id: string; revision: string }> {
  const made = await callAdmin<{ id: string; revision: string }>(site, 'forms/create', {
    title,
    template: 'core/contact',
  });
  const out = await callAdmin<SaveResult>(site, 'forms/publish', { id: made.id, revision: made.revision });
  return { id: made.id, revision: out.revision };
}

/** Changes the link of a form. */
async function rename(form: { id: string; revision: string }, slug: string): Promise<void> {
  const out = await callAdmin<SaveResult>(site, 'forms/save-draft', { id: form.id, revision: form.revision, slug });
  form.revision = out.revision;
}

describe('Change link on a live form', () => {
  it('forwards the old link, flattens chains and frees a link that comes back', async () => {
    const form = await liveForm('Links one');
    await rename(form, 'links-two');
    expect(await rules()).toEqual(['/f/links-one -> /f/links-two (302)']);
    await rename(form, 'links-three');
    expect(await rules()).toEqual(['/f/links-one -> /f/links-three (302)', '/f/links-two -> /f/links-three (302)']);
    await rename(form, 'links-one');
    expect(await rules()).toEqual(['/f/links-three -> /f/links-one (302)', '/f/links-two -> /f/links-one (302)']);
  });

  it('adds no redirect for a form that was never published', async () => {
    const before = await rules();
    const made = await callAdmin<{ id: string; revision: string }>(site, 'forms/create', {
      title: 'Never live',
      template: 'core/contact',
    });
    await rename(made, 'never-live-2');
    expect(await rules()).toEqual(before);
  });

  it('removes the redirect when another form publishes on the old link, and on delete', async () => {
    const form = await liveForm('Moving desk');
    await rename(form, 'moving-desk-new');
    expect(await rules()).toContain('/f/moving-desk -> /f/moving-desk-new (302)');
    const other = await callAdmin<{ id: string; revision: string }>(site, 'forms/create', {
      title: 'Other',
      template: 'core/contact',
    });
    await rename(other, 'moving-desk');
    await callAdmin(site, 'forms/publish', { id: other.id, revision: other.revision });
    expect(await rules()).not.toContain('/f/moving-desk -> /f/moving-desk-new (302)');
    await rename(form, 'moving-desk-final');
    expect(await rules()).toContain('/f/moving-desk-new -> /f/moving-desk-final (302)');
    await callAdmin(site, 'forms/delete', { id: form.id });
    expect((await rules()).filter((r) => r.includes('moving-desk-final'))).toEqual([]);
  });
});

describe('createLinkRedirects', () => {
  it('is a no-op without the capability and logs instead of throwing', async () => {
    const warnings: string[] = [];
    const none = createLinkRedirects({});
    await expect(none.move('a-a', 'b-b')).resolves.toBeUndefined();
    const broken = createLinkRedirects({
      redirects: {
        list: () => Promise.reject(Object.assign(new Error('down'), { code: 'DB' })),
        get: () => Promise.resolve(null),
        create: () => Promise.reject(new Error('no')),
        update: () => Promise.reject(new Error('no')),
        delete: () => Promise.reject(new Error('no')),
      },
      log: { warn: (m: string, d?: unknown) => warnings.push(`${m} ${JSON.stringify(d)}`) },
    });
    await expect(broken.move('a-a', 'b-b')).resolves.toBeUndefined();
    expect(warnings).toEqual(['form link redirect failed {"what":"move","code":"DB"}']);
  });
});
