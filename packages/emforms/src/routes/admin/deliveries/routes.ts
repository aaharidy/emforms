/**
 * Deliveries Routes
 *
 * `deliveries/list` (EDITOR, like the builder's recent deliveries) and `deliveries/retry` (ADMIN).
 */

/**
 * EmDash / Astro Dependencies
 */
import type { PluginRoute, StorageCollection } from 'emdash';

/**
 * Internal Dependencies
 */
import type { RouteCtx } from '@/registry';
import { adminAddonIds, defineAdminRoute } from '@/routes/admin/shared/define-route';
import { listInput, retryInput } from './inputs';
import { listDeliveries } from './list';
import { retryDeliveries } from './retry';

/** The raw outbox collection of a route ctx. */
function outboxOf(ctx: { storage: unknown }): StorageCollection {
  return (ctx.storage as { outbox: StorageCollection }).outbox;
}

/** Route deliveries/list: one page of outbox targets, newest first. DB: 1 + ≤ 12 window queries. */
export const deliveriesListRoute = defineAdminRoute({
  method: 'POST',
  input: listInput,
  action: 'forms.edit',
  run: ({ repo, input, now, ctx }) => listDeliveries(repo, outboxOf(ctx), input, now),
});

/** Route deliveries/retry: retries up to 10 targets now (ADMIN; logs who did it). */
export const deliveriesRetryRoute = defineAdminRoute({
  method: 'POST',
  input: retryInput,
  action: 'settings.manage',
  manage: true,
  run: ({ repo, deps, input, ctx }) =>
    retryDeliveries(
      repo,
      {
        deps,
        outbox: outboxOf(ctx),
        ctx: ctx as unknown as RouteCtx,
        addonIds: adminAddonIds(),
        userId: ctx.user?.id ?? '',
      },
      input,
    ),
});

/** Deliveries routes keyed by route name. */
export function deliveriesRoutes(): Record<string, PluginRoute> {
  return {
    'deliveries/list': deliveriesListRoute,
    'deliveries/retry': deliveriesRetryRoute,
  } as Record<string, PluginRoute>;
}
