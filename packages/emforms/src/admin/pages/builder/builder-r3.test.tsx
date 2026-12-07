/**
 * Builder Round 3 Tests (jsdom): single-use Undo that closes its toast (I3-01), deleting a question cleans its rules
 * (I3-08), hidden questions no rule shows (I3-03), publish blockers (I3-27), labels without raw recall (V3-20),
 * reorder counts (I3-32), map arcs, fixed colour schemes (V3-17), template spines (I3-25), delivery names (V3-28),
 * Change type feedback (I3-24, I3-06), Copy link feedback (I3-26), phones open on Questions (I3-31).
 */

/**
 * External Dependencies
 */
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

/**
 * Internal Dependencies
 */
import { createField, type FormDefinition } from '@emforms/schema';
import { emformsToasts } from '@/admin/hooks';
import { FORM_ID, formDetail } from '@/admin/test/fixtures';
import { ADMIN_ME, mockRoutes, renderAdmin } from '@/admin/test/harness';
import { templateSpine } from '../forms/components/new-form-dialog/template-picker';
import { groupProblems, openLabel } from './components/header/publish-problems';
import { showUndoToast } from './hooks/undo-toast';
import { questionOption } from './question-label';
import { posOf, questionTotal } from './tabs/build/outline/announcements';
import { shownView } from './tabs/build/view-switch';
import { fixedScheme } from './tabs/design/scheme';
import { deliveryTarget } from './tabs/integrations/recent-deliveries';
import { mapArcs } from './tabs/logic/logic-map/arcs';
import { BuilderPage } from '.';

/** A form whose rule reads 01 and shows the hidden 02. */
function withRule() {
  const d = formDetail({ status: 'draft', publishedRev: null, publishedAt: null });
  d.doc.draft.fields[1] = { ...(d.doc.draft.fields[1] as FormDefinition['fields'][0]), hiddenByDefault: true };
  d.doc.draft.logic = [{ id: 'r_a', when: { op: 'filled', left: { field: 'q_name' } }, then: [{ show: 'q_email' }] }];
  return d;
}

