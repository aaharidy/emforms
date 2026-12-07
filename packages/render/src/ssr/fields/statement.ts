/**
 * core/statement Renderer
 */

/**
 * Internal Dependencies
 */
import type { StatementSettings } from '@emforms/schema';
import type { CoreFieldContext } from '../context';
import { h, type Html } from '../html';

/** Renders a text block (no answer); conversational mode shows it as a step with a continue button. */
export function renderStatementField(ctx: CoreFieldContext<StatementSettings>): Html {
  const s = ctx.field.settings;
  const body = s.body
    ? h`<div class="emf-statement__body" id="${ctx.inputId}-desc">${ctx.markup(ctx.t(`${ctx.field.id}.settings.body`, s.body))}</div>`
    : '';
  const button = ctx.t(`${ctx.field.id}.settings.buttonLabel`, s.buttonLabel ?? ctx.text.msg('continue'));
  return h`<div class="emf-field emf-statement" data-field="${ctx.field.id}" data-type="${ctx.field.type}" data-emf-step data-button="${button}"${ctx.hidden ? h` data-hidden` : ''}><p class="emf-label emf-statement__title" id="${ctx.inputId}-label"><span class="emf-title">${ctx.label}</span></p>${body}</div>`;
}
