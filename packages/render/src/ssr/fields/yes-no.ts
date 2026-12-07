/**
 * core/yes_no Renderer
 */

/**
 * Internal Dependencies
 */
import type { YesNoSettings } from '@emforms/schema';
import type { CoreFieldContext } from '../context';
import { renderGroupShell } from '../field-shell';
import { h, type Html } from '../html';
import { renderOptionList, selectedValues } from './options';

/** Renders two pill radios: `yes` and `no` (Y / N keys in conversational mode). */
export function renderYesNoField(ctx: CoreFieldContext<YesNoSettings>): Html {
  const s = ctx.field.settings;
  const selected = selectedValues(ctx.value);
  const yes = ctx.t(`${ctx.field.id}.settings.yesLabel`, s.yesLabel ?? ctx.text.msg('yes'));
  const no = ctx.t(`${ctx.field.id}.settings.noLabel`, s.noLabel ?? ctx.text.msg('no'));
  const list = renderOptionList(
    ctx,
    [
      { value: 'yes', content: h`${yes}`, key: 'Y', checked: selected.has('yes') || selected.has('true') },
      { value: 'no', content: h`${no}`, key: 'N', checked: selected.has('no') || selected.has('false') },
    ],
    { type: 'radio', look: 'pills', required: ctx.requiredAttr, attrs: h` data-pair` },
  );
  return renderGroupShell(ctx, list);
}
