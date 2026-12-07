/**
 * Events Route
 *
 * Public POST text (4 KB, `sendBeacon`) `{ token, events: [{ name, formId, value? }] }` → `{ counted }`.
 */

/**
 * EmDash / Astro Dependencies
 */
import type { PluginRoute, RouteContext } from 'emdash';

/**
 * Internal Dependencies
 */
import { acceptEvents, type EventsResult } from '@/engine/events';
import type { ResolvedEmformsOptions } from '@/options';
import { enginePorts, requestInfo } from '@/plugin/ports';
import { failRoute } from '../errors';

/** Builds the events route. */
export function eventsRoute(options: ResolvedEmformsOptions, activeIds: string[]): PluginRoute<string> {
  /** Counts one beacon. DB: ≤ 4 (usually 0–1: limiter + per-isolate batching). */
  async function eventsHandler(ctx: RouteContext<string>): Promise<EventsResult> {
    try {
      const { deps } = await enginePorts(ctx, options, activeIds);
      return await acceptEvents(deps, typeof ctx.input === 'string' ? ctx.input : '', requestInfo(ctx));
    } catch (error) {
      return failRoute(ctx.log, 'events', error);
    }
  }
  return {
    public: true,
    methods: ['POST'],
    request: { body: 'text', maxBytes: 4096, headers: ['content-type', 'origin'] },
    handler: eventsHandler,
  };
}
