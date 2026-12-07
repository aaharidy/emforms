/**
 * Route entries/export-page: one page of full entries for the CSV the browser builds (ADMIN).
 */

/**
 * Internal Dependencies
 */
import { defineAdminRoute } from '@/routes/admin/shared/define-route';
import { listInput } from '../inputs';
import { exportPage } from '../service';

/** Route entries/export-page. */
export const entriesExportRoute = defineAdminRoute({
  method: 'POST',
  input: listInput,
  action: 'entries.export',
  manage: true,
  run: ({ repo, input, now }) => exportPage(repo, input, now),
});
