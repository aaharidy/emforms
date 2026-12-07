/**
 * Form Definition Validation Tests (Node + workerd)
 */

/**
 * External Dependencies
 */
import { describe, expect, it } from 'vitest';
import { z } from 'zod';

/**
 * Internal Dependencies
 */
import { createEmptyDefinition } from '@/defaults';
import { CORE_FIELD_TYPES, createField } from '@/fields';
import { choice, def, f } from '@/fixtures/forms.fixture';
import { CORE_TEMPLATES } from '@/templates';
import type { ParseResult } from '@/types/issues';
import { createDefinitionSchema, draftDefinitionSchema, formDefinitionSchema } from './definition';
import { parseFormDefinition, parseFormSettings } from './parse';

/** Codes of a failed result (empty when ok). */
function codes<T>(r: ParseResult<T>): string[] {
  return r.ok ? [] : r.issues.map((i) => i.code);
}

describe('parseFormDefinition', () => {
  it('accepts every Free template in publish mode with no warnings', () => {
    for (const t of CORE_TEMPLATES) {
      const r = parseFormDefinition(t.definition);
      expect(r.ok ? r.warnings : r.issues, t.id).toEqual([]);
      const s = parseFormSettings(t.settings, t.definition);
      expect(s.ok ? s.warnings : s.issues, t.id).toEqual([]);
    }
  });

  it('accepts a field of every core type with default settings', () => {
    const fields = CORE_FIELD_TYPES.filter((t) => t !== 'core/page_break').map((t, i) => createField(t, `q_${i}`, 'Q'));
    const statement = fields.find((x) => x.type === 'core/statement');
    if (statement) statement.settings = { body: 'Hello' };
    expect(parseFormDefinition({ ...createEmptyDefinition(), fields }).ok).toBe(true);
  });

  it('reports shape errors with paths and stable codes', () => {
    const bad = {
      ...createEmptyDefinition(),
      fields: [{ id: 'Q1', type: 'core/email', typeVersion: 1, label: 'x', settings: {}, color: 'red' }],
    };
    const r = parseFormDefinition(bad);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.issues.map((i) => i.path.join('.'))).toEqual(expect.arrayContaining(['fields.0.id', 'fields.0']));
    expect(codes(r)).toEqual(expect.arrayContaining(['INVALID_FORMAT', 'UNKNOWN_KEY']));
  });

  it('refuses the reserved id "end" and empty endings', () => {
    expect(parseFormDefinition(def([f('core/short_text', 'end')])).ok).toBe(false);
    expect(parseFormDefinition({ ...def([f('core/short_text', 'q_a')]), endings: [] }).ok).toBe(false);
  });

  it('checks settings per type with a settings path', () => {
    const d = def([f('core/rating', 'q_r', { settings: { max: 99, icon: 'star' } }), choice('q_c')]);
    const r = parseFormDefinition(d);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.issues[0]?.path).toEqual(['fields', 0, 'settings', 'max']);
  });

  it('refuses duplicate option ids and unsafe file types', () => {
    const dup = choice('q_c');
    (dup.settings as { options: unknown[] }).options = [
      { id: 'o_a', label: 'A' },
      { id: 'o_a', label: 'B' },
    ];
    expect(codes(parseFormDefinition(def([dup])))).toContain('DUPLICATE_ID');
    const file = f('core/file', 'q_f', { settings: { accept: ['image/svg+xml'], maxBytes: 100, maxFiles: 1 } });
    expect(parseFormDefinition(def([file])).ok).toBe(false);
  });

  it('refuses unknown field types unless the add-on type is passed in', () => {
    const addon = { id: 'q_sig', type: 'acme/signature', typeVersion: 1, label: 'Sign', settings: { pen: 'blue' } };
    const d = def([f('core/short_text', 'q_a'), addon as never]);
    expect(codes(parseFormDefinition(d))).toContain('UNKNOWN_FIELD_TYPE');
    const fieldTypes = {
      'acme/signature': { takesAnswer: true, settings: z.strictObject({ pen: z.enum(['blue', 'black']) }) },
    };
    expect(parseFormDefinition(d, { fieldTypes }).ok).toBe(true);
    const wrong = def([{ ...addon, settings: { pen: 'red' } } as never]);
    expect(parseFormDefinition(wrong, { fieldTypes }).ok).toBe(false);
  });

  it('lets unfinished rules through in draft mode as warnings and blocks them at publish', () => {
    const d = def(
      [f('core/yes_no', 'q_a'), f('core/short_text', 'q_b', { hiddenByDefault: true })],
      [{ id: 'r_1', when: { op: 'eq', left: { field: 'q_a' } }, then: [{ show: 'q_b' }] }],
    );
    const draft = parseFormDefinition(d, { mode: 'draft' });
    expect(draft.ok && draft.warnings.map((w) => w.code)).toEqual(['RULE_INCOMPLETE']);
    expect(codes(parseFormDefinition(d))).toEqual(['RULE_INCOMPLETE']);
  });

  it('saves a rule the builder just added (empty picks) as a draft and blocks it at publish', () => {
    const d = def(
      [f('core/yes_no', 'q_a')],
      [{ id: 'r_1', when: { all: [{ op: 'filled', left: { field: '' } }] }, then: [{ show: '' }] }],
    );
    const draft = parseFormDefinition(d, { mode: 'draft' });
    expect(draft.ok).toBe(true);
    expect(draft.ok && draft.warnings.length).toBeGreaterThan(0);
    expect(parseFormDefinition(d).ok).toBe(false);
  });

  it('keeps a rule name and switch; a switched-off unfinished rule never blocks publish', () => {
    const d = def(
      [f('core/yes_no', 'q_a')],
      [{ id: 'r_1', name: 'Skip for students', enabled: false, when: { op: 'filled', left: { field: '' } }, then: [] }],
    );
    const r = parseFormDefinition(d);
    expect(r.ok).toBe(true);
    expect(r.ok && r.value.logic[0]?.name).toBe('Skip for students');
    expect(
      parseFormDefinition(def([f('core/yes_no', 'q_a')], [{ ...d.logic[0], name: 'x'.repeat(81) } as never])).ok,
    ).toBe(false);
  });

  it('works as a Zod schema too (publish, draft, custom)', () => {
    const d = def(
      [f('core/yes_no', 'q_a')],
      [{ id: 'r', when: { op: 'eq', left: { field: 'q_zz' }, right: { value: true } }, then: [{ hide: 'q_a' }] }],
    );
    expect(formDefinitionSchema.safeParse(d).success).toBe(false);
    expect(draftDefinitionSchema.safeParse(d).success).toBe(true);
    const issue = formDefinitionSchema.safeParse(d).error?.issues[0];
    expect(issue?.path).toEqual(['logic', 0, 'when', 'left', 'field']);
    expect(createDefinitionSchema({ mode: 'draft' }).safeParse(d).success).toBe(true);
  });

  it('takes an optional colour scheme on the theme (light, dark, auto) and refuses others', () => {
    const base = createEmptyDefinition();
    for (const scheme of ['light', 'dark', 'auto'] as const) {
      const d = { ...base, display: { ...base.display, theme: { ...base.display.theme, scheme } } };
      expect(codes(parseFormDefinition(d, { mode: 'draft' })), scheme).toEqual([]);
    }
    const bad = { ...base, display: { ...base.display, theme: { ...base.display.theme, scheme: 'purple' } } };
    expect(parseFormDefinition(bad, { mode: 'draft' }).ok).toBe(false);
    // missing stays valid (every form saved before the setting existed)
    expect(codes(parseFormDefinition(base, { mode: 'draft' }))).toEqual([]);
  });

  it('never throws on junk input', () => {
    for (const junk of [null, 42, 'x', [], { fields: 'no' }, { fields: [null] }]) {
      expect(parseFormDefinition(junk).ok).toBe(false);
    }
  });
});

