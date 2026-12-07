/**
 * Sample Input
 *
 * One "Try an answer" control: a select for choices and yes/no, a slider for scores, a text or number box otherwise.
 */

/**
 * External Dependencies
 */
import type { ReactElement } from 'react';

/**
 * Internal Dependencies
 */
import type { AnswerValue, Field } from '@emforms/schema';
import { SelectField } from '@/admin/components';
import { t } from '@/admin/lib/i18n';

/** Select value for "no answer yet" (Kumo options need a non-empty value). */
const NONE = '__none';

/** Min and max for score questions (NPS 0–10, rating 1–N, scale from its settings). */
export function scaleRange(field: Field): { min: number; max: number } | null {
  const st = field.settings as { max?: number; min?: number; steps?: number };
  if (field.type === 'core/nps') return { min: 0, max: 10 };
  if (field.type === 'core/rating') return { min: 1, max: st.max ?? 5 };
  if (field.type === 'core/scale') return { min: st.min ?? 1, max: st.max ?? st.steps ?? 5 };
  return null;
}

/** A sample-answer input for one question. */
export function SampleInput({
  field,
  label,
  value,
  onChange,
}: {
  field: Field;
  label: string;
  value: AnswerValue | undefined;
  onChange: (v: AnswerValue | undefined) => void;
}): ReactElement {
  if (field.type === 'core/choice') {
    const options = (field.settings as { options?: Array<{ id: string; label: string }> }).options ?? [];
    return (
      <SelectField
        label={label}
        value={String(value ?? '') || NONE}
        onChange={(v) => onChange(v === NONE ? undefined : v)}
        options={[
          { value: NONE, label: t('logic.try.noAnswer') },
          ...options.map((o) => ({ value: o.id, label: o.label })),
        ]}
      />
    );
  }
  if (field.type === 'core/yes_no' || field.type === 'core/consent') {
    return (
      <SelectField
        label={label}
        value={value === undefined ? NONE : String(value)}
        onChange={(v) => onChange(v === NONE ? undefined : v === 'true')}
        options={[
          { value: NONE, label: t('logic.try.noAnswer') },
          { value: 'true', label: t('logic.yes') },
          { value: 'false', label: t('logic.no') },
        ]}
      />
    );
  }
  const scale = scaleRange(field);
  if (scale) {
    const current = typeof value === 'number' ? value : null;
    return (
      <div className="emf-admin-tester-range">
        <input
          type="range"
          className="emf-admin-range"
          aria-label={label}
          min={scale.min}
          max={scale.max}
          step={1}
          value={current ?? scale.min}
          aria-valuetext={current === null ? t('logic.try.none') : String(current)}
          onChange={(e) => onChange(Number(e.currentTarget.value))}
        />
        <output className="emf-admin-tester-range__value">{current ?? '—'}</output>
        {current !== null ? (
          <button type="button" className="emf-admin-linkbtn" onClick={() => onChange(undefined)}>
            {t('logic.try.clear')}
          </button>
        ) : null}
      </div>
    );
  }
  const numeric = field.type === 'core/number';
  return (
    <input
      className="emf-admin-input"
      aria-label={label}
      type={numeric ? 'number' : 'text'}
      value={value === undefined || value === null ? '' : String(value)}
      onChange={(e) => {
        const raw = e.currentTarget.value;
        onChange(raw === '' ? undefined : numeric ? Number(raw) : raw);
      }}
    />
  );
}
