/**
 * Entries Table
 *
 * Select, star, the first three questions (spine chips in the headers), reason (spam), submitted, open.
 * A row click opens the entry; rows take focus for the keyboard shortcuts; Shift+click selects a range.
 * Rows from add-on inbox sources carry their badge and have no select or star (bulk actions cover entries only).
 */

/**
 * External Dependencies
 */
import { Button } from '@cloudflare/kumo';
import { CaretRight, Copy, Star } from '@phosphor-icons/react';
import { type MouseEvent, type ReactElement, useRef } from 'react';

/**
 * Internal Dependencies
 */
import { answerToText, recallLabel } from '@emforms/schema/client';
import type { Field, SpamReason } from '@emforms/schema';
import { SpineChip } from '@/admin/components';
import { useSlotItems } from '@/admin/hooks';
import type { Folder } from '@/admin/lib/api';
import { formatDateTime, formatRelative } from '@/admin/lib/format';
import { t } from '@/admin/lib/i18n';
import type { EntryRow } from '@/routes/admin/types';

/**
 * Entries Table Props
 */
export interface EntriesTableProps {
  /**
   * Rows of this page.
   */
  rows: readonly EntryRow[];

  /**
   * Columns (first three answer questions).
   */
  columns: readonly Field[];

  /**
   * Every question of the form (recall tokens in headers name them).
   * @default columns
   */
  fields?: readonly Field[];

  /**
   * Spine numbers.
   */
  numbers: ReadonlyMap<string, string>;

  /**
   * Folder.
   */
  folder: Folder;

  /**
   * Selected ids.
   */
  selected: ReadonlySet<string>;

  /**
   * Toggles one row (or all with `null`).
   */
  onToggle: (id: string | null) => void;

  /**
   * Stars or unstars.
   */
  onStar: (row: EntryRow) => void;

  /**
   * Opens the drawer.
   */
  onOpen: (id: string) => void;

  /**
   * Selects every row between the last clicked checkbox and this one (Shift+click).
   */
  onSelectRange?: (ids: string[]) => void;
}

/** True when a click landed on a control inside the row (those keep their own action). */
function onControl(e: MouseEvent): boolean {
  return Boolean((e.target as Element).closest('input, button, a, label, [role="checkbox"]'));
}

/** Reason label keys. */
const REASON: Record<SpamReason, 'entries.reason.honeypot' | 'entries.reason.too_fast' | 'entries.reason.manual'> = {
  honeypot: 'entries.reason.honeypot',
  too_fast: 'entries.reason.too_fast',
  manual: 'entries.reason.manual',
};

