/**
 * core/long_text (builder)
 */

/**
 * External Dependencies
 */
import { TextAlignLeft } from '@phosphor-icons/react';
import type { ReactElement } from 'react';

/**
 * Internal Dependencies
 */
import { type LongTextSettings, MAX_LONG_TEXT_CHARS } from '@emforms/schema';
import { t } from '@/admin/lib/i18n';
import { NumberControl, TextControl } from '../controls';
import { type FieldSettingsProps, type FieldUi, settingsOf } from './types';

/** Settings panel. */
function LongTextSettingsPanel({ field, onSettings, readOnly }: FieldSettingsProps): ReactElement {
  const s = settingsOf<LongTextSettings>(field);
  return (
    <>
      <TextControl
        label={t('set.placeholder')}
        value={s.placeholder ?? ''}
        disabled={readOnly}
        onChange={(v) => onSettings({ placeholder: v || undefined })}
      />
      <NumberControl
        label={t('set.maxLength')}
        value={s.maxLength}
        min={1}
        max={MAX_LONG_TEXT_CHARS}
        disabled={readOnly}
        onChange={(v) => onSettings({ maxLength: v })}
      />
      <NumberControl
        label={t('set.rows')}
        value={s.rows}
        min={2}
        max={20}
        disabled={readOnly}
        onChange={(v) => onSettings({ rows: v })}
      />
    </>
  );
}

/** Builder definition. */
export const longTextUi: FieldUi = {
  type: 'core/long_text',
  icon: TextAlignLeft,
  keywords: 'paragraph message comment textarea',
  defaults: () => ({ label: t('default.core/long_text'), settings: { maxLength: 1000 } }),
  Settings: LongTextSettingsPanel,
};
