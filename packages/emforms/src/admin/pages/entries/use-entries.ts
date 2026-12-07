/**
 * Entries Page Data
 *
 * Query params, the windowed page query (cursor stack for Previous/Next), counts from counters, and actions.
 */

/**
 * External Dependencies
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';

/**
 * Internal Dependencies
 */
import { type EntryAction, entryCounts, type Folder, getForm, listEntries, updateEntries } from '@/admin/lib/api';
import { useSearchParams } from '@/admin/lib/router';

/** Date range options in days (0 = all time). */
export const RANGES = ['7', '30', '90', '365', 'all'] as const;

/** One range option. */
export type RangeKey = (typeof RANGES)[number];

/** Page query params. */
export interface EntriesQuery {
  /** Form id. */
  form: string | null;
  /** Folder. */
  folder: Folder;
  /** Range. */
  range: RangeKey;
  /** Starred filter on the loaded page. */
  starred: boolean;
  /** Open entry id. */
  entry: string | null;
}

/** Reads the query params. */
export function useEntriesQuery(): EntriesQuery {
  const p = useSearchParams();
  const folder = p.get('folder');
  const range = p.get('range') as RangeKey | null;
  return {
    form: p.get('form'),
    folder: folder === 'spam' || folder === 'trash' ? folder : 'inbox',
    range: range && (RANGES as readonly string[]).includes(range) ? range : '30',
    starred: p.get('starred') === '1',
    entry: p.get('entry'),
  };
}

/** Start of a range (ISO), or undefined for all time. */
export function rangeStart(range: RangeKey, now: number = Date.now()): string | undefined {
  return range === 'all' ? undefined : new Date(now - Number(range) * 86_400_000).toISOString();
}

/** Page size of the inbox. */
export const PAGE_SIZE = 50;

/** Loads one folder page with a cursor stack. */
export function useEntryPages(q: EntriesQuery) {
  const [cursors, setCursors] = useState<string[]>([]);
  const key = `${q.form}|${q.folder}|${q.range}`;
  const [lastKey, setLastKey] = useState(key);
  if (key !== lastKey) {
    setLastKey(key);
    setCursors([]);
  }
  const from = useMemo(() => rangeStart(q.range), [q.range]);
  const cursor = cursors[cursors.length - 1];
  const page = useQuery({
    queryKey: ['emforms', 'entries', q.form, q.folder, q.range, cursor ?? null],
    queryFn: () =>
      listEntries({
        formId: q.form ?? '',
        folder: q.folder,
        limit: PAGE_SIZE,
        ...(from ? { from } : {}),
        ...(cursor ? { cursor } : {}),
      }),
    enabled: Boolean(q.form),
    placeholderData: (prev) => prev,
  });
  const counts = useQuery({
    queryKey: ['emforms', 'entry-counts', q.form, q.range],
    queryFn: () =>
      entryCounts(q.form ?? '', from ?? '2000-01-01T00:00:00.000Z', new Date(Date.now() + 86_400_000).toISOString()),
    enabled: Boolean(q.form),
  });
  const form = useQuery({
    queryKey: ['emforms', 'form-meta', q.form],
    queryFn: () => getForm(q.form ?? ''),
    enabled: Boolean(q.form),
    staleTime: 30_000,
  });
  return {
    page,
    counts,
    form,
    pageIndex: cursors.length,
    next: () => page.data?.cursor && setCursors([...cursors, page.data.cursor]),
    prev: () => setCursors(cursors.slice(0, -1)),
  };
}

/** Runs a status/star action and refreshes the lists. */
export function useEntryAction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { ids: string[]; action: EntryAction; notify?: boolean }) =>
      updateEntries(input.ids, input.action, input.notify ?? false),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['emforms', 'entries'] });
      await qc.invalidateQueries({ queryKey: ['emforms', 'entry-counts'] });
      await qc.invalidateQueries({ queryKey: ['emforms', 'entry'] });
    },
  });
}
