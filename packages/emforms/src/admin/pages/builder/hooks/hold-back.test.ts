/**
 * Hold Back Tests: a refused piece falls back to its saved copy, everything else is still sent
 */

/**
 * External Dependencies
 */
import { describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import type { SaveDraftInput } from '@/admin/lib/api';
import { formDetail } from '@/admin/test/fixtures';
import { holdBack } from './hold-back';

/** The fixture as a save body. */
function body(): SaveDraftInput {
  const { doc } = formDetail();
  return { id: 'frm_1', revision: '1', title: doc.title, slug: doc.slug, draft: doc.draft, settings: doc.settings };
}

describe('holdBack', () => {
  it('puts a refused question back to its saved copy and keeps the other edits', () => {
    const saved = body();
    const draft = saved.draft;
    if (!draft) throw new Error('fixture has a draft');
    const edited: SaveDraftInput = {
      ...saved,
      title: 'New title',
      draft: { ...draft, fields: draft.fields.map((f, i) => ({ ...f, label: i === 0 ? 'Bad' : `${f.label}!` })) },
    };
    const out = holdBack(edited, saved, [{ path: 'draft.fields.0.settings', code: 'X', message: 'Bad' }]);
    expect(out?.payload.title).toBe('New title');
    expect(out?.payload.draft?.fields[0]?.label).toBe(draft.fields[0]?.label);
    expect(out?.payload.draft?.fields[1]?.label).toBe(`${draft.fields[1]?.label}!`);
    expect(out?.held).toHaveLength(1);
  });

  it('drops a refused rule that was never saved, and an add-on part back to what the server has', () => {
    const saved = body();
    const draft = saved.draft;
    const settings = saved.settings;
    if (!draft || !settings) throw new Error('fixture has a draft');
    const rule = { id: 'r_new', when: { op: 'filled' as const, left: { field: 'q_name' } }, then: [] };
    const edited: SaveDraftInput = {
      ...saved,
      draft: { ...draft, logic: [rule] },
      settings: { ...settings, ext: { pro: { schedule: { opensAt: 'b', closesAt: 'a' } }, other: { on: true } } },
    };
    const out = holdBack(edited, saved, [
      { path: 'logic.0.then', code: 'X', message: 'No action' },
      { path: 'settings.ext.pro.schedule.closesAt', code: 'X', message: 'Closes must be after Opens.' },
    ]);
    expect(out?.payload.draft?.logic).toEqual([]);
    expect(out?.payload.settings?.ext).toEqual({ other: { on: true } });
  });

  it('gives up when a path cannot be narrowed (a real failure)', () => {
    expect(holdBack(body(), body(), [{ path: '', code: 'X', message: 'Broken' }])).toBeNull();
    expect(holdBack(body(), body(), [])).toBeNull();
  });
});
