/**
 * core/choice Renderer
 *
 * Radio list, cards (with images) or dropdown; checkboxes when `multiple`. Optional "Other" with a text input.
 */

/**
 * Internal Dependencies
 */
import type { ChoiceSettings } from '@emforms/schema';
import { FORM_FIELDS, OTHER_VALUE } from '../../shared/protocol';
import type { CoreFieldContext } from '../context';
import { controlAttrs, renderFieldShell, renderGroupShell } from '../field-shell';
import { h, type Html } from '../html';
import { isSafeHref } from '../markup';
import { letterKey, type OptionItem, renderOptionList, selectedValues } from './options';

/** Text typed for "Other" in a draft (`other:<text>`). */
function otherText(selected: Set<string>): string {
  for (const v of selected) if (v.startsWith('other:')) return v.slice(6);
  return '';
}

/** The "Other" text input. */
function renderOtherInput(ctx: CoreFieldContext<ChoiceSettings>, value: string): Html {
  return h`<input class="emf-input emf-other" type="text" id="${ctx.inputId}-other-text" name="${FORM_FIELDS.other}${ctx.field.id}" value="${value}" maxlength="255" aria-label="${ctx.text.msg('otherLabel')}" data-emf-other>`;
}

/** Renders the dropdown variant (single answer only). */
function renderDropdown(ctx: CoreFieldContext<ChoiceSettings>, selected: Set<string>, other: string): Html {
  const s = ctx.field.settings;
  const options = s.options.map(
    (o) =>
      h`<option value="${o.id}"${selected.has(o.id) ? h` selected` : ''}>${ctx.t(`${ctx.field.id}.options.${o.id}`, o.label)}</option>`,
  );
  const otherOpt = s.allowOther
    ? h`<option value="${OTHER_VALUE}"${other ? h` selected` : ''}>${ctx.text.msg('other')}</option>`
    : '';
  const select = h`<select class="emf-input emf-select" ${controlAttrs(ctx)}><option value="">${ctx.text.msg('select')}</option>${options}${otherOpt}</select>`;
  return renderFieldShell(ctx, select, s.allowOther ? { after: renderOtherInput(ctx, other) } : {});
}

/** Renders `core/choice`. */
export function renderChoiceField(ctx: CoreFieldContext<ChoiceSettings>): Html {
  const s = ctx.field.settings;
  const selected = selectedValues(ctx.value);
  const other = otherText(selected);
  if (s.display === 'dropdown' && !s.multiple) return renderDropdown(ctx, selected, other);
  const cards = s.display === 'cards';
  const items: OptionItem[] = s.options.map((o, i) => {
    const img =
      cards && o.imageUrl && isSafeHref(o.imageUrl)
        ? h`<img class="emf-option__img" src="${o.imageUrl}" alt="" loading="lazy">`
        : '';
    const key = letterKey(i);
    return {
      value: o.id,
      content: h`${img}<span>${ctx.markup(ctx.t(`${ctx.field.id}.options.${o.id}`, o.label))}</span>`,
      checked: selected.has(o.id),
      ...(key ? { key } : {}),
    };
  });
  if (s.allowOther) {
    const key = letterKey(items.length);
    items.push({
      value: OTHER_VALUE,
      content: h`${ctx.text.msg('other')}`,
      checked: other !== '',
      ...(key ? { key } : {}),
    });
  }
  const limits = h`${s.multiple && s.minSelected ? h` data-min="${s.minSelected}"` : ''}${s.multiple && s.maxSelected ? h` data-max="${s.maxSelected}"` : ''}${s.randomize ? h` data-randomize` : ''}`;
  const list = renderOptionList(ctx, items, {
    type: s.multiple ? 'checkbox' : 'radio',
    look: cards ? 'cards' : 'list',
    required: ctx.requiredAttr && !s.multiple,
    attrs: limits,
  });
  return renderGroupShell(ctx, list, s.allowOther ? { after: renderOtherInput(ctx, other) } : {});
}
