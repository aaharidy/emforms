/**
 * Migration Runner
 *
 * Forward-only, pure, idempotent. Docs are upgraded in memory on read and written back on the next save.
 * A doc newer than the code is refused (`SCHEMA_TOO_NEW` = admin read-only mode), never guessed at.
 */

/**
 * Internal Dependencies
 */
import type { Id } from '../ids';

/** One migration step: reads version `from`, returns version `to = from + 1`. Never throws on a valid doc. */
export interface MigrationStep {
  /** Version it reads. */
  from: number;
  /** Version it writes. */
  to: number;
  /** Pure upgrade of a deep copy (may mutate the copy it gets). */
  up(doc: unknown): unknown;
}

/** Why a migration did not produce a doc. */
export type MigrateErrorCode = 'SCHEMA_TOO_NEW' | 'INVALID_DOC' | 'MIGRATION_FAILED' | 'FIELD_IDS_CHANGED';

/** Outcome of one migration. */
export type MigrateResult<T> =
  | {
      /** Upgraded (or already current). */
      ok: true;
      /** The doc at the current version. */
      doc: T;
      /** Version read. */
      from: number;
      /** True when a step ran (write it back on the next save). */
      migrated: boolean;
    }
  | {
      /** Not upgraded. */
      ok: false;
      /** Why. */
      code: MigrateErrorCode;
      /** Version read, when known. */
      from: number | null;
      /** Plain message for the admin. */
      message: string;
    };

/** Options of a migrator. */
export interface MigratorOptions {
  /** Version the code writes. */
  current: number;
  /** Steps in order, from 1 to `current`. */
  steps: readonly MigrationStep[];
  /** Version of a doc that has no `schemaVersion` (entries written before the field existed); omit to refuse. */
  missingVersion?: number;
  /** Field ids of a doc in order; when given, a step that changes them fails (ids never change). */
  fieldIds?(doc: unknown): Id[] | null;
}

/** A migrator for one doc kind. */
export interface Migrator<T> {
  /** Version the code writes. */
  readonly current: number;
  /** Upgrades one doc. */
  migrate(doc: unknown): MigrateResult<T>;
}

/** Deep copy of JSON data. */
function copy<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/** Throws at module load when the step chain has a gap (a programming error, caught by tests). */
function assertChain(options: MigratorOptions): void {
  options.steps.forEach((s, i) => {
    if (s.from !== i + 1 || s.to !== s.from + 1)
      throw new Error(`Migration steps must go 1→2→…; step ${i} is ${s.from}→${s.to}.`);
  });
  if (options.steps.length !== options.current - 1)
    throw new Error(`Need ${options.current - 1} steps, got ${options.steps.length}.`);
}

/** Builds a migrator from a step chain. */
export function createMigrator<T>(options: MigratorOptions): Migrator<T> {
  assertChain(options);
  return {
    current: options.current,
    /** Upgrades one doc to `current`; never throws. */
    migrate(input: unknown): MigrateResult<T> {
      if (typeof input !== 'object' || input === null || Array.isArray(input)) {
        return { ok: false, code: 'INVALID_DOC', from: null, message: 'The stored document is not an object.' };
      }
      const raw = (input as { schemaVersion?: unknown }).schemaVersion;
      const from = raw === undefined ? options.missingVersion : raw;
      if (typeof from !== 'number' || !Number.isInteger(from) || from < 1) {
        return {
          ok: false,
          code: 'INVALID_DOC',
          from: null,
          message: 'The stored document has no valid schemaVersion.',
        };
      }
      if (from > options.current) {
        return {
          ok: false,
          code: 'SCHEMA_TOO_NEW',
          from,
          message: `Saved by a newer emforms (schema ${from}). Update the plugin; the form is read-only until then.`,
        };
      }
      if (from === options.current) return { ok: true, doc: input as T, from, migrated: false };
      let doc: unknown = copy(input);
      const before = options.fieldIds?.(doc) ?? null;
      try {
        for (const step of options.steps.slice(from - 1)) {
          doc = step.up(doc);
          (doc as { schemaVersion: number }).schemaVersion = step.to;
        }
      } catch {
        return {
          ok: false,
          code: 'MIGRATION_FAILED',
          from,
          message: `Could not upgrade the document from schema ${from}.`,
        };
      }
      const after = options.fieldIds?.(doc) ?? null;
      if (before && after && before.join(',') !== after.join(',')) {
        return {
          ok: false,
          code: 'FIELD_IDS_CHANGED',
          from,
          message: 'A migration changed field ids; ids must never change.',
        };
      }
      return { ok: true, doc: doc as T, from, migrated: true };
    },
  };
}
