/**
 * Token Route
 *
 * Public POST json (2 KB) `{ form, rev? }` → `{ token }`. The JS client calls it on first interaction, so fill time
 * and token age are real even on cached pages (§6.2). No DB.
 */

/**
 * EmDash / Astro Dependencies
 */
import type { PluginRoute, RouteContext } from 'emdash';

/**
 * External Dependencies
 */
import { z } from 'zod';

/**
 * Internal Dependencies
 */
import { issueFreshToken } from '@/engine/render';
import type { ResolvedEmformsOptions } from '@/options';
import { enginePorts } from '@/plugin/ports';
import { failRoute } from '../errors';

/** JSON input. */
export const tokenInput = z.object({
  form: z.string().min(1).max(64),
  rev: z.number().int().min(0).max(1_000_000).optional(),
});

/** Validated token input. */
export type TokenInput = z.infer<typeof tokenInput>;

/** Builds the token route. */
export function tokenRoute(options: ResolvedEmformsOptions, activeIds: string[]): PluginRoute<TokenInput> {
  /** Signs a fresh token. DB: 0 (keys cached per isolate; 1 on a cold isolate). */
  async function tokenHandler(ctx: RouteContext<TokenInput>): Promise<{ token: string }> {
    try {
      const { deps } = await enginePorts(ctx, options, activeIds);
      return await issueFreshToken(deps, ctx.input.form, ctx.input.rev ?? 0);
    } catch (error) {
      return failRoute(ctx.log, 'token', error);
    }
  }
  return {
    public: true,
    methods: ['POST'],
    request: { body: 'json', maxBytes: 2048 },
    input: tokenInput,
    handler: tokenHandler,
  };
}
