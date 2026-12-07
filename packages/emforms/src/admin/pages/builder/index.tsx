/**
 * Builder Page
 *
 * `/edit?form=<id>&tab=build|logic|design|settings|integrations|share`: one reducer, autosave, publish, versions.
 */

/**
 * External Dependencies
 */
import { useQuery } from '@tanstack/react-query';
import { type ReactElement, useCallback, useEffect, useMemo, useReducer, useState } from 'react';

/**
 * Internal Dependencies
 */
import { EmptyState, LeaveGuard, PageLink, QueryView, Toaster } from '@/admin/components';
import { useCaps, useMe, useToast } from '@/admin/hooks';
import { type ApiPathError, getForm } from '@/admin/lib/api';
import { t } from '@/admin/lib/i18n';
import { useSearchParams } from '@/admin/lib/router';
import type { FormDetail } from '@/routes/admin/types';
import { BuilderHeader, type HeaderDialog } from './components/header';
import { BuilderContext, type BuilderContextValue } from './context';
import { useAutosave } from './hooks/use-autosave';
import { builderReducer, fromDetail } from './state';
import { BuildTab } from './tabs/build';
import { DesignTab } from './tabs/design';
import { IntegrationsTab } from './tabs/integrations';
import { LogicTab } from './tabs/logic';
import { FormSettingsTab } from './tabs/settings';
import { ShareTab } from './tabs/share';

/** Builder tabs. */
export const TABS = ['build', 'logic', 'design', 'settings', 'integrations', 'share'] as const;

/** One builder tab. */
export type BuilderTab = (typeof TABS)[number];

/** Query params of the page. */
interface BuilderQuery {
  /** Form id from `?form=`. */
  form: string | null;
  /** Tab from `?tab=`. */
  tab: BuilderTab;
}

/** Reads the query. */
function useBuilderQuery(): BuilderQuery {
  const p = useSearchParams();
  const tab = p.get('tab') as BuilderTab | null;
  return { form: p.get('form'), tab: tab && (TABS as readonly string[]).includes(tab) ? tab : 'build' };
}

/** No save problems (stable, so the context does not change on every render). */
const NO_ISSUES: readonly ApiPathError[] = [];

/** The loaded builder for one form. */
function LoadedBuilder({ detail, tab }: { detail: FormDetail; tab: BuilderTab }): ReactElement {
  const caps = useCaps();
  const [state, dispatch] = useReducer(builderReducer, detail, fromDetail);
  const [message, setMessage] = useState('');
  const autosave = useAutosave(state, dispatch);
  const announce = useCallback((m: string) => setMessage(m), []);
  const readOnly = !caps.editForms;
  const issues =
    autosave.status.kind === 'error' || autosave.status.kind === 'held' ? autosave.status.errors : NO_ISSUES;
  const held = autosave.status.kind === 'held';
  const toast = useToast();
  const [dialog, setDialog] = useState<HeaderDialog>(null);
  const openPublish = useCallback(() => setDialog('publish'), []);
  // Phones open on the Questions list; wider screens read 'outline' as Edit.
  const [buildView, setBuildView] = useState<'outline' | 'edit' | 'preview'>('outline');
  const value = useMemo<BuilderContextValue>(
    () => ({ state, dispatch, readOnly, announce, issues, held, toast, openPublish, buildView, setBuildView }),
    [state, readOnly, announce, issues, held, toast, openPublish, buildView],
  );
  // Ask before leaving while a change is not on the server (a failed save or a held-back piece).
  const stuck = held || (state.dirty && (autosave.status.kind === 'error' || autosave.status.kind === 'conflict'));
  useEffect(() => {
    /** Ctrl/Cmd+Z undoes; Ctrl/Cmd+Shift+Z and Ctrl+Y redo (outside text inputs). */
    const onKey = (e: KeyboardEvent): void => {
      const el = e.target as HTMLElement | null;
      const key = e.key.toLowerCase();
      if (!(e.ctrlKey || e.metaKey) || (key !== 'z' && key !== 'y')) return;
      if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
      e.preventDefault();
      dispatch({ type: key === 'y' || e.shiftKey ? 'redo' : 'undo' });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return (
    <BuilderContext.Provider value={value}>
      <div className="emf-admin-page emf-admin-builder" data-testid="emforms-builder" data-tab={tab}>
        <BuilderHeader tab={tab} autosave={autosave} dialog={dialog} onDialog={setDialog} />
        {tab === 'build' ? <BuildTab /> : null}
        {tab === 'logic' ? <LogicTab /> : null}
        {tab === 'design' ? <DesignTab /> : null}
        {tab === 'settings' ? <FormSettingsTab /> : null}
        {tab === 'integrations' ? <IntegrationsTab /> : null}
        {tab === 'share' ? <ShareTab /> : null}
        <p className="emf-admin-sr" role="status" aria-live="polite" aria-atomic="true" data-testid="emforms-announcer">
          {message}
        </p>
        {/* The builder does not use Page, so it shows the shared toasts itself. */}
        <Toaster placement="center" />
        <LeaveGuard
          dirty={stuck}
          onSave={() =>
            autosave
              .flush()
              .then(() => true)
              .catch(() => false)
          }
        />
      </div>
    </BuilderContext.Provider>
  );
}

/** The `/edit` admin page. */
export function BuilderPage(): ReactElement {
  const { form, tab } = useBuilderQuery();
  const me = useMe();
  const query = useQuery({
    queryKey: ['emforms', 'form', form],
    queryFn: () => getForm(form ?? ''),
    enabled: form !== null,
    // Fresh on every visit; never refetched while editing (that would reset the draft).
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
  if (!form) {
    return (
      <EmptyState
        title={t('builder.pickForm')}
        action={
          <PageLink to="/" className="emf-admin-btn-link">
            {t('builder.backToForms')}
          </PageLink>
        }
      />
    );
  }
  return (
    <QueryView query={me}>
      {() => (
        <QueryView query={query}>
          {(detail) => <LoadedBuilder key={`${detail.id}:${detail.revision}`} detail={detail} tab={tab} />}
        </QueryView>
      )}
    </QueryView>
  );
}

export default BuilderPage;
