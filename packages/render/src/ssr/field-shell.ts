/**
 * Field Shells
 *
 * Label, description, control and error slot around one field. Groups use fieldset + legend.
 */

/**
 * Internal Dependencies
 */
import type { AnyFieldContext } from './context';
import { h, type Html } from './html';

/** Extra parts of a shell. */
export interface ShellParts {
  /** Output after the control (counter, file list, hints). */
  after?: Html;
  /** Extra classes on the wrapper. */
  className?: string;
}

/** Wrapper attributes shared by both shells. */
function wrapperAttrs(ctx: AnyFieldContext, base: string, parts: ShellParts): Html {
  const { field } = ctx;
  const cls = [
    base,
    field.width === 'half' ? 'emf-field--half' : '',
    ctx.errorText ? 'emf-field--error' : '',
    parts.className ?? '',
  ]
    .filter(Boolean)
    .join(' ');
  return h`class="${cls}" data-field="${field.id}" data-type="${field.type}" data-emf-step${ctx.hidden ? h` data-hidden` : ''}`;
}

/** Inner text of a label or legend: number, title, the optional marker and the no-JS "if it applies" marker. */
export function renderLabelText(ctx: AnyFieldContext): Html {
  const optional = h`<span class="emf-opt" data-emf-opt${ctx.field.required ? h` hidden` : ''}> ${ctx.text.msg('optional')}</span>`;
  // without JS a required question that logic hides still shows; the server only asks for it when it applies
  const applies =
    ctx.hidden && ctx.field.required ? h`<span class="emf-opt emf-opt--nojs"> ${ctx.text.msg('ifApplies')}</span>` : '';
  const num = ctx.number > 0 ? h`<span class="emf-qnum" aria-hidden="true">${ctx.number}</span>` : '';
  return h`${num}<span class="emf-title">${ctx.label}</span>${optional}${applies}`;
}

/** Description paragraph, when the field has one. */
function renderDescription(ctx: AnyFieldContext): Html | '' {
  return ctx.description ? h`<p class="emf-desc" id="${ctx.inputId}-desc">${ctx.description}</p>` : '';
}

/** Error slot (always present so the client can fill it). */
export function renderErrorSlot(ctx: AnyFieldContext): Html {
  return h`<p class="emf-error" id="${ctx.inputId}-err" data-emf-error>${ctx.errorText ?? ''}</p>`;
}

/** Shell for one labelled control. */
export function renderFieldShell(ctx: AnyFieldContext, control: Html, parts: ShellParts = {}): Html {
  return h`<div ${wrapperAttrs(ctx, 'emf-field', parts)}><label class="emf-label" id="${ctx.inputId}-label" for="${ctx.inputId}">${renderLabelText(ctx)}</label>${renderDescription(ctx)}${control}${parts.after ?? ''}${renderErrorSlot(ctx)}</div>`;
}

/** Shell for a group of radios or checkboxes (fieldset + legend). */
export function renderGroupShell(
  ctx: AnyFieldContext,
  control: Html,
  parts: ShellParts & { describedBy?: string } = {},
): Html {
  const describedBy = parts.describedBy ?? ctx.describedBy;
  return h`<fieldset id="${ctx.inputId}" ${wrapperAttrs(ctx, 'emf-field emf-group', parts)} aria-describedby="${describedBy}"><legend class="emf-label" id="${ctx.inputId}-label">${renderLabelText(ctx)}</legend>${renderDescription(ctx)}${control}${parts.after ?? ''}${renderErrorSlot(ctx)}</fieldset>`;
}

/** Common attributes of a single input: id, name, describedby, required, invalid. */
export function controlAttrs(ctx: AnyFieldContext, describedBy = ctx.describedBy): Html {
  return h`id="${ctx.inputId}" name="${ctx.field.id}" aria-describedby="${describedBy}"${ctx.requiredAttr ? h` required` : ''}${ctx.errorText ? h` aria-invalid="true"` : ''}`;
}
