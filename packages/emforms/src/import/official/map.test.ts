/**
 * Official Import Mapping Tests (Node + workerd): fields, pages, conditions, settings, entries, ids
 */

/**
 * External Dependencies
 */
import { describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { parseFormDefinition, parseFormSettings } from '@emforms/schema';
import { officialContactForm, officialOddForm, officialSubmissions } from '../../../test/official-forms.fixture';
import { idMaker } from './ids';
import { mapEntry, statusFor } from './map-entry';
import { mapForm } from './map-form';
import { officialFormSchema, officialSubmissionSchema } from './source';

const contact = officialFormSchema.parse(officialContactForm());

describe('mapForm', () => {
  const m = mapForm(contact);

  it('builds a valid draft: one field per official field plus a page break', () => {
    const types = m.definition.fields.map((f) => f.type);
    expect(types).toEqual([
      'core/short_text',
      'core/email',
      'core/phone',
      'core/choice',
      'core/long_text',
      'core/page_break',
      'core/choice',
      'core/number',
      'core/date',
      'core/url',
      'core/choice',
      'core/file',
      'core/hidden',
      'core/consent',
    ]);
    const def = parseFormDefinition(m.definition, { mode: 'draft' });
    expect(def.ok).toBe(true);
    if (def.ok) expect(parseFormSettings(m.settings, def.value, { mode: 'draft' }).ok).toBe(true);
  });

  it('keeps ids, options, widths, labels and turns the condition into a show rule', () => {
    expect(m.map.ids).toMatchObject({ 'full-name': 'full_name', email: 'email', topic: 'topic' });
    const topic = m.definition.fields.find((f) => f.id === 'topic');
    expect(topic?.settings).toMatchObject({
      display: 'dropdown',
      multiple: false,
      options: [{ id: 'sales' }, { id: 'support' }],
    });
    expect(m.definition.fields.find((f) => f.id === 'products')?.settings).toMatchObject({ multiple: true });
    expect(m.definition.fields[0]).toMatchObject({ width: 'half', required: true });
    expect(m.definition.fields.find((f) => f.id === 'order')?.hiddenByDefault).toBe(true);
    expect(m.definition.logic).toEqual([
      {
        id: 'r_show_1',
        when: { op: 'eq', left: { field: 'topic' }, right: { value: 'support' } },
        then: [{ show: 'order' }],
      },
    ]);
    expect(m.definition.display.labels).toEqual({ submit: 'Send', next: 'Continue', back: 'Go back' });
    expect(m.definition.endings[0]?.body).toBe('Thanks, we will reply soon.');
  });

  it('maps settings and reports what it drops', () => {
    expect(m.settings.notify[0]?.to).toEqual(['team@example.test']);
    expect(m.settings.autoresponder).toMatchObject({ toField: 'email', subject: 'We got it' });
    expect(m.settings).toMatchObject({ retentionDays: 90, spam: { turnstile: true, honeypot: true } });
    const about = m.notes.map((n) => n.about);
    expect(about).toEqual(expect.arrayContaining(['settings.digest', 'settings.webhookUrl', 'settings.spam']));
    const fieldNotes = m.fields.flatMap((f) => f.notes.map((n) => `${f.name}:${n.level}`));
    expect(fieldNotes).toEqual(expect.arrayContaining(['full-name:drop', 'order:drop', 'news:info', 'file:info']));
    expect(JSON.stringify(m.settings)).not.toContain('hooks.example.test');
  });

  it('skips an unknown field type and fixes ids that start with a digit', () => {
    const odd = mapForm(officialFormSchema.parse(officialOddForm()));
    expect(odd.fields[0]).toMatchObject({ from: 'signature', field: null, notes: [{ level: 'drop' }] });
    expect(odd.definition.fields.map((f) => f.id)).toEqual(['q_1st_name']);
    expect(odd.settings.spam.honeypot).toBe(false);
  });
});

describe('mapEntry', () => {
  const m = mapForm(contact);
  const [first, second, third] = officialSubmissions().map((s) => officialSubmissionSchema.parse(s));

  it('keys answers by new ids, maps choices and never copies IP, agent or notes', () => {
    if (!first) throw new Error('fixture');
    const { doc, left } = mapEntry(first, 'frm_01JD0000000000000000000000', m.map, 90);
    expect(doc.answers).toEqual({
      full_name: 'Mia Example',
      email: 'mia@example.test',
      topic: 'support',
      order: 'A-100',
      products: ['widget', 'gadget'],
      team: 12,
      news: true,
      utm: 'autumn',
    });
    expect(doc).toMatchObject({ status: 'new', formRev: 1, meta: { source: 'import', country: 'DE' }, files: [] });
    expect(doc.expiresAt).toBe('2027-01-01T10:00:00.000Z');
    expect(left).toEqual({ files: 1, unmapped: 0, note: true });
    expect(JSON.stringify(doc)).not.toMatch(/203\.0\.113|Called back|userAgent/);
  });

  it('counts answers of removed fields and maps statuses', () => {
    if (!second || !third) throw new Error('fixture');
    expect(mapEntry(second, 'frm_01JD0000000000000000000000', m.map, null).left.unmapped).toBe(1);
    expect(mapEntry(third, 'frm_01JD0000000000000000000000', m.map, null).doc.meta).toEqual({ source: 'import' });
    expect([statusFor('new'), statusFor('read'), statusFor('archived')]).toEqual(['new', 'read', 'read']);
  });
});

describe('idMaker', () => {
  it('makes valid unique ids and avoids the reserved one', () => {
    const make = idMaker('q_');
    expect([make('Email'), make('email'), make('end'), make('—'), make('x'.repeat(40))]).toEqual([
      'email',
      'email_2',
      'end_2',
      'q',
      'x'.repeat(31),
    ]);
  });
});
