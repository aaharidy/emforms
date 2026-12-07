/**
 * Endings List
 *
 * Ending screens under the questions (E1, E2...); the first is the default.
 */

/**
 * External Dependencies
 */
import { Button } from '@cloudflare/kumo';
import { Plus } from '@phosphor-icons/react';
import type { ReactElement } from 'react';

/**
 * Internal Dependencies
 */
import { SpineChip } from '@/admin/components';
import { newEndingId } from '@/admin/lib/ids';
import { t } from '@/admin/lib/i18n';
import { labelText, spineNumbers } from '@/admin/lib/spine';
import { useBuilder } from '../../../context';
import { RecallText } from './recall-text';

/** Selection id of an ending. */
export function endingSelection(id: string): string {
  return `ending:${id}`;
}

/**
 * Endings List Props
 */
export interface EndingsListProps {
  /**
   * One quiet line only (a blank form has no questions yet).
   * @default false
   */
  collapsed?: boolean;

  /**
   * Called after an ending is picked.
   */
  onPick?: (() => void) | undefined;
}

/** Renders the endings and the add button. */
export function EndingsList({ collapsed = false, onPick }: EndingsListProps = {}): ReactElement {
  const { state, dispatch, readOnly } = useBuilder();
  const endings = state.draft.endings;
  const numbers = spineNumbers(state.draft.fields);
  /** Adds an ending and selects it. */
  const add = (): void => {
    const id = newEndingId();
    dispatch({ type: 'setEndings', endings: [...endings, { id, title: t('endings.title'), body: '' }] });
    dispatch({ type: 'select', id: endingSelection(id) });
  };
  if (collapsed) {
    return (
      <p className="emf-admin-endings emf-admin-endings--collapsed emf-admin-muted">
        {t('endings.collapsed', { count: endings.length })}
      </p>
    );
  }
  return (
    <div className="emf-admin-endings">
      <h3 className="emf-admin-pane__sub">{t('endings.title')}</h3>
      <ul className="emf-admin-orows">
        {endings.map((e, i) => {
          const selected = state.selectedId === endingSelection(e.id);
          return (
            <li key={e.id} className="emf-admin-orow" data-selected={selected || undefined}>
              <button
                type="button"
                className="emf-admin-orow__main"
                aria-pressed={selected}
                aria-label={t('endings.select', { n: i + 1, title: labelText(e.title, numbers) })}
                onClick={() => {
                  dispatch({ type: 'select', id: endingSelection(e.id) });
                  onPick?.();
                }}
              >
                <SpineChip label={`E${i + 1}`} kind="ending" />
                <span className="emf-admin-orow__label">
                  <RecallText text={e.title} numbers={numbers} />
                </span>
                {i === 0 ? <span className="emf-admin-muted emf-admin-small">{t('endings.default')}</span> : null}
              </button>
            </li>
          );
        })}
      </ul>
      {!readOnly ? (
        <Button variant="ghost" size="base" icon={<Plus size={14} aria-hidden="true" />} onClick={add}>
          {t('endings.add')}
        </Button>
      ) : null}
    </div>
  );
}

export default EndingsList;
