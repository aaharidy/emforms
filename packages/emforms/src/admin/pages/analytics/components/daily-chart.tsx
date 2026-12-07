/**
 * Daily Chart
 *
 * SVG line chart of views, starts and completions: 2 px lines, a legend (no end labels: they collided), recessive grid,
 * one y-axis with whole-number ticks, today drawn dashed as "so far", crosshair + tooltip on hover and on ←/→ when
 * focused, and a text summary for screen readers.
 * Drawn at real pixel size: the width is measured (ResizeObserver) and the scales are recomputed from it; the SVG is
 * never stretched, so text stays 12 px, lines 2 px and dots 6 px at every width and range.
 */

/**
 * External Dependencies
 */
import { type KeyboardEvent, type ReactElement, useLayoutEffect, useMemo, useRef, useState } from 'react';

/**
 * Internal Dependencies
 */
import { dayKeyToIso, formatDay, formatNumber } from '@/admin/lib/format';
import { t } from '@/admin/lib/i18n';
import type { DayRow } from '@/routes/admin/types';

/** Series in fixed order (colour follows the series, never its rank). */
export const SERIES = [
  { key: 'views', label: 'reports.views', color: 'var(--emf-admin-viz-1)' },
  { key: 'starts', label: 'reports.starts', color: 'var(--emf-admin-viz-2)' },
  { key: 'completes', label: 'reports.completes', color: 'var(--emf-admin-viz-3)' },
] as const;

/** Width before the first measure (and in tests); narrowest drawn width. */
const DEFAULT_W = 720;
const MIN_W = 240;

/** Least room (px) between a date label's anchor and the last one ("Nov 15" never sits on "Nov 17"). */
export const LABEL_GAP = 100;

/** Below this width the chart is shorter. */
const NARROW = 560;

/** Plot height and padding for a width (fixed heights: 260 desktop, 200 phones); the legend names the lines. */
export function chartBox(width: number): {
  H: number;
  PAD: { top: number; right: number; bottom: number; left: number };
} {
  return width < NARROW
    ? { H: 200, PAD: { top: 12, right: 12, bottom: 28, left: 40 } }
    : { H: 260, PAD: { top: 12, right: 16, bottom: 28, left: 40 } };
}

/** Today's day key (`yyyymmdd`, UTC like the counters). */
export function todayKey(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10).replaceAll('-', '');
}

/** Width of an element in CSS px, kept up to date (falls back to `DEFAULT_W` before layout and in tests). */
function useWidth(ref: { current: HTMLElement | null }): number {
  const [width, setWidth] = useState(DEFAULT_W);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    /** Reads the width. */
    const read = (): void => {
      const w = Math.round(el.getBoundingClientRect().width);
      if (w > 0) setWidth(Math.max(MIN_W, w));
    };
    read();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return width;
}

/** A "nice" axis maximum and its 4 ticks; counts are whole numbers, so steps are too (never 2.5). */
export function niceTicks(max: number): number[] {
  if (max <= 0) return [0, 1, 2, 3, 4];
  const raw = max / 4;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const mults = pow >= 10 ? [1, 2, 2.5, 5, 10] : [1, 2, 3, 5, 10];
  const step = Math.max(1, (mults.find((m) => m * pow >= raw) ?? 10) * pow);
  return [0, 1, 2, 3, 4].map((i) => i * step);
}

/**
 * Daily Chart Props
 */
export interface DailyChartProps {
  /**
   * Days, oldest first.
   */
  days: readonly DayRow[];

  /**
   * Today's day key; a last day equal to it is still running and is drawn dashed.
   * @default todayKey()
   */
  today?: string;
}

