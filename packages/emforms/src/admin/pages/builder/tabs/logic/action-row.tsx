/**
 * Action Row
 *
 * Then [Show / Hide / Jump to / Go to ending] [target], with its own error line and the "hidden until" hint.
 */

/**
 * External Dependencies
 */
import { Button } from '@cloudflare/kumo';
import { X } from '@phosphor-icons/react';
import { type ReactElement, useId } from 'react';

/**
 * Internal Dependencies
 */
import type { LogicAction } from '@emforms/schema';
import { SelectField } from '@/admin/components';
import { t } from '@/admin/lib/i18n';
import { withMissing } from './condition-row';
import { type ActionKind, actionParts, makeAction } from './rule-model';

/**
 * Action Row Props
 */
export interface ActionRowProps {
  /**
   * The action.
   */
  action: LogicAction;

  /**
   * 0-based position.
   */
  index: number;

  /**
   * Target options for a kind.
   */
  targets: (kind: ActionKind) => Array<{ value: string; label: string }>;

  /**
   * Spine numbers.
   */
  numbers: ReadonlyMap<string, string>;

  /**
   * Read-only.
   */
  readOnly: boolean;

  /**
   * Problem shown under the row.
   */
  error: string | null;

  /**
   * Replaces the action.
   */
  onChange: (next: LogicAction) => void;

  /**
   * Removes it (null when it is the only one).
   */
  onRemove: (() => void) | null;
}

/** Renders one action. */
export function ActionRow(props: ActionRowProps): ReactElement {
  const { action, index, readOnly, error, numbers } = props;
  const { kind, target } = actionParts(action);
  const errorId = useId();
  return (
    <fieldset className="emf-admin-logic__action emf-admin-fieldset-reset" data-invalid={error ? true : undefined}>
      <legend className="emf-admin-sr">{`${t('logic.action')} ${index + 1}`}</legend>
      <SelectField<ActionKind>
        label={t('logic.action')}
        value={kind}
        disabled={readOnly}
        onChange={(k) => props.onChange(makeAction(k, ''))}
        testId="emforms-rule-action"
        options={(['show', 'hide', 'jump', 'ending'] as const).map((k) => ({
          value: k,
          label: t(`logic.action.${k}`),
        }))}
      />
      <SelectField
        label={t('logic.target')}
        invalid={Boolean(error)}
        describedBy={error ? errorId : undefined}
        pick={!target}
        value={target || null}
        placeholder={t(kind === 'ending' ? 'logic.pickEnding' : 'logic.pickQuestion')}
        disabled={readOnly}
        onChange={(v) => props.onChange(makeAction(kind, v))}
        testId="emforms-rule-target"
        options={withMissing(props.targets(kind), target)}
      />
      {props.onRemove && !readOnly ? (
        <Button
          variant="ghost"
          size="base"
          shape="square"
          aria-label={t('logic.removeAction', { n: index + 1 })}
          onClick={props.onRemove}
        >
          <X size={14} aria-hidden="true" />
        </Button>
      ) : null}
      {error ? (
        <p id={errorId} className="emf-admin-error-text emf-admin-logic__hint">
          {error}
        </p>
      ) : null}
      {kind === 'show' && target ? (
        <p className="emf-admin-help emf-admin-logic__hint">
          {t('logic.showHint', { num: numbers.get(target) ?? '' })}
        </p>
      ) : null}
    </fieldset>
  );
}

export default ActionRow;
