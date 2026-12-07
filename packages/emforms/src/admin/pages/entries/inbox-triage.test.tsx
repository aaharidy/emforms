/**
 * Inbox Triage Tests (jsdom)
 *
 * Default form choice, row click, keyboard shortcuts, the drawer title and the CSV file name.
 */

/**
 * External Dependencies
 */
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { pickDefaultForm } from '@/admin/hooks';
import { entryDoc, FORM_ID, formDetail } from '@/admin/test/fixtures';
import { ADMIN_ME, mockRoutes, renderAdmin } from '@/admin/test/harness';
import type { EntryRow, FormRow } from '@/routes/admin/types';
import { exportFileName } from './components/export-rows';
import { EntriesPage } from '.';

const ID_A = `ent_${'A'.repeat(26)}`;
const ID_B = `ent_${'B'.repeat(26)}`;
const OTHER = 'frm_01ABCDEFGHJKMNPQRSTVWXYZ99';

/** One form row. */
function form(id: string, title: string, over: Partial<FormRow> = {}): FormRow {
  return {
    id,
    title,
    slug: title.toLowerCase(),
    status: 'published',
    mode: 'classic',
    questions: 3,
    publishedRev: 1,
    createdAt: '',
    updatedAt: '',
    ...over,
  };
}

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

/** Routes of the page with two forms; the second has the unread entries. */
function routes(extra: Parameters<typeof mockRoutes>[0] = {}) {
  return mockRoutes({
    'admin/me': () => ADMIN_ME,
    'forms/list': () => [form(OTHER, 'Event sign-up'), form(FORM_ID, 'Contact')],
    'forms/stats': (b) =>
      (b as { ids: string[] }).ids.map((id) => ({
        id,
        entries: id === FORM_ID ? 2 : 0,
        unread: id === FORM_ID ? 1 : 0,
        views: 0,
        starts: 0,
        completes: 0,
        spam: 0,
      })),
    'forms/get': () => formDetail(),
    'entries/counts': () => ({ inbox: 2, spam: 0, trash: 0 }),
    'entries/list': () => ({ items: [row(ID_A), row(ID_B, { status: 'read' })], cursor: null, hasMore: false }),
    'entries/get': () => ({ id: ID_A, entry: entryDoc(), definition: formDetail().doc.draft, deliveries: [] }),
    ...extra,
  });
}

afterEach(() => {
  window.localStorage.clear();
});

describe('pickDefaultForm', () => {
  it('prefers the remembered form, then the most unread, then the first published', () => {
    const forms = [form('a', 'A', { publishedRev: null }), form('b', 'B'), form('c', 'C')];
    const stats = new Map([
      ['b', { id: 'b', entries: 4, unread: 0, views: 0, starts: 0, completes: 0, spam: 0 }],
      ['c', { id: 'c', entries: 2, unread: 2, views: 0, starts: 0, completes: 0, spam: 0 }],
    ]);
    expect(pickDefaultForm(forms, stats, 'a')).toBe('a');
    expect(pickDefaultForm(forms, stats, 'gone')).toBe('c');
    expect(pickDefaultForm(forms, new Map(), null)).toBe('b');
    expect(pickDefaultForm([], stats, null)).toBeNull();
  });
});

