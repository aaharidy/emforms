/**
 * Builder Flow Tests (jsdom): save states, no lost edits, notification drafts, publish blocking, delete + Undo,
 * leave guard, first run.
 */

/**
 * External Dependencies
 */
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

/**
 * Internal Dependencies
 */
import { FORM_ID, formDetail } from '@/admin/test/fixtures';
import { ADMIN_ME, type Calls, mockRoutes, renderAdmin } from '@/admin/test/harness';
import { BuilderPage } from '.';

/** A good save answer. */
const SAVED = () => ({ revision: '2', updatedAt: '2026-11-16T10:00:00.000Z' });

/** Opens the builder and waits for `ready`. */
async function openBuilder(extra: Parameters<typeof mockRoutes>[0] = {}, tab = '', ready = 'emforms-builder') {
  const calls = mockRoutes({
    'admin/me': () => ADMIN_ME,
    'forms/get': () => formDetail(),
    'forms/catalog': () => ({ templates: [], themes: [] }),
    'forms/deliveries': () => [],
    'forms/save-draft': SAVED,
    ...extra,
  });
  const view = renderAdmin(<BuilderPage />, `/_emdash/admin/plugins/emforms/edit?form=${FORM_ID}${tab}`);
  await screen.findByTestId(ready);
  return { calls, view };
}

/** Bodies sent to save-draft. */
function saves(calls: Calls): Array<{ draft: { fields: Array<{ label: string }> }; settings: { notify: unknown[] } }> {
  return calls.list.filter((c) => c.route === 'forms/save-draft').map((c) => c.body as never);
}

afterEach(() => {
  vi.useRealTimers();
});

describe('save state', () => {
  it('stays neutral while typing ("Saving…", no warning) and saves after 1 s', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { calls } = await openBuilder({}, '', 'emforms-field-label');
    fireEvent.change(screen.getByTestId('emforms-field-label'), { target: { value: 'Full name' } });
    const badge = screen.getByTestId('emforms-save-state');
    expect(badge.dataset.state).toBe('unsaved');
    expect(badge.textContent).toBe('Saving…');
    expect(badge.getAttribute('role')).toBe('status');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1100);
    });
    await waitFor(() => expect(screen.getByTestId('emforms-save-state').dataset.state).toBe('saved'));
    expect(saves(calls)[0]?.draft.fields[0]?.label).toBe('Full name');
  });

  it('sends a pending change when the builder closes before the timer (no lost edits)', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { calls, view } = await openBuilder({}, '', 'emforms-field-label');
    fireEvent.change(screen.getByTestId('emforms-field-label'), { target: { value: 'Name, please' } });
    expect(saves(calls)).toHaveLength(0);
    view.unmount();
    await waitFor(() => expect(saves(calls)).toHaveLength(1));
    expect(saves(calls)[0]?.draft.fields[0]?.label).toBe('Name, please');
  });

  it('shows where a refused save must be fixed, on one line, with a link', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await openBuilder(
      {
        'forms/save-draft': () => ({
          __status: 422,
          error: {
            code: 'VALIDATION_FAILED',
            message: 'Too small: expected array to have >=1 items',
            details: { errors: [{ path: 'settings.notify.0.subject', code: 'too_small', message: 'Too short' }] },
          },
        }),
      },
      '',
      'emforms-field-label',
    );
    fireEvent.change(screen.getByTestId('emforms-field-label'), { target: { value: 'X' } });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1100);
    });
    const badge = await screen.findByText("Couldn't save: check Notification 1.");
    const box = badge.closest('[data-state="error"]') as HTMLElement;
    expect(box.textContent).not.toContain('expected array');
    expect(within(box).getByRole('link', { name: 'Fix it' }).getAttribute('href')).toContain('tab=settings');
  });

  it('holds back only the piece the server refuses and saves every other edit', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let n = 0;
    const { calls } = await openBuilder(
      {
        'forms/save-draft': (b) => {
          // count only this test's saves (an earlier test may still flush on unmount)
          if (!JSON.stringify(b).includes('Kept edit')) return SAVED();
          n += 1;
          if (n > 1) return SAVED();
          return {
            __status: 422,
            error: {
              code: 'INVALID_SETTINGS',
              message: 'Closes must be after Opens.',
              details: { errors: [{ path: 'settings.retentionDays', code: 'X', message: 'Pick 1 day or more.' }] },
            },
          };
        },
      },
      '',
      'emforms-field-label',
    );
    fireEvent.change(screen.getByTestId('emforms-field-label'), { target: { value: 'Kept edit' } });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1100);
    });
    await waitFor(() => expect(screen.getByTestId('emforms-save-state').dataset.state).toBe('held'));
    const badge = screen.getByTestId('emforms-save-state');
    expect(badge.textContent).toContain('Saved, except Settings');
    expect(badge.getAttribute('title')).toContain('Pick 1 day or more.');
    expect(badge.getAttribute('title')).not.toContain('retentionDays');
    const mine = saves(calls).filter((b) => JSON.stringify(b).includes('Kept edit'));
    expect(mine).toHaveLength(2);
    expect(mine[1]?.draft.fields[0]?.label).toBe('Kept edit');
  });

  it('asks before leaving with changes the server refused', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await openBuilder(
      { 'forms/save-draft': () => ({ __status: 500, error: { code: 'INTERNAL', message: 'Down' } }) },
      '',
      'emforms-field-label',
    );
    fireEvent.change(screen.getByTestId('emforms-field-label'), { target: { value: 'Y' } });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1100);
    });
    await waitFor(() => expect(screen.getByTestId('emforms-save-state').dataset.state).toBe('error'));
    const away = document.createElement('a');
    away.href = '/_emdash/admin/';
    away.textContent = 'Dashboard';
    document.body.append(away);
    const before = window.location.href;
    fireEvent.click(away);
    expect(await screen.findByText('Leave without saving?')).toBeTruthy();
    expect(window.location.href).toBe(before);
    fireEvent.click(screen.getByTestId('emforms-leave-stay'));
    await waitFor(() => expect(screen.queryByText('Leave without saving?')).toBeNull());
    away.remove();
  });
});

