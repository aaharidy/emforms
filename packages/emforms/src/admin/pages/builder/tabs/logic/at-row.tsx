/**
 * After Row
 *
 * "After [question]" of a Jump to / Go to ending rule; an ending rule may also run when the form is sent.
 */

/**
 * External Dependencies
 */
import type { ReactElement } from 'react';

/**
 * Internal Dependencies
 */
import type { Field, LogicRule } from '@emforms/schema';
import { SelectField } from '@/admin/components';
import { t } from '@/admin/lib/i18n';
import { questionOption } from '../../question-label';
import { withMissing } from './condition-row';

/** Select value for "when the form is sent" (an ending rule with no `at`). */
const AT_SUBMIT = '__submit';

/**
 * After Row Props
 */
export interface AtRowProps {
  /**
   * The rule.
   */
  rule: LogicRule;

  /**
   * Every action is Go to ending (then "When the form is sent" is a choice).
   */
  endingOnly: boolean;

  /**
   * Questions it may run after.
   */
  fields: readonly Field[];

  /**
   * Spine numbers.
   */
  numbers: ReadonlyMap<string, string>;

  /**
   * Read-only.
   */
  readOnly: boolean;

  /**
   * Problem shown under the select, or null.
   */
  error: string | null;

  /**
   * Replaces the rule.
   */
  onChange: (rule: LogicRule) => void;
}

/** Renders the row. */
export function AtRow({ rule, endingOnly, fields, numbers, readOnly, error, onChange }: AtRowProps): ReactElement {
  return (
    <div className="emf-admin-rule__row">
      <span className="emf-admin-rule__key">{t('logic.after')}</span>
      <div className="emf-admin-stack-sm">
        <SelectField
          label={t('logic.after')}
          className="emf-admin-logic__at"
          invalid={Boolean(error)}
          value={rule.at ?? (endingOnly ? AT_SUBMIT : null)}
          placeholder={t('logic.pickQuestion')}
          disabled={readOnly}
          onChange={(v) => {
            const { at: _old, ...rest } = rule;
            onChange(v && v !== AT_SUBMIT ? { ...rest, at: v } : rest);
          }}
          testId="emforms-rule-at"
          options={withMissing(
            [
              ...(endingOnly ? [{ value: AT_SUBMIT, label: t('logic.at.submitOption') }] : []),
              ...fields.map((f) => ({ value: f.id, label: questionOption(f, numbers) })),
            ],
            rule.at,
          )}
        />
        {error ? (
          <span className="emf-admin-error-text">{error}</span>
        ) : (
          <span className="emf-admin-help">
            {endingOnly && !rule.at ? t('logic.at.submit.help') : t('logic.after.help')}
          </span>
        )}
      </div>
    </div>
  );
}

export default AtRow;
