/**
 * Numbered Scale Helper
 *
 * Shared by core/nps and core/scale: a row of numbered pills with end labels.
 */

/**
 * Internal Dependencies
 */
import { type AnyFieldContext, describedByWith } from '../context';
import { renderGroupShell } from '../field-shell';
import { h, type Html } from '../html';
import { type OptionItem, renderOptionList, selectedValues } from './options';

/** One end label of a scale. */
export interface ScaleEnds {
  /** Label under the first value. */
  low?: string | undefined;
  /** Label under the last value. */
  high?: string | undefined;
}

/** Renders `min..max` pills inside a group shell. */
export function renderScaleSteps(ctx: AnyFieldContext, min: number, max: number, ends: ScaleEnds): Html {
  const selected = selectedValues(ctx.value);
  const items: OptionItem[] = [];
  for (let n = min; n <= max; n += 1) {
    const value = String(n);
    items.push({
      value,
      content: h`${n}`,
      checked: selected.has(value),
      ...(n < 10 ? { key: value, showKey: false } : {}),
    });
  }
  const endsId = `${ctx.inputId}-ends`;
  const hasEnds = Boolean(ends.low || ends.high);
  const after = hasEnds
    ? h`<p class="emf-ends" id="${endsId}"><span>${ends.low ? h`<span class="emf-sr">${min}: </span>${ends.low}` : ''}</span><span>${ends.high ? h`<span class="emf-sr">${max}: </span>${ends.high}` : ''}</span></p>`
    : undefined;
  const list = renderOptionList(ctx, items, {
    type: 'radio',
    look: 'pills',
    required: ctx.requiredAttr,
    attrs: h` data-count="${max - min + 1}"`,
  });
  return renderGroupShell(ctx, list, {
    className: 'emf-scale',
    ...(after ? { after, describedBy: describedByWith(ctx, endsId) } : {}),
  });
}
