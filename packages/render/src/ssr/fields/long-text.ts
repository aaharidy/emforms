/**
 * core/long_text Renderer
 */

/**
 * Internal Dependencies
 */
import type { LongTextSettings } from '@emforms/schema';
import { MAX_LONG_TEXT_CHARS } from '@emforms/schema/client';
import { type CoreFieldContext, describedByWith } from '../context';
import { controlAttrs, renderFieldShell } from '../field-shell';
import { h, type Html } from '../html';
import { placeholderAttr, textValue } from './text-input';

/** Renders a textarea with a "n / max" counter the client shows from 80% of the limit. */
export function renderLongTextField(ctx: CoreFieldContext<LongTextSettings>): Html {
  const s = ctx.field.settings;
  const max = Math.min(s.maxLength ?? MAX_LONG_TEXT_CHARS, MAX_LONG_TEXT_CHARS);
  const value = textValue(ctx);
  const hintId = `${ctx.inputId}-max`;
  const describedBy = describedByWith(ctx, hintId);
  const control = h`<textarea class="emf-input emf-textarea" ${controlAttrs(ctx, describedBy)} rows="${s.rows ?? 4}" maxlength="${max}" data-emf-count="${ctx.inputId}-count"${placeholderAttr(ctx, s.placeholder)}>${value}</textarea>`;
  const near = value.length >= max * 0.8;
  const after = h`<p class="emf-count" id="${ctx.inputId}-count" aria-hidden="true"${near ? '' : h` hidden`}>${ctx.text.msg('chars', { count: value.length, max })}</p><p class="emf-sr" id="${hintId}">${ctx.text.msg('maxChars', { max })}</p>`;
  return renderFieldShell(ctx, control, { after });
}
