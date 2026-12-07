/**
 * core/hidden Renderer
 */

/**
 * Internal Dependencies
 */
import type { HiddenSettings } from '@emforms/schema';
import type { CoreFieldContext } from '../context';
import { h, type Html } from '../html';
import { textValue } from './text-input';

/** Renders a hidden input; `source: query` values are filled from the URL by the client (or `query` at render). */
export function renderHiddenField(ctx: CoreFieldContext<HiddenSettings>): Html {
  const s = ctx.field.settings;
  const value = textValue(ctx) || (s.source === 'static' ? (s.defaultValue ?? '') : '');
  const param = s.source === 'query' && s.param ? h` data-param="${s.param}"` : '';
  return h`<input type="hidden" name="${ctx.field.id}" value="${value}" data-field="${ctx.field.id}" data-type="${ctx.field.type}"${param}>`;
}
