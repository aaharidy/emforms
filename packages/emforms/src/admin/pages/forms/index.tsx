/**
 * Forms Page
 *
 * Every form with status, entries and completion; search, status filter, sort, quick actions, new form.
 */

/**
 * External Dependencies
 */
import { Button } from '@cloudflare/kumo';
import { DownloadSimple, MagnifyingGlass, Plus } from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { type ReactElement, useMemo, useState } from 'react';

/**
 * Internal Dependencies
 */
import {
  Card,
  EmptyState,
  Page,
  PageHeader,
  PageLink,
  QueryView,
  Section,
  Segmented,
  SelectField,
} from '@/admin/components';
import { useAddonSync, useCaps, useForms } from '@/admin/hooks';
import { t } from '@/admin/lib/i18n';
import { useSearchParams, useUpdateQuery } from '@/admin/lib/router';
import { importApi } from '@/admin/import/api';
import type { FormRow } from '@/routes/admin/types';
import { FormsTable } from './components/forms-table';
import { NewFormDialog } from './components/new-form-dialog';
import { TemplatePicker } from './components/new-form-dialog/template-picker';

/** Status filter values. */
type StatusFilter = 'all' | 'published' | 'draft' | 'closed';

/** Sort values. */
type SortKey = 'updated' | 'created' | 'title';

/** Filters and sorts the list. */
export function filterForms(rows: readonly FormRow[], status: StatusFilter, search: string, sort: SortKey): FormRow[] {
  const q = search.trim().toLowerCase();
  const out = rows.filter(
    (r) => (status === 'all' || r.status === status) && (!q || r.title.toLowerCase().includes(q) || r.slug.includes(q)),
  );
  const by: Record<SortKey, (a: FormRow, b: FormRow) => number> = {
    updated: (a, b) => b.updatedAt.localeCompare(a.updatedAt),
    created: (a, b) => b.createdAt.localeCompare(a.createdAt),
    title: (a, b) => a.title.localeCompare(b.title),
  };
  return out.sort(by[sort]);
}

/** True when the EmDash Forms plugin has forms to import (the Import button shows only then). */
function useImportable(enabled: boolean): boolean {
  const q = useQuery({
    queryKey: ['emforms', 'import', 'available'],
    queryFn: async () => (await importApi.officialForms()).items.length > 0,
    enabled,
    retry: false,
    staleTime: 5 * 60_000,
  });
  return q.data === true;
}

/** The `/` admin page. */
export function FormsPage(): ReactElement {
  const params = useSearchParams();
  const update = useUpdateQuery('/');
  const caps = useCaps();
  const forms = useForms();
  const [dialog, setDialog] = useState<{ open: boolean; template: string | null }>({ open: false, template: null });
  const [notice, setNotice] = useState('');
  useAddonSync(caps.manageSettings);
  const importable = useImportable(caps.manageSettings);
  const status = (params.get('status') as StatusFilter | null) ?? 'all';
  const sort = (params.get('sort') as SortKey | null) ?? 'updated';
  const search = params.get('q') ?? '';
  const rows = forms.data ?? [];
  const shown = useMemo(() => filterForms(rows, status, search, sort), [rows, status, search, sort]);
  const count = (s: StatusFilter) => (s === 'all' ? rows.length : rows.filter((r) => r.status === s).length);
  const options = (['all', 'published', 'draft', 'closed'] as const).map((s) => ({
    value: s,
    label: t(`forms.filter.${s}`),
    count: forms.data ? count(s) : undefined,
  }));
  return (
    <Page testId="emforms-forms-page">
      <PageHeader
        title={t('forms.title')}
        description={t('forms.description')}
        actions={
          <>
            {importable ? (
              <PageLink to="/import" className="emf-admin-btn-link emf-admin-btn-link--secondary">
                <DownloadSimple size={16} aria-hidden="true" />
                {t('forms.import')}
              </PageLink>
            ) : null}
            {caps.editForms ? (
              <Button
                variant="primary"
                icon={<Plus size={16} aria-hidden="true" />}
                onClick={() => setDialog({ open: true, template: null })}
                data-testid="emforms-new-form"
              >
                {t('forms.new')}
              </Button>
            ) : null}
          </>
        }
      >
        <Segmented
          label={t('forms.filter.label')}
          options={options}
          value={status}
          onChange={(v) => update({ status: v === 'all' ? null : v })}
        />
        <div className="emf-admin-ph__end">
          <label className="emf-admin-search">
            <MagnifyingGlass size={16} aria-hidden="true" />
            <span className="emf-admin-sr">{t('forms.search')}</span>
            <input
              type="search"
              className="emf-admin-input"
              placeholder={t('forms.search')}
              defaultValue={search}
              onChange={(e) => update({ q: e.currentTarget.value || null })}
            />
          </label>
          <SelectField
            label={t('forms.sort.label')}
            value={sort}
            onChange={(v) => update({ sort: v === 'updated' ? null : v })}
            testId="emforms-forms-sort"
            options={[
              { value: 'updated', label: t('forms.sort.updated') },
              { value: 'created', label: t('forms.sort.created') },
              { value: 'title', label: t('forms.sort.title') },
            ]}
          />
        </div>
      </PageHeader>
      <QueryView query={forms}>
        {(data) =>
          data.length === 0 ? (
            <Card>
              <Section title={t('forms.empty.title')} description={t('forms.empty.body')} headingId="emf-first-form">
                <TemplatePicker onPick={(template) => setDialog({ open: true, template })} />
              </Section>
            </Card>
          ) : shown.length === 0 ? (
            <EmptyState
              title={t('forms.noMatch.title')}
              body={t('forms.noMatch.body')}
              action={
                <Button variant="secondary" onClick={() => update({ q: null, status: null })}>
                  {t('forms.noMatch.reset')}
                </Button>
              }
            />
          ) : (
            <FormsTable rows={shown} total={data.length} caps={caps} onDeleted={() => setNotice(t('forms.deleted'))} />
          )
        }
      </QueryView>
      <p className="emf-admin-sr" role="status" data-testid="emforms-forms-status">
        {notice}
      </p>
      {dialog.open ? (
        <NewFormDialog initialTemplate={dialog.template} onClose={() => setDialog({ open: false, template: null })} />
      ) : null}
    </Page>
  );
}

export default FormsPage;
