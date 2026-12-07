/**
 * Route forms/catalog: templates and themes (core + compatible add-ons) with their gate state.
 */

/**
 * External Dependencies
 */
import { z } from 'zod';

/**
 * Internal Dependencies
 */
import type { RouteCtx } from '@/registry';
import { defineAdminRoute } from '@/routes/admin/shared/define-route';
import type { CatalogResponse } from '@/routes/admin/types';
import { buildCatalog } from '../catalog';

/** Route forms/catalog. */
export const formsCatalogRoute = defineAdminRoute({
  method: 'GET',
  input: z.object({}),
  action: 'forms.edit',
  /** Lists every item with `source`, `available`, `gate` and `canApply`. */
  run: ({ ctx }): Promise<CatalogResponse> => buildCatalog(ctx as unknown as RouteCtx),
});
