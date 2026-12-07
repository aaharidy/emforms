/**
 * useAddonSync
 *
 * Copies each add-on plugin's on/off state from the EmDash manifest into core KV (ARCHITECTURE §9.2 gate).
 */

/**
 * EmDash / Astro Dependencies
 */
import { fetchManifest } from '@emdash-cms/admin';

/**
 * External Dependencies
 */
import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

/**
 * Internal Dependencies
 */
import { listAddons, setAddonState } from '@/admin/lib/api';

/** Add-on plugins use the id `emforms-<addonId>`. */
export function addonPluginId(addonId: string): string {
  return `emforms-${addonId}`;
}

/** Runs once per page load for admins; never throws. */
export function useAddonSync(enabled: boolean): void {
  const qc = useQueryClient();
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    /** Compares the manifest with our copy and posts differences. */
    const run = async (): Promise<void> => {
      const [manifest, addons] = await Promise.all([fetchManifest(), listAddons()]);
      const plugins = (manifest as { plugins?: Record<string, { enabled?: boolean }> }).plugins ?? {};
      for (const a of addons) {
        const state = plugins[addonPluginId(a.id)]?.enabled;
        if (live && a.skipped === null && typeof state === 'boolean' && state !== a.enabled) {
          await setAddonState(a.id, state);
          // add-on slots read the state from `admin/me`
          await qc.invalidateQueries({ queryKey: ['emforms', 'me'] });
        }
      }
    };
    run().catch(() => undefined);
    return () => {
      live = false;
    };
  }, [enabled, qc]);
}
