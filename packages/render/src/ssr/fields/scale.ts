/**
 * core/scale Renderer
 */

/**
 * Internal Dependencies
 */
import type { ScaleSettings } from '@emforms/schema';
import type { CoreFieldContext } from '../context';
import type { Html } from '../html';
import { renderScaleSteps } from './scale-steps';

/** Renders an opinion scale from `min` (0 or 1) to `max` (up to 10). */
export function renderScaleField(ctx: CoreFieldContext<ScaleSettings>): Html {
  const s = ctx.field.settings;
  const id = ctx.field.id;
  const min = s.min === 0 ? 0 : 1;
  const max = Math.max(min + 1, Math.min(10, Math.trunc(s.max ?? 5)));
  return renderScaleSteps(ctx, min, max, {
    low: s.lowLabel ? ctx.t(`${id}.settings.lowLabel`, s.lowLabel) : undefined,
    high: s.highLabel ? ctx.t(`${id}.settings.highLabel`, s.highLabel) : undefined,
  });
}
