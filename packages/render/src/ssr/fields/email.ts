/**
 * core/email Renderer
 */

/**
 * Internal Dependencies
 */
import type { EmailSettings } from '@emforms/schema';
import type { CoreFieldContext } from '../context';
import { h, type Html } from '../html';
import { placeholderAttr, renderInput } from './text-input';

/** Renders an email input. */
export function renderEmailField(ctx: CoreFieldContext<EmailSettings>): Html {
  const ph = placeholderAttr(ctx, ctx.field.settings.placeholder);
  return renderInput(ctx, 'email', h`${ph} autocomplete="email" spellcheck="false" maxlength="254"`);
}
