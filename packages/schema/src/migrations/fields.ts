/**
 * Field Settings Migrations
 *
 * Each field type versions its own settings (`typeVersion`). Ids and types never change here.
 */

/**
 * Internal Dependencies
 */
import { CORE_TYPE_VERSIONS, isCoreFieldType } from '../fields/catalog';
import type { Id } from '../ids';
import type { Field } from '../types/field';
import type { FormDefinition } from '../types/form';

/** Upgrades settings from `fromVersion` to the type's current version (same contract as SDK `migrateSettings`). */
export type SettingsMigrator = (settings: unknown, fromVersion: number) => Record<string, unknown>;

/** Current version + migrator of one field type. */
export interface FieldTypeVersion {
  /** Current `typeVersion`. */
  typeVersion: number;
  /** Upgrader; needed once `typeVersion` is above 1. */
  migrateSettings?: SettingsMigrator;
}

/** Core settings migrators (none yet: every core type is at version 1). */
export const CORE_SETTINGS_MIGRATORS: Readonly<Record<string, SettingsMigrator>> = {};

/** Result of upgrading the fields of a definition. */
export interface FieldUpgradeResult {
  /** Definition with upgraded fields (the input when nothing changed). */
  definition: FormDefinition;
  /** True when a field was upgraded. */
  changed: boolean;
  /** Fields that could not be upgraded (no migrator, or it threw); kept as they were. */
  failed: Id[];
}

/** Upgrades every field whose `typeVersion` is behind its type. Pure; never throws. */
export function upgradeFields(
  definition: FormDefinition,
  addonTypes: Readonly<Record<string, FieldTypeVersion>> = {},
): FieldUpgradeResult {
  let changed = false;
  const failed: Id[] = [];
  const fields = definition.fields.map((field): Field => {
    const info: FieldTypeVersion | undefined = isCoreFieldType(field.type)
      ? {
          typeVersion: CORE_TYPE_VERSIONS[field.type],
          ...(CORE_SETTINGS_MIGRATORS[field.type] ? { migrateSettings: CORE_SETTINGS_MIGRATORS[field.type] } : {}),
        }
      : addonTypes[field.type];
    if (!info || field.typeVersion >= info.typeVersion) return field;
    if (!info.migrateSettings) {
      failed.push(field.id);
      return field;
    }
    try {
      const settings = info.migrateSettings(JSON.parse(JSON.stringify(field.settings)), field.typeVersion);
      changed = true;
      return { ...field, typeVersion: info.typeVersion, settings };
    } catch {
      failed.push(field.id);
      return field;
    }
  });
  return { definition: changed ? { ...definition, fields } : definition, changed, failed };
}
