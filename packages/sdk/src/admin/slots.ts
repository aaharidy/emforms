/**
 * Admin Slot Types (public add-on admin API)
 *
 * An add-on admin module exports `emforms: EmformsAdminSlots`; core pages read it with `usePluginAdmins()`.
 * Core pages must look complete with every slot empty.
 */

/**
 * External Dependencies
 */
import type { ComponentType } from 'react';

/**
 * Internal Dependencies
 */
import type { Field, FormDefinition, FormSettings, IntegrationUse } from '@emforms/schema';

/** Props of a builder panel. */
export interface BuilderPanelProps {
  /** Form id. */
  formId: string;
  /** Current draft (read-only copy). */
  draft: FormDefinition;
  /** Current private settings (read-only copy). */
  settings: FormSettings;
  /** Sends a patch of `settings.ext[addonId]`. */
  onChange: (patch: Record<string, unknown>) => void;
  /** Read-only (licence lapsed or published id frozen). */
  readOnly: boolean;
  /** Problems from the last save, paths from `settings.ext` (e.g. `pro.caps.total`); empty when it saved (SDK 1.3). */
  issues?: ReadonlyArray<{ path: string; code: string; message: string }>;
}

/** Props of an inbox column cell. */
export interface InboxCellProps {
  /** Entry id (or an inbox source row id, e.g. `prt_…`). */
  entryId: string;
  /** `entry.ext[addonId]`. */
  ext: unknown;
  /** Inbox source id (`<addonId>/<name>`) for rows an add-on added; absent for entries (SDK 1.1). */
  source?: string;
}

/** Props of an entry drawer section. */
export interface EntrySectionProps {
  /** Entry id (or an inbox source row id). */
  entryId: string;
  /** Form id. */
  formId: string;
  /** Inbox source id for rows an add-on added; absent for entries (SDK 1.1). */
  source?: string;
}

/** Props of a report card. */
export interface ReportCardProps {
  /** Form id. */
  formId: string;
  /** Field id the card is for. */
  fieldId: string;
  /** Month filter `yyyy-mm`, or null for all. */
  month: string | null;
}

/** Props of a form-list badge. */
export interface FormBadgeProps {
  /** Form id. */
  formId: string;
}

/** Props of an integration mapper (Pro mapping + conditions). */
export interface IntegrationMapperProps {
  /** Form id. */
  formId: string;
  /** Integration use id. */
  useId: string;
  /** Sends a patch of the integration use. */
  onChange: (patch: Record<string, unknown>) => void;
  /** The use as the builder has it now, unsaved edits included (SDK 1.1; older cores leave it out). */
  use?: IntegrationUse;
  /** Questions of the current draft (SDK 1.1). */
  fields?: readonly Field[];
  /** View only: the user cannot edit forms (SDK 1.1). */
  readOnly?: boolean;
}

/** One slot item. */
export interface SlotItem<P> {
  /** Unique id, prefixed by add-on id. */
  id: string;
  /** Label (panels, columns). */
  label?: string;
  /** Icon beside the label where the core shows one (builder Settings sub-nav); decorative (SDK 1.4). */
  icon?: ComponentType<{ size?: number; 'aria-hidden'?: boolean | 'true' }>;
  /** Component. */
  component: ComponentType<P>;
}

/** Slot content one add-on contributes. Every key is optional. */
export interface EmformsAdminSlots {
  /** Builder side panels. */
  builderPanels?: SlotItem<BuilderPanelProps>[];
  /** Inbox columns. */
  inboxColumns?: SlotItem<InboxCellProps>[];
  /** Entry drawer sections. */
  entrySections?: SlotItem<EntrySectionProps>[];
  /** Report cards, per field type. */
  reportCards?: Array<SlotItem<ReportCardProps> & { fieldTypes: string[] }>;
  /** Badges in the forms list. */
  formListBadges?: SlotItem<FormBadgeProps>[];
  /** Integration mapping UI. */
  integrationMappers?: SlotItem<IntegrationMapperProps>[];
  /** Lazy admin parts per integration id. */
  integrations?: Record<string, () => Promise<unknown>>;
  /** Theme CSS text by theme id (the same file the site gets), adopted into the builder preview (SDK 1.3). */
  themeSheets?: Record<string, string>;
}

/** One slot kind. */
export type SlotKind = keyof EmformsAdminSlots;
