/**
 * Route forms/save-draft: builder autosave.
 */

/**
 * Internal Dependencies
 */
import type { RouteCtx } from '@/registry';
import { defineAdminRoute } from '@/routes/admin/shared/define-route';
import { capabilitiesFor } from '@/routes/admin/shared/roles';
import { assertThemeUsable } from '../catalog';
import { saveDraftInput } from '../inputs';
import { saveDraft } from '../service';

/** Route forms/save-draft: builder autosave (a theme change is gated; the saved theme always stays; add-ons check settings). */
export const formsSaveDraftRoute = defineAdminRoute({
  method: 'POST',
  input: saveDraftInput,
  action: 'forms.edit',
  run: ({ repo, deps, input, now, ctx, settings }) =>
    saveDraft(
      repo,
      input,
      now,
      (id) => assertThemeUsable(ctx as unknown as RouteCtx, id),
      // Notify rules and integration uses send entry data out: only roles that may see entries change them.
      capabilitiesFor(ctx.user?.role ?? 0, settings.general.entriesRole).viewEntries,
      deps,
    ),
});
