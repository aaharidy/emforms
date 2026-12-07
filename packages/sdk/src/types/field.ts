/**
 * Field Type Definition (defineField)
 *
 * Core field types and add-on field types use the same shape.
 */

/**
 * External Dependencies
 */
import type { ZodType } from 'zod';

/**
 * Internal Dependencies
 */
import type { AnswerValue, Field, FieldRenderContext, FieldTypeId, Html } from '@emforms/schema';

/** How the analytics fold aggregates answers of this type. */
export type FieldAggregate = 'none' | 'count' | 'choice' | 'number' | 'nps' | 'rating';

/** Palette group in the builder. */
export type FieldCategory = 'text' | 'choice' | 'rating' | 'contact' | 'date' | 'file' | 'layout' | 'other';

/** What `defineField()` takes. */
export interface FieldTypeDef<TSettings extends object = Record<string, unknown>, TValue = AnswerValue> {
  /** Namespaced type id, e.g. `core/email`, `acme/signature`. */
  type: FieldTypeId;
  /** Settings shape version; bump with a settings migrator. */
  typeVersion: number;
  /** Builder label. */
  label: string;
  /** Builder palette group. */
  category: FieldCategory;
  /** Zod schema of the settings. */
  settings: ZodType<TSettings>;
  /** Default settings for a new field. */
  defaults: TSettings;
  /** Zod schema of one answer for this field (null = takes no answer). */
  value(field: Field<TSettings>): ZodType<TValue> | null;
  /** Renders the field to safe HTML (pure; through the `h` tag). */
  render(ctx: FieldRenderContext<TSettings>): Html;
  /** Holds personal data by default. */
  pii: boolean;
  /** Aggregation used by reports. */
  aggregate: FieldAggregate;
  /** Plain text for CSV and emails. */
  toText(value: TValue, field: Field<TSettings>): string;
  /** Client chunk id when native HTML is not enough (≤ 4 KB gz). */
  clientChunk?: string;
  /** Upgrades old settings to `typeVersion`. */
  migrateSettings?(settings: unknown, fromVersion: number): TSettings;
}
