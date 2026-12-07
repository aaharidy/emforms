/**
 * Export Dialog
 *
 * Builds the CSV in the browser, 100 entries per call, with progress and Stop. Cells get the formula guard.
 */

/**
 * External Dependencies
 */
import { Button } from '@cloudflare/kumo';
import { type ReactElement, useRef, useState } from 'react';

/**
 * Internal Dependencies
 */
import { recallLabel } from '@emforms/schema/client';
import type { EntryDoc, Field } from '@emforms/schema';
import { AdminDialog } from '@/admin/components';
import { exportPage, type Folder, getEntry } from '@/admin/lib/api';
import { toCsv } from '@/admin/lib/csv';
import { downloadText } from '@/admin/lib/download';
import { formatNumber } from '@/admin/lib/format';
import { t } from '@/admin/lib/i18n';
import { answerFields } from '@/admin/lib/spine';
import type { RangeKey } from '../use-entries';
import { buildRows, exportFileName, removedQuestions } from './export-rows';

export { buildRows, exportFileName, removedQuestions } from './export-rows';

/**
 * Export Dialog Props
 */
export interface ExportDialogProps {
  /**
   * Form id.
   */
  formId: string;

  /**
   * Form title (file name).
   */
  title: string;

  /**
   * Questions of the form.
   */
  fields: readonly Field[];

  /**
   * Current folder.
   */
  folder: Folder;

  /**
   * Date range key (for the scope line).
   */
  range: RangeKey;

  /**
   * Entries in the folder and range (for the scope line).
   */
  total: number;

  /**
   * Range start (ISO) or undefined.
   */
  from: string | undefined;

  /**
   * Selected entry ids.
   */
  selected: readonly string[];

  /**
   * Closes the dialog.
   */
  onClose: () => void;
}

