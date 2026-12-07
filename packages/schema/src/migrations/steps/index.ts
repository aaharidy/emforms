/**
 * Migration Steps
 *
 * v1 is the baseline: no steps yet. A stored-shape change adds `v1-to-v2.ts` here, bumps
 * `CURRENT_SCHEMA_VERSION`, and adds a golden fixture under `fixtures/schema/v1/`. Old steps are never edited.
 */

/**
 * Internal Dependencies
 */
import type { MigrationStep } from '../runner';

/** Steps of `forms` docs, in order. */
export const FORM_DOC_STEPS: readonly MigrationStep[] = [];

/** Steps of `form_revisions` docs, in order. */
export const FORM_REVISION_STEPS: readonly MigrationStep[] = [];

/** Steps of `entries` docs, in order. */
export const ENTRY_DOC_STEPS: readonly MigrationStep[] = [];
