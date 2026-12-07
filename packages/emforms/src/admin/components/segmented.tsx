/**
 * Segmented Control
 *
 * Kumo-styled toggle group: one pressed button among a few (modes, devices, ranges, folders).
 */

/**
 * External Dependencies
 */
import type { ReactElement, ReactNode } from 'react';

/** One option. */
export interface SegmentedOption<V extends string> {
  /** Value. */
  value: V;
  /** Visible label. */
  label: ReactNode;
  /** Accessible name when the label is an icon. */
  ariaLabel?: string;
  /** Small count after the label. */
  count?: ReactNode;
}

/**
 * Segmented Props
 */
export interface SegmentedProps<V extends string> {
  /**
   * Group name for screen readers.
   */
  label: string;

  /**
   * Options in order.
   */
  options: ReadonlyArray<SegmentedOption<V>>;

  /**
   * Pressed value.
   */
  value: V;

  /**
   * Picks a value.
   */
  onChange: (value: V) => void;

  /**
   * Smaller control.
   * @default false
   */
  small?: boolean;

  /**
   * Test id prefix.
   */
  testId?: string;
}

/** Renders the toggle group. */
export function Segmented<V extends string>({
  label,
  options,
  value,
  onChange,
  small = false,
  testId,
}: SegmentedProps<V>): ReactElement {
  return (
    <fieldset className={`emf-admin-seg${small ? ' emf-admin-seg--sm' : ''}`}>
      <legend className="emf-admin-sr">{label}</legend>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          className="emf-admin-seg__item"
          aria-pressed={o.value === value}
          aria-label={o.ariaLabel}
          onClick={() => onChange(o.value)}
          data-testid={testId ? `${testId}-${o.value}` : undefined}
        >
          {o.label}
          {o.count !== undefined ? <span className="emf-admin-seg__count">{o.count}</span> : null}
        </button>
      ))}
    </fieldset>
  );
}

export default Segmented;
