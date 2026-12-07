/**
 * Plugin Hooks
 *
 * Install/activate never throw (a throwing install disables the plugin for good). Cron gets 25 s (default is 5 s).
 * One cron hook dispatches core tasks and add-on tasks (`<addonId>__<task>`, through `runAddon`).
 */

/**
 * EmDash / Astro Dependencies
 */
import type { PluginContext } from 'emdash';

/**
 * Internal Dependencies
 */
import { STATE_KEY } from '@emforms/schema';
import { flushDeltas } from '@/engine/events';
import { retryDueJobs } from '@/engine/outbox';
import { runRetention } from '@/engine/retention';
import { sweepShortLived } from '@/engine/sweep';
import { sweepIntegrationKeys } from '@/integrations';
import type { ResolvedEmformsOptions } from '@/options';
import { type MergedAddons, type RouteCtx, runAddon } from '@/registry';
import { enginePorts } from './ports';
import { ensureSchedules } from './schedules';

/** Cron event fields the core reads. */
interface CronEventLike {
  /** Task name. */
  name: string;
}

/** Runs one core task; returns false for an unknown name. */
async function runCoreTask(
  name: string,
  ctx: PluginContext,
  options: ResolvedEmformsOptions,
  merged: MergedAddons,
): Promise<boolean> {
  const ids = merged.active.map((a) => a.id);
  switch (name) {
    case 'core_tick': {
      await ctx.kv.set(STATE_KEY.lastTick, new Date().toISOString());
      const { deps } = await enginePorts(ctx, options, ids);
      await flushDeltas(deps.repo.counters, deps.clock.now());
      await ensureSchedules(ctx, merged);
      return true;
    }
    case 'outbox_retry':
      await retryDueJobs((await enginePorts(ctx, options, ids)).deps);
      return true;
    case 'retention':
      await runRetention((await enginePorts(ctx, options, ids)).deps);
      return true;
    case 'upload_sweep':
      await sweepShortLived((await enginePorts(ctx, options, ids)).deps);
      await sweepIntegrationKeys(ctx.kv, Date.now());
      return true;
    default:
      return false;
  }
}

/** Builds the hooks for `definePlugin({ hooks })`. */
export function coreHooks(options: ResolvedEmformsOptions, merged: MergedAddons): Record<string, unknown> {
  /** Schedules every task; swallows every error (retried from `core_tick` / render later). */
  async function onInstall(_event: unknown, ctx: PluginContext): Promise<void> {
    try {
      await ensureSchedules(ctx, merged);
    } catch (error) {
      ctx.log.warn('cron schedule failed', { code: error instanceof Error ? error.name : 'unknown' });
    }
  }

  /** Dispatches one due cron task; errors are logged with ids only. */
  async function onCron(event: CronEventLike, ctx: PluginContext): Promise<void> {
    try {
      if (await runCoreTask(event.name, ctx, options, merged)) return;
      const addonTask = merged.cron[event.name];
      if (!addonTask) return;
      await runAddon(addonTask.addon, addonTask.task.feature, true, ctx as RouteCtx, (c) => addonTask.task.run(c));
    } catch (error) {
      ctx.log.error('cron task failed', { code: event.name, name: error instanceof Error ? error.name : 'unknown' });
    }
  }

  return {
    'plugin:install': { handler: onInstall },
    'plugin:activate': { handler: onInstall },
    cron: { handler: onCron, timeout: 25_000 },
  };
}
