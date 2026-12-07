/**
 * System Admin Routes
 *
 * `admin/me` (capabilities), `addons/list` and `addons/state` (ADMIN), `dashboard/summary`, `reports/summary`.
 */

/**
 * EmDash / Astro Dependencies
 */
import type { PluginRoute } from 'emdash';

/**
 * External Dependencies
 */
import { z } from 'zod';

/**
 * Internal Dependencies
 */
import { getAddon } from '@emforms/sdk';
import { isAddonEnabled, type MergedAddons, saveAddonEnabled } from '@/registry';
import { dashboardRoute } from '@/routes/admin/dashboard/summary';
import { reportsSummaryRoute } from '@/routes/admin/reports/summary';
import { defineAdminRoute } from '@/routes/admin/shared/define-route';
import { NotFoundError } from '@/routes/admin/shared/errors';
import { capabilitiesFor } from '@/routes/admin/shared/roles';
import type { AddonRow, MeResponse } from '@/routes/admin/types';

/** Product name of an add-on: its label, else its id capitalised (never the bare package id). */
function addonLabel(id: string, label: string | undefined): string {
  return label ?? `${id.charAt(0).toUpperCase()}${id.slice(1)}`;
}

/** Input of `addons/state`. */
export const addonStateInput = z.object({ id: z.string().regex(/^[a-z][a-z0-9]{1,15}$/), enabled: z.boolean() });

/** Builds the system routes for the merged add-on set. */
export function systemAdminRoutes(merged: MergedAddons, filesDriver: string | null): Record<string, PluginRoute> {
  const me = defineAdminRoute({
    method: 'GET',
    input: z.object({}),
    action: 'forms.edit',
    /** Role, capabilities and add-on on/off of the caller. DB: 1 KV read per add-on (cached 60 s). */
    run: async ({ ctx, settings }): Promise<MeResponse> => {
      const role = ctx.user?.role ?? 0;
      const addons: Record<string, boolean> = {};
      for (const a of merged.active) addons[a.id] = await isAddonEnabled(ctx.kv, a.id);
      for (const s of merged.skipped) addons[s.id] = false;
      return { role, caps: capabilitiesFor(role, settings.general.entriesRole), addons };
    },
  });
  const list = defineAdminRoute({
    method: 'GET',
    input: z.object({}),
    action: 'settings.manage',
    manage: true,
    /** Active and skipped add-ons with their on/off state. DB: 1 per add-on. */
    run: async ({ ctx }): Promise<AddonRow[]> => {
      const active = await Promise.all(
        merged.active.map(async (a) => ({
          id: a.id,
          label: addonLabel(a.id, a.label),
          version: a.version,
          enabled: await isAddonEnabled(ctx.kv, a.id),
          skipped: null,
        })),
      );
      const skipped = merged.skipped.map((s) => ({
        id: s.id,
        label: addonLabel(s.id, getAddon(s.id)?.label),
        version: getAddon(s.id)?.version ?? '',
        enabled: false,
        skipped: s.code,
      }));
      return [...active, ...skipped];
    },
  });
  const state = defineAdminRoute({
    method: 'POST',
    input: addonStateInput,
    action: 'settings.manage',
    manage: true,
    /** Saves the core KV copy of an add-on on/off state. DB: 1. */
    run: async ({ input, ctx }) => {
      if (!merged.active.some((a) => a.id === input.id)) throw new NotFoundError('This add-on is not installed.');
      await saveAddonEnabled(ctx.kv, input.id, input.enabled);
      return { id: input.id, enabled: input.enabled };
    },
  });
  return {
    'admin/me': me,
    'addons/list': list,
    'addons/state': state,
    'dashboard/summary': dashboardRoute(filesDriver),
    'reports/summary': reportsSummaryRoute,
  } as Record<string, PluginRoute>;
}
