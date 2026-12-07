/**
 * Dry-Run Report Types
 *
 * Shared by the import routes and the admin import page.
 */

/**
 * Internal Dependencies
 */
import type { ImportNote } from './official/map-fields';

export type { ImportNote } from './official/map-fields';

/** One field in the report. */
export interface FieldReport {
  /** Official field name. */
  name: string;
  /** Official label. */
  label: string;
  /** Official type. */
  from: string;
  /** emforms type, or null when it is not imported. */
  to: string | null;
  /** emforms field id. */
  id: string | null;
  /** Notes for this field. */
  notes: ImportNote[];
}

/** One form in the report. */
export interface FormReport {
  /** Official form id. */
  sourceId: string;
  /** Official name. */
  name: string;
  /** Official slug. */
  sourceSlug: string;
  /** Slug the draft gets here. */
  slug: string;
  /** Submissions the official plugin counted. */
  entries: number;
  /** emforms form id of an earlier import, or null. */
  importedAs: string | null;
  /** False when the form cannot be imported (see notes). */
  ok: boolean;
  /** Fields. */
  fields: FieldReport[];
  /** Form-level notes. */
  notes: ImportNote[];
}
