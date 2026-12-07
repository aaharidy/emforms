/**
 * core/rating Renderer
 */

/**
 * Internal Dependencies
 */
import type { RatingSettings } from '@emforms/schema';
import type { CoreFieldContext } from '../context';
import { renderGroupShell } from '../field-shell';
import { h, type Html, raw } from '../html';
import { type OptionItem, renderOptionList, selectedValues } from './options';

/** Icon paths (24 x 24, filled by CSS). */
const ICONS: Readonly<Record<RatingSettings['icon'], string>> = {
  star: 'M12 2.6l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.5l-5.9 3.1 1.2-6.5-4.8-4.6 6.6-.9z',
  heart:
    'M12 21s-7.4-4.6-9.4-9.2C1.2 8.4 3.4 4.5 7 4.5c2 0 3.6 1.1 5 3 1.4-1.9 3-3 5-3 3.6 0 5.8 3.9 4.4 7.3C19.4 16.4 12 21 12 21z',
  thumb: 'M2 10h4v11H2zm6 11h9.3a2 2 0 0 0 2-1.6l1.6-7A2 2 0 0 0 19 10h-5.3l.8-4a2 2 0 0 0-3.4-1.7L8 8.6z',
};

/** Renders 1..max icon radios; the client and CSS fill the icons up to the chosen one. */
export function renderRatingField(ctx: CoreFieldContext<RatingSettings>): Html {
  const s = ctx.field.settings;
  const max = Math.max(3, Math.min(10, Math.trunc(s.max ?? 5)));
  const path = ICONS[s.icon] ?? ICONS.star;
  const icon = raw(
    `<svg class="emf-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${path}"/></svg>`,
  );
  const selected = selectedValues(ctx.value);
  const items: OptionItem[] = [];
  for (let n = 1; n <= max; n += 1) {
    const value = String(n);
    const label = ctx.text.msg('ratingValue', { n, max });
    items.push({
      value,
      content: h`${icon}<span class="emf-sr">${label}</span>`,
      checked: selected.has(value),
      ...(n < 10 ? { key: value, showKey: false } : {}),
    });
  }
  const list = renderOptionList(ctx, items, {
    type: 'radio',
    look: 'rating',
    required: ctx.requiredAttr,
    attrs: h` data-icon="${s.icon}"`,
  });
  return renderGroupShell(ctx, list, { className: 'emf-rating' });
}
