/**
 * core/number Renderer
 */

/**
 * Internal Dependencies
 */
import type { NumberSettings } from '@emforms/schema';
import { type CoreFieldContext, describedByWith } from '../context';
import { controlAttrs, renderFieldShell } from '../field-shell';
import { h, type Html } from '../html';
import { placeholderAttr, textValue } from './text-input';

/** Renders a number input with an optional unit after it. */
export function renderNumberField(ctx: CoreFieldContext<NumberSettings>): Html {
  const s = ctx.field.settings;
  const unitId = `${ctx.inputId}-unit`;
  const unit = s.unit ? ctx.t(`${ctx.field.id}.settings.unit`, s.unit) : '';
  const describedBy = unit ? describedByWith(ctx, unitId) : ctx.describedBy;
  const integer = s.step === undefined || Number.isInteger(s.step);
  const attrs = h`${s.min !== undefined ? h` min="${s.min}"` : ''}${s.max !== undefined ? h` max="${s.max}"` : ''} step="${s.step ?? 'any'}" inputmode="${integer ? 'numeric' : 'decimal'}"${placeholderAttr(ctx, s.placeholder)}`;
  const input = h`<input class="emf-input" type="number" ${controlAttrs(ctx, describedBy)} value="${textValue(ctx)}"${attrs}>`;
  const control = unit
    ? h`<div class="emf-affix">${input}<span class="emf-unit" id="${unitId}">${unit}</span></div>`
    : input;
  return renderFieldShell(ctx, control);
}
