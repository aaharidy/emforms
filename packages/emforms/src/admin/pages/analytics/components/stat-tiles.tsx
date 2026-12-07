/**
 * Stat Tiles
 *
 * Views, starts, completions and completion rate with the change against the previous range (text + arrow, not colour alone).
 */

/**
 * External Dependencies
 */
import { ArrowDown, ArrowUp, Minus } from '@phosphor-icons/react';
import type { ReactElement } from 'react';

/**
 * Internal Dependencies
 */
import { formatNumber, formatPercent } from '@/admin/lib/format';
import { t } from '@/admin/lib/i18n';
import type { ReportSummary } from '@/routes/admin/types';

/**
 * Stat Tiles Props
 */
export interface StatTilesProps {
  /**
   * Report for the range.
   */
  report: ReportSummary;
}

/** Completion rate of a totals object. */
export function rate(x: { starts: number; completes: number }): number | null {
  return x.starts ? Math.min(1, x.completes / x.starts) : null;
}

/** Delta line. */
function Delta({
  now,
  before,
  days,
  points = false,
}: {
  now: number | null;
  before: number | null;
  days: number;
  points?: boolean;
}): ReactElement {
  // no previous data: the page says so once under the tiles instead of on every tile
  if (before === null || now === null || (!points && before === 0)) return <p className="emf-admin-delta" />;
  const diff = points ? (now - before) * 100 : (now - before) / before;
  const counted = !points && absoluteChange(before, diff);
  const text = points
    ? t('reports.pts', { value: Math.abs(Math.round(diff)) })
    : counted
      ? formatNumber(Math.abs(now - before))
      : formatPercent(Math.abs(diff));
  if (Math.abs(diff) < (points ? 0.5 : 0.005)) {
    return (
      <p className="emf-admin-delta emf-admin-muted">
        <Minus size={12} aria-hidden="true" /> {t('reports.delta.flat', { days })}
      </p>
    );
  }
  const up = diff > 0;
  return (
    <p className={`emf-admin-delta ${up ? 'emf-admin-ok-text' : 'emf-admin-warn-text'}`}>
      {up ? <ArrowUp size={12} aria-hidden="true" /> : <ArrowDown size={12} aria-hidden="true" />}{' '}
      {counted
        ? t(up ? 'reports.delta.upCount' : 'reports.delta.downCount', {
            value: text,
            before: formatNumber(before),
            days,
          })
        : t(up ? 'reports.delta.up' : 'reports.delta.down', { value: text, days })}
    </p>
  );
}

/** Below this base a percent misleads ("Up 2,260%" from 5), so the change is shown as a count, like Plausible. */
export const SMALL_BASE = 10;

/** True when the change reads better as a count than a percent: a small base, or more than 10× (V3-37). */
export function absoluteChange(before: number, ratio: number): boolean {
  return before < SMALL_BASE || Math.abs(ratio) >= 10;
}

/** True when the previous window has nothing to compare with. */
export function noPrevious(report: ReportSummary): boolean {
  const p = report.previous;
  return p.views + p.starts + p.completes === 0;
}

/** Renders the four tiles. */
export function StatTiles({ report }: StatTilesProps): ReactElement {
  const { totals, previous } = report;
  const days = report.days.length;
  const now = rate(totals);
  const before = rate(previous);
  const tiles = [
    {
      key: 'views',
      label: t('reports.views'),
      value: formatNumber(totals.views),
      delta: <Delta now={totals.views} before={previous.views} days={days} />,
    },
    {
      key: 'starts',
      label: t('reports.starts'),
      value: formatNumber(totals.starts),
      delta: <Delta now={totals.starts} before={previous.starts} days={days} />,
    },
    {
      key: 'completes',
      label: t('reports.completes'),
      value: formatNumber(totals.completes),
      delta: <Delta now={totals.completes} before={previous.completes} days={days} />,
    },
    {
      key: 'rate',
      label: t('reports.rate'),
      value: now === null ? t('common.dash') : formatPercent(now),
      delta: <Delta now={now} before={before} days={days} points />,
    },
  ];
  return (
    <ul className="emf-admin-tiles" data-testid="emforms-stat-tiles">
      {tiles.map((tile) => (
        <li key={tile.key} className="emf-admin-tile">
          <p className="emf-admin-tile__label">{tile.label}</p>
          <p className="emf-admin-tile__value">{tile.value}</p>
          {tile.delta}
        </li>
      ))}
    </ul>
  );
}

export default StatTiles;
