/**
 * core/short_text Renderer
 */

/**
 * Internal Dependencies
 */
import type { ShortTextSettings } from '@emforms/schema';
import type { CoreFieldContext } from '../context';
import { h, type Html } from '../html';
import { placeholderAttr, renderInput } from './text-input';

/** Renders a one-line text input. */
export function renderShortTextField(ctx: CoreFieldContext<ShortTextSettings>): Html {
  const s = ctx.field.settings;
  const min = s.minLength ? h` minlength="${s.minLength}"` : '';
  const auto = s.autocomplete ? h` autocomplete="${s.autocomplete}"` : '';
  return renderInput(
    ctx,
    'text',
    h`${placeholderAttr(ctx, s.placeholder)} maxlength="${s.maxLength ?? 255}"${min}${auto}`,
  );
}
