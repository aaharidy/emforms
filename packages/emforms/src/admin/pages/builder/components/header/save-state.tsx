/**
 * Save State
 *
 * "Saved" / "Saving…" in a quiet tone while people type; amber "Saved, except Rule 2" when one piece is held back;
 * red only when a save really failed. Each names the place to fix with a link. Text, never colour alone; always one
 * line (full text in the tooltip).
 */

/**
 * External Dependencies
 */
import { Button } from '@cloudflare/kumo';
import { Check, CircleNotch, WarningCircle } from '@phosphor-icons/react';
import { useQueryClient } from '@tanstack/react-query';
import type { ReactElement } from 'react';

/**
 * Internal Dependencies
 */
import { PageLink } from '@/admin/components';
import { t } from '@/admin/lib/i18n';
import { useBuilder } from '../../context';
import type { SaveStatus } from '../../hooks/use-autosave';
import { locateProblem } from './locate-problem';

/**
 * Save State Props
 */
export interface SaveStateProps {
  /**
   * Autosave status.
   */
  status: SaveStatus;
}

/** Renders the save state. */
export function SaveState({ status }: SaveStateProps): ReactElement {
  const qc = useQueryClient();
  const { state } = useBuilder();
  if (status.kind === 'conflict') {
    return (
      <span className="emf-admin-save emf-admin-save--error" role="alert" title={t('builder.conflict')}>
        <WarningCircle size={16} aria-hidden="true" />
        <span className="emf-admin-save__text">{t('builder.conflict.short')}</span>
        <Button
          variant="secondary"
          size="base"
          onClick={() => void qc.invalidateQueries({ queryKey: ['emforms', 'form'] })}
        >
          {t('builder.reload')}
        </Button>
      </span>
    );
  }
  if (status.kind === 'held') {
    const first = status.errors[0];
    const place = first ? locateProblem(first, state.draft) : null;
    const where = place?.where ?? t('builder.tab.settings');
    return (
      <span
        className="emf-admin-save emf-admin-save--held"
        role="status"
        data-testid="emforms-save-state"
        data-state="held"
        title={t('builder.held.title', { where, message: first?.message ?? '' })}
      >
        <WarningCircle size={16} aria-hidden="true" />
        <span className="emf-admin-save__text">{t('builder.held', { where })}</span>
        {place ? (
          <PageLink to="/edit" query={{ form: state.formId, tab: place.tab === 'build' ? null : place.tab }}>
            {t('builder.saveError.fix')}
          </PageLink>
        ) : null}
      </span>
    );
  }
  if (status.kind === 'error') {
    const first = status.errors[0];
    const place = first ? locateProblem(first, state.draft) : null;
    const text = place ? t('builder.saveError.at', { where: place.where }) : t('builder.saveError.short');
    return (
      <span
        className="emf-admin-save emf-admin-save--error"
        role="alert"
        data-testid="emforms-save-state"
        data-state="error"
        title={first ? `${place?.where}: ${first.message}` : status.message}
      >
        <WarningCircle size={16} aria-hidden="true" />
        <span className="emf-admin-save__text">{text}</span>
        {place ? (
          <PageLink to="/edit" query={{ form: state.formId, tab: place.tab === 'build' ? null : place.tab }}>
            {t('builder.saveError.fix')}
          </PageLink>
        ) : null}
      </span>
    );
  }
  const saved = status.kind === 'saved';
  return (
    <span
      className={`emf-admin-save emf-admin-save--${status.kind}`}
      role="status"
      data-testid="emforms-save-state"
      data-state={status.kind}
    >
      {saved ? (
        <Check size={16} aria-hidden="true" />
      ) : (
        <CircleNotch size={16} aria-hidden="true" className="emf-admin-spin" />
      )}
      {saved ? t('builder.saved') : t('builder.saving')}
    </span>
  );
}

export default SaveState;