/** Renders the dialog. */
export function ExportDialog({
  formId,
  title,
  fields,
  folder,
  range,
  total,
  from,
  selected,
  onClose,
}: ExportDialogProps): ReactElement {
  // questions in form order, files included where they sit (I3-15)
  const answerIds = new Set(answerFields(fields).map((f) => f.id));
  const all = fields.filter((f) => answerIds.has(f.id) || f.type === 'core/file');
  const [scope, setScope] = useState<'folder' | 'selected'>(selected.length ? 'selected' : 'folder');
  const [cols, setCols] = useState<Set<string>>(new Set(all.map((f) => f.id)));
  const [details, setDetails] = useState(true);
  const [state, setState] = useState<{
    kind: 'idle' | 'running' | 'done' | 'cancelled' | 'error';
    count: number;
    message?: string;
  }>({ kind: 'idle', count: 0 });
  const stop = useRef(false);
  /** Reads every page, then downloads the file. */
  const run = async (): Promise<void> => {
    stop.current = false;
    setState({ kind: 'running', count: 0 });
    const rows: Array<{ id: string; doc: EntryDoc }> = [];
    try {
      if (scope === 'selected') {
        for (const id of selected) {
          if (stop.current) break;
          const d = await getEntry(id, false);
          rows.push({ id, doc: d.entry });
          setState({ kind: 'running', count: rows.length });
        }
      } else {
        let cursor: string | undefined;
        do {
          const page = await exportPage({ formId, folder, ...(from ? { from } : {}), ...(cursor ? { cursor } : {}) });
          rows.push(...page.rows);
          setState({ kind: 'running', count: rows.length });
          cursor = page.hasMore && page.cursor ? page.cursor : undefined;
        } while (cursor && !stop.current);
      }
      if (stop.current) return setState({ kind: 'cancelled', count: rows.length });
      const removed = await removedQuestions(rows, fields, async (id) => (await getEntry(id, false)).definition.fields);
      const chosen = [...all.filter((f) => cols.has(f.id)), ...removed];
      downloadText(exportFileName(title), toCsv(buildRows(rows, chosen, details, all)));
      setState({ kind: 'done', count: rows.length });
    } catch (e) {
      setState({ kind: 'error', count: rows.length, message: e instanceof Error ? e.message : String(e) });
    }
  };
  const running = state.kind === 'running';
  const done = state.kind === 'done';
  /** Turns every question on or off. */
  const setAll = (on: boolean): void => setCols(new Set(on ? all.map((f) => f.id) : []));
  return (
    <AdminDialog
      onOpenChange={(open) => !open && !running && onClose()}
      title={t('export.title')}
      description={t('export.desc')}
      closeDisabled={running}
      testId="emforms-export-dialog"
      footer={
        <>
          {running ? (
            <Button
              variant="secondary"
              onClick={() => {
                stop.current = true;
              }}
            >
              {t('export.cancel')}
            </Button>
          ) : done ? null : (
            <Button variant="secondary" onClick={onClose}>
              {t('common.cancel')}
            </Button>
          )}
          {done ? (
            <Button variant="primary" onClick={onClose} data-testid="emforms-export-close">
              {t('export.close')}
            </Button>
          ) : (
            <Button
              variant="primary"
              loading={running}
              disabled={running || cols.size === 0}
              onClick={() => void run()}
              data-testid="emforms-export-start"
            >
              {t('export.start')}
            </Button>
          )}
        </>
      }
    >
      {selected.length ? (
        <fieldset className="emf-admin-fieldset" disabled={running}>
          <legend className="emf-admin-label">{t('export.scope')}</legend>
          <label className="emf-admin-radio">
            <input type="radio" name="emf-scope" checked={scope === 'folder'} onChange={() => setScope('folder')} />
            {t('export.scopeLine', {
              folder: t(`entries.folder.${folder}`),
              range: t(`entries.range.${range}`).toLowerCase(),
              count: formatNumber(total),
            })}
          </label>
          <label className="emf-admin-radio">
            <input type="radio" name="emf-scope" checked={scope === 'selected'} onChange={() => setScope('selected')} />
            {t('export.scope.selected', { count: selected.length })}
          </label>
        </fieldset>
      ) : (
        <p className="emf-admin-muted" data-testid="emforms-export-scope">
          {t('export.scopeLine', {
            folder: t(`entries.folder.${folder}`),
            range: t(`entries.range.${range}`).toLowerCase(),
            count: formatNumber(total),
          })}
        </p>
      )}
      <fieldset className="emf-admin-fieldset emf-admin-export-cols" disabled={running}>
        <legend className="emf-admin-label emf-admin-row emf-admin-row--between">
          {t('export.columns')}
          <span className="emf-admin-row">
            <button type="button" className="emf-admin-linkbtn" onClick={() => setAll(true)}>
              {t('export.selectAll')}
            </button>
            <button type="button" className="emf-admin-linkbtn" onClick={() => setAll(false)}>
              {t('export.selectNone')}
            </button>
          </span>
        </legend>
        {all.map((f) => (
          <label key={f.id} className="emf-admin-check-label">
            <input
              type="checkbox"
              checked={cols.has(f.id)}
              onChange={(e) =>
                setCols((prev) => {
                  const next = new Set(prev);
                  if (e.currentTarget.checked) next.add(f.id);
                  else next.delete(f.id);
                  return next;
                })
              }
            />
            {recallLabel(f.label, fields)}
          </label>
        ))}
      </fieldset>
      <label className="emf-admin-check-label">
        <input
          type="checkbox"
          checked={details}
          disabled={running}
          onChange={(e) => setDetails(e.currentTarget.checked)}
        />
        {t('export.details')}
      </label>
      <p className="emf-admin-muted" role="status" data-testid="emforms-export-status">
        {state.kind === 'running' ? t('export.progress', { count: formatNumber(state.count) }) : null}
        {done
          ? state.count === 1
            ? t('export.doneOne')
            : t('export.done', { count: formatNumber(state.count) })
          : null}
        {state.kind === 'cancelled' ? t('export.cancelled') : null}
      </p>
      {state.kind === 'error' ? (
        <p className="emf-admin-error-text" role="alert">
          {state.message}
        </p>
      ) : null}
    </AdminDialog>
  );
}

export default ExportDialog;
