/**
 * Route entries/empty: empties Spam or Trash, 100 per call (ADMIN).
 */

/**
 * Internal Dependencies
 */
import { defineAdminRoute } from '@/routes/admin/shared/define-route';
import { emptyInput } from '../inputs';
import { emptyFolder } from '../service';

/** Route entries/empty. */
export const entriesEmptyRoute = defineAdminRoute({
  method: 'POST',
  input: emptyInput,
  action: 'entries.delete',
  manage: true,
  run: ({ repo, deps, input }) => emptyFolder(repo, deps, input),
});
