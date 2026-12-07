/**
 * Builder Tests (jsdom)
 */

/**
 * External Dependencies
 */
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

/**
 * Internal Dependencies
 */
import { FORM_ID, formDetail } from '@/admin/test/fixtures';
import { ADMIN_ME, EDITOR_ME, mockRoutes, renderAdmin } from '@/admin/test/harness';
import { BuilderPage } from '.';
import { labelText } from '@/admin/lib/spine';
import { builderReducer, fromDetail } from './state';

/** Opens the builder for the fixture form and waits for `ready` (the outline on the Build tab). */
async function openBuilder(extra: Parameters<typeof mockRoutes>[0] = {}, tab = '', ready = 'emforms-outline') {
  const calls = mockRoutes({
    'admin/me': () => ADMIN_ME,
    'forms/get': () => formDetail(),
    'forms/catalog': () => ({ templates: [], themes: [] }),
    'forms/deliveries': () => [],
    ...extra,
  });
  renderAdmin(<BuilderPage />, `/_emdash/admin/plugins/emforms/edit?form=${FORM_ID}${tab}`);
  await screen.findByTestId(ready);
  return calls;
}

describe('builderReducer', () => {
  it('turns on "Page X of N" with the first page break of a form without progress', () => {
    let s = fromDetail(formDetail());
    s = builderReducer(s, { type: 'setDisplay', patch: { progress: 'none' } });
    s = builderReducer(s, { type: 'addField', fieldType: 'core/page_break', afterId: 'q_name' });
    expect(s.draft.display.progress).toBe('steps');
    s = builderReducer(s, { type: 'setDisplay', patch: { progress: 'none' } });
    s = builderReducer(s, { type: 'addField', fieldType: 'core/page_break', afterId: 'q_name' });
    expect(s.draft.display.progress).toBe('none');
  });

  it('adds, moves, undoes and redoes', () => {
    let s = fromDetail(formDetail());
    s = builderReducer(s, { type: 'addField', fieldType: 'core/number', afterId: 'q_name' });
    expect(s.draft.fields.map((f) => f.type)[1]).toBe('core/number');
    s = builderReducer(s, { type: 'moveField', from: 1, to: 3 });
    expect(s.draft.fields[3]?.type).toBe('core/number');
    s = builderReducer(s, { type: 'undo' });
    expect(s.draft.fields[1]?.type).toBe('core/number');
    s = builderReducer(s, { type: 'redo' });
    expect(s.draft.fields[3]?.type).toBe('core/number');
  });

  it('merges typing in one input into one undo step and renames references', () => {
    let s = fromDetail(formDetail());
    s = builderReducer(s, { type: 'updateField', id: 'q_name', patch: { label: 'N' }, key: 'label:q_name' });
    s = builderReducer(s, { type: 'updateField', id: 'q_name', patch: { label: 'Na' }, key: 'label:q_name' });
    expect(s.past).toHaveLength(1);
    s = builderReducer(s, {
      type: 'setLogic',
      logic: [{ id: 'r_a', when: { op: 'filled', left: { field: 'q_name' } }, then: [{ show: 'q_email' }] }],
    });
    s = builderReducer(s, { type: 'renameField', from: 'q_name', to: 'q_full_name' });
    expect(JSON.stringify(s.draft.logic)).toContain('q_full_name');
    expect(s.selectedId).toBe('q_full_name');
  });

  it('renames recall tokens that carry a fallback, and shows them as spine numbers', () => {
    let s = fromDetail(formDetail());
    const ending = { id: 'e_thanks', title: 'Thanks, {{answer:q_name|friend}}!', body: 'Hi {{answer:q_name}}' };
    s = builderReducer(s, { type: 'setEndings', endings: [ending] });
    s = builderReducer(s, { type: 'renameField', from: 'q_name', to: 'q_full_name' });
    expect(s.draft.endings[0]).toMatchObject({
      title: 'Thanks, {{answer:q_full_name|friend}}!',
      body: 'Hi {{answer:q_full_name}}',
    });
    expect(labelText('Thanks, {{answer:q_a|friend}}!', new Map([['q_a', '01']]))).toBe('Thanks, [01]!');
  });
});

