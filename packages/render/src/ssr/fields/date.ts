/**
 * core/date Renderer
 */

/**
 * Internal Dependencies
 */
import type { DateSettings } from '@emforms/schema';
import type { CoreFieldContext } from '../context';
import { h, type Html } from '../html';
import { renderInput } from './text-input';

/** `YYYY-MM-DD` bound, widened to a time for `datetime-local`. */
function bound(value: string | undefined, time: string, withTime: boolean): string | undefined {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  return withTime ? `${value}T${time}` : value;
}

/** Renders a native date or date-time input. */
export function renderDateField(ctx: CoreFieldContext<DateSettings>): Html {
  const s = ctx.field.settings;
  const withTime = s.format === 'datetime';
  const min = bound(s.min, '00:00', withTime);
  const max = bound(s.max, '23:59', withTime);
  const attrs = h`${min ? h` min="${min}"` : ''}${max ? h` max="${max}"` : ''}`;
  return renderInput(ctx, withTime ? 'datetime-local' : 'date', attrs);
}