describe('notifications', () => {
  it('fills the signed-in email, and an emptied address never blocks other saves', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { calls } = await openBuilder({}, '&tab=settings', 'emforms-add-notification');
    fireEvent.click(screen.getByTestId('emforms-add-notification'));
    const to = (await screen.findByTestId('emforms-notify-to')) as HTMLInputElement;
    expect(to.value).toBe('admin@example.test');
    fireEvent.change(to, { target: { value: '' } });
    expect(await screen.findByText(/Add at least one address/)).toBeTruthy();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1100);
    });
    await waitFor(() => expect(saves(calls).length).toBeGreaterThan(0));
    expect(saves(calls).at(-1)?.settings.notify).toEqual([]);
    expect(screen.getByTestId('emforms-save-state').dataset.state).toBe('saved');
  });
});

describe('publish', () => {
  it('blocks publishing while a rule is unfinished and says what to pick (no raw ids)', async () => {
    await openBuilder({
      'forms/get': () => {
        const d = formDetail({ status: 'draft', publishedRev: null, publishedAt: null });
        d.doc.draft.logic = [{ id: 'r_a', when: { op: 'filled', left: { field: 'q_name' } }, then: [{ show: '' }] }];
        return d;
      },
    });
    fireEvent.click(screen.getByTestId('emforms-publish'));
    const box = await screen.findByTestId('emforms-publish-problems');
    expect(box.textContent).toContain('Rule 1');
    expect(box.textContent).toContain('Pick the question to show.');
    expect(box.textContent).not.toContain('""');
    expect((screen.getByTestId('emforms-confirm') as HTMLButtonElement).disabled).toBe(true);
  });

  it('lists what changed against the live version and shows a toast with the live link', async () => {
    const { calls } = await openBuilder(
      {
        'forms/get': () => formDetail(),
        'forms/publish': () => ({ revision: '3', updatedAt: '2026-11-16T10:00:00.000Z', rev: 2 }),
      },
      '',
      'emforms-field-label',
    );
    fireEvent.change(screen.getByTestId('emforms-field-label'), { target: { value: 'Your full name' } });
    fireEvent.click(screen.getByTestId('emforms-publish'));
    const list = await screen.findByTestId('emforms-publish-changes');
    expect(list.textContent).toContain('Edited 01: Your full name');
    expect(screen.getByTestId('emforms-publish-no-notify')).toBeTruthy();
    fireEvent.click(screen.getByTestId('emforms-confirm'));
    expect((await screen.findAllByText('Published version 2')).length).toBeGreaterThan(0);
    expect(screen.getByText('Live at /f/contact.')).toBeTruthy();
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    fireEvent.click(screen.getByTestId('emforms-toast-action'));
    expect(open.mock.calls[0]?.[0]).toMatch(/\/f\/contact$/);
    expect(calls.list.some((c) => c.route === 'forms/publish')).toBe(true);
    await waitFor(() => expect(screen.getByTestId('emforms-publish').dataset.state).toBe('current'));
  });
});

