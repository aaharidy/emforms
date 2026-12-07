/**
 * Route forms/set-status: closes or reopens a published form.
 */

/**
 * Internal Dependencies
 */
import { statusInput } from '../inputs';
import { setStatus } from '../service';
import { defineAdminRoute } from '@/routes/admin/shared/define-route';

/** Route forms/set-status: closes or reopens a published form. */
export const formsSetStatusRoute = defineAdminRoute({
  method: 'POST',
  input: statusInput,
  action: 'forms.edit',
  run: ({ repo, deps, input }) => setStatus(repo, deps, input),
});
