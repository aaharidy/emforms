/**
 * core/phone Renderer
 */

/**
 * Internal Dependencies
 */
import type { PhoneSettings } from '@emforms/schema';
import type { CoreFieldContext } from '../context';
import { h, type Html } from '../html';
import { placeholderAttr, renderInput } from './text-input';

/** Allowed phone characters; escaped for the `v` regex flag browsers use on `pattern`. */
export const PHONE_PATTERN = String.raw`[0-9+\(\)\-.\s]{5,30}`;

/** Renders a phone input. */
export function renderPhoneField(ctx: CoreFieldContext<PhoneSettings>): Html {
  const ph = placeholderAttr(ctx, ctx.field.settings.placeholder);
  return renderInput(ctx, 'tel', h`${ph} autocomplete="tel" inputmode="tel" pattern="${PHONE_PATTERN}" maxlength="30"`);
}
