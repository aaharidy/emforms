/**
 * Form Mapping (official → emforms)
 *
 * Pages become page breaks, field conditions become show rules, settings map where emforms has the same thing.
 * Everything that does not map is listed in the notes, so the dry-run report says it before anything is written.
 */

/**
 * Internal Dependencies
 */
import {
  createEmptyDefinition,
  createField,
  defaultFormSettings,
  type Field,
  type FormDefinition,
  type FormSettings,
  type LogicRule,
  type SchemaIssue,
} from '@emforms/schema';
import { idMaker } from './ids';
import { type ImportNote, type MappedField, mapField } from './map-fields';
import type { OfficialField, OfficialForm } from './source';

/** Field map kept for the entries import. */
export interface FieldMap {
  /** Official name → emforms field id. */
  ids: Record<string, string>;
  /** Official name → (option value → option id). */
  options: Record<string, Record<string, string>>;
  /** Official name → emforms type. */
  types: Record<string, string>;
}

/** A mapped form. */
export interface MappedForm {
  /** Draft definition. */
  definition: FormDefinition;
  /** Private settings. */
  settings: FormSettings;
  /** Fields as mapped. */
  fields: MappedField[];
  /** Form-level notes. */
  notes: ImportNote[];
  /** For the entries import. */
  map: FieldMap;
}

/** Ops the official plugin uses in conditions. */
const OPS = new Set(['eq', 'neq', 'filled', 'empty']);

/** Builds a show rule for a field with a condition; null when it cannot map. */
function showRule(f: OfficialField, target: string, map: FieldMap, notes: ImportNote[], n: number): LogicRule | null {
  const c = f.condition;
  if (!c) return null;
  const about = `field "${f.name}"`;
  const left = map.ids[c.field];
  if (!left || !OPS.has(c.op)) {
    notes.push({ level: 'drop', about, message: 'Its show condition could not be kept; the field is always shown.' });
    return null;
  }
  const op = c.op as 'eq' | 'neq' | 'filled' | 'empty';
  const raw = c.value ?? '';
  const value = map.options[c.field]?.[raw] ?? raw;
  const when =
    op === 'filled' || op === 'empty' ? { op, left: { field: left } } : { op, left: { field: left }, right: { value } };
  return { id: `r_show_${n}`, when, then: [{ show: target }] };
}

/** Maps the settings. */
function mapSettings(form: OfficialForm, fields: Field[], notes: ImportNote[]): FormSettings {
  const s = form.settings;
  const out = defaultFormSettings();
  const emails = s.notifyEmails.filter((e) => /^[^\s@]+@[^\s@]+$/.test(e)).slice(0, 20);
  if (emails.length)
    out.notify = [{ to: emails, subject: `New entry: ${form.name}`.slice(0, 200), includeAnswers: true }];
  if (s.digestEnabled)
    notes.push({
      level: 'drop',
      about: 'settings.digest',
      message: 'Daily digests are not in emforms; each entry sends its own email.',
    });
  const emailField = fields.find((f) => f.type === 'core/email');
  if (s.autoresponder && emailField) {
    out.autoresponder = { toField: emailField.id, subject: s.autoresponder.subject, body: s.autoresponder.body };
  } else if (s.autoresponder) {
    notes.push({
      level: 'drop',
      about: 'settings.autoresponder',
      message: 'The auto-reply needs an email field, so it was not kept.',
    });
  }
  if (s.webhookUrl) {
    notes.push({
      level: 'drop',
      about: 'settings.webhookUrl',
      message: 'Webhooks are connections in emforms: add one on the Integrations page.',
    });
  }
  out.retentionDays = s.retentionDays > 0 ? Math.min(Math.round(s.retentionDays), 3650) : null;
  out.spam = { ...out.spam, honeypot: s.spamProtection !== 'none', turnstile: s.spamProtection === 'turnstile' };
  if (s.spamProtection === 'turnstile') {
    notes.push({ level: 'info', about: 'settings.spam', message: 'Turnstile stays on; add its keys in Settings.' });
  }
  return out;
}

/** Maps a whole form. */
export function mapForm(form: OfficialForm): MappedForm {
  const notes: ImportNote[] = [];
  const makeId = idMaker('q_');
  const makePage = idMaker('p_');
  const map: FieldMap = { ids: {}, options: {}, types: {} };
  const fields: MappedField[] = [];
  const out: Field[] = [];
  form.pages.forEach((page, i) => {
    if (i > 0)
      out.push(
        createField('core/page_break', makePage(`page_${i + 1}`), page.title || `Page ${i + 1}`, {
          settings: page.title ? { title: page.title } : {},
        }),
      );
    for (const f of page.fields) {
      const m = mapField(f, makeId);
      fields.push(m);
      if (!m.field) continue;
      map.ids[f.name] = m.field.id;
      map.types[f.name] = m.field.type;
      if (Object.keys(m.options).length) map.options[f.name] = m.options;
      out.push(m.field);
    }
  });
  const logic: LogicRule[] = [];
  for (const page of form.pages) {
    for (const f of page.fields) {
      const target = map.ids[f.name];
      const field = out.find((x) => x.id === target);
      const rule = target && field ? showRule(f, target, map, notes, logic.length + 1) : null;
      if (rule && field) {
        field.hiddenByDefault = true;
        logic.push(rule);
      }
    }
  }
  const definition = createEmptyDefinition();
  definition.fields = out;
  definition.logic = logic;
  const ending = definition.endings[0];
  if (ending && form.settings.confirmationMessage) ending.body = form.settings.confirmationMessage.slice(0, 5000);
  if (ending && form.settings.redirectUrl) ending.redirectUrl = form.settings.redirectUrl;
  definition.display.labels = {
    submit: form.settings.submitLabel || definition.display.labels.submit,
    next: form.settings.nextLabel || definition.display.labels.next,
    back: form.settings.prevLabel || definition.display.labels.back,
  };
  return { definition, settings: mapSettings(form, out, notes), fields, notes, map };
}

/** Turns schema issues into report notes (the import refuses such a form). */
export function issueNotes(issues: SchemaIssue[]): ImportNote[] {
  return issues.map((i) => ({ level: 'drop', about: i.path.join('.') || 'form', message: i.message }));
}
