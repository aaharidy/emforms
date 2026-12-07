/**
 * Forms: Add-on Settings Check
 *
 * Runs every add-on's `settings.validate` hook (through the on/off dispatcher) before the builder saves or publishes.
 */

/**
 * Internal Dependencies
 */
import type { FormDefinition, FormSettings } from '@emforms/schema';
import type { EngineDeps } from '@/engine/deps';
import { InvalidSettingsError } from '@/routes/admin/shared/errors';

/** Refuses settings an add-on reports issues for; paths start at `settings.`. DB: what the add-ons read. */
export async function assertAddonSettings(
  deps: EngineDeps,
  formId: string,
  definition: FormDefinition,
  settings: FormSettings,
): Promise<void> {
  const issues = await deps.hooks.validateSettings({ formId, definition, settings });
  if (!issues.length) return;
  throw new InvalidSettingsError(
    issues[0]?.message ?? 'These settings are not valid.',
    issues.map((i) => ({ path: `settings.${i.path}`, code: i.code, message: i.message })),
  );
}
