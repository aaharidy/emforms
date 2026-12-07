/**
 * Route forms/duplicate: copies a form as a new draft.
 */

/**
 * Internal Dependencies
 */
import { idInput } from '../inputs';
import { duplicateForm } from '../service';
import { defineAdminRoute } from '@/routes/admin/shared/define-route';

/** Route forms/duplicate: copies a form as a new draft. */
export const formsDuplicateRoute = defineAdminRoute({
  method: 'POST',
  input: idInput,
  action: 'forms.edit',
  run: ({ repo, deps, input }) => duplicateForm(repo, deps, input.id),
});
