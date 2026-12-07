/**
 * Route forms/publish: publishes the draft as a new version.
 */

/**
 * Internal Dependencies
 */
import { publishInput } from '../inputs';
import { publishForm } from '../service';
import { defineAdminRoute } from '@/routes/admin/shared/define-route';

/** Route forms/publish: publishes the draft as a new version. */
export const formsPublishRoute = defineAdminRoute({
  method: 'POST',
  input: publishInput,
  action: 'forms.edit',
  run: ({ repo, deps, input }) => publishForm(repo, deps, input),
});
