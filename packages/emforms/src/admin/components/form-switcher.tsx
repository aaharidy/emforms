/**
 * Form Switcher
 *
 * Picks the form a page shows (Entries, Analytics): a Kumo Select whose rows show the unread count.
 */

/**
 * External Dependencies
 */
import type { ReactElement } from 'react';

/**
 * Internal Dependencies
 */
import { formatNumber } from '@/admin/lib/format';
import { t } from '@/admin/lib/i18n';
import type { FormRow, FormStats } from '@/routes/admin/types';
import { SelectField } from '@emforms/sdk/admin-ui';

/**
 * Form Switcher Props
 */
export interface FormSwitcherProps {
  /**
   * Forms to pick from.
   */
  forms: readonly FormRow[];

  /**
   * Selected form id.
   */
  value: string | null;

  /**
   * Picks a form.
   */
  onChange: (id: string) => void;

  /**
   * Counts by form id, for "· 5 new" in the list.
   */
  stats?: ReadonlyMap<string, FormStats>;

  /**
   * Show the visible "Form" label.
   * @default false
   */
  showLabel?: boolean;
}

/** Renders the switcher. */
export function FormSwitcher({ forms, value, onChange, stats, showLabel = false }: FormSwitcherProps): ReactElement {
  const options = forms.map((f) => {
    const unread = stats?.get(f.id)?.unread ?? 0;
    return {
      value: f.id,
      text: f.title,
      label: (
        <span className="emf-admin-switcher__opt">
          <span className="emf-admin-switcher__title">{f.title}</span>
          {unread ? (
            <span className="emf-admin-badge emf-admin-badge--info">
              {t('forms.newCount', { count: formatNumber(unread) })}
            </span>
          ) : null}
        </span>
      ),
    };
  });
  return (
    <SelectField
      label={t('common.formSwitcher')}
      showLabel={showLabel}
      value={value}
      options={options}
      onChange={onChange}
      disabled={!forms.length}
      placeholder={forms.length ? t('common.formSwitcher') : t('common.formSwitcher.empty')}
      className="emf-admin-switcher"
      testId="emforms-form-switcher"
    />
  );
}

export default FormSwitcher;
