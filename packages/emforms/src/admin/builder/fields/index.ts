/**
 * Builder Field Registry
 *
 * The 17 core field types in palette order. Add-on field types appear with a generic panel.
 */

/**
 * External Dependencies
 */
import { PuzzlePiece } from '@phosphor-icons/react';

/**
 * Internal Dependencies
 */
import { type CoreFieldType, createField, isCoreFieldType } from '@emforms/schema';
import type { Field, FieldTypeId } from '@emforms/schema';
import { newFieldId } from '@/admin/lib/ids';
import { type MessageKey, t } from '@/admin/lib/i18n';
import { choiceUi } from './choice';
import { emailUi, phoneUi, urlUi } from './contact-fields';
import { longTextUi } from './long-text';
import { dateUi, numberUi } from './number-date';
import { npsUi, ratingUi, scaleUi, yesNoUi } from './opinion-fields';
import { consentUi, fileUi, hiddenUi, pageBreakUi, statementUi } from './other-fields';
import { shortTextUi } from './short-text';
import type { FieldUi } from './types';

export type { FieldSettingsProps, FieldUi } from './types';

/** Core field types, palette order. */
export const FIELD_UIS: readonly FieldUi[] = [
  shortTextUi,
  longTextUi,
  emailUi,
  phoneUi,
  urlUi,
  numberUi,
  dateUi,
  choiceUi,
  yesNoUi,
  consentUi,
  ratingUi,
  npsUi,
  scaleUi,
  fileUi,
  hiddenUi,
  statementUi,
  pageBreakUi,
];

/** Lookup by type id. */
const BY_TYPE = new Map(FIELD_UIS.map((u) => [u.type, u]));

/** Fallback for types from add-ons (no settings panel in core). */
const UNKNOWN: FieldUi = {
  type: 'core/unknown',
  icon: PuzzlePiece,
  keywords: '',
  defaults: () => ({ label: '', settings: {} }),
};

/** Builder side of a type (fallback for unknown types). */
export function fieldUi(type: FieldTypeId): FieldUi {
  return BY_TYPE.get(type) ?? UNKNOWN;
}

/** Human name of a type. */
export function typeName(type: FieldTypeId): string {
  return BY_TYPE.has(type) ? t(`type.${type}` as MessageKey) : t('type.unknown');
}

/** Creates a new field: schema defaults and type version, then the builder's label and settings. */
export function newField(type: FieldTypeId): Field {
  const { label, settings, ...flags } = fieldUi(type).defaults();
  if (!isCoreFieldType(type)) return { id: newFieldId(), type, typeVersion: 1, label, settings, ...flags };
  return createField(type as CoreFieldType, newFieldId(), label, { ...flags, settings } as never);
}

/** Palette search: name or keywords contain the text. */
export function searchTypes(query: string): FieldUi[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...FIELD_UIS];
  return FIELD_UIS.filter((u) => `${typeName(u.type)} ${u.keywords}`.toLowerCase().includes(q));
}
