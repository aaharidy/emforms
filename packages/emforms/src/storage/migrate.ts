/**
 * Migrate on Read
 *
 * Every stored doc passes the schema's `migrate*()` (never throws). A doc that cannot be read at this version
 * (`SCHEMA_TOO_NEW` after a downgrade, or invalid) reads as missing on public paths.
 */

/**
 * Internal Dependencies
 */
import {
  type EntryDoc,
  type FormDoc,
  type FormRevision,
  migrateEntryDoc,
  migrateFormDoc,
  migrateFormRevision,
} from '@emforms/schema';

/** Upgraded form doc, or null. */
export function readForm(raw: unknown): FormDoc | null {
  if (raw === null || raw === undefined) return null;
  const r = migrateFormDoc(raw);
  return r.ok ? r.doc : null;
}

/** Upgraded revision, or null. */
export function readRevision(raw: unknown): FormRevision | null {
  if (raw === null || raw === undefined) return null;
  const r = migrateFormRevision(raw);
  return r.ok ? r.doc : null;
}

/** Upgraded entry, or null. */
export function readEntry(raw: unknown): EntryDoc | null {
  if (raw === null || raw === undefined) return null;
  const r = migrateEntryDoc(raw);
  return r.ok ? r.doc : null;
}
