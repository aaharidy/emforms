/**
 * core/number and core/date (builder)
 */

/**
 * External Dependencies
 */
import { CalendarBlank, Hash } from '@phosphor-icons/react';
import type { ReactElement } from 'react';

/**
 * Internal Dependencies
 */
import type { DateSettings, NumberSettings } from '@emforms/schema';
import { t } from '@/admin/lib/i18n';
import { NumberControl, SelectControl, TextControl } from '../controls';
import { type FieldSettingsProps, type FieldUi, settingsOf } from './types';

/** Number panel. */
function NumberPanel({ field, onSettings, readOnly }: FieldSettingsProps): ReactElement {
  const s = settingsOf<NumberSettings>(field);
  return (
    <>
      <div className="emf-admin-grid-2">
        <NumberControl
          label={t('set.min')}
          value={s.min}
          disabled={readOnly}
          onChange={(v) => onSettings({ min: v })}
        />
        <NumberControl
          label={t('set.max')}
          value={s.max}
          disabled={readOnly}
          onChange={(v) => onSettings({ max: v })}
        />
      </div>
      <div className="emf-admin-grid-2">
        <NumberControl
          label={t('set.step')}
          value={s.step}
          min={0}
          disabled={readOnly}
          onChange={(v) => onSettings({ step: v })}
        />
        <TextControl
          label={t('set.unit')}
          value={s.unit ?? ''}
          maxLength={12}
          disabled={readOnly}
          onChange={(v) => onSettings({ unit: v || undefined })}
        />
      </div>
    </>
  );
}

/** Date panel. */
function DatePanel({ field, onSettings, readOnly }: FieldSettingsProps): ReactElement {
  const s = settingsOf<DateSettings>(field);
  return (
    <>
      <SelectControl
        label={t('set.dateFormat')}
        value={s.format ?? 'date'}
        disabled={readOnly}
        options={[
          { value: 'date', label: t('set.dateFormat.date') },
          { value: 'datetime', label: t('set.dateFormat.datetime') },
        ]}
        onChange={(v) => onSettings({ format: v })}
      />
      <div className="emf-admin-grid-2">
        <TextControl
          label={t('set.earliest')}
          placeholder="2026-01-01"
          value={s.min ?? ''}
          disabled={readOnly}
          onChange={(v) => onSettings({ min: v || undefined })}
        />
        <TextControl
          label={t('set.latest')}
          placeholder="2026-12-31"
          value={s.max ?? ''}
          disabled={readOnly}
          onChange={(v) => onSettings({ max: v || undefined })}
        />
      </div>
    </>
  );
}

/** Builder definition: number. */
export const numberUi: FieldUi = {
  type: 'core/number',
  icon: Hash,
  keywords: 'number amount quantity',
  defaults: () => ({ label: t('default.core/number'), settings: {} }),
  Settings: NumberPanel,
};

/** Builder definition: date. */
export const dateUi: FieldUi = {
  type: 'core/date',
  icon: CalendarBlank,
  keywords: 'date day time calendar',
  defaults: () => ({ label: t('default.core/date'), settings: { format: 'date' } }),
  Settings: DatePanel,
};
