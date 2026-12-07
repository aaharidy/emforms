/**
 * E2E Seed: a published form that sends to one connection
 *
 * Writes the form straight into the Node playground database (test-only, like `engine/seed.ts`). The builder's
 * Integrations tab replaces this once the admin lane's form routes are on main.
 */

/**
 * External Dependencies
 */
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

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

/** Node playground database. */
export const NODE_DB =
  process.env.EMFORMS_NODE_DB ?? fileURLToPath(new URL('../../playgrounds/node/data.db', import.meta.url));

/** Fixed id of the hooks form (a valid ULID). */
export const HOOKS_FORM_ID = 'frm_01JE2EHKS00000000000000000';

/** Seeds (or replaces) the form with one webhook use for `connectionId`; returns its slug. */
export function seedHooksForm(connectionId: string, slug: string): string {
  const def = createEmptyDefinition();
  def.fields = [
    createField('core/short_text', 'q_name', 'Your name', { required: true }),
    createField('core/email', 'q_email', 'Email', { required: true }),
  ];
  const settings = defaultFormSettings();
  settings.integrations = [
    { id: 'use_hook', integration: 'core/webhook', connectionId, action: 'send', enabled: true },
  ];
  settings.spam = { turnstile: false, honeypot: true, minFillMs: 0 };
  const now = new Date().toISOString();
  const form: FormDoc = {
    schemaVersion: 1,
    slug,
    title: 'Webhook (e2e)',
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
    formId: HOOKS_FORM_ID,
    rev: 1,
    createdAt: now,
    definition: def,
    spam: settings.spam,
  };
  const db = new DatabaseSync(NODE_DB);
  try {
    const put = db.prepare(
      `INSERT OR REPLACE INTO _plugin_storage (plugin_id, collection, id, data, revision) VALUES ('emforms', ?, ?, ?, ?)`,
    );
    put.run('forms', HOOKS_FORM_ID, JSON.stringify(form), `e2e-${Date.now()}`);
    put.run('form_revisions', `${HOOKS_FORM_ID}:1`, JSON.stringify(revision), 'e2e-seed');
    db.prepare(`INSERT OR REPLACE INTO options (name, value, revision) VALUES (?, ?, 'e2e-seed')`).run(
      `plugin:emforms:slug:${slug}`,
      JSON.stringify(HOOKS_FORM_ID),
    );
  } finally {
    db.close();
  }
  return slug;
}

/** Reads one plugin storage doc (read-only). */
export function readDoc<T>(collection: string, id: string): T | null {
  const db = new DatabaseSync(NODE_DB, { readOnly: true });
  try {
    const row = db
      .prepare(`SELECT data FROM _plugin_storage WHERE plugin_id = 'emforms' AND collection = ? AND id = ?`)
      .get(collection, id) as { data: string } | undefined;
    return row ? (JSON.parse(row.data) as T) : null;
  } finally {
    db.close();
  }
}

/** Reads one plugin KV value (read-only). */
export function readKv<T>(key: string): T | null {
  const db = new DatabaseSync(NODE_DB, { readOnly: true });
  try {
    const row = db.prepare(`SELECT value FROM options WHERE name = ?`).get(`plugin:emforms:${key}`) as
      | { value: string }
      | undefined;
    return row ? (JSON.parse(row.value) as T) : null;
  } finally {
    db.close();
  }
}
