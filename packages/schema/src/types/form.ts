/**
 * Form Document Types
 *
 * `forms` holds the editable doc; `form_revisions` holds immutable published copies.
 */

/**
 * Internal Dependencies
 */
import type { FormId, IsoDateTime } from '../ids';
import type { Ending, FormDisplay } from './display';
import type { Field } from './field';
import type { FormI18n } from './i18n';
import type { LogicRule } from './logic';
import type { FormSettings, SpamSettings } from './settings';

/** Current stored schema version. A change needs a migration + golden fixture. */
export type SchemaVersion = 1;

/** Publish state of a form. */
export type FormStatus = 'draft' | 'published' | 'closed';

/** PUBLIC part of a form: the only thing the browser ever receives. */
export interface FormDefinition {
  /** Ordered fields, including `core/page_break` and `core/statement`. */
  fields: Field[];
  /** Logic rules, run in order. */
  logic: LogicRule[];
  /** Ending screens; the first is the default. */
  endings: Ending[];
  /** Look and labels. */
  display: FormDisplay;
  /** Translation overlay (UI in v1.1). */
  i18n?: FormI18n;
  /** Add-on data keyed by add-on id. */
  ext?: Record<string, unknown>;
}

/** Doc in collection `forms`, id `frm_<ulid>`. Small; read on every submit. */
export interface FormDoc {
  /** Stored schema version. */
  schemaVersion: SchemaVersion;
  /** URL slug; unique through the KV map `slug:<slug>`. */
  slug: string;
  /** Admin title. */
  title: string;
  /** Publish state. */
  status: FormStatus;
  /** Published revision number, or null before the first publish. */
  publishedRev: number | null;
  /** What the builder edits. */
  draft: FormDefinition;
  /** PRIVATE settings. */
  settings: FormSettings;
  /** Created at. */
  createdAt: IsoDateTime;
  /** Last change. */
  updatedAt: IsoDateTime;
  /** First publish, or null. */
  publishedAt: IsoDateTime | null;
}

/** Doc in collection `form_revisions`, id `${formId}:${rev}`. Immutable. */
export interface FormRevision {
  /** Stored schema version. */
  schemaVersion: SchemaVersion;
  /** Owning form. */
  formId: FormId;
  /** Revision number, starting at 1. */
  rev: number;
  /** Published at. */
  createdAt: IsoDateTime;
  /** Public definition at publish time. */
  definition: FormDefinition;
  /** Public-safe spam flags copied from the settings. */
  spam: SpamSettings;
}
