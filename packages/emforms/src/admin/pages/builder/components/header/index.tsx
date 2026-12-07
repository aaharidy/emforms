/**
 * Builder Header
 *
 * Breadcrumb, title (rename), status, save state, undo/redo, versions, publish; tab links below.
 */

/**
 * External Dependencies
 */
import { Button, DropdownMenu } from '@cloudflare/kumo';
import {
  ArrowArcLeft,
  ArrowArcRight,
  ChartBar,
  Check,
  ClockCounterClockwise,
  DotsThree,
  Eye,
  Tray,
} from '@phosphor-icons/react';
import { type ReactElement, useEffect, useRef } from 'react';

/**
 * Internal Dependencies
 */
import { PageHeader, PageLink, StatusBadge } from '@/admin/components';
import { useCaps } from '@/admin/hooks';
import { holdFocus } from '@/admin/lib/focus';
import { t } from '@/admin/lib/i18n';
import { useGoTo } from '@/admin/lib/router';
import { useBuilder } from '../../context';
import type { Autosave } from '../../hooks/use-autosave';
import type { BuilderTab } from '../../index';
import { PublishDialog } from './publish-dialog';
import { PreviewDialog } from './preview-dialog';
import { SaveState } from './save-state';
import { TitleEditor } from './title-editor';
import { BuildViewSwitch } from '../../tabs/build/view-switch';
import { VersionsDialog } from './versions-dialog';

/** Tab order. */
const TAB_LIST: BuilderTab[] = ['build', 'logic', 'design', 'settings', 'integrations', 'share'];

/**
 * Builder Header Props
 */
export interface BuilderHeaderProps {
  /**
   * Open tab.
   */
  tab: BuilderTab;

  /**
   * Autosave state and flush.
   */
  autosave: Autosave;

  /**
   * Open dialog.
   */
  dialog: HeaderDialog;

  /**
   * Opens or closes a dialog.
   */
  onDialog: (dialog: HeaderDialog) => void;
}

/** Dialogs the header opens. */
export type HeaderDialog = 'publish' | 'versions' | 'preview' | null;

