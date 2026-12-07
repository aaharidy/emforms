/**
 * Cron Schedules
 *
 * `ctx.cron.schedule` is an upsert. Ensured for core and every add-on from `core_tick`, install, and lazily once per
 * isolate from `render` (one KV read when nothing changed). `plugin:activate` alone is not enough (runs once).
 */

/**
 * EmDash / Astro Dependencies
 */
import { after, type PluginContext } from 'emdash';

/**
 * Internal Dependencies
 */
import { STATE_KEY } from '@emforms/schema';
import type { MergedAddons } from '@/registry';
import { CORE_CRON_TASKS, CRON_TASK_PATTERN } from './cron-tasks';

/** True once this isolate has checked the schedules. */
let checked = false;

/** Every task name → schedule (core + add-ons). */
export function allSchedules(merged: MergedAddons): Record<string, string> {
  const out: Record<string, string> = { ...CORE_CRON_TASKS };
  for (const [name, { task }] of Object.entries(merged.cron))
    if (CRON_TASK_PATTERN.test(name)) out[name] = task.schedule;
  return out;
}

/** Upserts every schedule when the stored signature differs. DB: 1 read (+1 write and N upserts on change). */
export async function ensureSchedules(ctx: PluginContext, merged: MergedAddons): Promise<boolean> {
  if (!ctx.cron) return false;
  const tasks = allSchedules(merged);
  const signature = JSON.stringify(Object.entries(tasks).sort());
  if ((await ctx.kv.get<string>(STATE_KEY.reconciled)) === signature) return false;
  for (const [name, schedule] of Object.entries(tasks)) await ctx.cron.schedule(name, { schedule });
  await ctx.kv.set(STATE_KEY.reconciled, signature);
  ctx.log.info('cron schedules ensured', { code: 'CRON', tasks: Object.keys(tasks).length });
  return true;
}

/** Checks the schedules once per isolate, in `after()` (never blocks a page; never throws). */
export function ensureSchedulesOnce(ctx: PluginContext, merged: MergedAddons): void {
  if (checked) return;
  checked = true;
  after(async () => {
    try {
      await ensureSchedules(ctx, merged);
    } catch {
      checked = false;
    }
  });
}
