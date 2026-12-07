/**
 * Skeleton Rows
 *
 * Placeholder rows with the final layout's height while a list loads (no layout shift).
 */

/**
 * External Dependencies
 */
import type { ReactElement } from 'react';

/**
 * Internal Dependencies
 */
import { t } from '@/admin/lib/i18n';

/**
 * Skeleton Rows Props
 */
export interface SkeletonRowsProps {
  /**
   * Number of rows.
   * @default 5
   */
  rows?: number;

  /**
   * Row height in px (match the real rows).
   * @default 56
   */
  height?: number;
}

/** Renders shimmering placeholder rows with one "Loading" status for screen readers. */
export function SkeletonRows({ rows = 5, height = 56 }: SkeletonRowsProps): ReactElement {
  return (
    <div className="emf-admin-skeleton" data-testid="emforms-skeleton">
      <span className="emf-admin-sr" role="status">
        {t('common.loading')}
      </span>
      {Array.from({ length: rows }, (_, i) => (
        // Computed row height keeps the final layout stable.
        <div
          // biome-ignore lint/suspicious/noArrayIndexKey: static placeholder rows never reorder
          key={i}
          className="emf-admin-skeleton__row"
          style={{ height }}
          aria-hidden="true"
        >
          <span className="emf-admin-skeleton__bar emf-admin-skeleton__bar--wide" />
          <span className="emf-admin-skeleton__bar" />
        </div>
      ))}
    </div>
  );
}

export default SkeletonRows;
