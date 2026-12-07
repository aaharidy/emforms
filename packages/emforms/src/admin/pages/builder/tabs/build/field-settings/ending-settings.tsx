/**
 * Ending Settings
 *
 * Title, message (recall allowed), optional redirect; delete unless it is the last ending.
 */

/**
 * External Dependencies
 */
import { Button } from '@cloudflare/kumo';
import { Trash } from '@phosphor-icons/react';
import type { ReactElement } from 'react';

/**
 * Internal Dependencies
 */
import type { Ending } from '@emforms/schema';
import { TextControl } from '@/admin/builder/controls';
import { SpineChip } from '@/admin/components';
import { rescueFocus } from '@/admin/lib/focus';
import { t } from '@/admin/lib/i18n';
import { useBuilder } from '../../../context';
import type { Patch } from '../../../state';
import type { IssueMap } from '../../../hooks/use-issues';
import { endingSelection } from '../outline/endings-list';

/**
 * Ending Settings Props
 */
export interface EndingSettingsProps {
  /**
   * Index of the ending.
   */
  index: number;

  /**
   * Live issues of the draft.
   */
  issues: IssueMap;
}

/** Renders the ending panel. */
export function EndingSettings({ index, issues }: EndingSettingsProps): ReactElement | null {
  const { state, dispatch, readOnly } = useBuilder();
  const endings = state.draft.endings;
  const ending = endings[index];
  if (!ending) return null;
  /** Patches this ending. */
  const set = (patch: Patch<Ending>, key: string): void =>
    dispatch({
      type: 'setEndings',
      endings: endings.map((e, i) => (i === index ? ({ ...e, ...patch } as Ending) : e)),
      key: `${key}:${ending.id}`,
    });
  const problems = issues.get(`endings.${index}`) ?? [];
  return (
    <section className="emf-admin-pane emf-admin-settings" aria-labelledby="emf-ending-h">
      <header className="emf-admin-pane__head">
        <h2 id="emf-ending-h" className="emf-admin-pane__title">
          <SpineChip label={`E${index + 1}`} kind="ending" />
          {t('preview.ending')}
          {index === 0 ? <span className="emf-admin-muted emf-admin-small">{t('endings.default')}</span> : null}
        </h2>
      </header>
      <div className="emf-admin-pane__body emf-admin-stack">
        {problems.map((p) => (
          <p key={p.code} className="emf-admin-error-text">
            {p.message}
          </p>
        ))}
        <TextControl
          label={t('endings.heading')}
          value={ending.title}
          disabled={readOnly}
          onChange={(title) => set({ title }, 'title')}
        />
        <TextControl
          multiline
          label={t('endings.body')}
          value={ending.body}
          disabled={readOnly}
          onChange={(body) => set({ body }, 'body')}
        />
        <TextControl
          label={`${t('endings.redirect')} ${t('common.optional')}`}
          help={t('endings.redirect.help')}
          value={ending.redirectUrl ?? ''}
          disabled={readOnly}
          onChange={(v) => set({ redirectUrl: v || undefined }, 'redirect')}
        />
        {!readOnly ? (
          <Button
            variant="secondary-destructive"
            icon={<Trash size={16} aria-hidden="true" />}
            disabled={endings.length <= 1}
            title={endings.length <= 1 ? t('endings.lastOne') : undefined}
            onClick={() => {
              dispatch({ type: 'setEndings', endings: endings.filter((_, i) => i !== index) });
              dispatch({ type: 'select', id: endingSelection(endings[index === 0 ? 1 : 0]?.id ?? '') });
              rescueFocus(() => document.querySelector<HTMLElement>('.emf-admin-endings [aria-pressed="true"]'));
            }}
          >
            {t('endings.remove', { n: index + 1 })}
          </Button>
        ) : null}
      </div>
    </section>
  );
}

export default EndingSettings;