/** Renders the header. */
export function BuilderHeader({ tab, autosave, dialog, onDialog: setDialog }: BuilderHeaderProps): ReactElement {
  const { state, dispatch, readOnly } = useBuilder();
  const caps = useCaps();
  const navigate = useGoTo();
  const live = state.publishedRev !== null;
  const tabsRef = useRef<HTMLElement>(null);
  // Small screens scroll the tab row: keep the open tab in view.
  // biome-ignore lint/correctness/useExhaustiveDependencies: re-centre the open tab whenever the tab changes
  useEffect(() => {
    const nav = tabsRef.current;
    const current = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!nav || !current || nav.scrollWidth <= nav.clientWidth) return;
    const n = nav.getBoundingClientRect();
    const c = current.getBoundingClientRect();
    nav.scrollLeft += c.left - n.left - (n.width - c.width) / 2;
  }, [tab]);
  return (
    <>
      <PageHeader
        breadcrumb={
          <nav aria-label={t('common.breadcrumb')}>
            <ol className="emf-admin-crumbs">
              <li>
                <PageLink to="/">{t('builder.crumb.forms')}</PageLink>
              </li>
              <li aria-current="page">{state.title}</li>
            </ol>
          </nav>
        }
        title={<TitleEditor />}
        titleExtra={
          <span className="emf-admin-badges" data-current={live && !state.unpublished ? true : undefined}>
            <StatusBadge status={state.status} />
            {live && state.unpublished ? (
              <span className="emf-admin-badge emf-admin-badge--info">{t('builder.unpublished')}</span>
            ) : null}
          </span>
        }
        actions={
          <>
            <SaveState status={autosave.status} />
            <span className="emf-admin-divider emf-admin-hide-md" aria-hidden="true" />
            <Button
              variant="ghost"
              shape="square"
              aria-label={t('builder.undo')}
              disabled={readOnly || !state.past.length}
              onClick={() => dispatch({ type: 'undo' })}
              data-testid="emforms-undo"
              className="emf-admin-hide-md"
            >
              <ArrowArcLeft size={18} aria-hidden="true" />
            </Button>
            <Button
              variant="ghost"
              shape="square"
              aria-label={t('builder.redo')}
              disabled={readOnly || !state.future.length}
              onClick={() => dispatch({ type: 'redo' })}
              className="emf-admin-hide-md"
            >
              <ArrowArcRight size={18} aria-hidden="true" />
            </Button>
            {live ? (
              <Button
                variant="ghost"
                icon={<ClockCounterClockwise size={16} aria-hidden="true" />}
                onClick={() => setDialog('versions')}
                className="emf-admin-hide-md"
              >
                {t('builder.versions')}
              </Button>
            ) : null}
            <Button
              variant="secondary"
              icon={<Eye size={16} aria-hidden="true" />}
              onClick={() => setDialog('preview')}
              data-testid="emforms-preview-open"
              aria-label={t('builder.preview')}
            >
              <span className="emf-admin-btn-text">{t('builder.preview')}</span>
            </Button>
            <DropdownMenu>
              <DropdownMenu.Trigger
                render={
                  <Button
                    variant="ghost"
                    shape="square"
                    aria-label={t('builder.more')}
                    className="emf-admin-show-md"
                    data-testid="emforms-header-more"
                  >
                    <DotsThree size={18} aria-hidden="true" />
                  </Button>
                }
              />
              <DropdownMenu.Content>
                <DropdownMenu.Item disabled={readOnly || !state.past.length} onClick={() => dispatch({ type: 'undo' })}>
                  {t('builder.undo')}
                </DropdownMenu.Item>
                <DropdownMenu.Item
                  disabled={readOnly || !state.future.length}
                  onClick={() => dispatch({ type: 'redo' })}
                >
                  {t('builder.redo')}
                </DropdownMenu.Item>
                {live ? (
                  <DropdownMenu.Item onClick={() => setDialog('versions')}>{t('builder.versions')}</DropdownMenu.Item>
                ) : null}
                <DropdownMenu.Separator />
                {caps.viewEntries ? (
                  <DropdownMenu.Item onClick={() => navigate('/entries', { form: state.formId })}>
                    {t('builder.entries')}
                  </DropdownMenu.Item>
                ) : null}
                <DropdownMenu.Item onClick={() => navigate('/analytics', { form: state.formId })}>
                  {t('builder.analytics')}
                </DropdownMenu.Item>
              </DropdownMenu.Content>
            </DropdownMenu>
            {!readOnly && live && !state.unpublished ? (
              <span className="emf-admin-published" data-testid="emforms-publish" data-state="current" tabIndex={-1}>
                <Check size={16} aria-hidden="true" />
                {t('builder.upToDate')}
              </span>
            ) : null}
            {!readOnly && !(live && !state.unpublished) ? (
              <Button variant="primary" onClick={() => setDialog('publish')} data-testid="emforms-publish">
                {live ? t('builder.publishChanges') : t('builder.publish')}
              </Button>
            ) : null}
          </>
        }
      >
        <nav ref={tabsRef} aria-label={t('builder.tabs')} className="emf-admin-seg emf-admin-seg--nav">
          {TAB_LIST.map((id) => (
            <PageLink
              key={id}
              to="/edit"
              query={{ form: state.formId, tab: id === 'build' ? null : id }}
              className="emf-admin-seg__item"
              current={id === tab}
              testId={`emforms-tab-${id}`}
            >
              {t(`builder.tab.${id}`)}
            </PageLink>
          ))}
        </nav>
        {tab === 'build' ? <BuildViewSwitch where="header" /> : null}
        <div className="emf-admin-ph__end emf-admin-hide-md">
          {caps.viewEntries ? (
            <PageLink to="/entries" query={{ form: state.formId }} className="emf-admin-btn-link">
              <Tray size={16} aria-hidden="true" />
              {t('builder.entries')}
            </PageLink>
          ) : null}
          <PageLink to="/analytics" query={{ form: state.formId }} className="emf-admin-btn-link">
            <ChartBar size={16} aria-hidden="true" />
            {t('builder.analytics')}
          </PageLink>
        </div>
      </PageHeader>
      {dialog === 'publish' ? (
        <PublishDialog
          flush={autosave.flush}
          onClose={() => {
            setDialog(null);
            // After a publish the button becomes "Published": land there, not on the page top.
            holdFocus(() => document.querySelector<HTMLElement>('[data-testid="emforms-publish"]'), 30);
          }}
        />
      ) : null}
      {dialog === 'versions' ? <VersionsDialog flush={autosave.flush} onClose={() => setDialog(null)} /> : null}
      {dialog === 'preview' ? <PreviewDialog onClose={() => setDialog(null)} /> : null}
    </>
  );
}

export default BuilderHeader;
