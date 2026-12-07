/**
 * Route entries/list: one inbox page (entries + rows of add-on inbox sources).
 */

/**
 * Internal Dependencies
 */
import { boundAddon, type RouteCtx } from '@/registry';
import { adminAddonIds, defineAdminRoute } from '@/routes/admin/shared/define-route';
import { listInput } from '../inputs';
import { listInbox } from '../service';

/** Active add-on definitions (inbox sources). */
export function activeAddons() {
  return adminAddonIds()
    .map((id) => boundAddon(id))
    .filter((a) => a !== undefined);
}

/** Route entries/list. */
export const entriesListRoute = defineAdminRoute({
  method: 'POST',
  input: listInput,
  action: 'entries.view',
  run: ({ repo, input, now, ctx }) => listInbox(repo, input, now, ctx as unknown as RouteCtx, activeAddons()),
});