/** Renders the table. */
export function EntriesTable(props: EntriesTableProps): ReactElement {
  const { rows, columns, numbers, folder, selected } = props;
  const fields = props.fields ?? columns;
  const slotColumns = useSlotItems('inboxColumns');
  const entries = rows.filter((r) => !r.source);
  const allOn = entries.length > 0 && entries.every((r) => selected.has(r.id));
  const anchor = useRef<string | null>(null);
  // set by a Shift+click so the checkbox's own change does not toggle the clicked row back off
  const ranged = useRef<string | null>(null);
  /** Shift+click on a checkbox selects the range from the last clicked one, the clicked row included (Gmail). */
  const onCheckClick = (e: MouseEvent<HTMLInputElement>, id: string): void => {
    const from = anchor.current ? entries.findIndex((r) => r.id === anchor.current) : -1;
    const to = entries.findIndex((r) => r.id === id);
    anchor.current = id;
    if (!e.shiftKey || from < 0 || to < 0 || !props.onSelectRange) return;
    const [a, b] = from < to ? [from, to] : [to, from];
    ranged.current = id;
    props.onSelectRange(entries.slice(a, b + 1).map((r) => r.id));
  };
  /** A plain click toggles the row; after a Shift+click range it does nothing more. */
  const onCheckChange = (id: string): void => {
    if (ranged.current === id) {
      ranged.current = null;
      return;
    }
    props.onToggle(id);
  };
  return (
    <div className="emf-admin-table-wrap">
      <table className="emf-admin-table emf-admin-table--entries" data-testid="emforms-entries-table">
        <thead>
          <tr>
            <th scope="col" className="emf-admin-check">
              <label className="emf-admin-check__hit">
                <input
                  type="checkbox"
                  aria-label={t('entries.col.selectAll')}
                  checked={allOn}
                  disabled={entries.length === 0}
                  onChange={() => props.onToggle(null)}
                />
              </label>
            </th>
            <th scope="col" className="emf-admin-check">
              <span className="emf-admin-sr">{t('entries.col.star')}</span>
            </th>
            {columns.map((f, i) => (
              <th key={f.id} scope="col" className={i > 1 ? 'emf-admin-col--extra' : undefined}>
                <span className="emf-admin-colhead" title={recallLabel(f.label, fields)}>
                  <SpineChip label={numbers.get(f.id) ?? ''} />
                  <span className="emf-admin-colhead__text">{recallLabel(f.label, fields)}</span>
                </span>
              </th>
            ))}
            {slotColumns.map((c) => (
              <th key={c.id} scope="col" className="emf-admin-col--extra">
                {c.label}
              </th>
            ))}
            {folder === 'spam' ? <th scope="col">{t('entries.col.reason')}</th> : null}
            <th scope="col">{t('entries.col.submitted')}</th>
            <th scope="col" className="emf-admin-col--open">
              <span className="emf-admin-sr">{t('entries.col.open')}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const when = formatDateTime(row.createdAt);
            const unread = row.status === 'new';
            return (
              <tr
                key={row.id}
                tabIndex={-1}
                className="emf-admin-entry-row"
                onClick={(e) => !onControl(e) && props.onOpen(row.id)}
                data-unread={unread || undefined}
                data-testid="emforms-entry-row"
                data-entry-id={row.id}
                data-source={row.source?.id}
              >
                <td className="emf-admin-check">
                  {row.source ? (
                    // same leading cell as entries; bulk actions cover entries only, so it cannot be ticked (V3-13)
                    <span className="emf-admin-check__hit">
                      <input
                        type="checkbox"
                        disabled
                        aria-label={t('entries.selectSource', { label: row.source.label })}
                        title={t('entries.selectSource', { label: row.source.label })}
                      />
                    </span>
                  ) : (
                    <label className="emf-admin-check__hit">
                      <input
                        type="checkbox"
                        aria-label={t('entries.selectRow', { when })}
                        checked={selected.has(row.id)}
                        onClick={(e) => onCheckClick(e, row.id)}
                        onChange={() => onCheckChange(row.id)}
                      />
                    </label>
                  )}
                </td>
                <td className="emf-admin-check emf-admin-col--star">
                  {row.source ? null : (
                    <Button
                      variant="ghost"
                      size="base"
                      shape="square"
                      aria-pressed={row.starred}
                      aria-label={row.starred ? t('entries.unstar', { when }) : t('entries.star', { when })}
                      onClick={() => props.onStar(row)}
                    >
                      <Star
                        size={16}
                        weight={row.starred ? 'fill' : 'regular'}
                        className={row.starred ? 'emf-admin-star--on' : undefined}
                        aria-hidden="true"
                      />
                    </Button>
                  )}
                </td>
                {columns.map((f, i) => {
                  const text = answerToText(f, row.answers[f.id]) || t('common.dash');
                  if (i > 0) {
                    return (
                      <td key={f.id} className={i > 1 ? 'emf-admin-col--extra' : 'emf-admin-col--second'}>
                        <span className="emf-admin-cell">{text}</span>
                      </td>
                    );
                  }
                  return (
                    <td key={f.id} className="emf-admin-col--main">
                      <span className="emf-admin-entry-main">
                        <span className="emf-admin-dot-slot">
                          {unread ? (
                            <span className="emf-admin-dot" title={t('entries.unread')}>
                              <span className="emf-admin-sr">{t('entries.unread')}</span>
                            </span>
                          ) : null}
                        </span>
                        <span className="emf-admin-cell">{text}</span>
                        {row.source ? (
                          <span className="emf-admin-badge emf-admin-badge--warn" data-testid="emforms-source-badge">
                            {row.source.label}
                          </span>
                        ) : null}
                        {row.possibleDuplicate ? (
                          <span className="emf-admin-badge emf-admin-badge--warn">
                            <Copy size={12} aria-hidden="true" /> {t('entries.duplicate')}
                          </span>
                        ) : null}
                      </span>
                    </td>
                  );
                })}
                {slotColumns.map((c) => (
                  <td key={c.id} className="emf-admin-col--extra">
                    <c.component
                      entryId={row.id}
                      ext={row.ext[c.id.split('-')[0] ?? ''] ?? row.ext}
                      {...(row.source ? { source: row.source.id } : {})}
                    />
                  </td>
                ))}
                {folder === 'spam' ? <td>{row.spamReason ? t(REASON[row.spamReason]) : t('common.dash')}</td> : null}
                <td className="emf-admin-col--time">
                  <time dateTime={row.createdAt} title={when}>
                    {formatRelative(row.createdAt)}
                  </time>
                </td>
                <td className="emf-admin-col--open">
                  <Button
                    variant="ghost"
                    shape="square"
                    title={t('common.open')}
                    aria-label={
                      row.source
                        ? t('entries.openSource', { label: row.source.label, when })
                        : t('entries.open', { when })
                    }
                    onClick={() => props.onOpen(row.id)}
                    data-testid="emforms-entry-open"
                  >
                    <CaretRight size={16} aria-hidden="true" />
                  </Button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default EntriesTable;
