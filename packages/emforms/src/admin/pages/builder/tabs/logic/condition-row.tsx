/**
 * Condition Row
 *
 * [question] [comparison] [value]: operators and value input follow the question's answer kind.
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
import {
  answerKindOf,
  type Comparison,
  type Field,
  type LiteralValue,
  type LogicOp,
  operatorsForType,
} from '@emforms/schema/client';
import { SelectField } from '@/admin/components';
import { t } from '@/admin/lib/i18n';
import { questionOption } from '../../question-label';

/**
 * Condition Row Props
 */
export interface ConditionRowProps {
  /**
   * The comparison.
   */
  value: Comparison;

  /**
   * Questions it may read.
   */
  fields: readonly Field[];

  /**
   * Spine numbers.
   */
  numbers: ReadonlyMap<string, string>;

  /**
   * 1-based position (for labels).
   */
  n: number;

  /**
   * Read-only.
   */
  readOnly: boolean;

  /**
   * Replaces the comparison.
   */
  onChange: (next: Comparison) => void;

  /**
   * Removes it (null when it is the only one).
   */
  onRemove: (() => void) | null;

  /**
   * Problem shown under the row (linked to the question select).
   */
  error?: string | null;
}

/** Adds a "Deleted question" option when `value` names a question that is gone (never show a raw id). */
export function withMissing(
  options: Array<{ value: string; label: string }>,
  value: string | null | undefined,
): Array<{ value: string; label: string }> {
  if (!value || options.some((o) => o.value === value)) return options;
  return [...options, { value, label: t('care.deletedQuestion') }];
}

/** Ops that take no value. */
const UNARY: readonly LogicOp[] = ['filled', 'empty'];

/** The value input for the left field's kind. */
function ValueInput({
  field,
  value,
  op,
  label,
  disabled,
  onChange,
}: {
  field: Field | undefined;
  value: LiteralValue | undefined;
  op: LogicOp;
  label: string;
  disabled: boolean;
  onChange: (v: LiteralValue) => void;
}): ReactElement {
  if (UNARY.includes(op)) return <span className="emf-admin-muted emf-admin-logic__novalue">{t('logic.noValue')}</span>;
  const kind = field ? answerKindOf(field.type) : 'text';
  if (kind === 'choice') {
    const options = (field?.settings as { options?: Array<{ id: string; label: string }> } | undefined)?.options ?? [];
    const picked = String(Array.isArray(value) ? (value[0] ?? '') : (value ?? ''));
    return (
      <SelectField
        label={label}
        value={picked || null}
        placeholder={t('logic.value')}
        disabled={disabled}
        onChange={(v) => onChange(op === 'in' ? [v] : v)}
        options={options.map((o) => ({ value: o.id, label: o.label }))}
      />
    );
  }
  if (kind === 'boolean') {
    return (
      <SelectField<'true' | 'false'>
        label={label}
        value={value === undefined || value === '' ? null : value === true || value === 'true' ? 'true' : 'false'}
        placeholder={t('logic.value')}
        disabled={disabled}
        onChange={(v) => onChange(v === 'true')}
        options={[
          { value: 'true', label: t('logic.yes') },
          { value: 'false', label: t('logic.no') },
        ]}
      />
    );
  }
  const type = kind === 'number' ? 'number' : kind === 'date' ? 'date' : 'text';
  return (
    <input
      className="emf-admin-input"
      type={type}
      aria-label={label}
      value={value === undefined ? '' : String(value)}
      disabled={disabled}
      onChange={(e) => {
        const raw = e.currentTarget.value;
        onChange(kind === 'number' && raw !== '' && Number.isFinite(Number(raw)) ? Number(raw) : raw);
      }}
    />
  );
}

/** Renders the row. */
export function ConditionRow({
  value,
  fields,
  numbers,
  n,
  readOnly,
  onChange,
  onRemove,
  error = null,
}: ConditionRowProps): ReactElement {
  const leftId = 'field' in value.left ? value.left.field : '';
  const field = fields.find((f) => f.id === leftId);
  const ops = field ? operatorsForType(field.type) : [];
  const right = value.right && 'value' in value.right ? value.right.value : undefined;
  const errorId = useId();
  return (
    <fieldset className="emf-admin-logic__cond emf-admin-fieldset-reset" data-invalid={error ? true : undefined}>
      <legend className="emf-admin-sr">{t('logic.condition', { n })}</legend>
      <SelectField
        label={t('logic.question')}
        invalid={Boolean(error)}
        describedBy={error ? errorId : undefined}
        value={leftId || null}
        placeholder={t('logic.pickQuestion')}
        disabled={readOnly}
        pick={!leftId}
        testId="emforms-cond-question"
        onChange={(id) => {
          const next = fields.find((f) => f.id === id);
          const nextOps = next ? operatorsForType(next.type) : [];
          onChange({
            op: nextOps.includes(value.op) ? value.op : (nextOps[0] ?? 'eq'),
            left: { field: id },
            right: { value: '' },
          });
        }}
        options={withMissing(
          fields.map((f) => ({ value: f.id, label: questionOption(f, numbers) })),
          leftId,
        )}
      />
      <SelectField<LogicOp>
        label={t('logic.op')}
        value={value.op}
        disabled={readOnly || !field}
        onChange={(op) =>
          onChange(
            UNARY.includes(op)
              ? { op, left: value.left }
              : { op, left: value.left, right: value.right ?? { value: '' } },
          )
        }
        options={(ops.length ? ops : (['eq'] as const)).map((op) => ({ value: op, label: t(`logic.op.${op}`) }))}
      />
      <ValueInput
        field={field}
        value={right}
        op={value.op}
        label={t('logic.value')}
        disabled={readOnly}
        onChange={(v) => onChange({ ...value, right: { value: v } })}
      />
      {onRemove && !readOnly ? (
        <Button
          variant="ghost"
          size="base"
          shape="square"
          aria-label={t('logic.removeCondition', { n })}
          onClick={onRemove}
        >
          <X size={14} aria-hidden="true" />
        </Button>
      ) : null}
      {error ? (
        <p id={errorId} className="emf-admin-error-text emf-admin-logic__hint">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}

export default ConditionRow;
