/**
 * Field Mapping (official → emforms)
 *
 * One official field becomes one core field (or nothing), with plain-English notes for the dry-run report.
 */

/**
 * Internal Dependencies
 */
import { type CoreFieldType, createField, type Field, MAX_FILE_BYTES } from '@emforms/schema';
import { idMaker } from './ids';
import type { OfficialField } from './source';

/** One line of the dry-run report. */
export interface ImportNote {
  /** `info` = kept with a change, `drop` = not imported. */
  level: 'info' | 'drop';
  /** What it is about, e.g. `field "email"` or `settings.webhookUrl`. */
  about: string;
  /** Plain-English note. */
  message: string;
}

/** Result of mapping one field. */
export interface MappedField {
  /** Official field name. */
  name: string;
  /** Official label. */
  label: string;
  /** Official type. */
  from: string;
  /** emforms field, or null when not imported. */
  field: Field | null;
  /** Option value → option id (choice fields). */
  options: Record<string, string>;
  /** Notes. */
  notes: ImportNote[];
}

/** Target type per official type. */
const TARGET: Record<string, CoreFieldType> = {
  text: 'core/short_text',
  email: 'core/email',
  textarea: 'core/long_text',
  number: 'core/number',
  tel: 'core/phone',
  url: 'core/url',
  date: 'core/date',
  select: 'core/choice',
  radio: 'core/choice',
  'checkbox-group': 'core/choice',
  checkbox: 'core/consent',
  file: 'core/file',
  hidden: 'core/hidden',
};

/** Keeps defined values only. */
function defined<T extends Record<string, unknown>>(o: T): Partial<T> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>;
}

/** Positive integer or undefined. */
function count(n: number | undefined, max: number): number | undefined {
  return n !== undefined && Number.isInteger(n) && n >= 1 ? Math.min(n, max) : undefined;
}

/** Type-specific settings. */
function settingsFor(f: OfficialField, type: CoreFieldType, options: Record<string, string>, notes: ImportNote[]) {
  const v = f.validation ?? {};
  const about = `field "${f.name}"`;
  const placeholder = f.placeholder || undefined;
  switch (type) {
    case 'core/short_text':
      return defined({ placeholder, minLength: v.minLength, maxLength: count(v.maxLength, 1000) });
    case 'core/long_text':
      if (v.minLength) notes.push({ level: 'drop', about, message: 'The minimum length is not kept for long text.' });
      return defined({ placeholder, maxLength: count(v.maxLength, 10_000) });
    case 'core/number':
      return defined({ placeholder, min: v.min, max: v.max });
    case 'core/date':
      return { format: 'date' };
    case 'core/consent':
      return { text: f.label || 'I agree.' };
    case 'core/hidden':
      return defined({ source: 'static', defaultValue: f.defaultValue });
    case 'core/file': {
      const accept = (v.accept ?? '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const maxBytes = Math.min(v.maxFileSize && v.maxFileSize > 0 ? v.maxFileSize : MAX_FILE_BYTES, MAX_FILE_BYTES);
      if (v.maxFileSize && v.maxFileSize > MAX_FILE_BYTES) {
        notes.push({ level: 'info', about, message: 'The file size limit is lowered to 8 MiB.' });
      }
      return { accept: accept.length ? accept : ['application/pdf', 'image/png', 'image/jpeg'], maxBytes, maxFiles: 1 };
    }
    case 'core/choice': {
      const makeId = idMaker('o_');
      const list = (f.options ?? []).slice(0, 200).map((o) => {
        const id = makeId(o.value || o.label);
        options[o.value] = id;
        return { id, label: o.label || o.value };
      });
      const display = f.type === 'select' ? 'dropdown' : 'radio';
      return {
        display,
        multiple: f.type === 'checkbox-group',
        options: list.length ? list : [{ id: 'o_1', label: 'Option 1' }],
      };
    }
    default:
      return defined({ placeholder });
  }
}

/** Maps one official field; `makeId` keeps ids unique within the form. */
export function mapField(f: OfficialField, makeId: (raw: string) => string): MappedField {
  const notes: ImportNote[] = [];
  const about = `field "${f.name}"`;
  const options: Record<string, string> = {};
  const base = { name: f.name, label: f.label, from: f.type, options, notes };
  const type = TARGET[f.type];
  if (!type) {
    notes.push({ level: 'drop', about, message: `Field type "${f.type}" has no match in emforms.` });
    return { ...base, field: null };
  }
  const id = makeId(f.name);
  const settings = settingsFor(f, type, options, notes);
  const field = createField(type, id, f.label || f.name, {
    settings: settings as never,
    ...(f.required ? { required: true } : {}),
    ...(f.helpText ? { description: f.helpText } : {}),
    ...(f.width === 'half' ? { width: 'half' } : {}),
  });
  if (id !== f.name) notes.push({ level: 'info', about, message: `Saved as id "${id}".` });
  if (f.type === 'checkbox') notes.push({ level: 'info', about, message: 'A single checkbox becomes a consent box.' });
  if (f.validation?.pattern) notes.push({ level: 'drop', about, message: 'The pattern check is not kept.' });
  if (f.defaultValue && type !== 'core/hidden') {
    notes.push({ level: 'drop', about, message: 'The default value is not kept.' });
  }
  if (type === 'core/file') notes.push({ level: 'info', about, message: 'Earlier uploads stay in the media library.' });
  return { ...base, field };
}
