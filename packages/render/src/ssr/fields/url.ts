/**
 * core/url Renderer
 */

/**
 * Internal Dependencies
 */
import type { UrlSettings } from '@emforms/schema';
import type { CoreFieldContext } from '../context';
import { h, type Html } from '../html';
import { placeholderAttr, renderInput } from './text-input';

/** Renders a web address input (the client adds `https://` when it is missing). */
export function renderUrlField(ctx: CoreFieldContext<UrlSettings>): Html {
  const ph = placeholderAttr(ctx, ctx.field.settings.placeholder);
  return renderInput(ctx, 'url', h`${ph} autocomplete="url" inputmode="url" spellcheck="false" maxlength="2048"`);
}
