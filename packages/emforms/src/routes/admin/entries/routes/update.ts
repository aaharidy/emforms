/**
 * Route entries/update: read, star, spam, not spam, trash, restore (max 20 per call).
 */

/**
 * Internal Dependencies
 */
import { defineAdminRoute } from '@/routes/admin/shared/define-route';
import { updateInput } from '../inputs';
import { updateEntries } from '../service';

/** Route entries/update. */
export const entriesUpdateRoute = defineAdminRoute({
  method: 'POST',
  input: updateInput,
  action: 'entries.view',
  run: ({ repo, deps, input }) => updateEntries(repo, deps, input),
});
