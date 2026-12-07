/**
 * First Question
 *
 * A blank form opens on the grouped palette in the centre pane, so the first step is one press away.
 */

/**
 * External Dependencies
 */
import type { ReactElement } from 'react';

/**
 * Internal Dependencies
 */
import { t } from '@/admin/lib/i18n';
import { useBuilder } from '../../context';
import { useAddQuestion } from './palette';
import { PaletteList } from './palette-list';

/** Renders the first-run pane. */
export function FirstQuestion(): ReactElement {
  const { readOnly } = useBuilder();
  const add = useAddQuestion();
  return (
    <section
      className="emf-admin-pane emf-admin-first"
      aria-labelledby="emf-first-h"
      data-testid="emforms-first-question"
    >
      <header className="emf-admin-pane__head">
        <h2 id="emf-first-h" className="emf-admin-pane__title">
          {t('first.title')}
        </h2>
      </header>
      <div className="emf-admin-pane__body">
        <p className="emf-admin-muted emf-admin-first__lead">{t('first.body')}</p>
        {readOnly ? null : <PaletteList onAdd={add} where={t('first.hint')} autoFocus={false} />}
      </div>
    </section>
  );
}

export default FirstQuestion;
