/**
 * Integration Runner (engine `IntegrationRunner` port)
 *
 * Built per request or cron run from the plugin ctx. Replaces the wave-1 runner that only ran `auth: none` modules.
 */

/**
 * EmDash / Astro Dependencies
 */
import type { PluginContext, StorageCollection } from 'emdash';

/**
 * Internal Dependencies
 */
import type { AddonDefinition } from '@emforms/sdk';
import type { IntegrationRunner } from '@/engine/deps';
import { createConnectionsRepo } from '@/integrations/connections/repo';
import { requeueWaiting } from '@/integrations/connections/requeue';
import { createVaultBackend, openVault } from '@/integrations/vault';
import { type RouteCtx, runAddon } from '@/registry';
import { metered, type QueryMeter } from '@/storage';
import { buildCatalog } from './catalog';
import { deliverOnce, type RunnerPorts } from './deliver';

export { buildCatalog, type Catalog, type CatalogEntry, summarize } from './catalog';
export { deliverOnce, markStatus, moduleIo, openConnection, type RunnerPorts } from './deliver';
export { rateKey, resetRateMemory, takeRate } from './rate-limit';

/** Builds the runner ports over the plugin ctx; pass the request meter to count queries. */
export function runnerPorts(ctx: PluginContext, addons: AddonDefinition[], meter?: QueryMeter): RunnerPorts {
  const kv = metered(ctx.kv, meter);
  const storage = ctx.storage as unknown as { connections: StorageCollection; outbox: StorageCollection };
  const backend = createVaultBackend(metered(ctx.settings, meter), kv);
  const log = {
    info: (m: string, d?: Record<string, unknown>) => ctx.log.info(m, d),
    warn: (m: string, d?: Record<string, unknown>) => ctx.log.warn(m, d),
    error: (m: string, d?: Record<string, unknown>) => ctx.log.error(m, d),
  };
  return {
    catalog: buildCatalog(addons),
    connections: createConnectionsRepo(metered(storage.connections, meter)),
    openVault: () => openVault(backend, { log, now: Date.now() }),
    kv,
    http: ctx.http ?? null,
    log,
    now: () => Date.now(),
    /** Runs add-on code through `runAddon` (deliveries are reads: a lapsed licence keeps sending). */
    gate: (addon, feature, fn) => runAddon(addon, feature, false, ctx as RouteCtx, () => fn()),
    /** Makes paused deliveries of a fixed connection due now. */
    requeue: (connectionId) => requeueWaiting(metered(storage.outbox, meter), connectionId, Date.now()),
  };
}

/** Wraps ports as the engine port. `calls` = HTTP calls + 1 for the connection and rate-limit reads. */
export function createIntegrationRunner(ports: RunnerPorts): IntegrationRunner {
  return {
    /** Outbound calls of one delivery (each costs 3 subrequests in the engine budget). */
    calls(use) {
      const entry = ports.catalog.byId.get(use.integration);
      const action = entry?.def.actions[use.action];
      if (!entry || !action) return 1;
      return (action.calls ?? 1) + (entry.def.auth.type === 'none' ? 0 : 1);
    },
    /** Delivers through the module; results, never throws. */
    async deliver(job) {
      try {
        return await deliverOnce(ports, job, true);
      } catch {
        ports.log.error('integration delivery failed', { code: 'INTEGRATION_FAILED', entryId: job.entryId });
        return { ok: false, retry: true, code: 'INTEGRATION_FAILED', message: 'The integration failed' };
      }
    },
  };
}

/** The runner for one request or cron run. */
export function integrationRunnerFor(
  ctx: PluginContext,
  addons: AddonDefinition[],
  meter?: QueryMeter,
): IntegrationRunner {
  return createIntegrationRunner(runnerPorts(ctx, addons, meter));
}
