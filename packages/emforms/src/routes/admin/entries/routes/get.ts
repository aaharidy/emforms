/**
 * Route entries/get: one entry for the drawer.
 */

/**
 * Internal Dependencies
 */
import { defineAdminRoute } from '@/routes/admin/shared/define-route';
import { getInput } from '../inputs';
import { getEntry } from '../service';

/** Route entries/get. */
export const entriesGetRoute = defineAdminRoute({
  method: 'POST',
  input: getInput,
  action: 'entries.view',
  run: ({ repo, deps, input }) => getEntry(repo, deps, input.id, input.markRead),
});
