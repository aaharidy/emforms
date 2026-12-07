/**
 * Entries Page
 *
 * `/entries?form=&folder=inbox|spam|trash&range=&starred=1&entry=`: folders, filters, table, bulk bar, drawer, CSV.
 * Opens on the best form (see `useFormChoice`); rows open on click; Gmail-style keys (see `use-entry-keys`).
 */

/**
 * External Dependencies
 */
import { Button } from '@cloudflare/kumo';
import { DownloadSimple, ShareNetwork, Tray } from '@phosphor-icons/react';
import { type ReactElement, useCallback, useMemo, useState } from 'react';

/**
 * Internal Dependencies
 */
import { EmptyState, FormSwitcher, Page, PageHeader, PageLink, QueryView, SkeletonRows } from '@/admin/components';
import { useCaps, useFormChoice, useForms, useMe, useToast } from '@/admin/hooks';
import { rescueFocus } from '@/admin/lib/focus';
import { t, tn } from '@/admin/lib/i18n';
import { useUpdateQuery } from '@/admin/lib/router';
import { answerFields, spineNumbers } from '@/admin/lib/spine';
import { BulkBar, type BulkRequest } from './components/bulk-bar';
import { EntriesTable } from './components/entries-table';
import { EntriesTools } from './components/entries-tools';
import { EntryDrawer } from './components/entry-drawer';
import { ExportDialog } from './components/export-dialog';
import { FolderDialogs, type FolderDialogState } from './components/folder-dialogs';
import { ShortcutsDialog } from './components/shortcuts-dialog';
import { PAGE_SIZE, rangeStart, useEntriesQuery, useEntryAction, useEntryPages } from './use-entries';
import { undoToast } from './undo-toast';
import { useEntryKeys } from './use-entry-keys';

