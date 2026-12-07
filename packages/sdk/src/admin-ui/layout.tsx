/**
 * Layout Primitives
 *
 * Page, Section, Stack, Row and Card on the spacing tokens. Use these instead of
 * ad-hoc margins: every gap in the admin comes from one of their roles.
 */

/**
 * External Dependencies
 */
import type { ElementType, ReactElement, ReactNode } from 'react';

/**
 * Internal Dependencies
 */
import { Toaster } from './toaster';

/** Gap roles a Stack can use. */
export type StackGap = 'tight' | 'field' | 'group' | 'stack' | 'page' | 'section';

/** Gap roles a Row can use. */
export type RowGap = 'field' | 'group';

/** Joins class names, skipping empty ones. */
function cx(...names: Array<string | false | null | undefined>): string {
  return names.filter(Boolean).join(' ');
}

/**
 * Page Props
 */
export interface PageProps {
  /**
   * Page content: a PageHeader, then sections.
   */
  children: ReactNode;

  /**
   * Extra class (page-specific roots such as `emf-int-page`).
   */
  className?: string;

  /**
   * Test id of the page root.
   */
  testId?: string;
}

/** The root of one admin page: header and blocks 24 px apart, no own padding (EmDash's main has it); hosts the toasts. */
export function Page({ children, className, testId }: PageProps): ReactElement {
  return (
    <div className={cx('emf-admin-page', className)} data-testid={testId}>
      {children}
      <Toaster />
    </div>
  );
}

/**
 * Section Props
 */
export interface SectionProps {
  /**
   * Heading (an `h2`). Without it the section is only a spaced group.
   */
  title?: ReactNode;

  /**
   * One line under the heading.
   */
  description?: ReactNode;

  /**
   * Buttons on the end of the heading row.
   */
  actions?: ReactNode;

  /**
   * Section content (12 px under the heading).
   */
  children: ReactNode;

  /**
   * Id for the heading, so the section can be labelled by it.
   */
  headingId?: string;

  /**
   * Extra class.
   */
  className?: string;

  /**
   * Test id.
   */
  testId?: string;
}

/** A titled block of a page; put several in a `Stack gap="section"` (32 px apart). */
export function Section({
  title,
  description,
  actions,
  children,
  headingId,
  className,
  testId,
}: SectionProps): ReactElement {
  const head =
    title || actions ? (
      <div className="emf-admin-section__head">
        <div className="emf-admin-section__titles">
          {title ? (
            <h2 className="emf-admin-section__title" id={headingId}>
              {title}
            </h2>
          ) : null}
          {description ? <p className="emf-admin-section__desc">{description}</p> : null}
        </div>
        {actions ? <div className="emf-admin-row">{actions}</div> : null}
      </div>
    ) : null;
  return (
    <section
      className={cx('emf-admin-section', className)}
      aria-labelledby={title && headingId ? headingId : undefined}
      data-testid={testId}
    >
      {head}
      {children}
    </section>
  );
}

/**
 * Stack Props
 */
export interface StackProps {
  /**
   * Gap role between children.
   * @default 'stack'
   */
  gap?: StackGap;

  /**
   * Element to render (`ul` for lists).
   * @default 'div'
   */
  as?: ElementType;

  /**
   * Content.
   */
  children: ReactNode;

  /**
   * Extra class.
   */
  className?: string;

  /**
   * Test id.
   */
  testId?: string;
}

/** Vertical stack with one gap role. */
export function Stack({ gap = 'stack', as: Tag = 'div', children, className, testId }: StackProps): ReactElement {
  return (
    <Tag
      className={cx('emf-admin-stack', gap !== 'stack' && `emf-admin-stack--${gap}`, className)}
      data-testid={testId}
    >
      {children}
    </Tag>
  );
}

/**
 * Row Props
 */
export interface RowProps {
  /**
   * Gap role between children.
   * @default 'field'
   */
  gap?: RowGap;

  /**
   * Main-axis placement.
   * @default 'start'
   */
  justify?: 'start' | 'between' | 'end';

  /**
   * Align children to the top instead of the centre.
   * @default false
   */
  top?: boolean;

  /**
   * Content.
   */
  children: ReactNode;

  /**
   * Extra class.
   */
  className?: string;
}

/** Horizontal row that wraps, with one gap role. */
export function Row({ gap = 'field', justify = 'start', top = false, children, className }: RowProps): ReactElement {
  return (
    <div
      className={cx(
        'emf-admin-row',
        gap === 'group' && 'emf-admin-row--group',
        justify !== 'start' && `emf-admin-row--${justify}`,
        top && 'emf-admin-row--top',
        className,
      )}
    >
      {children}
    </div>
  );
}

/**
 * Card Props
 */
export interface CardProps {
  /**
   * Card content: `CardRow`s, or any content when `padded`.
   */
  children: ReactNode;

  /**
   * Pads the content (16 px) and stacks it; off when the card holds rows or a table.
   * @default true
   */
  padded?: boolean;

  /**
   * Element to render.
   * @default 'div'
   */
  as?: ElementType;

  /**
   * Extra class.
   */
  className?: string;

  /**
   * Test id.
   */
  testId?: string;
}

/** A raised surface: radius 12, line border, 16 px padding. */
export function Card({ children, padded = true, as: Tag = 'div', className, testId }: CardProps): ReactElement {
  return (
    <Tag
      className={cx('emf-admin-card', padded && 'emf-admin-card--pad emf-admin-stack', className)}
      data-testid={testId}
    >
      {children}
    </Tag>
  );
}

/**
 * Card Row Props
 */
export interface CardRowProps {
  /**
   * Row content (a field, a setting, a line of text).
   */
  children: ReactNode;

  /**
   * Extra class.
   */
  className?: string;
}

/** One 16 px row of an unpadded Card; rows are split by a line, like EmDash's settings cards. */
export function CardRow({ children, className }: CardRowProps): ReactElement {
  return <div className={cx('emf-admin-card__row', className)}>{children}</div>;
}
