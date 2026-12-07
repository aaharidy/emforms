/**
 * Route entries/counts: folder counts for the tabs.
 */

/**
 * Internal Dependencies
 */
import { defineAdminRoute } from '@/routes/admin/shared/define-route';
import { countsInput } from '../inputs';
import { entryCounts } from '../service';

/** Route entries/counts. */
export const entriesCountsRoute = defineAdminRoute({
  method: 'POST',
  input: countsInput,
  action: 'entries.view',
  run: ({ repo, input, now }) => entryCounts(repo, input, now),
});
