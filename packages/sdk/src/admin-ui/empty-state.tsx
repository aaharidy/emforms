/**
 * Empty State
 *
 * Says what the screen is for and the first step.
 */

/**
 * External Dependencies
 */
import type { ReactElement, ReactNode } from 'react';

/**
 * Empty State Props
 */
export interface EmptyStateProps {
  /**
   * Heading text.
   */
  title: string;

  /**
   * Optional body text.
   */
  body?: string;

  /**
   * Optional icon (decorative).
   */
  icon?: ReactNode;

  /**
   * Optional action (the first step).
   */
  action?: ReactNode;
}

/** Renders a simple empty state block. */
export function EmptyState({ title, body, icon, action }: EmptyStateProps): ReactElement {
  return (
    <div className="emf-admin-empty" data-testid="emforms-empty-state">
      {icon ? <div className="emf-admin-empty__icon">{icon}</div> : null}
      <h2 className="emf-admin-empty__title">{title}</h2>
      {body ? <p className="emf-admin-empty__body">{body}</p> : null}
      {action ? <div className="emf-admin-empty__action">{action}</div> : null}
    </div>
  );
}

export default EmptyState;
