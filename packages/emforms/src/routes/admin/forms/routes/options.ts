/**
 * Route forms/options: the choices of the editor's Form block picker.
 */

/**
 * External Dependencies
 */
import { z } from 'zod';

/**
 * Internal Dependencies
 */
import { formOptions } from '../service';
import { defineAdminRoute } from '@/routes/admin/shared/define-route';

/** Route forms/options: `{ items: [{ id, name }] }`, the shape EmDash's Block Kit select reads (POST `{}`). */
export const formsOptionsRoute = defineAdminRoute({
  method: 'POST',
  input: z.object({}),
  action: 'forms.edit',
  run: ({ repo }) => formOptions(repo),
});
