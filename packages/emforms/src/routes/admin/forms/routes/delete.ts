/**
 * Route forms/delete: deletes 100 entries per call, then the form (ADMIN).
 */

/**
 * Internal Dependencies
 */
import { idInput } from '../inputs';
import { deleteFormBatch } from '../service';
import { defineAdminRoute } from '@/routes/admin/shared/define-route';

/** Route forms/delete: deletes 100 entries per call, then the form (ADMIN). */
export const formsDeleteRoute = defineAdminRoute({
  method: 'POST',
  input: idInput,
  action: 'entries.delete',
  manage: true,
  run: ({ repo, deps, input }) => deleteFormBatch(repo, deps, input.id),
});
