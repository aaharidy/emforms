/**
 * E2E DB Reader
 *
 * Reads entries of the seeded form from the playground database behind a base URL (test-only checks).
 */

/**
 * External Dependencies
 */
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

/**
 * Internal Dependencies
 */
import { E2E_FORM_ID, localD1Files } from './seed';

/** One stored entry (the parts the specs check). */
export interface StoredEntry {
  /** Entry id. */
  id: string;
  /** Status. */
  status: string;
  /** Spam reason. */
  spamReason: string | null;
  /** Answers. */
  answers: Record<string, unknown>;
  /** Files. */
  files: Array<{ filename: string }>;
}

/** Database files of the playground serving `baseURL`. */
function filesFor(baseURL: string): string[] {
  const nodePort = new URL(process.env.EMFORMS_NODE_URL ?? 'http://127.0.0.1:4500').port;
  if (new URL(baseURL).port === nodePort) {
    return [process.env.EMFORMS_NODE_DB ?? fileURLToPath(new URL('../../playgrounds/node/data.db', import.meta.url))];
  }
  return localD1Files(fileURLToPath(new URL('../../playgrounds/cloudflare', import.meta.url)));
}

/** Entries of a seeded form (default: `contact`) whose `q_name` answer equals `name`. */
export function entriesNamed(baseURL: string, name: string, formId: string = E2E_FORM_ID): StoredEntry[] {
  const out: StoredEntry[] = [];
  for (const file of filesFor(baseURL)) {
    let db: DatabaseSync | null = null;
    try {
      db = new DatabaseSync(file, { readOnly: true });
      const rows = db
        .prepare(`SELECT id, data FROM _plugin_storage WHERE plugin_id = 'emforms' AND collection = 'entries'`)
        .all() as Array<{ id: string; data: string }>;
      for (const r of rows) {
        const d = JSON.parse(r.data) as Omit<StoredEntry, 'id'> & { formId: string };
        if (d.formId === formId && d.answers.q_name === name) out.push({ id: r.id, ...d });
      }
    } catch {
      // Not the EmDash database.
    } finally {
      db?.close();
    }
  }
  return out;
}
