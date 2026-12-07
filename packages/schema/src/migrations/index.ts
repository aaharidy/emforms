/**
 * Schema Migrations
 *
 * Forward-only, pure, idempotent steps. Every reader calls `migrate*()` before using a stored doc.
 * Pre-launch: drop the dev DB instead of writing a migration.
 */

/**
 * Internal Dependencies
 */
import type { Id } from '../ids';
import type { EntryDoc } from '../types/entry';
import type { FormDoc, FormRevision, SchemaVersion } from '../types/form';
import { createMigrator, type MigrateResult } from './runner';
import { ENTRY_DOC_STEPS, FORM_DOC_STEPS, FORM_REVISION_STEPS } from './steps';

export {
  CORE_SETTINGS_MIGRATORS,
  type FieldTypeVersion,
  type FieldUpgradeResult,
  type SettingsMigrator,
  upgradeFields,
} from './fields';
export {
  createMigrator,
  type MigrateErrorCode,
  type MigrateResult,
  type MigrationStep,
  type Migrator,
  type MigratorOptions,
} from './runner';
export { ENTRY_DOC_STEPS, FORM_DOC_STEPS, FORM_REVISION_STEPS } from './steps';

/** Version every new doc is written with. */
export const CURRENT_SCHEMA_VERSION: SchemaVersion = 1;

/** Field ids at `path` (`draft` or `definition`) of a doc, or null when the shape is unknown. */
function idsAt(key: 'draft' | 'definition'): (doc: unknown) => Id[] | null {
  return (doc) => {
    const fields = (doc as Record<string, { fields?: unknown } | undefined>)[key]?.fields;
    return Array.isArray(fields) ? fields.map((f) => String((f as { id?: unknown }).id)) : null;
  };
}

/** Migrator of `forms` docs. */
export const formDocMigrator = createMigrator<FormDoc>({
  current: CURRENT_SCHEMA_VERSION,
  steps: FORM_DOC_STEPS,
  fieldIds: idsAt('draft'),
});

/** Migrator of `form_revisions` docs (revisions are upgraded in memory only, never rewritten). */
export const formRevisionMigrator = createMigrator<FormRevision>({
  current: CURRENT_SCHEMA_VERSION,
  steps: FORM_REVISION_STEPS,
  fieldIds: idsAt('definition'),
});

/** Migrator of `entries` docs; entries without `schemaVersion` are version 1. */
export const entryDocMigrator = createMigrator<EntryDoc>({
  current: CURRENT_SCHEMA_VERSION,
  steps: ENTRY_DOC_STEPS,
  missingVersion: 1,
});

/** Upgrades a stored `forms` doc to the current schema. */
export function migrateFormDoc(doc: unknown): MigrateResult<FormDoc> {
  return formDocMigrator.migrate(doc);
}

/** Upgrades a stored `form_revisions` doc to the current schema. */
export function migrateFormRevision(doc: unknown): MigrateResult<FormRevision> {
  return formRevisionMigrator.migrate(doc);
}

/** Upgrades a stored `entries` doc to the current schema. */
export function migrateEntryDoc(doc: unknown): MigrateResult<EntryDoc> {
  return entryDocMigrator.migrate(doc);
}
