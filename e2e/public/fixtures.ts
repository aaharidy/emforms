/**
 * Public Form Fixtures
 *
 * Forms the visitor-side specs open on `/f/<slug>`: every core type (classic, two pages), a conversational feedback
 * survey that starts with a rating, and theme variants. Written straight into the playground database. Made-up data.
 */

/**
 * External Dependencies
 */
import { DatabaseSync } from 'node:sqlite';

/**
 * Internal Dependencies
 */
import {
  type ColorScheme,
  createEmptyDefinition,
  createField,
  defaultFormSettings,
  type FormDefinition,
  type FormDoc,
  type FormRevision,
} from '@emforms/schema';

/** One seeded public form. */
export interface PublicForm {
  /** Form id (a valid ULID with the `frm_` prefix). */
  id: string;
  /** Slug of its `/f/` page. */
  slug: string;
  /** Admin title, shown as the page heading. */
  title: string;
  /** Published definition. */
  definition: FormDefinition;
}

/** Every core type, classic, with a page break after the scales. */
function allFields(): FormDefinition {
  const def = createEmptyDefinition();
  def.display.progress = 'steps';
  def.fields = [
    createField('core/short_text', 'q_name', 'What is your name?', {
      required: true,
      settings: { autocomplete: 'name' },
    }),
    createField('core/email', 'q_email', 'What is your email?', { required: true }),
    createField('core/phone', 'q_phone', 'What is your phone number?'),
    createField('core/url', 'q_site', 'What is your website?'),
    createField('core/number', 'q_count', 'How many people are on your team?', { settings: { min: 1, max: 500 } }),
    createField('core/date', 'q_date', 'When do you want to start?'),
    createField('core/choice', 'q_role', 'What is your role?', {
      required: true,
      settings: {
        options: [
          { id: 'dev', label: 'Developer' },
          { id: 'design', label: 'Designer' },
          { id: 'pm', label: 'Product manager' },
        ],
      },
    }),
    createField('core/yes_no', 'q_agree', 'Have you used a form builder before?'),
    createField('core/rating', 'q_rate', 'How would you rate your last form tool?'),
    createField('core/nps', 'q_nps', 'How likely are you to recommend us to a friend?', {
      settings: { lowLabel: 'Not likely', highLabel: 'Very likely' },
    }),
    createField('core/scale', 'q_ease', 'How easy was it to sign up?', {
      settings: { lowLabel: 'Hard', highLabel: 'Easy' },
    }),
    createField('core/page_break', 'q_break', 'Page 2', { settings: { title: 'A few more details' } }),
    createField('core/long_text', 'q_more', 'Tell us more', { settings: { maxLength: 200 } }),
    createField('core/file', 'q_cv', 'Upload your CV', {
      settings: { accept: ['.pdf', 'image/png', 'image/jpeg'], maxFiles: 1 },
    }),
    createField('core/statement', 'q_note', 'Before you send', {
      settings: { body: 'We reply within two working days.' },
    }),
    createField('core/consent', 'q_ok', 'Consent', {
      required: true,
      settings: { text: 'I agree to be contacted about this request.' },
    }),
    createField('core/hidden', 'q_src', 'Source', { settings: { source: 'query', param: 'src' } }),
  ];
  return def;
}

/** Conversational feedback: rating first (the audit's "sticks to the top" case), then NPS, yes/no and a choice. */
function feedback(): FormDefinition {
  const def = createEmptyDefinition('conversational');
  def.display.progress = 'bar';
  def.fields = [
    createField('core/rating', 'q_rate', 'How would you rate your experience?', { required: true }),
    createField('core/nps', 'q_nps', 'How likely are you to recommend us to a friend?', {
      required: true,
      settings: { lowLabel: 'Not likely', highLabel: 'Very likely' },
    }),
    createField('core/yes_no', 'q_back', 'Would you come back?', { required: true }),
    createField('core/choice', 'q_best', 'What did you like most?', {
      settings: {
        allowOther: true,
        options: [
          { id: 'speed', label: 'Speed' },
          { id: 'price', label: 'Price' },
          { id: 'support', label: 'Support' },
        ],
      },
    }),
    createField('core/email', 'q_email', 'Where can we reach you?'),
  ];
  def.endings = [{ id: 'e_thanks', title: 'Thanks for the feedback!', body: 'We read every answer.' }];
  return def;
}

/** Same definition with another theme and scheme. */
function themed(def: FormDefinition, id: string, scheme: ColorScheme): FormDefinition {
  return { ...def, display: { ...def.display, theme: { id, scheme } } };
}

/** The forms the public specs use. */
export const PUBLIC_FORMS: readonly PublicForm[] = [
  { id: 'frm_01JPBA00000000000000000000', slug: 'pub-all', title: 'Join the beta', definition: allFields() },
  { id: 'frm_01JPBC00000000000000000000', slug: 'pub-conv', title: 'Product feedback', definition: feedback() },
  {
    id: 'frm_01JPBD00000000000000000000',
    slug: 'pub-all-dark',
    title: 'Join the beta',
    definition: themed(allFields(), 'core/default', 'dark'),
  },
  {
    id: 'frm_01JPBE00000000000000000000',
    slug: 'pub-paper',
    title: 'Join the beta',
    definition: themed(allFields(), 'core/paper', 'light'),
  },
  {
    id: 'frm_01JPBF00000000000000000000',
    slug: 'pub-contrast-dark',
    title: 'Join the beta',
    definition: themed(allFields(), 'core/contrast', 'dark'),
  },
  {
    id: 'frm_01JPBG00000000000000000000',
    slug: 'pub-conv-dark',
    title: 'Product feedback',
    definition: themed(feedback(), 'core/default', 'dark'),
  },
];

/** Upserts the public forms (published, revision 1) into one database file. */
export function seedPublicForms(file: string): void {
  const db = new DatabaseSync(file);
  db.exec('PRAGMA busy_timeout = 3000');
  const now = '2026-11-16T00:00:00.000Z';
  try {
    const put = db.prepare(
      `INSERT OR REPLACE INTO _plugin_storage (plugin_id, collection, id, data, revision) VALUES ('emforms', ?, ?, ?, ?)`,
    );
    const slug = db.prepare(`INSERT OR REPLACE INTO options (name, value, revision) VALUES (?, ?, 'e2e-public')`);
    for (const f of PUBLIC_FORMS) {
      const settings = defaultFormSettings();
      settings.spam = { turnstile: false, honeypot: true, minFillMs: 0 };
      const form: FormDoc = {
        schemaVersion: 1,
        slug: f.slug,
        title: f.title,
        status: 'published',
        publishedRev: 1,
        draft: f.definition,
        settings,
        createdAt: now,
        updatedAt: now,
        publishedAt: now,
      };
      const revision: FormRevision = {
        schemaVersion: 1,
        formId: f.id,
        rev: 1,
        createdAt: now,
        definition: f.definition,
        spam: settings.spam,
      };
      put.run('forms', f.id, JSON.stringify(form), 'e2e-public');
      put.run('form_revisions', `${f.id}:1`, JSON.stringify(revision), 'e2e-public');
      slug.run(`plugin:emforms:slug:${f.slug}`, JSON.stringify(f.id));
    }
  } finally {
    db.close();
  }
}
