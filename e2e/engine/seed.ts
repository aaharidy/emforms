/**
 * E2E Seed
 *
 * Writes one published test form straight into a playground database (Node SQLite file or the local D1 file of
 * wrangler/miniflare). Test-only: the admin lane's publish routes replace this once they land on main.
 */

/**
 * External Dependencies
 */
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

/**
 * Internal Dependencies
 */
import {
  createEmptyDefinition,
  createField,
  defaultFormSettings,
  type FormDoc,
  type FormRevision,
} from '@emforms/schema';

/** Fixed id of the seeded form (a valid ULID). */
export const E2E_FORM_ID = 'frm_01JE2EFRM00000000000000000';

/** Slug of the seeded form (the playground `/contact` page uses it). */
export const E2E_SLUG = 'contact';

/** Fixed id of the seeded survey (conversational, logic ending, query hidden field). */
export const E2E_SURVEY_ID = 'frm_01JE2ESRV00000000000000000';

/** Slug of the seeded survey (answered on its own `/f/` page). */
export const E2E_SURVEY_SLUG = 'e2e-survey';

/** Fixed id of the seeded 120-question form (no-JS posts more than 100 multipart parts). */
export const E2E_LONG_ID = 'frm_01JE2ELNG00000000000000000';

/** Slug of the 120-question form. */
export const E2E_LONG_SLUG = 'e2e-long';

/** Fixed id of the fast-fill form (real fill-time check on, recall ending). */
export const E2E_FAST_ID = 'frm_01JE2EFST00000000000000000';

/** Slug of the fast-fill form: a send under 5 s is kept as spam, silently, like on a real site. */
export const E2E_FAST_SLUG = 'e2e-fast';

/** Questions of the long form (`q_name` + `q_1`..`q_119`). */
export const E2E_LONG_COUNT = 120;

/** Builds the form doc and its first revision. */
function docs(): { form: FormDoc; revision: FormRevision } {
  const def = createEmptyDefinition();
  def.fields = [
    createField('core/short_text', 'q_name', 'Your name', { required: true }),
    createField('core/email', 'q_email', 'Email', { required: true }),
    createField('core/long_text', 'q_msg', 'Message', { settings: { maxLength: 40 } }),
    createField('core/file', 'q_cv', 'CV', { settings: { accept: ['.pdf'], maxBytes: 1_048_576, maxFiles: 2 } }),
  ];
  const settings = defaultFormSettings();
  settings.notify = [{ to: ['owner@example.test'], subject: 'New entry', includeAnswers: true }];
  // Playwright fills forms in milliseconds; the fill-time check has its own unit and integration tests.
  settings.spam = { turnstile: false, honeypot: true, minFillMs: 0 };
  const now = '2026-11-15T00:00:00.000Z';
  const form: FormDoc = {
    schemaVersion: 1,
    slug: E2E_SLUG,
    title: 'Contact (e2e)',
    status: 'published',
    publishedRev: 1,
    draft: def,
    settings,
    createdAt: now,
    updatedAt: now,
    publishedAt: now,
  };
  const revision: FormRevision = {
    schemaVersion: 1,
    formId: E2E_FORM_ID,
    rev: 1,
    createdAt: now,
    definition: def,
    spam: settings.spam,
  };
  return { form, revision };
}

/** Builds the survey: name, NPS (6 or less picks the `e_low` ending), hidden `src` from the page query. */
function surveyDocs(): { form: FormDoc; revision: FormRevision } {
  const def = createEmptyDefinition('conversational');
  def.display.layout = 'fullpage';
  def.fields = [
    createField('core/short_text', 'q_name', 'Your name', { required: true }),
    createField('core/nps', 'q_nps', 'How likely are you to recommend us?', { required: true }),
    createField('core/hidden', 'q_src', 'Source', { settings: { source: 'query', param: 'src' } }),
  ];
  def.logic = [
    {
      id: 'r_low',
      when: { op: 'lte', left: { field: 'q_nps' }, right: { value: 6 } },
      // biome-ignore lint/suspicious/noThenProperty: `then` is the logic rule's schema key.
      then: [{ ending: 'e_low' }],
    },
  ];
  def.endings = [
    { id: 'e_thanks', title: 'Thanks a lot, {{answer:q_name|friend}}!', body: 'Glad you like it.' },
    { id: 'e_low', title: 'Sorry to hear that, {{answer:q_name}}', body: 'We will do better.' },
  ];
  const settings = defaultFormSettings();
  settings.spam = { turnstile: false, honeypot: true, minFillMs: 0 };
  const now = '2026-11-15T00:00:00.000Z';
  const form: FormDoc = {
    schemaVersion: 1,
    slug: E2E_SURVEY_SLUG,
    title: 'Survey (e2e)',
    status: 'published',
    publishedRev: 1,
    draft: def,
    settings,
    createdAt: now,
    updatedAt: now,
    publishedAt: now,
  };
  const revision: FormRevision = {
    schemaVersion: 1,
    formId: E2E_SURVEY_ID,
    rev: 1,
    createdAt: now,
    definition: def,
    spam: settings.spam,
  };
  return { form, revision };
}

