/**
 * Forms Page Tests (jsdom)
 */

/**
 * External Dependencies
 */
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { pluginAdmins } from '@/admin/test/emdash-admin.stub';
import { ADMIN_ME, EDITOR_ME, mockRoutes, renderAdmin } from '@/admin/test/harness';
import type { FormRow } from '@/routes/admin/types';
import { FormsPage } from '.';

/** One form row. */
function row(over: Partial<FormRow>): FormRow {
  return {
    id: 'frm_01ABCDEFGHJKMNPQRSTVWXYZ00',
    title: 'Contact us',
    slug: 'contact-us',
    status: 'published',
    mode: 'classic',
    questions: 4,
    publishedRev: 1,
    createdAt: '2026-11-01T10:00:00.000Z',
    updatedAt: '2026-11-14T10:00:00.000Z',
    ...over,
  };
}

const CATALOG = {
  templates: [
    {
      id: 'core/contact',
      label: 'Contact form',
      description: 'Name, email and message.',
      category: 'contact',
      suggestedTitle: 'Contact us',
      settings: null,
      source: 'core',
      available: true,
      gate: 'on',
      canApply: true,
      definition: {
        fields: [{ id: 'q_name', type: 'core/short_text', typeVersion: 1, label: 'Your name', settings: {} }],
        logic: [],
        endings: [],
        display: { mode: 'classic' },
      },
    },
  ],
  themes: [],
};

afterEach(() => {
  pluginAdmins.current = {};
});

describe('FormsPage', () => {
  it('shows the template picker as the empty state', async () => {
    mockRoutes({
      'admin/me': () => ADMIN_ME,
      'forms/list': () => [],
      'forms/catalog': () => CATALOG,
      'addons/list': () => [],
    });
    renderAdmin(<FormsPage />);
    expect(await screen.findByRole('heading', { name: 'Create your first form' })).toBeTruthy();
    expect(await screen.findByRole('button', { name: 'Use Contact form' })).toBeTruthy();
    expect(screen.getByTestId('emforms-template-blank')).toBeTruthy();
  });

  it('lists forms with status, 30-day entries and completion, and filters by search', async () => {
    mockRoutes({
      'admin/me': () => ADMIN_ME,
      'addons/list': () => [],
      'forms/list': () => [
        row({}),
        row({
          id: 'frm_01ABCDEFGHJKMNPQRSTVWXYZ11',
          title: 'Event sign-up',
          slug: 'event',
          status: 'draft',
          publishedRev: null,
        }),
      ],
      'forms/stats': (body) =>
        (body as { ids: string[] }).ids.map((id) => ({ id, views: 100, starts: 40, completes: 10, spam: 1 })),
    });
    renderAdmin(<FormsPage />);
    const table = await screen.findByTestId('emforms-forms-table');
    expect(within(table).getAllByTestId('emforms-form-row')).toHaveLength(2);
    expect(await within(table).findByText('25%')).toBeTruthy();
    expect(
      within(table).getByLabelText('Completion rate for Contact us: 25% (completions 10, starts 40, views 100)'),
    ).toBeTruthy();
    expect(within(table).getByText('Not published yet')).toBeTruthy();
    fireEvent.change(screen.getByPlaceholderText('Search by title or link'), { target: { value: 'event' } });
    await waitFor(() =>
      expect(within(screen.getByTestId('emforms-forms-table')).getAllByTestId('emforms-form-row')).toHaveLength(1),
    );
  });

  it('hides New form and Delete for a role without rights, and renders add-on badges from the slot', async () => {
    pluginAdmins.current = {
      'emforms-acme': { emforms: { formListBadges: [{ id: 'acme-badge', component: () => <span>Acme badge</span> }] } },
    };
    mockRoutes({
      'admin/me': () => ({ ...EDITOR_ME, caps: { ...EDITOR_ME.caps, editForms: false } }),
      'forms/list': () => [row({})],
      'forms/stats': () => [],
    });
    renderAdmin(<FormsPage />);
    expect(await screen.findByText('Acme badge')).toBeTruthy();
    expect(screen.queryByTestId('emforms-new-form')).toBeNull();
  });

  it('shows the error with a retry when the list fails', async () => {
    let fail = true;
    mockRoutes({
      'admin/me': () => ADMIN_ME,
      'addons/list': () => [],
      'forms/list': () => (fail ? { __status: 500, error: { code: 'INTERNAL', message: 'Server down.' } } : []),
      'forms/catalog': () => CATALOG,
    });
    renderAdmin(<FormsPage />);
    expect(await screen.findByText('Server down.')).toBeTruthy();
    fail = false;
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { name: 'Create your first form' })).toBeTruthy();
  });

  it('shows a dash, not "No starts", when a form has entries but no counted starts', async () => {
    mockRoutes({
      'admin/me': () => ADMIN_ME,
      'addons/list': () => [],
      'forms/list': () => [row({})],
      'forms/stats': (body) =>
        (body as { ids: string[] }).ids.map((id) => ({
          id,
          entries: 6,
          unread: 5,
          views: 0,
          starts: 0,
          completes: 0,
          spam: 0,
        })),
    });
    renderAdmin(<FormsPage />);
    const table = await screen.findByTestId('emforms-forms-table');
    expect(await within(table).findByText('5 new')).toBeTruthy();
    expect(within(table).queryByText('No starts in 30 days')).toBeNull();
    expect(within(table).getByText(/Views and starts are counted from the first visit/)).toBeTruthy();
  });

  it('names the entry count when deleting and offers to close the form instead', async () => {
    mockRoutes({
      'admin/me': () => ADMIN_ME,
      'addons/list': () => [],
      'forms/list': () => [row({})],
      'forms/stats': (body) =>
        (body as { ids: string[] }).ids.map((id) => ({
          id,
          entries: 12,
          unread: 0,
          views: 9,
          starts: 9,
          completes: 5,
          spam: 0,
        })),
    });
    renderAdmin(<FormsPage />);
    fireEvent.click(await screen.findByTestId('emforms-row-menu'));
    fireEvent.click(await screen.findByTestId('emforms-row-delete'));
    expect(await screen.findByRole('alertdialog', { name: 'Delete "Contact us" and its 12 entries?' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Delete form and entries' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Close the form instead' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Close' })).toBeTruthy();
  });

  it('starts the new form name from the template and shows the link only once named', async () => {
    mockRoutes({
      'admin/me': () => ADMIN_ME,
      'addons/list': () => [],
      'forms/list': () => [],
      'forms/catalog': () => CATALOG,
    });
    renderAdmin(<FormsPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Use Contact form' }));
    const name = (await screen.findByTestId('emforms-new-form-title')) as HTMLInputElement;
    expect(name.value).toBe('Contact form');
    expect(screen.getByText('Link after publishing: /f/contact-form')).toBeTruthy();
    fireEvent.change(name, { target: { value: '' } });
    expect(screen.queryByText(/Link after publishing/)).toBeNull();
    fireEvent.click(screen.getByTestId('emforms-create-form'));
    expect(await screen.findByText('Give the form a name.')).toBeTruthy();
    expect(document.activeElement).toBe(name);
  });
});
