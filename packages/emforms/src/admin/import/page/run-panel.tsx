/**
 * Run Panel
 *
 * Progress while the import runs (announced politely), then one line per form with a link to its draft.
 */

/**
 * External Dependencies
 */
import { Banner, Meter } from '@cloudflare/kumo';
import type { ReactElement } from 'react';

/**
 * Internal Dependencies
 */
import { tim } from '../i18n';
import type { RunProgress, RunResult } from '../runner';

/** Admin path of the builder. */
const EDIT_PATH = '/_emdash/admin/plugins/emforms/edit?form=';

/**
 * Run Panel Props
 */
export interface RunPanelProps {
  /**
   * Progress of the running form, or null when idle.
   */
  progress: RunProgress | null;

  /**
   * Results once the run is over, or null.
   */
  results: RunResult[] | null;
}

/** Text of one good result. */
function okLine(r: Extract<RunResult, { ok: true }>): string {
  const parts = [
    tim('imp.result.ok', {
      name: r.name,
      what: tim(r.created ? 'imp.result.created' : 'imp.result.found'),
      imported: r.imported,
    }),
  ];
  if (r.duplicates) parts.push(tim('imp.result.dupes', { count: r.duplicates }));
  if (r.filesLeft) parts.push(tim('imp.result.files', { count: r.filesLeft }));
  return parts.join('; ');
}

/** Renders progress or results. */
export function RunPanel({ progress, results }: RunPanelProps): ReactElement | null {
  if (progress && !results) {
    const text =
      progress.total > 0
        ? tim('imp.running', { name: progress.name, done: progress.done, total: progress.total })
        : tim('imp.runningForm', { name: progress.name });
    return (
      <div className="emf-imp-run" role="status" aria-live="polite" data-testid="emforms-import-progress">
        {progress.total > 0 ? (
          <Meter label={text} value={Math.round((progress.done / progress.total) * 100)} />
        ) : (
          <p className="emf-imp-muted">{text}</p>
        )}
      </div>
    );
  }
  if (!results) return null;
  return (
    <section className="emf-imp-run" aria-label={tim('imp.done.title')} data-testid="emforms-import-results">
      <Banner title={tim('imp.done.title')} description={tim('imp.done.body')} />
      <ul className="emf-imp-results">
        {results.map((r) => (
          <li key={r.sourceId} data-ok={r.ok}>
            {r.ok ? (
              <>
                <span>{okLine(r)}</span> <a href={`${EDIT_PATH}${encodeURIComponent(r.formId)}`}>{tim('imp.open')}</a>
              </>
            ) : (
              tim('imp.result.failed', { name: r.name, code: r.code })
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

export default RunPanel;