/** Builds a published classic form with 120 short-text questions. */
function longDocs(): { form: FormDoc; revision: FormRevision } {
  const def = createEmptyDefinition();
  def.fields = Array.from({ length: E2E_LONG_COUNT }, (_v, i) =>
    i === 0
      ? createField('core/short_text', 'q_name', 'Your name', { required: true })
      : createField('core/short_text', `q_${i}`, `Question ${i + 1}`),
  );
  const settings = defaultFormSettings();
  settings.spam = { turnstile: false, honeypot: true, minFillMs: 0 };
  const now = '2026-11-16T00:00:00.000Z';
  const form: FormDoc = {
    schemaVersion: 1,
    slug: E2E_LONG_SLUG,
    title: 'Long form (e2e)',
    status: 'published',
    publishedRev: 1,
    draft: def,
    settings,
    createdAt: now,
    updatedAt: now,
    publishedAt: now,
  };
  const revision: FormRevision = {
    schemaVersion: 1,
    formId: E2E_LONG_ID,
    rev: 1,
    createdAt: now,
    definition: def,
    spam: settings.spam,
  };
  return { form, revision };
}

/** Builds the fast-fill form: one name question, the fill-time check on, an ending that recalls the name. */
function fastDocs(): { form: FormDoc; revision: FormRevision } {
  const def = createEmptyDefinition();
  def.fields = [createField('core/short_text', 'q_name', 'Your name', { required: true })];
  def.endings = [{ id: 'e_thanks', title: 'Thanks, {{answer:q_name|friend}}!', body: 'We got it.' }];
  const settings = defaultFormSettings();
  settings.spam = { turnstile: false, honeypot: true, minFillMs: 5000 };
  const now = '2026-11-19T00:00:00.000Z';
  const form: FormDoc = {
    schemaVersion: 1,
    slug: E2E_FAST_SLUG,
    title: 'Fast fill (e2e)',
    status: 'published',
    publishedRev: 1,
    draft: def,
    settings,
    createdAt: now,
    updatedAt: now,
    publishedAt: now,
  };
  const revision: FormRevision = {
    schemaVersion: 1,
    formId: E2E_FAST_ID,
    rev: 1,
    createdAt: now,
    definition: def,
    spam: settings.spam,
  };
  return { form, revision };
}

/** Upserts the forms into one database file. */
export function seedDatabase(file: string): void {
  const db = new DatabaseSync(file);
  try {
    const put = db.prepare(
      `INSERT OR REPLACE INTO _plugin_storage (plugin_id, collection, id, data, revision) VALUES ('emforms', ?, ?, ?, ?)`,
    );
    const slug = db.prepare(`INSERT OR REPLACE INTO options (name, value, revision) VALUES (?, ?, 'e2e-seed')`);
    for (const [id, key, { form, revision }] of [
      [E2E_FORM_ID, E2E_SLUG, docs()],
      [E2E_SURVEY_ID, E2E_SURVEY_SLUG, surveyDocs()],
      [E2E_LONG_ID, E2E_LONG_SLUG, longDocs()],
      [E2E_FAST_ID, E2E_FAST_SLUG, fastDocs()],
    ] as const) {
      put.run('forms', id, JSON.stringify(form), 'e2e-seed');
      put.run('form_revisions', `${id}:1`, JSON.stringify(revision), 'e2e-seed');
      slug.run(`plugin:emforms:slug:${key}`, JSON.stringify(id));
    }
  } finally {
    db.close();
  }
}

/** Finds the local D1 SQLite files of the Cloudflare playground. */
export function localD1Files(root: string): string[] {
  const dir = join(root, '.wrangler', 'state', 'v3', 'd1');
  const out: string[] = [];
  /** Walks a folder. */
  const walk = (d: string) => {
    let names: string[] = [];
    try {
      names = readdirSync(d);
    } catch {
      return;
    }
    for (const n of names) {
      const p = join(d, n);
      if (statSync(p).isDirectory()) walk(p);
      else if (n.endsWith('.sqlite') && n !== 'metadata.sqlite') out.push(p);
    }
  };
  walk(dir);
  return out;
}
