/**
 * Route forms/get: one form for the builder.
 */

/**
 * Internal Dependencies
 */
import { idInput } from '../inputs';
import { getForm } from '../service';
import { defineAdminRoute } from '@/routes/admin/shared/define-route';

/** Route forms/get: one form for the builder. */
export const formsGetRoute = defineAdminRoute({
  method: 'POST',
  input: idInput,
  action: 'forms.edit',
  run: ({ repo, input }) => getForm(repo, input.id),
});
