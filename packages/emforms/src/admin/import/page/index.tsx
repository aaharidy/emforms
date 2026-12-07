/**
 * Import Page (`/import`)
 *
 * Reads the EmDash Forms plugin's forms, shows a dry-run report (what maps, what does not), then imports the picked
 * forms as drafts and, if asked, their entries. Admins only.
 */

/**
 * External Dependencies
 */
import { Banner, Button, Checkbox, Loader } from '@cloudflare/kumo';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { type ReactElement, useEffect, useMemo, useState } from 'react';

/**
 * Internal Dependencies
 */
import { Page, PageHeader } from '@/admin/components';
import { ADMIN_BASE } from '@/admin/lib/router';
import { codeOf, importApi } from '../api';
import { tim } from '../i18n';
import { type RunItem, type RunProgress, type RunResult, runImport } from '../runner';
import { FormCard } from './form-card';
import { RunPanel } from './run-panel';

/** Query key of the report. */
const REPORT_KEY = ['emforms', 'import', 'report'] as const;

/** Loads the official forms and their dry-run report. */
async function loadReport() {
  const source = await importApi.officialForms();
  const report = await importApi.dryRun(source.items);
  return { source: source.items, ...report };
}

/** A centred message block. */
function Notice({ title, body, action }: { title: string; body: string; action?: ReactElement }): ReactElement {
  return (
    <div className="emf-imp-empty">
      <h2 className="emf-imp-empty__title">{title}</h2>
      <p className="emf-imp-muted">{body}</p>
      {action ?? null}
    </div>
  );
}

/** Renders the page. */
export function ImportPage(): ReactElement {
  const client = useQueryClient();
  const query = useQuery({ queryKey: REPORT_KEY, queryFn: loadReport, retry: false });
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [withEntries, setWithEntries] = useState(true);
  const [progress, setProgress] = useState<RunProgress | null>(null);
  const [results, setResults] = useState<RunResult[] | null>(null);
  const running = progress !== null && results === null;
  const reports = query.data?.forms ?? [];

  useEffect(() => {
    setPicked(new Set((query.data?.forms ?? []).filter((r) => r.ok && !r.importedAs).map((r) => r.sourceId)));
  }, [query.data]);

  const items = useMemo<RunItem[]>(() => {
    const byId = new Map((query.data?.source ?? []).map((f) => [String(f.id), f]));
    return reports
      .filter((r) => picked.has(r.sourceId))
      .map((r) => ({ sourceId: r.sourceId, name: r.name, form: byId.get(r.sourceId), entries: r.entries }));
  }, [reports, picked, query.data]);

  /** Runs the import for the picked forms. */
  const start = async () => {
    setResults(null);
    setProgress({ index: 0, name: items[0]?.name ?? '', done: 0, total: 0 });
    const out = await runImport(importApi, items, withEntries, setProgress);
    setResults(out);
    void client.invalidateQueries({ queryKey: ['emforms'] });
  };

  /** Toggles one form. */
  const select = (id: string, on: boolean) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  const header = <PageHeader title={tim('imp.title')} description={tim('imp.desc')} />;

  /** Body by state. */
  const body = (): ReactElement => {
    if (query.isPending) {
      return (
        <p className="emf-imp-loading" role="status">
          <Loader /> {tim('imp.loading')}
        </p>
      );
    }
    if (query.isError) {
      const code = codeOf(query.error);
      if (code === 'NOT_FOUND') {
        // a dead end without a way forward: link to the Plugins page where EmDash Forms is turned on (IM1)
        const open = (
          <a className="emf-admin-btn-link emf-admin-btn-link--secondary" href={`${ADMIN_BASE}/plugins-manager`}>
            {tim('imp.missing.open')}
          </a>
        );
        return <Notice title={tim('imp.missing.title')} body={tim('imp.missing.body')} action={open} />;
      }
      if (code === 'FORBIDDEN' || code === 'FORBIDDEN_ROLE') {
        return <Notice title={tim('imp.denied.title')} body={tim('imp.denied.body')} />;
      }
      const retry = <Button onClick={() => void query.refetch()}>{tim('imp.retry')}</Button>;
      return <Notice title={tim('imp.error.title')} body={tim('imp.error.body', { code })} action={retry} />;
    }
    if (!reports.length) return <Notice title={tim('imp.empty.title')} body={tim('imp.empty.body')} />;
    return (
      <>
        {query.data.unreadable > 0 ? (
          <Banner variant="alert" title={tim('imp.unreadable', { count: query.data.unreadable })} />
        ) : null}
        <div className="emf-imp-list">
          {reports.map((r) => (
            <FormCard
              key={r.sourceId}
              report={r}
              selected={picked.has(r.sourceId)}
              onSelect={(on) => select(r.sourceId, on)}
              disabled={running}
            />
          ))}
        </div>
        <footer className="emf-imp-actions">
          <div className="emf-imp-option">
            <Checkbox
              label={tim('imp.withEntries')}
              checked={withEntries}
              disabled={running}
              onCheckedChange={(v) => setWithEntries(v === true)}
            />
            <p className="emf-imp-help">{tim('imp.withEntries.help')}</p>
          </div>
          <div className="emf-imp-buttons">
            {results ? (
              <Button onClick={() => void query.refetch()} disabled={running}>
                {tim('imp.again')}
              </Button>
            ) : null}
            <Button
              variant="primary"
              onClick={() => void start()}
              disabled={running || items.length === 0}
              data-testid="emforms-import-run"
            >
              {tim('imp.run', { count: items.length })}
            </Button>
          </div>
        </footer>
        <RunPanel progress={progress} results={results} />
      </>
    );
  };

  return (
    <Page className="emf-imp-page" testId="emforms-import-page">
      {header}
      {body()}
    </Page>
  );
}

export default ImportPage;
