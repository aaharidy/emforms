/**
 * Render Route
 *
 * Public GET `render?form=&mode=&draft=&status=&recall=&back=`: form HTML for `FormEmbed` / `FormPage` (called in-process).
 * Also ensures the cron schedules once per isolate (in `after()`, so the page does not wait).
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
import { type RenderOutput, renderForRequest } from '@/engine/render';
import { safeBack } from '@/engine/submit/parse';
import type { ResolvedEmformsOptions } from '@/options';
import { enginePorts } from '@/plugin/ports';
import { ensureSchedulesOnce } from '@/plugin/schedules';
import type { MergedAddons } from '@/registry';
import { failRoute } from '../errors';

/** Query input of the render route. */
export const renderInput = z.object({
  form: z.string().min(1).max(128),
  mode: z.enum(['classic', 'conversational']).optional(),
  draft: z.string().max(200).optional(),
  status: z.enum(['ok', 'err']).optional(),
  ending: z
    .string()
    .regex(/^[a-z][a-z0-9_]{0,30}$/)
    .optional(),
  recall: z.string().max(120).optional(),
  back: z.string().max(2048).optional(),
});

/** Validated render input. */
export type RenderInput = z.infer<typeof renderInput>;

/** Builds the render route. */
export function renderRoute(options: ResolvedEmformsOptions, merged: MergedAddons): PluginRoute<RenderInput> {
  const activeIds = merged.active.map((a) => a.id);
  /** Renders one form. DB: ≤ 3 (slug, form, revision when not cached) + 1 with a draft or a recall ref. */
  async function renderHandler(ctx: RouteContext<RenderInput>): Promise<RenderOutput> {
    try {
      ensureSchedulesOnce(ctx, merged);
      const { deps } = await enginePorts(ctx, options, activeIds);
      const { form, mode, draft, status, ending, recall, back } = ctx.input;
      return await renderForRequest(deps, {
        form,
        mode,
        draft,
        status,
        ending,
        recall,
        back: back ? safeBack(back) : undefined,
      });
    } catch (error) {
      return failRoute(ctx.log, 'render', error);
    }
  }
  return { public: true, methods: ['GET'], request: { body: 'none' }, input: renderInput, handler: renderHandler };
}
