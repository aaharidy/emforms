/**
 * Builder Field Type Contract
 *
 * What each field type gives the builder: palette name and icon, defaults, and its settings panel.
 */

/**
 * External Dependencies
 */
import type { Icon } from '@phosphor-icons/react';
import type { ComponentType } from 'react';

/**
 * Internal Dependencies
 */
import type { Field, FieldTypeId } from '@emforms/schema';

/** Props of a type settings panel. */
export interface FieldSettingsProps {
  /** The field. */
  field: Field;
  /** Merges a patch into `field.settings`. */
  onSettings: (patch: Record<string, unknown>) => void;
  /** Read-only (no edit rights). */
  readOnly: boolean;
}

/** Builder side of one field type. */
export interface FieldUi {
  /** Type id. */
  type: FieldTypeId;
  /** Palette icon. */
  icon: Icon;
  /** Words that find it in the palette search. */
  keywords: string;
  /** New field values (label, settings, flags). */
  defaults: () => Pick<Field, 'label' | 'settings'> & Partial<Field>;
  /** Type settings panel, when the type has settings. */
  Settings?: ComponentType<FieldSettingsProps>;
}

/** Reads a typed settings object. */
export function settingsOf<T>(field: Field): Partial<T> {
  return field.settings as Partial<T>;
}