describe('Entries triage', () => {
  it('opens on the form with unread entries, not the first in the list', async () => {
    routes();
    renderAdmin(<EntriesPage />, '/_emdash/admin/plugins/emforms/entries');
    await waitFor(() => expect(new URLSearchParams(window.location.search).get('form')).toBe(FORM_ID));
    expect(await screen.findByTestId('emforms-entries-table')).toBeTruthy();
  });

  it('opens an entry on a row click, titled with its first answer and its place in the list', async () => {
    routes();
    renderAdmin(<EntriesPage />, `/_emdash/admin/plugins/emforms/entries?form=${FORM_ID}`);
    const table = await screen.findByTestId('emforms-entries-table');
    fireEvent.click(within(table).getAllByText('Sales')[0] as HTMLElement);
    await waitFor(() => expect(new URLSearchParams(window.location.search).get('entry')).toBe(ID_A));
    const drawer = await screen.findByTestId('emforms-entry-drawer');
    expect(await within(drawer).findByRole('heading', { name: 'Lena Example' })).toBeTruthy();
    expect(within(drawer).getByText(/Contact · .* · 1 of 2/)).toBeTruthy();
  });

  it('moves with j, opens with Enter and selects with x', async () => {
    routes();
    renderAdmin(<EntriesPage />, `/_emdash/admin/plugins/emforms/entries?form=${FORM_ID}`);
    await screen.findByTestId('emforms-entries-table');
    fireEvent.keyDown(document.body, { key: 'j' });
    expect((document.activeElement as HTMLElement).getAttribute('data-entry-id')).toBe(ID_A);
    fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'j' });
    expect((document.activeElement as HTMLElement).getAttribute('data-entry-id')).toBe(ID_B);
    fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'x' });
    expect(await screen.findByTestId('emforms-bulk-bar')).toBeTruthy();
    fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByTestId('emforms-bulk-bar')).toBeNull());
    (document.querySelector(`tr[data-entry-id="${ID_B}"]`) as HTMLElement).focus();
    fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'Enter' });
    await waitFor(() => expect(new URLSearchParams(window.location.search).get('entry')).toBe(ID_B));
  });

  it('Esc closes the drawer when focus fell out of it (Safari does not focus a clicked button)', async () => {
    routes();
    renderAdmin(<EntriesPage />, `/_emdash/admin/plugins/emforms/entries?form=${FORM_ID}&entry=${ID_B}`);
    await screen.findByTestId('emforms-entry-drawer');
    (document.activeElement as HTMLElement | null)?.blur();
    fireEvent.keyDown(document.body, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByTestId('emforms-entry-drawer')).toBeNull());
  });

  it('drawer keys work as the ? list says: j/k move, s stars, from a button or the panel', async () => {
    const calls = routes({ 'entries/update': () => ({ updated: 1 }) });
    renderAdmin(<EntriesPage />, `/_emdash/admin/plugins/emforms/entries?form=${FORM_ID}&entry=${ID_A}`);
    const drawer = await screen.findByTestId('emforms-entry-drawer');
    await within(drawer).findByRole('heading', { name: 'Lena Example' });
    fireEvent.keyDown(within(drawer).getByRole('button', { name: /Close/ }), { key: 'j' });
    await waitFor(() => expect(new URLSearchParams(window.location.search).get('entry')).toBe(ID_B));
    fireEvent.keyDown(document.body, { key: 'k' });
    await waitFor(() => expect(new URLSearchParams(window.location.search).get('entry')).toBe(ID_A));
    await within(screen.getByTestId('emforms-entry-drawer')).findByRole('heading', { name: 'Lena Example' });
    fireEvent.keyDown(screen.getByTestId('emforms-entry-drawer'), { key: 's' });
    await waitFor(() =>
      expect(calls.list.some((c) => c.route === 'entries/update' && JSON.stringify(c.body).includes('star'))).toBe(
        true,
      ),
    );
  });

  it('Shift+click selects the range including the clicked row', async () => {
    routes();
    renderAdmin(<EntriesPage />, `/_emdash/admin/plugins/emforms/entries?form=${FORM_ID}`);
    const table = await screen.findByTestId('emforms-entries-table');
    const boxes = within(table).getAllByRole('checkbox').slice(1) as HTMLInputElement[];
    fireEvent.click(boxes[0] as HTMLInputElement);
    fireEvent.click(boxes[1] as HTMLInputElement, { shiftKey: true });
    await waitFor(() => expect(boxes.every((b) => b.checked)).toBe(true));
  });

  it('list keys stay off while a page control outside the rows has focus', async () => {
    const calls = routes({ 'entries/update': () => ({ updated: 1 }) });
    renderAdmin(<EntriesPage />, `/_emdash/admin/plugins/emforms/entries?form=${FORM_ID}`);
    await screen.findByTestId('emforms-entries-table');
    const outside = document.createElement('button');
    document.body.append(outside);
    outside.focus();
    fireEvent.keyDown(outside, { key: 'e' });
    fireEvent.keyDown(outside, { key: 'j' });
    expect(document.activeElement).toBe(outside);
    expect(calls.list.some((c) => c.route === 'entries/update')).toBe(false);
    outside.remove();
  });

  it('lists the shortcuts on ?', async () => {
    routes();
    renderAdmin(<EntriesPage />, `/_emdash/admin/plugins/emforms/entries?form=${FORM_ID}`);
    await screen.findByTestId('emforms-entries-table');
    fireEvent.keyDown(document.body, { key: '?' });
    expect(await screen.findByRole('dialog', { name: 'Keyboard shortcuts' })).toBeTruthy();
  });

  it('shows "2 entries" without pager buttons when everything fits on one page', async () => {
    routes();
    renderAdmin(<EntriesPage />, `/_emdash/admin/plugins/emforms/entries?form=${FORM_ID}`);
    expect(await screen.findByText('2 entries')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Next' })).toBeNull();
  });

  it('names the CSV after the form and the day, without stray dashes', () => {
    expect(exportFileName('Contact (e2e)', new Date('2026-11-16T10:00:00Z'))).toBe('contact-e2e-2026-11-16.csv');
    expect(exportFileName('', new Date('2026-11-16T10:00:00Z'))).toBe('entries-2026-11-16.csv');
  });
});
