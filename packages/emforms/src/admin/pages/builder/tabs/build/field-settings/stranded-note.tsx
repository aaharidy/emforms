/**
 * Stranded Note
 *
 * Warns when a question is "hidden until a logic rule shows it" while no rule shows it: visitors would never see it
 * (Typeform and Fluent Forms warn the same way). Offers to show it always or to add a rule.
 */

/**
 * External Dependencies
 */
import { Banner, Button } from '@cloudflare/kumo';
import type { ReactElement } from 'react';

/**
 * Internal Dependencies
 */
import type { Field } from '@emforms/schema';
import { PageLink } from '@/admin/components';
import { holdFocus } from '@/admin/lib/focus';
import { t } from '@/admin/lib/i18n';
import { useBuilder } from '../../../context';
import { shownByRules } from '../../../state/logic-cleanup';

/**
 * Stranded Note Props
 */
export interface StrandedNoteProps {
  /**
   * The selected field.
   */
  field: Field;
}

/** Renders the warning, or nothing when a rule shows the field (or it is not hidden). */
export function StrandedNote({ field }: StrandedNoteProps): ReactElement | null {
  const { state, dispatch, readOnly } = useBuilder();
  if (!field.hiddenByDefault || shownByRules(state.draft.logic).has(field.id)) return null;
  return (
    <Banner
      variant="alert"
      title={t('care.hidden.stranded.title')}
      data-testid="emforms-stranded-hidden"
      description={
        <span className="emf-admin-stack-sm">
          <span>{t('care.hidden.stranded.body')}</span>
          {!readOnly ? (
            <span className="emf-admin-inline">
              <Button
                variant="secondary"
                size="base"
                onClick={() => {
                  dispatch({ type: 'updateField', id: field.id, patch: { hiddenByDefault: undefined } });
                  holdFocus(() => document.querySelector<HTMLElement>('[data-testid="emforms-field-label"]'), 20);
                }}
                data-testid="emforms-show-always"
              >
                {t('care.hidden.showAlways')}
              </Button>
              <PageLink to="/edit" query={{ form: state.formId, tab: 'logic' }}>
                {t('care.hidden.addRule')}
              </PageLink>
            </span>
          ) : null}
        </span>
      }
    />
  );
}

export default StrandedNote;
