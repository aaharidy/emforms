/**
 * Add-on Access Facts (apiVersion 1.2)
 *
 * What the signed-in user may see, so add-on views follow the same rules as the core admin routes.
 */

/**
 * Internal Dependencies
 */
import type { AddonAccess } from '@emforms/sdk';
import { capabilitiesFor } from '@/routes/admin/shared/roles';
import { loadSettings } from '@/routes/admin/shared/settings';
import type { RouteCtx } from './context';

/** No signed-in user (public routes, hooks, cron): nothing extra. */
export const NO_ACCESS: AddonAccess = Object.freeze({ entries: false });

/** Access of the signed-in user: Settings → "Who can see entries" + role. DB: 0 without a user, else 1 KV read. */
export async function accessFor(ctx: RouteCtx): Promise<AddonAccess> {
  if (!ctx.user) return NO_ACCESS;
  const settings = await loadSettings(ctx.kv);
  return { entries: capabilitiesFor(ctx.user.role, settings.general.entriesRole).viewEntries };
}