describe('outline', () => {
  it('asks before deleting a question, then offers Undo that puts it back in place', async () => {
    await openBuilder({}, '', 'emforms-outline');
    const outline = screen.getByTestId('emforms-outline');
    fireEvent.click(within(outline).getAllByRole('button', { name: /^Actions for 01/ })[0] as HTMLElement);
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Delete' }));
    expect(await screen.findByText('Delete question 01?')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Delete question' }));
    await waitFor(() => expect(within(outline).getAllByTestId('emforms-outline-row')).toHaveLength(2));
    expect(await screen.findByText('Deleted question 01.')).toBeTruthy();
    fireEvent.click(screen.getByTestId('emforms-toast-action'));
    const labels = within(outline)
      .getAllByTestId('emforms-outline-select')
      .map((b) => b.getAttribute('aria-label'));
    expect(labels[0]).toBe('01: Your name');
    // focus lands on the restored question, not the page top
    await waitFor(() => expect(document.activeElement?.getAttribute('aria-label')).toBe('01: Your name'));
  });

  it('deletes an unused question of a never-published form at once, with Undo (no confirm)', async () => {
    await openBuilder(
      { 'forms/get': () => formDetail({ status: 'draft', publishedRev: null, publishedAt: null }) },
      '',
      'emforms-outline',
    );
    const outline = screen.getByTestId('emforms-outline');
    const rows = within(outline).getAllByTestId('emforms-outline-row');
    const last = rows.length;
    fireEvent.click(
      within(outline).getAllByRole('button', { name: new RegExp(`^Actions for 0${last}`) })[0] as HTMLElement,
    );
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Delete' }));
    await waitFor(() => expect(within(outline).getAllByTestId('emforms-outline-row')).toHaveLength(last - 1));
    expect(screen.queryByText(/Delete question 0/)).toBeNull();
    expect(screen.getByTestId('emforms-toast-action')).toBeTruthy();
  });

  it('opens a blank form on the grouped palette', async () => {
    await openBuilder({
      'forms/get': () => {
        const d = formDetail({ status: 'draft', publishedRev: null, publishedAt: null });
        d.doc.draft.fields = [];
        return d;
      },
    });
    const first = await screen.findByTestId('emforms-first-question');
    for (const group of ['Text and contact', 'Choice', 'Opinion', 'Layout and data']) {
      expect(within(first).getByRole('heading', { name: group })).toBeTruthy();
    }
    fireEvent.click(within(first).getByTestId('emforms-palette-core/email'));
    expect(await screen.findByTestId('emforms-preview-host')).toBeTruthy();
    expect(within(screen.getByTestId('emforms-outline')).getAllByTestId('emforms-outline-row')).toHaveLength(1);
  });
});

describe('logic', () => {
  it('names a rule and switches it off; an off rule never says Not finished', async () => {
    await openBuilder({}, '&tab=logic', 'emforms-add-rule');
    fireEvent.click(screen.getByTestId('emforms-add-rule'));
    const rule = await screen.findByTestId('emforms-rule');
    fireEvent.change(within(rule).getByTestId('emforms-rule-name'), { target: { value: 'Skip for students' } });
    expect((within(rule).getByTestId('emforms-rule-name') as HTMLInputElement).value).toBe('Skip for students');
    expect(within(rule).getByText('Not finished')).toBeTruthy();
    fireEvent.click(within(rule).getByRole('switch', { name: 'Rule 1 on' }));
    expect(within(rule).queryByText('Not finished')).toBeNull();
    expect(within(rule).getByText('Off')).toBeTruthy();
  });

  it('keeps a new rule quiet until focus leaves it, then shows the error at the select', async () => {
    await openBuilder({}, '&tab=logic', 'emforms-add-rule');
    fireEvent.click(screen.getByTestId('emforms-add-rule'));
    const rule = await screen.findByTestId('emforms-rule');
    expect(within(rule).getByText('Not finished')).toBeTruthy();
    expect(within(rule).queryByText('Pick the question to show.')).toBeNull();
    const trigger = (): HTMLElement =>
      within(rule).getByTestId('emforms-rule-target').querySelector('[data-kumo-part="trigger"]') as HTMLElement;
    fireEvent.blur(trigger(), { relatedTarget: document.body });
    expect(await within(rule).findByText('Pick the question to show.')).toBeTruthy();
    expect(trigger().getAttribute('aria-invalid')).toBe('true');
    expect(trigger().getAttribute('aria-describedby')).toBeTruthy();
  });
});

describe('settings, share and design', () => {
  it('sends a test email for one notification and shows the result inline', async () => {
    const { calls } = await openBuilder(
      {
        'forms/get': () => {
          const d = formDetail();
          d.doc.settings.notify = [{ to: ['team@example.test'], subject: 'New entry', includeAnswers: true }];
          return d;
        },
        'settings/test-email': () => ({ sent: true }),
      },
      '&tab=settings',
      'emforms-add-notification',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Send a test email' }));
    expect(await screen.findByText(/Test email sent to team@example\.test/)).toBeTruthy();
    expect(calls.list.find((c) => c.route === 'settings/test-email')?.body).toEqual({ to: 'team@example.test' });
  });

  it('opens the publish dialog from the Share tab banner of a draft', async () => {
    await openBuilder(
      { 'forms/get': () => formDetail({ status: 'draft', publishedRev: null, publishedAt: null }) },
      '&tab=share',
      'emforms-share-publish',
    );
    fireEvent.click(screen.getByTestId('emforms-share-publish'));
    expect(await screen.findByText('Publish this form?')).toBeTruthy();
  });

  it('asks for a real colour instead of showing "?:1" for an invalid hex', async () => {
    await openBuilder({}, '&tab=design', 'emforms-display-mode-classic');
    const hex = screen.getAllByDisplayValue('#2f5ef0').find((el) => el.getAttribute('type') !== 'color') as HTMLElement;
    fireEvent.change(hex, { target: { value: '#12' } });
    expect(await screen.findByText('Enter a colour like #2f5ef0.')).toBeTruthy();
    expect(screen.queryByText(/\?:1/)).toBeNull();
  });
});
