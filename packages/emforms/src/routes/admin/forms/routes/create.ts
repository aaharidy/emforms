/**
 * Route forms/create: a new draft form, blank or from a template (only templates whose gate is `on`).
 */

/**
 * Internal Dependencies
 */
import type { RouteCtx } from '@/registry';
import { defineAdminRoute } from '@/routes/admin/shared/define-route';
import { capabilitiesFor } from '@/routes/admin/shared/roles';
import { catalogTemplates, coreTemplates } from '../catalog';
import { createInput } from '../inputs';
import { createForm } from '../service';

/** Route forms/create. */
export const formsCreateRoute = defineAdminRoute({
  method: 'POST',
  input: createInput,
  action: 'forms.edit',
  /** Creates the form with the site defaults; new entries are emailed to its maker when they may read entries. */
  run: async ({ repo, deps, input, settings, ctx }) => {
    const templates = input.template ? await catalogTemplates(ctx as unknown as RouteCtx) : coreTemplates();
    // EmDash has no site admin address and listing users needs `users:read`; the signed-in creator is the team.
    const mayRead = capabilitiesFor(ctx.user?.role ?? 0, settings.general.entriesRole).viewEntries;
    return createForm(repo, deps, input, templates, settings, mayRead ? (ctx.user?.email ?? null) : null);
  },
});
