/**
 * Map Arcs
 *
 * Draws one arc per rule in the map's start gutter: from the question the rule reads (or runs after) to what it
 * shows, hides, jumps to or ends with. Rows are measured in the DOM, so long labels and page breaks never break it.
 */

/**
 * External Dependencies
 */
import { type ReactElement, type RefObject, useLayoutEffect, useState } from 'react';

/**
 * Internal Dependencies
 */
import { conditionFields, isRuleComplete, type LogicRule } from '@emforms/schema/client';

/** One arc to draw. */
export interface MapArc {
  /** Rule id + action index. */
  key: string;
  /** Row id it starts at. */
  from: string;
  /** Row id it ends at. */
  to: string;
  /** Rule position (0-based), for the bulge. */
  rule: number;
  /** Switched off or not finished: drawn dashed and faint. */
  faint: boolean;
}

/** Arcs for a rule list (`end` jumps go to the first ending row). */
export function mapArcs(rules: readonly LogicRule[], firstEnding: string | null): MapArc[] {
  const out: MapArc[] = [];
  rules.forEach((rule, i) => {
    const from = rule.at ?? conditionFields(rule.when)[0];
    if (!from) return;
    const faint = rule.enabled === false || !isRuleComplete(rule);
    rule.then.forEach((a, j) => {
      const raw = 'show' in a ? a.show : 'hide' in a ? a.hide : 'jump' in a ? a.jump : a.ending;
      const to = raw === 'end' ? firstEnding : raw;
      if (to && to !== from) out.push({ key: `${rule.id}:${j}`, from, to, rule: i, faint });
    });
  });
  return out;
}

/** Gutter width in px (the rows start after it). */
const GUTTER = 36;

/**
 * Map Arcs Props
 */
export interface MapArcsProps {
  /**
   * Arcs to draw.
   */
  arcs: readonly MapArc[];

  /**
   * The list whose `[data-map-id]` rows are measured.
   */
  list: RefObject<HTMLElement | null>;
}

/** Row centres by id, relative to the list. */
function measure(list: HTMLElement): { ys: Map<string, number>; height: number } {
  const ys = new Map<string, number>();
  const top = list.getBoundingClientRect().top;
  for (const row of list.querySelectorAll<HTMLElement>('[data-map-id]')) {
    const r = row.getBoundingClientRect();
    ys.set(row.dataset.mapId ?? '', r.top - top + r.height / 2);
  }
  return { ys, height: list.scrollHeight };
}

/** Renders the SVG over the list's gutter. */
export function MapArcs({ arcs, list }: MapArcsProps): ReactElement | null {
  const [box, setBox] = useState<{ ys: Map<string, number>; height: number }>({ ys: new Map(), height: 0 });
  // biome-ignore lint/correctness/useExhaustiveDependencies: re-measure whenever the arcs (and so the rows) change
  useLayoutEffect(() => {
    const el = list.current;
    if (!el) return;
    /** Stores fresh row positions. */
    const update = (): void => setBox(measure(el));
    update();
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update);
    ro?.observe(el);
    return () => ro?.disconnect();
  }, [arcs, list]);
  if (!arcs.length || !box.height) return null;
  return (
    <svg
      className="emf-admin-maparcs"
      width={GUTTER}
      height={box.height}
      viewBox={`0 0 ${GUTTER} ${box.height}`}
      aria-hidden="true"
      data-testid="emforms-logic-arcs"
    >
      {arcs.map((a) => {
        const y1 = box.ys.get(a.from);
        const y2 = box.ys.get(a.to);
        if (y1 === undefined || y2 === undefined) return null;
        const end = GUTTER - 2;
        // later rules bulge further out, so arcs that share rows stay apart
        const x = Math.max(4, end - 14 - (a.rule % 3) * 8);
        return (
          <g key={a.key} className="emf-admin-maparcs__arc" data-faint={a.faint || undefined}>
            <path d={`M${end} ${y1} C ${x} ${y1}, ${x} ${y2}, ${end} ${y2}`} fill="none" />
            <path d={`M${end - 5} ${y2 - 4} L${end} ${y2} L${end - 5} ${y2 + 4}`} fill="none" />
          </g>
        );
      })}
    </svg>
  );
}

export default MapArcs;