describe('BuilderPage', () => {
  it('adds a question from the palette below the selected one and announces its number', async () => {
    await openBuilder();
    fireEvent.click(screen.getByTestId('emforms-add-question'));
    fireEvent.click(screen.getByTestId('emforms-palette-core/number'));
    const rows = within(screen.getByTestId('emforms-outline')).getAllByTestId('emforms-outline-row');
    expect(rows).toHaveLength(4);
    expect(screen.getByTestId('emforms-announcer').textContent).toContain('Number added as 02');
  });

  it('Escape closes the palette from any control and returns focus to Add question (WCAG 2.4.3)', async () => {
    await openBuilder();
    const toggle = screen.getByTestId('emforms-add-question');
    fireEvent.click(toggle);
    const item = screen.getByTestId('emforms-palette-core/number');
    item.focus();
    fireEvent.keyDown(item, { key: 'Escape' });
    expect(screen.queryByTestId('emforms-palette')).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(toggle));
  });

  it('moves a question with the arrow keys on its grip', async () => {
    await openBuilder();
    const first = within(screen.getByTestId('emforms-outline')).getAllByTestId(
      'emforms-outline-grip',
    )[0] as HTMLElement;
    fireEvent.keyDown(first, { key: 'ArrowDown' });
    const labels = within(screen.getByTestId('emforms-outline'))
      .getAllByTestId('emforms-outline-select')
      .map((b) => b.getAttribute('aria-label'));
    expect(labels[1]).toContain('Your name');
    expect(screen.getByTestId('emforms-announcer').textContent).toContain('moved to position 2 of 3');
  });

  it('autosaves 2 s after a change and shows Saved', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const calls = await openBuilder({
      'forms/save-draft': () => ({ revision: '2', updatedAt: '2026-11-15T10:00:00.000Z' }),
    });
    fireEvent.change(screen.getByTestId('emforms-field-label'), { target: { value: 'Full name' } });
    expect(screen.getByTestId('emforms-save-state').dataset.state).toBe('unsaved');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2100);
    });
    await waitFor(() => expect(screen.getByTestId('emforms-save-state').dataset.state).toBe('saved'));
    const save = calls.list.find((c) => c.route === 'forms/save-draft');
    expect((save?.body as { draft: { fields: Array<{ label: string }> } } | undefined)?.draft.fields[0]?.label).toBe(
      'Full name',
    );
    vi.useRealTimers();
  });

  it('lists the problems that block publishing with a link to the tab', async () => {
    await openBuilder({
      'forms/get': () => formDetail({ status: 'draft', publishedRev: null, publishedAt: null }),
      'forms/publish': () => ({
        __status: 422,
        error: {
          code: 'VALIDATION_FAILED',
          message: 'Fix these problems before you publish.',
          details: {
            errors: [
              { path: 'logic.0.at', code: 'AT_REQUIRED', message: 'Pick the question after which this jump happens.' },
            ],
          },
        },
      }),
    });
    fireEvent.click(screen.getByTestId('emforms-publish'));
    fireEvent.click(await screen.findByTestId('emforms-confirm'));
    const box = await screen.findByTestId('emforms-publish-problems');
    expect(within(box).getByText('Rule 1')).toBeTruthy();
    expect(within(box).getByRole('button', { name: 'Open rule 1' })).toBeTruthy();
  });

  it('shows an unfinished jump rule as Not finished on the Logic tab', async () => {
    await openBuilder(
      {
        'forms/get': () => {
          const d = formDetail();
          d.doc.draft.logic = [
            { id: 'r_a', when: { op: 'filled', left: { field: 'q_name' } }, then: [{ jump: 'q_topic' }] },
          ];
          return d;
        },
      },
      '&tab=logic',
    ).catch(() => undefined);
    const rule = await screen.findByTestId('emforms-rule');
    expect(within(rule).getByText('Not finished')).toBeTruthy();
    expect(within(rule).getByTestId('emforms-rule-at')).toBeTruthy();
  });

  it('keeps focus on the page when a rule, condition or action is removed (WCAG 2.4.3)', async () => {
    await openBuilder(
      {
        'forms/get': () => {
          const d = formDetail();
          d.doc.draft.logic = [
            {
              id: 'r_a',
              when: {
                all: [
                  { op: 'filled', left: { field: 'q_name' } },
                  { op: 'filled', left: { field: 'q_name' } },
                ],
              },
              then: [{ show: 'q_name' }, { hide: 'q_name' }],
            },
          ];
          return d;
        },
      },
      '&tab=logic',
      'emforms-rule',
    );
    const rule = screen.getByTestId('emforms-rule');
    /** Clicks a remove button the way a keyboard user does (focused first). */
    const press = (el: HTMLElement): void => {
      el.focus();
      fireEvent.click(el);
    };
    press(within(rule).getByRole('button', { name: 'Remove condition 2' }));
    await waitFor(() =>
      expect(document.activeElement).toBe(within(rule).getByRole('button', { name: 'Add condition' })),
    );
    press(within(rule).getByRole('button', { name: 'Remove action 2' }));
    await waitFor(() => expect(document.activeElement).toBe(within(rule).getByRole('button', { name: 'Add action' })));
    press(within(rule).getByRole('button', { name: 'Delete rule 1' }));
    await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId('emforms-add-rule')));
  });
  it('keeps focus on the page when the last notification is deleted (WCAG 2.4.3)', async () => {
    await openBuilder(
      {
        'forms/get': () => {
          const d = formDetail();
          d.doc.settings.notify = [{ to: ['owner@example.test'], subject: 'New entry', includeAnswers: true }];
          return d;
        },
      },
      '&tab=settings',
      'emforms-add-notification',
    );
    const remove = screen.getByRole('button', { name: 'Delete notification 1' });
    remove.focus();
    fireEvent.click(remove);
    await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId('emforms-add-notification')));
  });

  it('moves focus to the remaining ending when an ending is deleted (WCAG 2.4.3)', async () => {
    await openBuilder();
    fireEvent.click(screen.getByRole('button', { name: 'Add ending' }));
    const remove = await screen.findByRole('button', { name: 'Delete ending 2' });
    remove.focus();
    fireEvent.click(remove);
    await waitFor(() => expect(document.activeElement?.getAttribute('aria-label')).toMatch(/^Ending 1/));
  });
});

