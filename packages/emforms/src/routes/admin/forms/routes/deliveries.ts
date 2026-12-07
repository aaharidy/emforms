/**
 * Route forms/deliveries: last 5 deliveries of a form (Integrations tab).
 */

/**
 * Internal Dependencies
 */
import { idInput } from '../inputs';
import { defineAdminRoute } from '@/routes/admin/shared/define-route';

/** Route forms/deliveries: last 5 deliveries of a form (Integrations tab). */
export const formsDeliveriesRoute = defineAdminRoute({
  method: 'POST',
  input: idInput,
  action: 'forms.edit',
  run: ({ repo, input }) => repo.kv.recentDeliveries(input.id),
});
