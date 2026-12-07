/**
 * Publish Dialog
 *
 * Lists what changes, blocks publishing while something is unfinished (with a link to each place), saves the draft
 * first, publishes, then shows a toast with the live link.
 */

/**
 * External Dependencies
 */
import { Button } from '@cloudflare/kumo';
import { type ReactElement, useMemo, useState } from 'react';

/**
 * Internal Dependencies
 */
import { AdminDialog, PageLink } from '@/admin/components';
import { ApiError, type ApiPathError, publishForm } from '@/admin/lib/api';
import { t } from '@/admin/lib/i18n';
import { spineNumbers } from '@/admin/lib/spine';
import { useBuilder } from '../../context';
import { unsavedNotifications } from '../../hooks/save-payload';
import { useIssues } from '../../hooks/use-issues';
import { strandedHidden } from '../../state/logic-cleanup';
import { issueText } from '../../tabs/logic/issue-text';
import { changeList, questionCount } from './change-list';
import { PublishProblems } from './publish-problems';
import { usePublishedToast } from './published-toast';

export { locateProblem } from './locate-problem';

/**
 * Publish Dialog Props
 */
export interface PublishDialogProps {
  /**
   * Saves pending changes; resolves with the revision.
   */
  flush: () => Promise<string>;

  /**
   * Closes the dialog.
   */
  onClose: () => void;
}

/** Problems found in the browser before anything is sent. */
function useLocalProblems(): ApiPathError[] {
  const { state } = useBuilder();
  const issues = useIssues(state.draft);
  return useMemo(() => {
    const out: ApiPathError[] = [];
    for (const list of issues.values()) {
      for (const i of list) {
        if (i.level === 'warning') continue;
        out.push({ path: i.path.join('.'), code: i.code, message: issueText(i, state.draft) });
      }
    }
    // a question hidden until a rule shows it, with no rule that does, would never be seen
    const numbers = spineNumbers(state.draft.fields);
    for (const id of strandedHidden(state.draft.fields, state.draft.logic)) {
      const i = state.draft.fields.findIndex((f) => f.id === id);
      out.push({
        path: `fields.${i}.hiddenByDefault`,
        code: 'HIDDEN_NO_RULE',
        message: t('care.hidden.publish', { num: numbers.get(id) ?? id }),
      });
    }
    for (const n of unsavedNotifications(state)) {
      out.push({ path: `notify.${n}.to`, code: 'NOTIFY_TO', message: t('formset.notify.to.required') });
    }
    return out;
  }, [issues, state]);
}

/** Renders the dialog. */
export function PublishDialog({ flush, onClose }: PublishDialogProps): ReactElement {
  const { state, dispatch, announce, issues = [], held = false } = useBuilder();
  const [busy, setBusy] = useState(false);
  const [serverProblems, setServerProblems] = useState<ApiPathError[]>([]);
  const [error, setError] = useState<string | null>(null);
  const local = useLocalProblems();
  const showToast = usePublishedToast();
  // Held-back pieces are not on the server: publishing now would leave them out.
  const blocking = local.length ? local : held ? issues : [];
  const problems = blocking.length ? blocking : serverProblems;
  const first = state.publishedRev === null;
  const next = (state.publishedRev ?? 0) + 1;
  const changes = useMemo(() => (state.live ? changeList(state.live, state.draft) : null), [state.live, state.draft]);
  /** Saves, then publishes. */
  const run = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    setServerProblems([]);
    try {
      const revision = await flush();
      const out = await publishForm(state.formId, revision);
      const rev = out.rev ?? next;
      dispatch({ type: 'published', revision: out.revision, rev });
      announce(t('publish.done', { rev }));
      showToast(rev, first);
      onClose();
    } catch (e) {
      if (e instanceof ApiError && e.errors.length) setServerProblems(e.errors);
      else setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  };
  return (
    <AdminDialog
      onOpenChange={(open) => !open && !busy && onClose()}
      closeDisabled={busy}
      title={first ? t('publish.firstTitle') : t('publish.title', { rev: next })}
      description={first ? t('publish.firstBody', { slug: state.slug }) : t('publish.body')}
      testId="emforms-publish-dialog"
      footer={
        <>
          <Button variant="secondary" disabled={busy} onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button
            variant="primary"
            loading={busy}
            disabled={busy || blocking.length > 0}
            onClick={() => void run()}
            data-testid="emforms-confirm"
          >
            {first ? t('publish.confirm') : t('publish.confirmChanges')}
          </Button>
        </>
      }
    >
      {changes ? (
        changes.length ? (
          <ul
            className="emf-admin-changes"
            aria-label={t('publish.changesTitle')}
            data-testid="emforms-publish-changes"
          >
            {changes.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        ) : (
          <p className="emf-admin-muted">{t('publish.noChanges')}</p>
        )
      ) : (
        <p className="emf-admin-muted" data-testid="emforms-publish-counts">
          {t('publish.changes', {
            count: questionCount(state.draft),
            rules: state.draft.logic.length,
            endings: state.draft.endings.length,
          })}
        </p>
      )}
      {state.settings.notify.length === 0 ? (
        <p className="emf-admin-muted emf-admin-publish-note" data-testid="emforms-publish-no-notify">
          {t('publish.noNotify')}{' '}
          <PageLink to="/edit" query={{ form: state.formId, tab: 'settings' }}>
            {t('publish.addNotify')}
          </PageLink>
        </p>
      ) : null}
      <PublishProblems problems={problems} onClose={onClose} />
      {error ? (
        <p className="emf-admin-error-text" role="alert">
          {error}
        </p>
      ) : null}
    </AdminDialog>
  );
}

export default PublishDialog;
