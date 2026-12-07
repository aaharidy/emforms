/**
 * Import Page Tests (jsdom)
 */

/**
 * External Dependencies
 */
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import type { FormReport } from '@/import';
import { mockRoutes, renderAdmin } from '@/admin/test/harness';
import { ImportPage } from '.';

/** Official plugin routes as the mock sees them (full path; ours drop the prefix). */
const OFFICIAL = '/_emdash/api/plugins/emdash-forms';

/** A dry-run report for one form. */
function report(over: Partial<FormReport> = {}): FormReport {
  return {
    sourceId: 'src1',
    name: 'Contact us',
    sourceSlug: 'contact',
    slug: 'contact',
    entries: 2,
    importedAs: null,
    ok: true,
    fields: [{ name: 'email', label: 'Email', from: 'email', to: 'core/email', id: 'email', notes: [] }],
    notes: [{ level: 'drop', about: 'settings.digest', message: 'Daily digests are not in emforms.' }],
    ...over,
  };
}

describe('ImportPage', () => {
  it('shows the dry run, then imports the form and its entries in batches', async () => {
    const calls = mockRoutes({
      [`${OFFICIAL}/forms/list`]: () => ({ items: [{ id: 'src1', name: 'Contact us' }], hasMore: false }),
      'import/official/dry-run': () => ({ forms: [report()], unreadable: 0 }),
      'import/official/form': () => ({ formId: 'frm_01JD0000000000000000000000', created: true, slug: 'contact' }),
      [`${OFFICIAL}/submissions/list`]: () => ({ items: [{ id: 's1' }, { id: 's2' }], hasMore: false }),
      'import/official/entries': (body) => ({
        imported: (body as { submissions: unknown[] }).submissions.length,
        duplicates: 0,
        filesLeft: 0,
        unmapped: 0,
        notesDropped: 0,
      }),
    });
    renderAdmin(<ImportPage />, '/_emdash/admin/plugins/emforms/import');
    expect(await screen.findByText('Daily digests are not in emforms.')).toBeTruthy();
    fireEvent.click(screen.getByTestId('emforms-import-run'));
    expect(await screen.findByText(/“Contact us”: draft created, 2 entries copied/)).toBeTruthy();
    expect(calls.list.find((c) => c.route === 'import/official/form')?.body).toMatchObject({ withEntries: true });
    expect(screen.getByRole('link', { name: 'Open the draft' }).getAttribute('href')).toContain('edit?form=frm_');
  });

  it('says when EmDash Forms is not turned on', async () => {
    mockRoutes({});
    renderAdmin(<ImportPage />, '/_emdash/admin/plugins/emforms/import');
    expect(await screen.findByText('EmDash Forms isn’t turned on')).toBeTruthy();
  });

  it('tells editors that importing is for Admins', async () => {
    mockRoutes({
      [`${OFFICIAL}/forms/list`]: () => ({ items: [] }),
      'import/official/dry-run': () => ({ __status: 403, error: { code: 'FORBIDDEN_ROLE', message: 'no' } }),
    });
    renderAdmin(<ImportPage />, '/_emdash/admin/plugins/emforms/import');
    expect(await screen.findByText('Importing is for Admins')).toBeTruthy();
  });

  it('cannot pick a form that would not import, and leaves earlier imports unpicked', async () => {
    mockRoutes({
      [`${OFFICIAL}/forms/list`]: () => ({ items: [{ id: 'a' }, { id: 'b' }] }),
      'import/official/dry-run': () => ({
        forms: [
          report({ sourceId: 'a', name: 'Broken', ok: false }),
          report({ sourceId: 'b', name: 'Old', importedAs: 'frm_x' }),
        ],
        unreadable: 0,
      }),
    });
    renderAdmin(<ImportPage />, '/_emdash/admin/plugins/emforms/import');
    expect(await screen.findByText('Can’t be imported')).toBeTruthy();
    await waitFor(() => expect(screen.getByTestId('emforms-import-run').textContent).toBe('Import 0 form(s)'));
    expect(screen.getByText('Imported before')).toBeTruthy();
  });
});
