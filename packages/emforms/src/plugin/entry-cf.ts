/**
 * Native Entry (Workers only)
 *
 * Same plugin plus the literal `cloudflare:workers` import for the R2 binding. Picked when `files.driver === "r2"`.
 */

/**
 * EmDash / Astro Dependencies
 */
import type { ResolvedPlugin } from 'emdash';

/**
 * Internal Dependencies
 */
import { setWorkerEnvLoader } from '@/files';
import { buildPlugin } from './define';

/** Loads the Worker env through the Workers-only module. */
async function loadWorkerEnv(): Promise<Record<string, unknown>> {
  const mod = await import('cloudflare:workers');
  return mod.env;
}

/** Creates the core plugin with the Workers env loader set. */
export function createPlugin(options: Record<string, unknown> = {}): ResolvedPlugin {
  setWorkerEnvLoader(loadWorkerEnv);
  return buildPlugin(options);
}
