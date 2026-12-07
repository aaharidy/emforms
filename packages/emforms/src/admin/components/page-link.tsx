/**
 * Page Link
 *
 * A real link to one of our pages (middle-click works); a plain click navigates inside the admin.
 */

/**
 * External Dependencies
 */
import type { MouseEvent, ReactElement, ReactNode } from 'react';

/**
 * Internal Dependencies
 */
import { type PagePath, pageHref, type QueryPatch, useGoTo } from '@/admin/lib/router';

/**
 * Page Link Props
 */
export interface PageLinkProps {
  /**
   * Our page path.
   */
  to: PagePath;

  /**
   * Query params.
   */
  query?: QueryPatch;

  /**
   * Link content.
   */
  children: ReactNode;

  /**
   * Extra class.
   */
  className?: string;

  /**
   * Accessible name when the content is not enough.
   */
  ariaLabel?: string;

  /**
   * Marks the link as the current page or tab.
   * @default false
   */
  current?: boolean;

  /**
   * Test id.
   */
  testId?: string;
}

/** Renders the link. */
export function PageLink({
  to,
  query = {},
  children,
  className,
  ariaLabel,
  current = false,
  testId,
}: PageLinkProps): ReactElement {
  const goTo = useGoTo();
  /** Navigates in place on a plain left click. */
  const onClick = (e: MouseEvent<HTMLAnchorElement>): void => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    goTo(to, query);
  };
  return (
    <a
      href={pageHref(to, query)}
      onClick={onClick}
      className={className}
      aria-label={ariaLabel}
      aria-current={current ? 'page' : undefined}
      data-testid={testId}
    >
      {children}
    </a>
  );
}

export default PageLink;
