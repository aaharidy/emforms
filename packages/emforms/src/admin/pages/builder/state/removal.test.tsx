/**
 * Removal Tests: deleting a question cleans its rules (I3-08), a delete never strands a hidden question (I3-03),
 * Undo restores only its own change and only once (I3-01), settings do not count as unpublished (I3-10).
 */

/**
 * External Dependencies
 */
import { describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { createField, type LogicRule } from '@emforms/schema';
import { formDetail } from '@/admin/test/fixtures';
import { logicWithout, strandedHidden, unhideOrphans } from './logic-cleanup';
import { builderReducer, fromDetail } from './index';
import { fieldRestore } from './removal';

/** A form: 01 role (choice), 02 portfolio (hidden until R1 shows it), 03 email; R1 role=design → show portfolio. */
function state() {
  const s = fromDetail(formDetail());
  s.draft.fields = [
    createField('core/choice', 'q_role', 'Role', {
      settings: { options: [{ id: 'o_design', label: 'Designer' }] },
    }),
    { ...createField('core/url', 'q_port', 'Portfolio', { required: true }), hiddenByDefault: true },
    createField('core/email', 'q_email', 'Email'),
  ];
  const r1: LogicRule = {
    id: 'r_show',
    when: { all: [{ op: 'eq', left: { field: 'q_role' }, right: { value: 'o_design' } }] },
    then: [{ show: 'q_port' }],
  };
  const r2: LogicRule = {
    id: 'r_two',
    when: {
      all: [
        { op: 'filled', left: { field: 'q_role' } },
        { op: 'filled', left: { field: 'q_email' } },
      ],
    },
    then: [{ hide: 'q_email' }, { hide: 'q_port' }],
  };
  s.draft.logic = [r1, r2];
  return s;
}

describe('logic clean-up', () => {
  it('drops conditions and actions that use the question, and rules left with nothing', () => {
    const out = logicWithout(state().draft.logic, 'q_role');
    expect(out.removed).toBe(1);
    expect(out.logic).toHaveLength(1);
    expect(JSON.stringify(out.logic)).not.toContain('q_role');
    expect(out.logic[0]?.when).toEqual({ all: [{ op: 'filled', left: { field: 'q_email' } }] });
  });

  it('shows a hidden question when the last rule that showed it goes', () => {
    const s = state();
    const after = s.draft.logic.slice(1);
    const { fields, unhidden } = unhideOrphans(s.draft.fields, s.draft.logic, after);
    expect(unhidden).toEqual(['q_port']);
    expect(fields.find((f) => f.id === 'q_port')?.hiddenByDefault).toBeUndefined();
    expect(strandedHidden(fields, after)).toEqual([]);
  });
});

describe('builder reducer', () => {
  it('deleting a question used by a rule leaves no raw id and no stranded hidden question', () => {
    const next = builderReducer(state(), { type: 'removeField', id: 'q_role' });
    expect(JSON.stringify(next.draft.logic)).not.toContain('q_role');
    expect(next.draft.logic.map((r) => r.id)).toEqual(['r_two']);
    expect(next.draft.fields.find((f) => f.id === 'q_port')?.hiddenByDefault).toBeUndefined();
  });

  it('Undo of a question delete restores the field, its rules and the hidden flag, once', () => {
    const s0 = state();
    const restore = fieldRestore(s0.draft, 'q_role');
    expect(restore).not.toBeNull();
    let s = builderReducer(s0, { type: 'removeField', id: 'q_role' });
    // an unrelated edit after the delete must survive the Undo
    s = builderReducer(s, { type: 'updateField', id: 'q_email', patch: { label: 'Work email' } });
    s = builderReducer(s, { type: 'restoreField', restore: restore as NonNullable<typeof restore> });
    expect(s.draft.fields.map((f) => f.id)).toEqual(['q_role', 'q_port', 'q_email']);
    expect(s.draft.fields.find((f) => f.id === 'q_email')?.label).toBe('Work email');
    expect(s.draft.logic).toEqual(s0.draft.logic);
    expect(s.draft.fields.find((f) => f.id === 'q_port')?.hiddenByDefault).toBe(true);
    const again = builderReducer(s, { type: 'restoreField', restore: restore as NonNullable<typeof restore> });
    expect(again).toBe(s);
  });

  it('deleting a Show rule shows its question; Undo puts both back once', () => {
    const s0 = state();
    let s = builderReducer(s0, { type: 'removeRule', id: 'r_show' });
    expect(s.draft.logic.map((r) => r.id)).toEqual(['r_two']);
    expect(s.draft.fields.find((f) => f.id === 'q_port')?.hiddenByDefault).toBeUndefined();
    s = builderReducer(s, { type: 'updateField', id: 'q_email', patch: { label: 'Kept' } });
    const rule = s0.draft.logic[0] as LogicRule;
    s = builderReducer(s, { type: 'restoreRule', rule, index: 0, rehide: ['q_port'] });
    expect(s.draft.logic.map((r) => r.id)).toEqual(['r_show', 'r_two']);
    expect(s.draft.fields.find((f) => f.id === 'q_port')?.hiddenByDefault).toBe(true);
    expect(s.draft.fields.find((f) => f.id === 'q_email')?.label).toBe('Kept');
    expect(builderReducer(s, { type: 'restoreRule', rule, index: 0, rehide: ['q_port'] })).toBe(s);
  });

  it('integration and notification edits apply live: they do not mark the form unpublished', () => {
    const s0 = { ...state(), unpublished: false };
    const s = builderReducer(s0, { type: 'setFormSettings', patch: { integrations: [] } });
    expect(s.unpublished).toBe(false);
    expect(s.dirty).toBe(true);
    expect(builderReducer(s, { type: 'setTitle', title: 'New' }).unpublished).toBe(false);
    expect(builderReducer(s, { type: 'removeField', id: 'q_email' }).unpublished).toBe(true);
  });
});