/** Renders the chart. */
export function DailyChart({ days, today = todayKey() }: DailyChartProps): ReactElement {
  const [active, setActive] = useState<number | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const W = useWidth(box);
  const { H, PAD } = chartBox(W);
  // every drawn series sets the scale, so no line can leave the plot (completions can exceed counted views)
  const ticks = useMemo(() => niceTicks(Math.max(...days.flatMap((d) => [d.views, d.starts, d.completes]), 1)), [days]);
  const top = ticks[ticks.length - 1] ?? 1;
  const iw = W - PAD.left - PAD.right;
  const ih = H - PAD.top - PAD.bottom;
  const x = (i: number) => PAD.left + (days.length <= 1 ? iw / 2 : (i / (days.length - 1)) * iw);
  const y = (v: number) => PAD.top + ih - (v / top) * ih;
  // today is not over: its segment is dashed, so a low count does not read as a crash (Plausible, GA)
  const partial = days.length > 1 && days[days.length - 1]?.day === today;
  const solidDays = partial ? days.slice(0, -1) : days;
  const path = (key: 'views' | 'starts' | 'completes') =>
    solidDays.map((d, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(d[key]).toFixed(1)}`).join('');
  /** The dashed segment from yesterday to today. */
  const todayPath = (key: 'views' | 'starts' | 'completes'): string => {
    const n = days.length;
    const a = days[n - 2];
    const b = days[n - 1];
    if (!a || !b) return '';
    return `M${x(n - 2).toFixed(1)},${y(a[key]).toFixed(1)}L${x(n - 1).toFixed(1)},${y(b[key]).toFixed(1)}`;
  };
  const peak = days.reduce((best, d, i) => (d.views > (days[best]?.views ?? -1) ? i : best), 0);
  const total = (k: 'views' | 'starts' | 'completes') => formatNumber(days.reduce((n, d) => n + d[k], 0));
  // no "busiest day" when nothing was viewed
  const summary = t(days[peak]?.views ? 'reports.chart.summary' : 'reports.chart.summaryQuiet', {
    days: days.length,
    views: total('views'),
    starts: total('starts'),
    completes: total('completes'),
    peak: days[peak] ? formatDay(dayKeyToIso(days[peak].day)) : '',
    peakViews: formatNumber(days[peak]?.views ?? 0),
  });
  // about one date label per 80 px of plot
  const labelEvery = Math.max(1, Math.ceil(days.length / Math.max(2, Math.floor(iw / 80))));
  const last = days.length - 1;
  /** A day's label; today says "so far". */
  const dayLabel = (i: number): string => {
    const d = days[i];
    if (!d) return '';
    return partial && i === last ? t('reports.chart.today') : formatDay(dayKeyToIso(d.day));
  };
  const cur = active !== null ? days[active] : undefined;
  /** One day as text for the slider value. */
  const dayText = (i: number): string => {
    const d = days[i];
    return d
      ? t('reports.chart.tip', {
          date: dayLabel(i),
          views: formatNumber(d.views),
          starts: formatNumber(d.starts),
          completes: formatNumber(d.completes),
        })
      : '';
  };
  /** Picks the nearest day under the pointer. */
  const onMove = (clientX: number): void => {
    const box = svg.current?.getBoundingClientRect();
    if (!box || !days.length) return;
    const px = ((clientX - box.left) / box.width) * W;
    setActive(Math.max(0, Math.min(last, Math.round(((px - PAD.left) / iw) * last))));
  };
  /** Arrow keys walk the days. */
  const onKey = (e: KeyboardEvent<HTMLDivElement>): void => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight' && e.key !== 'Home' && e.key !== 'End') return;
    e.preventDefault();
    const dir = document.dir === 'rtl' ? -1 : 1;
    if (active === null) {
      setActive(last);
      return;
    }
    const start = active;
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? last : start + (e.key === 'ArrowRight' ? dir : -dir);
    setActive(Math.max(0, Math.min(last, next)));
  };
  return (
    <figure className="emf-admin-chart" data-testid="emforms-daily-chart">
      <ul className="emf-admin-legend" aria-hidden="true">
        {SERIES.map((s) => (
          <li key={s.key}>
            {/* Series colour is a computed value. */}
            <span className="emf-admin-legend__swatch" style={{ background: s.color }} />
            {t(s.label)}
          </li>
        ))}
      </ul>
      {/* The slider is the keyboard path: ←/→ walk the days; the value text reads the day aloud. */}
      <div
        ref={box}
        className="emf-admin-chart__box"
        role="slider"
        tabIndex={0}
        aria-label={t('reports.chart.title')}
        aria-valuemin={1}
        aria-valuemax={Math.max(days.length, 1)}
        aria-valuenow={(active ?? last) + 1}
        aria-valuetext={dayText(active ?? last)}
        aria-describedby="emf-chart-keys"
        onKeyDown={onKey}
        onBlur={() => setActive(null)}
      >
        <span id="emf-chart-keys" className="emf-admin-sr">
          {t('reports.chart.keys')}
        </span>
        <svg
          ref={svg}
          width={W}
          height={H}
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label={summary}
          className="emf-admin-chart__svg"
          onPointerMove={(e) => onMove(e.clientX)}
          onPointerLeave={() => setActive(null)}
        >
          <defs>
            <clipPath id="emf-chart-plot">
              <rect x={PAD.left - 4} y={PAD.top - 4} width={iw + 8} height={ih + 8} />
            </clipPath>
          </defs>
          {ticks.map((v) => (
            <g key={v}>
              <line className="emf-admin-chart__grid" x1={PAD.left} x2={W - PAD.right} y1={y(v)} y2={y(v)} />
              <text
                className="emf-admin-chart__tick emf-admin-chart__tick--y"
                x={PAD.left - 8}
                y={y(v)}
                textAnchor="end"
                dominantBaseline="middle"
              >
                {formatNumber(v)}
              </text>
            </g>
          ))}
          {days.map((d, i) =>
            // the end labels hug the plot edges; a label too close to the last one is skipped
            (i % labelEvery === 0 && x(last) - x(i) >= LABEL_GAP) || i === last ? (
              <text
                key={d.day}
                className="emf-admin-chart__tick"
                x={x(i)}
                y={H - 8}
                textAnchor={days.length > 1 && i === 0 ? 'start' : days.length > 1 && i === last ? 'end' : 'middle'}
              >
                {dayLabel(i)}
              </text>
            ) : null,
          )}
          {SERIES.map((s) => (
            <g key={s.key}>
              <path
                clipPath="url(#emf-chart-plot)"
                d={path(s.key)}
                fill="none"
                stroke={s.color}
                strokeWidth={2}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
              {partial ? (
                <path
                  clipPath="url(#emf-chart-plot)"
                  d={todayPath(s.key)}
                  fill="none"
                  stroke={s.color}
                  strokeWidth={2}
                  strokeDasharray="4 4"
                  strokeLinecap="round"
                  data-testid="emforms-chart-today"
                />
              ) : null}
            </g>
          ))}
          {days.length
            ? SERIES.map((s) => (
                <circle
                  key={s.key}
                  cx={x(last)}
                  cy={y(days[last]?.[s.key] ?? 0)}
                  r={3}
                  fill={s.color}
                  className={partial ? 'emf-admin-chart__dot emf-admin-chart__dot--today' : 'emf-admin-chart__dot'}
                  // today's open dot takes its series colour (computed value)
                  style={partial ? { stroke: s.color } : undefined}
                />
              ))
            : null}
          {cur && active !== null ? (
            <g>
              <line className="emf-admin-chart__cross" x1={x(active)} x2={x(active)} y1={PAD.top} y2={PAD.top + ih} />
              {SERIES.map((s) => (
                <circle
                  key={s.key}
                  cx={x(active)}
                  cy={y(cur[s.key])}
                  r={3}
                  fill={s.color}
                  className="emf-admin-chart__dot"
                />
              ))}
            </g>
          ) : null}
        </svg>
        {cur && active !== null ? (
          // Tooltip position follows the hovered day (computed value).
          <div className="emf-admin-tooltip" style={{ insetInlineStart: `${(x(active) / W) * 100}%` }} role="status">
            <strong>{dayLabel(active)}</strong>
            {SERIES.map((s) => (
              <span key={s.key} className="emf-admin-tooltip__row">
                <span className="emf-admin-legend__swatch" style={{ background: s.color }} />
                {t(s.label)} <b>{formatNumber(cur[s.key])}</b>
              </span>
            ))}
          </div>
        ) : null}
      </div>
      <figcaption className="emf-admin-sr">{summary}</figcaption>
    </figure>
  );
}

export default DailyChart;
