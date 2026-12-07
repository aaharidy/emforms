/**
 * Submit Route
 *
 * Public POST, raw bytes (we parse multipart ourselves, D33), raw response: 303 (no JS) or JSON (JS).
 */

/**
 * EmDash / Astro Dependencies
 */
import type { PluginRoute, RouteContext } from 'emdash';

/**
 * Internal Dependencies
 */
import { MAX_BODY_BYTES } from '@emforms/schema';
import { InvalidRequestError } from '@/engine/errors';
import { submitEntry } from '@/engine/submit';
import type { ResolvedEmformsOptions } from '@/options';
import { enginePorts, requestInfo } from '@/plugin/ports';
import { failRoute } from '../errors';
import { jsonResponse, respondSubmit, seeOther } from './submit-respond';

/** Builds the submit route. */
export function submitRoute(options: ResolvedEmformsOptions, activeIds: string[]): PluginRoute {
  /** Accepts one submission. DB: ≤ 16 plugin queries (typical 6–9; see the query-budget test). */
  async function submitHandler(ctx: RouteContext<Uint8Array>): Promise<unknown> {
    const contentType = ctx.request.headers.get('content-type') ?? '';
    const js = contentType.toLowerCase().startsWith('application/json');
    try {
      const { deps, meter } = await enginePorts(ctx, options, activeIds);
      const outcome = await submitEntry(deps, ctx.input, contentType, requestInfo(ctx), () => meter.count);
      return respondSubmit(outcome);
    } catch (error) {
      if (error instanceof InvalidRequestError) {
        return js ? jsonResponse(400, { ok: false, code: error.code, errors: [] }) : seeOther('/?emf=err');
      }
      return failRoute(ctx.log, 'submit', error);
    }
  }
  return {
    public: true,
    methods: ['POST'],
    request: { body: 'bytes', maxBytes: MAX_BODY_BYTES, headers: ['content-type', 'accept', 'origin'] },
    response: 'raw',
    handler: submitHandler as PluginRoute['handler'],
  } as PluginRoute;
}
