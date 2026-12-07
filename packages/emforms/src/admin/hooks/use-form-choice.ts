/**
 * Form Stats and Form Choice
 *
 * `useFormStats` loads counts for many forms in batches of 10 (D1 query budget). `useFormChoice` picks the form a
 * form-scoped page (Entries, Analytics) opens on: `?form=`, then the last form viewed, then the form with the most
 * unread entries, then the first published form.
 */

/**
 * External Dependencies
 */
import { useQueries } from '@tanstack/react-query';
import { useEffect, useMemo } from 'react';

/**
 * Internal Dependencies
 */
import { formStats } from '@/admin/lib/api';
import type { FormRow, FormStats } from '@/routes/admin/types';

/** Browser key of the last form viewed on a form-scoped page (admin convenience only). */
const LAST_FORM_KEY = 'emforms:lastForm';

/** Counts by form id, plus whether every batch has loaded. */
export interface FormStatsMap {
  /** Stats by form id. */
  byId: ReadonlyMap<string, FormStats>;
  /** All batches answered. */
  ready: boolean;
}

/** Loads stats for the given ids in batches of 10. */
export function useFormStats(ids: readonly string[]): FormStatsMap {
  const batches = useMemo(() => {
    const out: string[][] = [];
    for (let i = 0; i < ids.length; i += 10) out.push(ids.slice(i, i + 10));
    return out;
  }, [ids]);
  const results = useQueries({
    queries: batches.map((batch) => ({
      queryKey: ['emforms', 'form-stats', batch],
      queryFn: () => formStats(batch),
      staleTime: 30_000,
    })),
  });
  const ready = results.every((r) => !r.isPending);
  const byId = useMemo(() => new Map(results.flatMap((r) => r.data ?? []).map((s) => [s.id, s])), [results]);
  return { byId, ready };
}

/** Reads the remembered form id. */
function readLast(): string | null {
  try {
    return window.localStorage.getItem(LAST_FORM_KEY);
  } catch {
    return null;
  }
}

/** Remembers the form id. */
function writeLast(id: string): void {
  try {
    window.localStorage.setItem(LAST_FORM_KEY, id);
  } catch {
    // private mode or blocked storage: the default pick still works
  }
}

/** Picks the default form from the list and its stats. */
export function pickDefaultForm(
  forms: readonly FormRow[],
  stats: ReadonlyMap<string, FormStats>,
  last: string | null,
): string | null {
  if (!forms.length) return null;
  if (last && forms.some((f) => f.id === last)) return last;
  const ranked = [...forms].sort((a, b) => {
    const sa = stats.get(a.id);
    const sb = stats.get(b.id);
    return (sb?.unread ?? 0) - (sa?.unread ?? 0) || (sb?.entries ?? 0) - (sa?.entries ?? 0);
  });
  const best = ranked[0];
  if (best && (stats.get(best.id)?.entries ?? 0) > 0) return best.id;
  return (forms.find((f) => f.publishedRev !== null) ?? forms[0])?.id ?? null;
}

/** Stats for the switcher, and the default pick applied when `current` is empty. */
export function useFormChoice(
  forms: readonly FormRow[] | undefined,
  current: string | null,
  apply: (id: string) => void,
): FormStatsMap {
  const ids = useMemo(() => (forms ?? []).map((f) => f.id), [forms]);
  const stats = useFormStats(ids);
  useEffect(() => {
    if (current) {
      writeLast(current);
      return;
    }
    if (!forms?.length) return;
    const last = readLast();
    const remembered = last && forms.some((f) => f.id === last);
    if (!remembered && !stats.ready) return;
    const pick = pickDefaultForm(forms, stats.byId, last);
    if (pick) apply(pick);
  }, [current, forms, stats.ready, stats.byId, apply]);
  return stats;
}
