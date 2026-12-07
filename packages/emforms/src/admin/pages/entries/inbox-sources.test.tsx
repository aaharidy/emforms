/**
 * Entries Page: rows from add-on inbox sources (jsdom)
 */

/**
 * External Dependencies
 */
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import type { EntrySectionProps, InboxCellProps } from '@emforms/sdk/admin';
import { pluginAdmins } from '@/admin/test/emdash-admin.stub';
import { entryDoc, FORM_ID, formDetail } from '@/admin/test/fixtures';
import { ADMIN_ME, mockRoutes, renderAdmin } from '@/admin/test/harness';
import type { EntryRow } from '@/routes/admin/types';
import { EntriesPage } from '.';

const ENT = `ent_${'A'.repeat(26)}`;
const PRT = `drf_${'B'.repeat(26)}`;

/** One inbox row. */
function row(id: string, over: Partial<EntryRow> = {}): EntryRow {
  const doc = entryDoc();
  return {
    id,
    status: 'read',
    starred: false,
    createdAt: doc.createdAt,
    spamReason: null,
    possibleDuplicate: false,
    answers: doc.answers,
    fileCount: 0,
    ext: {},
    ...over,
  };
}

/** Props the fake slots saw. */
const seen: { cells: InboxCellProps[]; sections: EntrySectionProps[] } = { cells: [], sections: [] };

/** Fake inbox cell. */
function Cell(props: InboxCellProps) {
  seen.cells.push(props);
  return <span>{props.source ? 'from source' : 'entry'}</span>;
}

/** Fake drawer section. */
function Section(props: EntrySectionProps) {
  seen.sections.push(props);
  return <p>section for {props.source ?? 'entry'}</p>;
}

/** Routes with one entry and one source row. */
function routes() {
  return mockRoutes({
    'admin/me': () => ADMIN_ME,
    'forms/list': () => [
      { id: FORM_ID, title: 'Contact', slug: 'contact', status: 'published', mode: 'classic', questions: 3 },
    ],
    'forms/get': () => formDetail(),
    'entries/counts': () => ({ inbox: 1, spam: 0, trash: 0, unread: 0 }),
    'entries/list': () => ({
      items: [
        row(PRT, { source: { id: 'pro/partials', label: 'Partial' }, ext: { pro: { kind: 'partial' } } }),
        row(ENT),
      ],
      cursor: null,
      hasMore: false,
    }),
    'entries/source-get': () => ({
      id: PRT,
      source: { id: 'pro/partials', label: 'Partial' },
      formId: FORM_ID,
      createdAt: entryDoc().createdAt,
      answers: { q_name: 'Draft Example' },
      definition: formDetail().doc.draft,
    }),
    'entries/update': (b) => ({ updated: (b as { ids: string[] }).ids.length }),
  });
}

afterEach(() => {
  pluginAdmins.current = {};
  seen.cells.length = 0;
  seen.sections.length = 0;
});

describe('inbox source rows', () => {
  it('shows the badge, the same leading cells (a select box that cannot be ticked), no star, and passes `source` to add-on cells', async () => {
    routes();
    pluginAdmins.current = {
      'emforms-pro': { emforms: { inboxColumns: [{ id: 'pro-p', label: 'Progress', component: Cell }] } },
    };
    renderAdmin(<EntriesPage />, `/_emdash/admin/plugins/emforms/entries?form=${FORM_ID}`);
    const table = await screen.findByTestId('emforms-entries-table');
    const [partial, entry] = within(table).getAllByTestId('emforms-entry-row');
    if (!partial || !entry) throw new Error('rows missing');
    expect(within(partial).getByTestId('emforms-source-badge').textContent).toBe('Partial');
    // same leading cells as entries (V3-13); bulk actions cover entries only, so the box is disabled
    const box = within(partial).getByRole('checkbox') as HTMLInputElement;
    expect(box.disabled).toBe(true);
    expect(box.getAttribute('aria-label')).toContain('Partial rows cannot be selected');
    expect(within(partial).queryByRole('button', { name: /Star/ })).toBeNull();
    expect(within(entry).getByRole('checkbox')).toBeTruthy();
    expect(within(partial).getByText('from source')).toBeTruthy();
    expect(seen.cells.find((c) => c.entryId === PRT)).toMatchObject({
      source: 'pro/partials',
      ext: { kind: 'partial' },
    });
  });

  it('select all and bulk actions cover entries only', async () => {
    const calls = routes();
    renderAdmin(<EntriesPage />, `/_emdash/admin/plugins/emforms/entries?form=${FORM_ID}`);
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Select all on this page' }));
    const bar = screen.getByTestId('emforms-bulk-bar');
    expect(within(bar).getByRole('status').textContent).toBe('1 selected');
    fireEvent.click(within(bar).getByTestId('emforms-bulk-spam'));
    await waitFor(() => expect(calls.list.some((c) => c.route === 'entries/update')).toBe(true));
    expect(calls.list.find((c) => c.route === 'entries/update')?.body).toMatchObject({ ids: [ENT] });
  });

  it('opens a source row in the drawer through entries/source-get, without entry actions', async () => {
    const calls = routes();
    pluginAdmins.current = { 'emforms-pro': { emforms: { entrySections: [{ id: 'pro-s', component: Section }] } } };
    renderAdmin(<EntriesPage />, `/_emdash/admin/plugins/emforms/entries?form=${FORM_ID}&entry=${PRT}`);
    const drawer = await screen.findByTestId('emforms-entry-drawer');
    // named by the person's answer like an entry; the source label leads the subtitle
    await waitFor(() => expect(within(drawer).getByRole('heading', { level: 2 }).textContent).toBe('Draft Example'));
    expect(within(drawer).getByText(/^Partial · /)).toBeTruthy();
    expect(within(drawer).getByText('section for pro/partials')).toBeTruthy();
    expect(within(drawer).queryByTestId('emforms-drawer-spam')).toBeNull();
    expect(calls.list.some((c) => c.route === 'entries/get')).toBe(false);
    expect(seen.sections[0]).toMatchObject({ entryId: PRT, formId: FORM_ID, source: 'pro/partials' });
  });
});