describe('parseFormSettings', () => {
  const d = def([f('core/email', 'q_email'), f('core/short_text', 'q_name')]);
  const base = {
    notify: [],
    integrations: [],
    spam: { turnstile: false, honeypot: true, minFillMs: 2000 },
    retentionDays: null,
  };

  it('needs reply-to and autoresponder fields to be email questions', () => {
    const r = parseFormSettings({ ...base, autoresponder: { toField: 'q_name', subject: 'Hi', body: 'Thanks' } }, d);
    expect(codes(r)).toEqual(['NOT_AN_EMAIL_FIELD']);
    const ok = parseFormSettings(
      {
        ...base,
        notify: [
          {
            to: ['team@example.test'],
            subject: 'New: {{answer:q_name}}',
            replyToField: 'q_email',
            includeAnswers: true,
          },
        ],
      },
      d,
    );
    expect(ok.ok).toBe(true);
  });

  it('refuses bad recipients, unknown recall tokens and duplicate integration ids', () => {
    expect(
      parseFormSettings({ ...base, notify: [{ to: ['not-an-email'], subject: 'x', includeAnswers: true }] }, d).ok,
    ).toBe(false);
    expect(
      codes(
        parseFormSettings(
          { ...base, notify: [{ to: ['a@example.test'], subject: '{{answer:q_gone}}', includeAnswers: false }] },
          d,
        ),
      ),
    ).toEqual(['UNKNOWN_RECALL']);
    const use = { id: 'i_hook', integration: 'core/webhook', connectionId: null, action: 'send', enabled: true };
    expect(codes(parseFormSettings({ ...base, integrations: [use, use] }, d))).toEqual(['DUPLICATE_ID']);
  });

  it('checks integration conditions with the same logic rules', () => {
    const use = {
      id: 'i_hook',
      integration: 'core/webhook',
      connectionId: null,
      action: 'send',
      enabled: true,
      when: { op: 'gt', left: { field: 'q_email' }, right: { value: 3 } },
    };
    expect(codes(parseFormSettings({ ...base, integrations: [use] }, d))).toEqual(['INVALID_OPERATOR']);
  });
});
