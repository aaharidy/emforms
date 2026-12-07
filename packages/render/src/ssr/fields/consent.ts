/**
 * core/consent Renderer
 */

/**
 * Internal Dependencies
 */
import type { ConsentSettings } from '@emforms/schema';
import type { CoreFieldContext } from '../context';
import { renderGroupShell } from '../field-shell';
import { h, type Html } from '../html';

/** Renders one checkbox whose label is the consent text (links allowed). */
export function renderConsentField(ctx: CoreFieldContext<ConsentSettings>): Html {
  const text = ctx.markup(ctx.t(`${ctx.field.id}.settings.text`, ctx.field.settings.text ?? ''));
  const checked = ctx.value === true || ctx.value === 'yes' || ctx.value === 'on';
  const id = `${ctx.inputId}-yes`;
  const attrs = h`id="${id}" name="${ctx.field.id}"${ctx.requiredAttr ? h` required` : ''}${ctx.errorText ? h` aria-invalid="true"` : ''}`;
  const box = h`<label class="emf-option emf-check" for="${id}"><input class="emf-option__input" type="checkbox" value="yes" ${attrs}${checked ? h` checked` : ''}><span class="emf-option__text">${text}</span></label>`;
  return renderGroupShell(ctx, h`<div class="emf-options emf-options--list">${box}</div>`);
}
