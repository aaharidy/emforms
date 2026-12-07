/**
 * Forms Table
 *
 * One row per form; counts load in batches of 10 after the list (keeps each request inside the D1 query budget).
 */

/**
 * External Dependencies
 */
import { ChatCircle, ListBullets, PencilSimple } from '@phosphor-icons/react';
import { type ReactElement, useMemo } from 'react';

/**
 * Internal Dependencies
 */
import { PageLink, StatusBadge } from '@/admin/components';
import { useFormStats, useSlotItems } from '@/admin/hooks';
import { formatNumber, formatPercent, formatRelative } from '@/admin/lib/format';
import { t } from '@/admin/lib/i18n';
import type { Capabilities, FormRow, FormStats } from '@/routes/admin/types';
import { RowMenu } from './row-menu';

/**
 * Forms Table Props
 */
export interface FormsTableProps {
  /**
   * Rows to show (already filtered and sorted).
   */
  rows: readonly FormRow[];

  /**
   * Forms in total.
   */
  total: number;

  /**
   * What the user may do.
   */
  caps: Capabilities;

  /**
   * Runs after a form is deleted.
   */
  onDeleted?: (() => void) | undefined;
}

/** Completion under this ratio shows as low (text, not colour alone). */
const LOW = 0.5;

/** Completion cell: meter + percent. */
function Completion({ row, stats }: { row: FormRow; stats: FormStats | undefined }): ReactElement {
  if (row.publishedRev === null) return <span className="emf-admin-muted">{t('forms.notPublished')}</span>;
  if (!stats) return <span className="emf-admin-skeleton__bar" aria-hidden="true" />;
  if (!stats.starts && stats.entries > 0) {
    // entries sent before counting began (or without the script): a rate would contradict the entries column
    return (
      <span className="emf-admin-muted" title={t('forms.completion.noViews.hint')}>
        {t('common.dash')} <span className="emf-admin-sr">{t('forms.completion.noViews.hint')}</span>
      </span>
    );
  }
  if (!stats.starts) return <span className="emf-admin-muted">{t('forms.completion.none')}</span>;
  const ratio = Math.min(1, stats.completes / stats.starts);
  const value = formatPercent(ratio);
  const label = {
    title: row.title,
    value,
    completes: formatNumber(stats.completes),
    starts: formatNumber(stats.starts),
    views: formatNumber(stats.views),
  };
  return (
    <div className="emf-admin-completion" title={t('forms.completion.label', label)}>
      <span className={ratio < LOW ? 'emf-admin-warn-text' : undefined}>
        {value}
        <span className="emf-admin-ft__unit"> {t('forms.completion.unit')}</span>
        {ratio < LOW ? <span className="emf-admin-sr"> {t('forms.completion.low')}</span> : null}
      </span>
      <meter
        className="emf-admin-meter"
        min={0}
        max={1}
        low={LOW}
        optimum={1}
        value={ratio}
        aria-label={t('forms.completion.label', label)}
      />
    </div>
  );
}

/** Renders the table. */
export function FormsTable({ rows, total, caps, onDeleted }: FormsTableProps): ReactElement {
  const ids = useMemo(() => rows.map((r) => r.id), [rows]);
  const stats = useFormStats(ids).byId;
  const badges = useSlotItems('formListBadges');
  return (
    <div className="emf-admin-table-wrap emf-admin-table-wrap--forms">
      <table className="emf-admin-table emf-admin-table--forms" data-testid="emforms-forms-table">
        <thead>
          <tr>
            <th scope="col" className="emf-admin-ft__title">
              {t('forms.col.form')}
            </th>
            <th scope="col">{t('forms.col.status')}</th>
            <th scope="col" className="emf-admin-num">
              {t('forms.col.entries')}
            </th>
            <th scope="col" className="emf-admin-ft__completion">
              {t('forms.col.completion')}
            </th>
            <th scope="col" className="emf-admin-ft__updated">
              {t('forms.col.updated')}
            </th>
            <th scope="col">
              <span className="emf-admin-sr">{t('forms.col.actions')}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const s = stats.get(row.id);
            const ModeIcon = row.mode === 'conversational' ? ChatCircle : ListBullets;
            return (
              <tr key={row.id} data-testid="emforms-form-row" data-form-id={row.id}>
                <td className="emf-admin-ft__title">
                  <PageLink to="/edit" query={{ form: row.id }} className="emf-admin-strong-link">
                    {row.title}
                  </PageLink>
                  <div className="emf-admin-meta">
                    <code title={`/f/${row.slug}`}>/f/{row.slug}</code>
                    <span className="emf-admin-meta__item">
                      <ModeIcon size={14} aria-hidden="true" />
                      {t(`common.mode.${row.mode}`)}
                    </span>
                    {badges.map((b) => (
                      <b.component key={b.id} formId={row.id} />
                    ))}
                  </div>
                </td>
                <td className="emf-admin-ft__status">
                  <StatusBadge status={row.status} />
                </td>
                <td className="emf-admin-num emf-admin-ft__entries">
                  {row.publishedRev === null ? (
                    t('common.dash')
                  ) : s ? (
                    <>
                      <span className="emf-admin-ft__count">{formatNumber(s.entries)}</span>
                      <span className="emf-admin-ft__unit">
                        {s.entries === 1
                          ? t('forms.entriesUnitOne')
                          : t('forms.entriesUnit', { count: formatNumber(s.entries) })}
                      </span>
                    </>
                  ) : (
                    ''
                  )}
                  {s?.unread ? (
                    <span className="emf-admin-badge emf-admin-badge--info">
                      {t('forms.newCount', { count: formatNumber(s.unread) })}
                    </span>
                  ) : null}
                </td>
                <td className="emf-admin-ft__completion">
                  <Completion row={row} stats={s} />
                </td>
                <td className="emf-admin-ft__updated">
                  <time dateTime={row.updatedAt}>{formatRelative(row.updatedAt)}</time>
                </td>
                <td className="emf-admin-row-actions emf-admin-ft__actions">
                  {caps.editForms ? (
                    <PageLink
                      to="/edit"
                      query={{ form: row.id }}
                      className="emf-admin-btn-link"
                      ariaLabel={t('forms.edit.label', { title: row.title })}
                    >
                      <PencilSimple size={16} aria-hidden="true" />
                      <span className="emf-admin-ft__edit">{t('common.edit')}</span>
                    </PageLink>
                  ) : null}
                  <RowMenu row={row} caps={caps} onDeleted={onDeleted} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="emf-admin-table-foot">{t('forms.footer', { shown: rows.length, total })}</p>
    </div>
  );
}

export default FormsTable;
