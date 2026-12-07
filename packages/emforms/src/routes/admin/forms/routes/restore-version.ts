/**
 * Route forms/restore-version: copies a version back into the draft.
 */

/**
 * Internal Dependencies
 */
import { restoreInput } from '../inputs';
import { restoreVersion } from '../service';
import { defineAdminRoute } from '@/routes/admin/shared/define-route';

/** Route forms/restore-version: copies a version back into the draft. */
export const formsRestoreRoute = defineAdminRoute({
  method: 'POST',
  input: restoreInput,
  action: 'forms.edit',
  run: ({ repo, input, now }) => restoreVersion(repo, input, now),
});
