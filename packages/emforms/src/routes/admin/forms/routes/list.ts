/**
 * Route forms/list: every form for the list page.
 */

/**
 * External Dependencies
 */
import { z } from 'zod';

/**
 * Internal Dependencies
 */
import { listForms } from '../service';
import { defineAdminRoute } from '@/routes/admin/shared/define-route';

/** Route forms/list: every form for the list page. */
export const formsListRoute = defineAdminRoute({
  method: 'GET',
  input: z.object({}),
  action: 'forms.edit',
  run: ({ repo }) => listForms(repo),
});
