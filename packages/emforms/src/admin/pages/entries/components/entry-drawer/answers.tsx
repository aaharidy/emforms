/**
 * Spine Answers
 *
 * The answers of an entry (or an add-on source row) on the question spine, as text through `answerToText`.
 */

/**
 * External Dependencies
 */
import type { ReactElement } from 'react';

/**
 * Internal Dependencies
 */
import { answerToText, recallLabel } from '@emforms/schema/client';
import type { Answers, Field } from '@emforms/schema';
import { SpineChip } from '@/admin/components';
import { t } from '@/admin/lib/i18n';
import { buildSpine } from '@/admin/lib/spine';

/**
 * Spine Answers Props
 */
export interface SpineAnswersProps {
  /**
   * Questions as the visitor saw them.
   */
  fields: readonly Field[];

  /**
   * Answers by field id.
   */
  answers: Answers;
}

/** Renders the answers section. */
export function SpineAnswers({ fields, answers }: SpineAnswersProps): ReactElement {
  const spine = buildSpine(fields).filter(
    (s) => s.field.type !== 'core/page_break' && s.field.type !== 'core/statement',
  );
  return (
    <section aria-labelledby="emf-drawer-answers">
      <h3 id="emf-drawer-answers" className="emf-admin-section-label">
        {t('drawer.answers')}
      </h3>
      <ol className="emf-admin-answers">
        {spine.map((s) => {
          const text = answerToText(s.field, answers[s.field.id], { separator: ', ' });
          return (
            <li key={s.field.id} className="emf-admin-answers__row">
              <SpineChip label={s.number ?? ''} kind={s.number === 'H' ? 'page' : 'question'} />
              <div>
                <p className="emf-admin-answers__q">{recallLabel(s.field.label, fields)}</p>
                <p className={text ? 'emf-admin-answers__a' : 'emf-admin-answers__none'}>
                  {text || t('drawer.noAnswer')}
                </p>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

export default SpineAnswers;
