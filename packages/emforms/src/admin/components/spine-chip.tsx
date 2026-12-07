/**
 * Spine Chip
 *
 * The question number chip (`03`) that appears on every screen; the one new visual primitive.
 */

/**
 * External Dependencies
 */
import type { ReactElement } from 'react';

/**
 * Spine Chip Props
 */
export interface SpineChipProps {
  /**
   * Text: two digits, `H`, `E1`.
   */
  label: string;

  /**
   * Look: question, ending, page/hidden, selected.
   * @default 'question'
   */
  kind?: 'question' | 'ending' | 'page' | 'selected';
}

/** Renders one spine chip (decorative: the number is also in the accessible name around it). */
export function SpineChip({ label, kind = 'question' }: SpineChipProps): ReactElement {
  return (
    <span className={`emf-admin-q emf-admin-q--${kind}`} aria-hidden="true">
      {label}
    </span>
  );
}

export default SpineChip;
