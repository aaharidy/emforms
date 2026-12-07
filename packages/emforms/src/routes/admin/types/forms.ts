/**
 * Admin Route Contract: forms
 */

/**
 * Internal Dependencies
 */
import type { FormDefinition, FormDoc, FormMode, FormSettings, FormStatus } from '@emforms/schema';
import type { GateResult, ThemeDef } from '@emforms/sdk';
import type { Capabilities } from '../shared/roles';

/** `admin/me`: who is signed in and what they may do. */
export interface MeResponse {
  /** Role level. */
  role: number;
  /** Allowed actions. */
  caps: Capabilities;
  /** Add-on on/off by add-on id (core copy; skipped add-ons are off). The admin hides slots of add-ons that are off. */
  addons?: Record<string, boolean>;
}

/** One row of the forms list. */
export interface FormRow {
  /** Form id. */
  id: string;
  /** Title. */
  title: string;
  /** Slug. */
  slug: string;
  /** Publish state. */
  status: FormStatus;
  /** Draft display mode. */
  mode: FormMode;
  /** Questions in the draft. */
  questions: number;
  /** Published revision, or null. */
  publishedRev: number | null;
  /** Created at. */
  createdAt: string;
  /** Last change. */
  updatedAt: string;
}

/** `forms/stats`: counts for one form (last 30 days for counters). */
export interface FormStats {
  /** Form id. */
  id: string;
  /** Inbox entries, all time (new + read). */
  entries: number;
  /** Unread entries, all time. */
  unread: number;
  /** Spam stored, last 30 days. */
  spam: number;
  /** Views, last 30 days. */
  views: number;
  /** Starts, last 30 days. */
  starts: number;
  /** Completions, last 30 days. */
  completes: number;
}

/** `forms/get`. */
export interface FormDetail {
  /** Form id. */
  id: string;
  /** The form doc (settings included; no secrets live there). */
  doc: FormDoc;
  /** Storage revision for the next save. */
  revision: string;
  /** Draft differs from the published revision. */
  unpublishedChanges: boolean;
}

/** `forms/save-draft` and `forms/publish` result. */
export interface SaveResult {
  /** New storage revision. */
  revision: string;
  /** Saved at. */
  updatedAt: string;
  /** Published revision number (publish only). */
  rev?: number;
}

/** One published version. */
export interface VersionRow {
  /** Revision number. */
  rev: number;
  /** Published at. */
  createdAt: string;
  /** Questions in that version. */
  questions: number;
}

/** A template in the picker (definition included for the spine preview). */
export interface TemplateSummary {
  /** Namespaced id. */
  id: string;
  /** Name in the picker. */
  label: string;
  /** One line. */
  description: string;
  /** Picker group. */
  category: string;
  /** Suggested form title. */
  suggestedTitle: string;
  /** Definition copied into the new form. */
  definition: FormDefinition;
  /** Private settings copied too (core templates), or null for defaults. */
  settings: FormSettings | null;
}

/** Gate state of one catalog item (core items are always `on`). */
export interface CatalogFlags {
  /** `core` or the add-on id. */
  source: string;
  /** Add-on name shown as a badge (e.g. `Pro`); absent for core items. */
  sourceLabel?: string;
  /** False when its add-on is off or the add-on's gate answers `off`. */
  available: boolean;
  /** The add-on gate answer: `on`, `read-only` (lapsed licence) or `off`. */
  gate: GateResult;
  /** True only when `gate` is `on`: a new form may start from it, or a form may switch to it. */
  canApply: boolean;
}

/** A template in the catalog. */
export type CatalogTemplate = TemplateSummary & CatalogFlags;

/** A theme in the catalog. */
export type CatalogTheme = ThemeDef & CatalogFlags;

/** `forms/catalog`: templates and themes from core and every compatible add-on, with their gate state. */
export interface CatalogResponse {
  /** Templates. */
  templates: CatalogTemplate[];
  /** Themes. */
  themes: CatalogTheme[];
}
