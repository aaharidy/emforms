/**
 * core/email, core/phone, core/url (builder)
 */

/**
 * External Dependencies
 */
import { At, Globe, Phone } from '@phosphor-icons/react';
import type { ReactElement } from 'react';

/**
 * Internal Dependencies
 */
import type { PhoneSettings } from '@emforms/schema';
import { t } from '@/admin/lib/i18n';
import { TextControl } from '../controls';
import { type FieldSettingsProps, type FieldUi, settingsOf } from './types';

/** Placeholder-only panel. */
function PlaceholderPanel({ field, onSettings, readOnly }: FieldSettingsProps): ReactElement {
  const s = settingsOf<{ placeholder: string }>(field);
  return (
    <TextControl
      label={t('set.placeholder')}
      value={s.placeholder ?? ''}
      disabled={readOnly}
      onChange={(v) => onSettings({ placeholder: v || undefined })}
    />
  );
}

/** Phone panel: placeholder + default country. */
function PhonePanel(props: FieldSettingsProps): ReactElement {
  const s = settingsOf<PhoneSettings>(props.field);
  return (
    <>
      <PlaceholderPanel {...props} />
      <TextControl
        label={t('set.country')}
        help={t('set.country.help')}
        value={s.defaultCountry ?? ''}
        maxLength={2}
        disabled={props.readOnly}
        onChange={(v) => props.onSettings({ defaultCountry: v.toUpperCase() || undefined })}
      />
    </>
  );
}

/** Builder definition: email. */
export const emailUi: FieldUi = {
  type: 'core/email',
  icon: At,
  keywords: 'email mail address',
  defaults: () => ({ label: t('default.core/email'), settings: {}, pii: true }),
  Settings: PlaceholderPanel,
};

/** Builder definition: phone. */
export const phoneUi: FieldUi = {
  type: 'core/phone',
  icon: Phone,
  keywords: 'phone mobile telephone',
  defaults: () => ({ label: t('default.core/phone'), settings: {}, pii: true }),
  Settings: PhonePanel,
};

/** Builder definition: website. */
export const urlUi: FieldUi = {
  type: 'core/url',
  icon: Globe,
  keywords: 'website url link',
  defaults: () => ({ label: t('default.core/url'), settings: {} }),
  Settings: PlaceholderPanel,
};