/** The `/entries` admin page. */
export function EntriesPage(): ReactElement {
  const q = useEntriesQuery();
  const update = useUpdateQuery('/entries');
  const me = useMe();
  const caps = useCaps();
  const forms = useForms();
  const pickForm = useCallback((form: string) => update({ form }), [update]);
  const stats = useFormChoice(forms.data, q.form, pickForm);
  const data = useEntryPages(q);
  const action = useEntryAction();
  const toast = useToast();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [dialog, setDialog] = useState<FolderDialogState>(null);
  const [exporting, setExporting] = useState(false);
  const [keysOpen, setKeysOpen] = useState(false);
  const [message, setMessage] = useState('');
  const [lastKey, setLastKey] = useState('');
  const pageKey = `${q.form}|${q.folder}|${q.range}|${data.pageIndex}`;
  if (pageKey !== lastKey) {
    setLastKey(pageKey);
    if (selected.size) setSelected(new Set());
  }
  const fields = data.form.data?.doc.draft.fields ?? [];
  const numbers = useMemo(() => spineNumbers(fields), [fields]);
  const columns = useMemo(
    () =>
      answerFields(fields)
        .filter((f) => f.type !== 'core/hidden')
        .slice(0, 3),
    [fields],
  );
  const rows = (data.page.data?.items ?? []).filter((r) => !q.starred || r.starred);
  const ids = rows.map((r) => r.id);
  const selectable = rows.filter((r) => !r.source).map((r) => r.id);
  /** Clears the selection; the bulk bar goes away, so focus moves to Select all. */
  const clearSelection = (): void => {
    if (!selected.size) return;
    setSelected(new Set());
    rescueFocus(() => document.querySelector<HTMLElement>('[data-testid="emforms-entries-table"] thead input'));
  };
  /** Runs one action on ids and reports it; trash and spam can be undone from the toast. */
  const run = (list: string[], req: BulkRequest): void => {
    if (req === 'not_spam_dialog' || req === 'delete') {
      setDialog(req === 'delete' ? { kind: 'delete', ids: list } : { kind: 'notSpam', ids: list });
      return;
    }
    action.mutate(
      { ids: list, action: req },
      {
        onSuccess: (out) => {
          const text = t(`entries.done.${req}`, { count: out.updated });
          setMessage(text);
          if (req === 'trash' || req === 'spam')
            toast(undoToast(text, list, req, (ids, undo) => action.mutate({ ids, action: undo })));
        },
        onError: (e) => {
          setMessage(e.message);
          toast({ title: e.message, tone: 'error' });
        },
      },
    );
    if (req !== 'star' && req !== 'unstar' && req !== 'read' && req !== 'unread') clearSelection();
  };
  /** Toggles one row, or all with `null`. */
  const toggle = (id: string | null): void =>
    setSelected((prev) =>
      id === null
        ? prev.size === selectable.length
          ? new Set()
          : new Set(selectable)
        : new Set(prev.has(id) ? [...prev].filter((x) => x !== id) : [...prev, id]),
    );
  const open = q.entry;
  useEntryKeys({
    ids,
    enabled: !open && !dialog && !exporting && !keysOpen,
    onOpen: (entry) => update({ entry }),
    onToggle: (id) => selectable.includes(id) && toggle(id),
    onStar: (id) => {
      const row = rows.find((r) => r.id === id);
      if (row && !row.source) run([id], row.starred ? 'unstar' : 'star');
    },
    onTrash: (id) => selectable.includes(id) && q.folder !== 'trash' && run([id], 'trash'),
    onClear: clearSelection,
    onHelp: () => setKeysOpen(true),
  });
  if (me.data && !caps.viewEntries) {
    return <EmptyState title={t('entries.noAccess')} body={t('entries.noAccess.body')} />;
  }
  if (forms.data && forms.data.length === 0) {
    return (
      <EmptyState
        title={t('entries.noForms')}
        body={t('entries.noForms.body')}
        action={
          <PageLink to="/" className="emf-admin-btn-link emf-admin-btn-link--secondary">
            {t('nav.forms')}
          </PageLink>
        }
      />
    );
  }
  const at = open ? ids.indexOf(open) : -1;
  const counts = data.counts.data;
  // "3 of 44" counts entries like the folder tab does (add-on rows such as partials are not in that count, V3-14)
  const entryAt = open ? selectable.indexOf(open) : -1;
  const position =
    entryAt >= 0 && counts && !q.starred && data.pageIndex === 0 ? { at: entryAt + 1, total: counts[q.folder] } : null;
  const single = data.pageIndex === 0 && !data.page.data?.hasMore;
  const nothing = data.page.isSuccess && rows.length === 0;
  return (
    <Page testId="emforms-entries-page">
      <PageHeader
        title={t('entries.title')}
        titleExtra={
          <FormSwitcher
            forms={forms.data ?? []}
            value={q.form}
            stats={stats.byId}
            onChange={(form) => update({ form, entry: null }, { push: true })}
          />
        }
        description={t('entries.description')}
        actions={
          caps.exportEntries && q.form ? (
            <Button
              variant="secondary"
              icon={<DownloadSimple size={16} aria-hidden="true" />}
              onClick={() => setExporting(true)}
              disabled={nothing}
              title={nothing ? t('entries.export.empty') : undefined}
              data-testid="emforms-export"
            >
              {t('entries.export')}
            </Button>
          ) : null
        }
      >
        {selected.size ? (
          <BulkBar
            count={selected.size}
            folder={q.folder}
            caps={caps}
            busy={action.isPending}
            onAction={(a) => run([...selected], a)}
            onClear={clearSelection}
          />
        ) : (
          <EntriesTools
            folder={q.folder}
            range={q.range}
            starred={q.starred}
            counts={counts}
            canDelete={caps.deleteEntries}
            onQuery={(patch) => update(patch)}
            onEmpty={(folder) => setDialog({ kind: 'empty', folder })}
            onKeys={() => setKeysOpen(true)}
          />
        )}
      </PageHeader>
      <p className="emf-admin-sr" role="status" aria-live="polite" data-testid="emforms-entries-status">
        {message}
      </p>
      {!q.form ? (
        <SkeletonRows />
      ) : (
        <QueryView query={data.page}>
          {(page) =>
            rows.length === 0 ? (
              <EmptyState
                icon={<Tray size={24} aria-hidden="true" />}
                title={q.starred ? t('entries.empty.starred') : t(`entries.empty.${q.folder}`)}
                {...(q.starred ? {} : { body: t(`entries.empty.${q.folder}.body`) })}
                action={
                  q.folder === 'inbox' && !q.starred ? (
                    <PageLink
                      to="/edit"
                      query={{ form: q.form, tab: 'share' }}
                      className="emf-admin-btn-link emf-admin-btn-link--secondary"
                    >
                      <ShareNetwork size={16} aria-hidden="true" />
                      {t('entries.empty.share')}
                    </PageLink>
                  ) : undefined
                }
              />
            ) : (
              <>
                <EntriesTable
                  rows={rows}
                  columns={columns}
                  fields={fields}
                  numbers={numbers}
                  folder={q.folder}
                  selected={selected}
                  onToggle={toggle}
                  onSelectRange={(list) => setSelected((prev) => new Set([...prev, ...list]))}
                  onStar={(row) => run([row.id], row.starred ? 'unstar' : 'star')}
                  onOpen={(entry) => update({ entry })}
                />
                <div className="emf-admin-pager">
                  <span className="emf-admin-muted">
                    {single
                      ? tn('entries.countOne', 'entries.count', rows.length)
                      : t('entries.showing', {
                          from: data.pageIndex * PAGE_SIZE + 1,
                          to: data.pageIndex * PAGE_SIZE + page.items.length,
                        })}
                  </span>
                  {single ? null : (
                    <>
                      <Button variant="secondary" disabled={data.pageIndex === 0} onClick={data.prev}>
                        {t('common.previous')}
                      </Button>
                      <Button variant="secondary" disabled={!page.hasMore} onClick={data.next}>
                        {t('common.next')}
                      </Button>
                    </>
                  )}
                </div>
              </>
            )
          }
        </QueryView>
      )}
      {open ? (
        <EntryDrawer
          id={open}
          formTitle={data.form.data?.doc.title ?? ''}
          position={position}
          siblings={{ prev: ids[at - 1] ?? null, next: at >= 0 ? (ids[at + 1] ?? null) : null }}
          onNavigate={(entry) => update({ entry })}
          onAction={(a) => run([open], a)}
          onClose={() => update({ entry: null })}
        />
      ) : null}
      <FolderDialogs
        state={dialog}
        formId={q.form ?? ''}
        counts={counts}
        onClose={() => setDialog(null)}
        onDone={(m) => {
          setMessage(m);
          toast({ title: m });
          clearSelection();
        }}
      />
      {keysOpen ? <ShortcutsDialog onClose={() => setKeysOpen(false)} /> : null}
      {exporting && q.form ? (
        <ExportDialog
          formId={q.form}
          title={data.form.data?.doc.title ?? ''}
          fields={fields}
          folder={q.folder}
          range={q.range}
          total={counts ? counts[q.folder] : rows.length}
          from={rangeStart(q.range)}
          selected={[...selected]}
          onClose={() => setExporting(false)}
        />
      ) : null}
    </Page>
  );
}

export default EntriesPage;
