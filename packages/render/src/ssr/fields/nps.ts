/**
 * core/nps Renderer
 */

/**
 * Internal Dependencies
 */
import type { NpsSettings } from '@emforms/schema';
import type { CoreFieldContext } from '../context';
import type { Html } from '../html';
import { renderScaleSteps } from './scale-steps';

/** Renders a 0-10 Net Promoter Score row. */
export function renderNpsField(ctx: CoreFieldContext<NpsSettings>): Html {
  const s = ctx.field.settings;
  const id = ctx.field.id;
  return renderScaleSteps(ctx, 0, 10, {
    low: s.lowLabel ? ctx.t(`${id}.settings.lowLabel`, s.lowLabel) : undefined,
    high: s.highLabel ? ctx.t(`${id}.settings.highLabel`, s.highLabel) : undefined,
  });
}
