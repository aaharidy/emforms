/**
 * Route forms/stats: counts and 30-day counters for up to 10 forms.
 */

/**
 * Internal Dependencies
 */
import { statsInput } from '../inputs';
import { formStats } from '../service';
import { defineAdminRoute } from '@/routes/admin/shared/define-route';

/** Route forms/stats: counts and 30-day counters for up to 10 forms. */
export const formsStatsRoute = defineAdminRoute({
  method: 'POST',
  input: statsInput,
  action: 'forms.edit',
  run: ({ repo, input, now }) => formStats(repo, input.ids, now),
});
