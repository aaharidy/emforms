/**
 * useSlots
 *
 * Collects one slot kind from every add-on admin module (read through `usePluginAdmins()`). Add-ons that are off
 * (core copy in `admin/me`) add nothing, and nothing shows until that answer is known (no flash of off UI).
 */

/**
 * EmDash / Astro Dependencies
 */
import { usePluginAdmins } from '@emdash-cms/admin';

/**
 * Internal Dependencies
 */
import { type EmformsAdminSlots, readSlots } from '@emforms/sdk/admin';
import { useMe } from './use-me';

/** Slot kinds that hold a list of items. */
type ListKind = Exclude<keyof EmformsAdminSlots, 'integrations' | 'themeSheets'>;

/** Add-on plugins use the id `emforms-<addonId>`. */
const PLUGIN_PREFIX = 'emforms-';

/** Returns every on add-on's items for one slot kind, ordered by plugin id. */
export function useSlots<K extends keyof EmformsAdminSlots>(kind: K): NonNullable<EmformsAdminSlots[K]>[] {
  const admins = usePluginAdmins() as Record<string, unknown>;
  const me = useMe();
  const out: NonNullable<EmformsAdminSlots[K]>[] = [];
  if (!me.data) return out;
  const states = me.data.addons ?? {};
  for (const id of Object.keys(admins).sort()) {
    const addonId = id.startsWith(PLUGIN_PREFIX) ? id.slice(PLUGIN_PREFIX.length) : id;
    if (states[addonId] === false) continue;
    const items = readSlots(admins[id])?.[kind];
    if (items) out.push(items as NonNullable<EmformsAdminSlots[K]>);
  }
  return out;
}

/** Returns one flat list of slot items (empty on a Free install). */
export function useSlotItems<K extends ListKind>(kind: K): NonNullable<EmformsAdminSlots[K]>[number][] {
  return useSlots(kind).flat() as NonNullable<EmformsAdminSlots[K]>[number][];
}
