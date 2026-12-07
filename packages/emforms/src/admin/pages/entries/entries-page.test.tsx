/**
 * Entries Page Tests (jsdom)
 */

/**
 * External Dependencies
 */
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { entryDoc, FORM_ID, formDetail } from '@/admin/test/fixtures';
import { ADMIN_ME, EDITOR_ME, mockRoutes, renderAdmin } from '@/admin/test/harness';
import type { EntryRow } from '@/routes/admin/types';
import { EntriesPage } from '.';
import { buildRows, removedQuestions } from './components/export-dialog';

/** One inbox row. */
function row(id: string, over: Partial<EntryRow> = {}): EntryRow {
  const doc = entryDoc();
  return {
    id,
    status: doc.status,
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

const ID_A = `ent_${'A'.repeat(26)}`;
const ID_B = `ent_${'B'.repeat(26)}`;

/** Base routes of the page. */
function routes(extra: Parameters<typeof mockRoutes>[0] = {}) {
  return mockRoutes({
    'admin/me': () => ADMIN_ME,
    'forms/list': () => [
      {
        id: FORM_ID,
        title: 'Contact',
        slug: 'contact',
        status: 'published',
        mode: 'classic',
        questions: 3,
        publishedRev: 1,
        createdAt: '',
        updatedAt: '',
      },
    ],
    'forms/get': () => formDetail(),
    'entries/counts': () => ({ inbox: 2, spam: 1 }),
    'entries/list': () => ({
      items: [row(ID_A, { possibleDuplicate: true }), row(ID_B, { status: 'read' })],
      cursor: null,
      hasMore: false,
    }),
    ...extra,
  });
}

describe('EntriesPage', () => {
  it('shows answers as text with spine columns, unread state and the duplicate badge', async () => {
    routes();
    renderAdmin(<EntriesPage />, `/_emdash/admin/plugins/emforms/entries?form=${FORM_ID}`);
    const table = await screen.findByTestId('emforms-entries-table');
    expect(within(table).getAllByText('Lena Example')).toHaveLength(2);
    expect(within(table).getAllByText('Sales')).toHaveLength(2);
    expect(within(table).getByText('Possible duplicate')).toBeTruthy();
    expect(within(table).getAllByText('Unread')).toHaveLength(1);
    expect(screen.getByTestId('emforms-folder-inbox').textContent).toContain('2');
  });

  it('selects all rows, announces the count and marks them as spam in one call', async () => {
    const calls = routes({ 'entries/update': (b) => ({ updated: (b as { ids: string[] }).ids.length }) });
    renderAdmin(<EntriesPage />, `/_emdash/admin/plugins/emforms/entries?form=${FORM_ID}`);
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Select all on this page' }));
    const bar = screen.getByTestId('emforms-bulk-bar');
    expect(within(bar).getByRole('status').textContent).toBe('2 selected');
    fireEvent.click(within(bar).getByTestId('emforms-bulk-spam'));
    await waitFor(() => expect(calls.list.some((c) => c.route === 'entries/update')).toBe(true));
    expect(calls.list.find((c) => c.route === 'entries/update')?.body).toMatchObject({
      ids: [ID_A, ID_B],
      action: 'spam',
    });
    await waitFor(() => expect(screen.getByTestId('emforms-entries-status').textContent).toBe('2 moved to spam.'));
    expect(await screen.findByRole('button', { name: 'Undo' })).toBeTruthy();
  });

  it('keeps focus on the page when a bulk action or Clear selection closes the bulk bar (WCAG 2.4.3)', async () => {
    routes({ 'entries/update': (b) => ({ updated: (b as { ids: string[] }).ids.length }) });
    renderAdmin(<EntriesPage />, `/_emdash/admin/plugins/emforms/entries?form=${FORM_ID}`);
    const all = await screen.findByRole('checkbox', { name: 'Select all on this page' });
    for (const testId of ['emforms-bulk-spam', 'emforms-bulk-clear']) {
      fireEvent.click(all);
      const button = within(screen.getByTestId('emforms-bulk-bar')).getByTestId(testId);
      button.focus();
      fireEvent.click(button);
      await waitFor(() =>
        expect(document.activeElement).toBe(screen.getByRole('checkbox', { name: 'Select all on this page' })),
      );
    }
  });

  it('opens the drawer with answers on the spine and closes on Escape', async () => {
    routes({
      'entries/get': () => ({ id: ID_A, entry: entryDoc(), definition: formDetail().doc.draft, deliveries: [] }),
      'entries/update': () => ({ updated: 0 }),
    });
    renderAdmin(<EntriesPage />, `/_emdash/admin/plugins/emforms/entries?form=${FORM_ID}&entry=${ID_A}`);
    const drawer = await screen.findByTestId('emforms-entry-drawer');
    expect(await within(drawer).findByText('lena@example.test')).toBeTruthy();
    expect(drawer.getAttribute('role')).toBe('dialog');
    fireEvent.keyDown(drawer, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByTestId('emforms-entry-drawer')).toBeNull());
  });

  it('tells a role without entry access why the inbox is hidden', async () => {
    mockRoutes({ 'admin/me': () => EDITOR_ME, 'forms/list': () => [] });
    renderAdmin(<EntriesPage />, '/_emdash/admin/plugins/emforms/entries');
    expect(await screen.findByText('Your role cannot see entries')).toBeTruthy();
  });
});

describe('buildRows (CSV)', () => {
  it('writes question headers with spine numbers and answers as text', () => {
    const fields = formDetail().doc.draft.fields;
    const rows = buildRows(
      [{ id: ID_A, doc: entryDoc({ answers: { q_name: '=HYPERLINK("x")', q_topic: 'o_help' } }) }],
      fields,
      false,
    );
    expect(rows[0]).toEqual(['01 Your name', '02 Email', '03 Topic']);
    expect(rows[1]).toEqual(['=HYPERLINK("x")', '', 'Help']);
  });

  it('keeps answers to questions removed in a later version (labels from the version answered)', async () => {
    const fields = formDetail().doc.draft.fields;
    const old = { id: 'q_phone', type: 'core/phone', typeVersion: 1, label: 'Phone', settings: {} } as const;
    const rows = [{ id: ID_A, doc: entryDoc({ answers: { q_name: 'Ada', q_phone: '+20 100 555' } }) }];
    const seen: string[] = [];
    const removed = await removedQuestions(rows, fields, async (id) => {
      seen.push(id);
      return [...fields, old];
    });
    expect(seen).toEqual([ID_A]);
    expect(removed.map((f) => [f.id, f.label])).toEqual([['q_phone', 'Phone (removed)']]);
    const csv = buildRows(rows, [...fields, ...removed], false, fields);
    expect(csv[0]?.at(-1)).toBe('Phone (removed)');
    expect(csv[1]?.at(-1)).toBe('+20 100 555');
  });
});
