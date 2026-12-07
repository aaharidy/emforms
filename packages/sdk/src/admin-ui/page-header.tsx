/**
 * Page Header
 *
 * Title, one-line description, actions on the end, and an optional tools row (tabs, filters).
 */

/**
 * External Dependencies
 */
import type { ReactElement, ReactNode } from 'react';

/**
 * Page Header Props
 */
export interface PageHeaderProps {
  /**
   * Page title (the one `h1` of the page).
   */
  title: ReactNode;

  /**
   * One line under the title.
   */
  description?: ReactNode;

  /**
   * Buttons on the end of the title row.
   */
  actions?: ReactNode;

  /**
   * Content next to the title (badges, form switcher).
   */
  titleExtra?: ReactNode;

  /**
   * Breadcrumb above the title.
   */
  breadcrumb?: ReactNode;

  /**
   * Row under the title: tabs on the start, tools on the end.
   */
  children?: ReactNode;
}

/** Renders the page header. */
export function PageHeader({
  title,
  description,
  actions,
  titleExtra,
  breadcrumb,
  children,
}: PageHeaderProps): ReactElement {
  return (
    <header className="emf-admin-ph">
      {breadcrumb ? <div className="emf-admin-ph__crumbs">{breadcrumb}</div> : null}
      <div className="emf-admin-ph__row">
        <div className="emf-admin-ph__titles">
          <div className="emf-admin-ph__title-line">
            <h1 className="emf-admin-ph__title">{title}</h1>
            {titleExtra}
          </div>
          {description ? <p className="emf-admin-ph__desc">{description}</p> : null}
        </div>
        {actions ? <div className="emf-admin-ph__actions">{actions}</div> : null}
      </div>
      {children ? <div className="emf-admin-ph__tools">{children}</div> : null}
    </header>
  );
}

export default PageHeader;
