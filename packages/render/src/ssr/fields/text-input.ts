/**
 * Text Input Helpers
 *
 * Shared by the `<input>` field types (short text, email, phone, url, number, date).
 */

/**
 * Internal Dependencies
 */
import type { AnyFieldContext } from '../context';
import { controlAttrs, renderFieldShell, type ShellParts } from '../field-shell';
import { h, type Html } from '../html';

/** Draft or default value as text. */
export function textValue(ctx: AnyFieldContext): string {
  const v = ctx.value;
  return typeof v === 'string' || typeof v === 'number' ? String(v) : '';
}

/** Optional `placeholder` attribute (translated). */
export function placeholderAttr(ctx: AnyFieldContext, placeholder: string | undefined): Html | '' {
  return placeholder ? h` placeholder="${ctx.t(`${ctx.field.id}.settings.placeholder`, placeholder)}"` : '';
}

/** Renders one `<input>` inside the field shell. */
export function renderInput(
  ctx: AnyFieldContext,
  type: string,
  attrs: Html,
  describedBy = ctx.describedBy,
  parts: ShellParts = {},
): Html {
  const control = h`<input class="emf-input" type="${type}" ${controlAttrs(ctx, describedBy)} value="${textValue(ctx)}"${attrs}>`;
  return renderFieldShell(ctx, control, parts);
}
