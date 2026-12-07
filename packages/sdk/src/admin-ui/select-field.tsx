/**
 * Select Field
 *
 * Kumo `Select` (the dropdown EmDash's own pages use) with string values. Replaces native `<select>` in the admin.
 * The closed trigger ends long text with an ellipsis and shows the full text as a tooltip; the list wraps it.
 */

/**
 * External Dependencies
 */
import { Select } from '@cloudflare/kumo';
import { type ReactElement, type ReactNode, useLayoutEffect, useRef } from 'react';

/** One option. */
export interface SelectFieldOption<V extends string> {
  /** Value. */
  value: V;
  /** Row in the list (may hold a count or a chip). */
  label: ReactNode;
  /** Plain text for the closed trigger and the tooltip; defaults to `label` when it is a string. */
  text?: string;
}

/**
 * Select Field Props
 */
export interface SelectFieldProps<V extends string> {
  /**
   * Accessible name (and the visible label with `showLabel`).
   */
  label: string;

  /**
   * Show the label above the trigger.
   * @default false
   */
  showLabel?: boolean;

  /**
   * Selected value.
   */
  value: V | null;

  /**
   * Options in order.
   */
  options: ReadonlyArray<SelectFieldOption<V>>;

  /**
   * Picks a value.
   */
  onChange: (value: V) => void;

  /**
   * Text when nothing is selected.
   */
  placeholder?: string;

  /**
   * Disabled.
   * @default false
   */
  disabled?: boolean;

  /**
   * Helper text under the trigger.
   */
  description?: ReactNode;

  /**
   * Extra class on the trigger.
   */
  className?: string;

  /**
   * Test id on the wrapper.
   */
  testId?: string;

  /**
   * Id of an element that names it (instead of `label`, for a label the page draws itself).
   */
  labelledBy?: string;

  /**
   * Marks the trigger invalid (danger ring, `aria-invalid`).
   * @default false
   */
  invalid?: boolean;

  /**
   * Ids of the help or error text under it.
   */
  describedBy?: string | undefined;

  /**
   * Marks the wrapper as the first empty pick of a new rule (`data-emf-pick`), the focus target.
   * @default false
   */
  pick?: boolean;
}

/** Sets or removes one attribute. */
function attr(el: HTMLElement, name: string, value: string | null | undefined): void {
  if (value) el.setAttribute(name, value);
  else el.removeAttribute(name);
}

/** Renders the Kumo select. */
export function SelectField<V extends string>({
  label,
  showLabel = false,
  value,
  options,
  onChange,
  placeholder,
  disabled = false,
  description,
  className,
  testId,
  labelledBy,
  invalid = false,
  describedBy,
  pick = false,
}: SelectFieldProps<V>): ReactElement {
  const items = options.map((o) => ({
    value: o.value,
    label: o.text ?? (typeof o.label === 'string' ? o.label : o.value),
  }));
  const wrap = useRef<HTMLDivElement>(null);
  const full = items.find((o) => o.value === value)?.label;
  // Kumo passes extra props to the root, not the trigger: set the trigger's ARIA and tooltip here.
  useLayoutEffect(() => {
    const el = wrap.current?.querySelector<HTMLElement>('[data-kumo-part="trigger"]');
    if (!el) return;
    attr(el, 'aria-invalid', invalid ? 'true' : null);
    attr(el, 'aria-describedby', describedBy);
    attr(el, 'title', full);
  });
  const name = labelledBy ? { 'aria-labelledby': labelledBy } : showLabel ? { label } : { 'aria-label': label };
  const trigger = [className, invalid ? 'emf-admin-select--invalid' : ''].filter(Boolean).join(' ');
  return (
    <div ref={wrap} className="emf-admin-select-field" data-testid={testId} data-emf-pick={pick ? true : undefined}>
      <Select
        {...name}
        value={value}
        onValueChange={(v: unknown) => {
          if (typeof v === 'string') onChange(v as V);
        }}
        items={items}
        disabled={disabled}
        {...(placeholder ? { placeholder } : {})}
        {...(description ? { description } : {})}
        {...(trigger ? { className: trigger } : {})}
      >
        {options.map((o) => (
          <Select.Option key={o.value} value={o.value}>
            {o.label}
          </Select.Option>
        ))}
      </Select>
    </div>
  );
}

export default SelectField;