describe('notifications and integrations when only admins may see entries', () => {
  /** Opens one builder tab as the given user. */
  async function openAs(me: typeof ADMIN_ME, tab: 'settings' | 'integrations') {
    mockRoutes({
      'admin/me': () => me,
      'forms/get': () => formDetail(),
      'forms/catalog': () => ({ templates: [], themes: [] }),
      'forms/deliveries': () => [],
      'integrations/catalog': () => ({ integrations: [] }),
      'integrations/connections': () => ({ connections: [] }),
    });
    renderAdmin(<BuilderPage />, `/_emdash/admin/plugins/emforms/edit?form=${FORM_ID}&tab=${tab}`);
    await screen.findByTestId('emforms-builder');
  }

  it('shows notifications read-only with a note for an editor who may not see entries', async () => {
    await openAs(EDITOR_ME, 'settings');
    expect(await screen.findByTestId('emforms-routing-locked')).toBeTruthy();
    expect(screen.queryByTestId('emforms-add-notification')).toBeNull();
  });

  it('shows the same note on the integrations tab', async () => {
    await openAs(EDITOR_ME, 'integrations');
    expect(await screen.findByTestId('emforms-routing-locked')).toBeTruthy();
  });

  it('keeps notifications editable for admins', async () => {
    await openAs(ADMIN_ME, 'settings');
    expect(await screen.findByTestId('emforms-add-notification')).toBeTruthy();
    expect(screen.queryByTestId('emforms-routing-locked')).toBeNull();
  });
});
