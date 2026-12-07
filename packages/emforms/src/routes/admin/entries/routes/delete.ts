/**
 * Route entries/delete: deletes entries for good (ADMIN).
 */

/**
 * Internal Dependencies
 */
import { defineAdminRoute } from '@/routes/admin/shared/define-route';
import { deleteInput } from '../inputs';
import { deleteEntries } from '../service';

/** Route entries/delete. */
export const entriesDeleteRoute = defineAdminRoute({
  method: 'POST',
  input: deleteInput,
  action: 'entries.delete',
  manage: true,
  run: ({ deps, input }) => deleteEntries(deps, input.ids),
});
