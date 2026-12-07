/**
 * core/short_text (builder)
 */

/**
 * External Dependencies
 */
import { TextT } from '@phosphor-icons/react';
import type { ReactElement } from 'react';

/**
 * Internal Dependencies
 */
import type { ShortTextSettings } from '@emforms/schema';
import { t } from '@/admin/lib/i18n';
import { NumberControl, SelectControl, TextControl } from '../controls';
import { type FieldSettingsProps, type FieldUi, settingsOf } from './types';

/** Autofill tokens offered in the panel. */
const AUTOFILL = ['', 'name', 'organization', 'street-address', 'address-level2', 'country-name'] as const;

/** Label key per autofill token. */
const AUTOFILL_LABEL = {
  '': 'set.autocomplete.none',
  name: 'set.autocomplete.name',
  organization: 'set.autocomplete.organization',
  'street-address': 'set.autocomplete.street',
  'address-level2': 'set.autocomplete.city',
  'country-name': 'set.autocomplete.country',
} as const;

/** Settings panel. */
function ShortTextSettingsPanel({ field, onSettings, readOnly }: FieldSettingsProps): ReactElement {
  const s = settingsOf<ShortTextSettings>(field);
  return (
    <>
      <TextControl
        label={t('set.placeholder')}
        help={t('set.placeholder.help')}
        value={s.placeholder ?? ''}
        disabled={readOnly}
        onChange={(v) => onSettings({ placeholder: v || undefined })}
      />
      <NumberControl
        label={t('set.maxLength')}
        value={s.maxLength}
        min={1}
        max={255}
        disabled={readOnly}
        onChange={(v) => onSettings({ maxLength: v })}
      />
      <SelectControl
        label={t('set.autocomplete')}
        value={(s.autocomplete ?? '') as (typeof AUTOFILL)[number]}
        disabled={readOnly}
        options={AUTOFILL.map((v) => ({ value: v, label: t(AUTOFILL_LABEL[v]) }))}
        onChange={(v) => onSettings({ autocomplete: v || undefined })}
      />
    </>
  );
}

/** Builder definition. */
export const shortTextUi: FieldUi = {
  type: 'core/short_text',
  icon: TextT,
  keywords: 'text name line input',
  defaults: () => ({ label: t('default.core/short_text'), settings: {} }),
  Settings: ShortTextSettingsPanel,
};