/** Opens the builder. */
async function openBuilder(detail = formDetail(), tab = '', ready = 'emforms-builder') {
  mockRoutes({
    'admin/me': () => ADMIN_ME,
    'forms/get': () => detail,
    'forms/catalog': () => ({ templates: [], themes: [] }),
    'forms/deliveries': () => [],
    'forms/save-draft': () => ({ revision: '2', updatedAt: '2026-11-16T10:00:00.000Z' }),
  });
  renderAdmin(<BuilderPage />, `/_emdash/admin/plugins/emforms/edit?form=${FORM_ID}${tab}`);
  await screen.findByTestId(ready);
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('undo toast', () => {
  it('closes itself before it restores, and a second press does nothing', () => {
    const add = vi.spyOn(emformsToasts, 'add').mockReturnValue('t-1');
    const close = vi.spyOn(emformsToasts, 'close').mockImplementation(() => undefined);
    const onUndo = vi.fn(() => expect(close).toHaveBeenCalledWith('t-1'));
    showUndoToast({ title: 'Deleted rule 1.', onUndo });
    const input = add.mock.calls[0]?.[0] as { actions: Array<{ onClick: () => void }> } | undefined;
    const action = input?.actions[0];
    action?.onClick();
    action?.onClick();
    expect(onUndo).toHaveBeenCalledTimes(1);
  });
});

describe('helpers', () => {
  it('question options never show raw recall tokens', () => {
    const fields = [
      createField('core/nps', 'q_score', 'Score'),
      createField('core/long_text', 'q_why', 'Why {{answer:q_score}}?'),
    ];
    const nums = new Map([
      ['q_score', '01'],
      ['q_why', '02'],
    ]);
    expect(questionOption(fields[1] as never, nums)).toBe('02 · Why [01]?');
  });

  it('reorder positions and totals skip page breaks and hidden fields', () => {
    const fields = [
      createField('core/short_text', 'q_a', 'A'),
      createField('core/page_break', 'p_2', ''),
      createField('core/hidden', 'h_src', 'Source'),
      createField('core/short_text', 'q_b', 'B'),
    ];
    expect(questionTotal(fields)).toBe(2);
    expect(posOf('q_b', fields)).toBe(2);
  });

  it('draws one arc per rule action, faint when the rule is off', () => {
    const arcs = mapArcs(
      [
        { id: 'r_1', when: { op: 'filled', left: { field: 'q_a' } }, then: [{ show: 'q_b' }, { hide: 'q_c' }] },
        {
          id: 'r_2',
          enabled: false,
          at: 'q_b',
          when: { op: 'filled', left: { field: 'q_b' } },
          then: [{ jump: 'end' }],
        },
      ],
      'end_1',
    );
    expect(arcs.map((a) => `${a.from}>${a.to}${a.faint ? '~' : ''}`)).toEqual(['q_a>q_b', 'q_a>q_c', 'q_b>end_1~']);
  });

  it('a dark-only theme has a fixed scheme; light themes keep the choice', () => {
    expect(fixedScheme({ schemes: ['dark'], tokens: {} as never })).toBe('dark');
    expect(fixedScheme({ tokens: { bg: '#14111f' } as never })).toBe('dark');
    expect(fixedScheme({ tokens: { bg: '#ffffff' } as never })).toBeNull();
  });

  it('template cards name recalled questions instead of showing the token', () => {
    const spine = templateSpine({
      definition: {
        fields: [
          createField('core/short_text', 'q_name', 'Your name'),
          createField('core/email', 'q_mail', 'Email, {{answer:q_name}}?'),
        ],
      } as never,
    });
    expect(spine[1]?.label).toBe('Email, [Your name]?');
  });

  it('publish blockers group by place with an "Open rule 3" button text', () => {
    const def = formDetail().doc.draft;
    def.logic = [0, 1, 2].map((i) => ({ id: `r_${i}`, when: { op: 'filled', left: { field: 'q_name' } }, then: [] }));
    const groups = groupProblems(
      [
        { path: 'logic.2.then', code: 'A', message: 'Pick an action.' },
        { path: 'logic.2.when', code: 'B', message: 'Pick a question.' },
        { path: 'logic.2.then', code: 'A', message: 'Pick an action.' },
      ],
      def,
    );
    expect(groups).toHaveLength(1);
    expect(groups[0]?.messages).toEqual(['Pick an action.', 'Pick a question.']);
    expect(openLabel(groups[0] as never, def)).toBe('Open rule 3');
  });

  it('names deliveries by connection, and says when the send was removed', () => {
    const uses = [{ id: 'i_1', integration: 'core/webhook', connectionId: 'c_1', action: 'send', enabled: true }];
    expect(deliveryTarget('i_1', uses, [{ id: 'c_1', label: 'Order desk' } as never], [])).toBe('Order desk');
    expect(deliveryTarget('i_gone', uses, [], [])).toBeNull();
  });

  it('phones start on the Questions list; wider screens read it as Edit', () => {
    expect(shownView('outline', true)).toBe('outline');
    expect(shownView('outline', false)).toBe('edit');
  });
});

describe('builder', () => {
  it('Undo of a question delete restores it once and the toast goes away', async () => {
    await openBuilder(formDetail(), '', 'emforms-outline');
    const outline = screen.getByTestId('emforms-outline');
    fireEvent.click(within(outline).getAllByRole('button', { name: /^Actions for 01/ })[0] as HTMLElement);
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Delete' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Delete question' }));
    await waitFor(() => expect(within(outline).getAllByTestId('emforms-outline-row')).toHaveLength(2));
    const undo = await screen.findByTestId('emforms-toast-action');
    fireEvent.click(undo);
    fireEvent.click(undo);
    await waitFor(() => expect(within(outline).getAllByTestId('emforms-outline-row')).toHaveLength(3));
    await waitFor(() => expect(document.activeElement?.getAttribute('aria-label')).toBe('01: Your name'));
  });

  it('marks a hidden question no rule shows, offers "Show it always", and blocks publish', async () => {
    const d = withRule();
    d.doc.draft.logic = [];
    await openBuilder(d, '', 'emforms-outline');
    expect(screen.getByTestId('emforms-outline-hidden').getAttribute('title')).toBe('No rule shows this question');
    fireEvent.click(screen.getByTestId('emforms-publish'));
    const box = await screen.findByTestId('emforms-publish-problems');
    expect(box.textContent).toContain('02 is hidden and no rule shows it');
    expect(screen.getByTestId('emforms-publish-open').textContent).toBe('Open 02');
  });

  it('deleting a question a rule reads removes the rule (no raw ids) and shows its hidden question', async () => {
    await openBuilder(withRule(), '', 'emforms-outline');
    const outline = screen.getByTestId('emforms-outline');
    fireEvent.click(within(outline).getAllByRole('button', { name: /^Actions for 01/ })[0] as HTMLElement);
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Delete' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Delete question' }));
    expect(await screen.findByText(/Rules that used it were updated\./)).toBeTruthy();
    expect(screen.queryByTestId('emforms-outline-hidden')).toBeNull();
  });

  it('Copy link says Copied and tells screen readers', async () => {
    const write = vi.fn(async () => undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: write }, configurable: true });
    await openBuilder(formDetail(), '&tab=share', 'emforms-share-copy');
    fireEvent.click(screen.getByTestId('emforms-share-copy'));
    await waitFor(() => expect(screen.getByTestId('emforms-share-copy').textContent).toBe('Copied'));
    expect(screen.getByTestId('emforms-announcer').textContent).toBe('Link copied.');
    expect(write).toHaveBeenCalledWith(expect.stringMatching(/\/f\/contact$/));
  });
});
