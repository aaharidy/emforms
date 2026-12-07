/**
 * Native Entry (Node and Workers)
 *
 * EmDash calls `createPlugin(options)` after importing every plugin entry, so add-ons are already registered.
 * Never import `cloudflare:workers` here: it breaks the Node build (D36).
 */

/**
 * EmDash / Astro Dependencies
 */
import type { ResolvedPlugin } from 'emdash';

/**
 * Internal Dependencies
 */
import { buildPlugin } from './define';

/** Creates the core plugin. */
export function createPlugin(options: Record<string, unknown> = {}): ResolvedPlugin {
  return buildPlugin(options);
}
