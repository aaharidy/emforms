/**
 * Core Cron Tasks
 *
 * Names may hold only `[A-Za-z0-9_-]` (EmDash rejects `:`). Add-on tasks are `<addonId>__<task>`.
 */

/** Allowed cron task name. */
export const CRON_TASK_PATTERN = /^[A-Za-z0-9_-]+$/;

/** Core tasks and schedules. Wave 0 runs only `core_tick`; lanes add the others' handlers. */
export const CORE_CRON_TASKS = {
  core_tick: '* * * * *',
  outbox_retry: '* * * * *',
  retention: '17 3 * * *',
  upload_sweep: '*/15 * * * *',
} as const;

/** One core task name. */
export type CoreCronTask = keyof typeof CORE_CRON_TASKS;
