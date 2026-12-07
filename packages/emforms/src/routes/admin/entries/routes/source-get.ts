/**
 * Route entries/source-get: one add-on inbox source row for the drawer.
 */

/**
 * Internal Dependencies
 */
import type { RouteCtx } from '@/registry';
import { defineAdminRoute } from '@/routes/admin/shared/define-route';
import { sourceGetInput } from '../inputs';
import { getSourceEntry } from '../service';
import { activeAddons } from './list';

/** Route entries/source-get. */
export const entriesSourceGetRoute = defineAdminRoute({
  method: 'POST',
  input: sourceGetInput,
  action: 'entries.view',
  run: ({ repo, input, ctx }) => getSourceEntry(repo, input.id, ctx as unknown as RouteCtx, activeAddons()),
});
