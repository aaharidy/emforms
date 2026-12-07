/**
 * Route forms/versions: the last 20 published versions.
 */

/**
 * Internal Dependencies
 */
import { idInput } from '../inputs';
import { listVersions } from '../service';
import { defineAdminRoute } from '@/routes/admin/shared/define-route';

/** Route forms/versions: the last 20 published versions. */
export const formsVersionsRoute = defineAdminRoute({
  method: 'POST',
  input: idInput,
  action: 'forms.edit',
  run: ({ repo, input }) => listVersions(repo, input.id),
});
