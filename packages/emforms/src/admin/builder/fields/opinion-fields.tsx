/**
 * core/yes_no, core/rating, core/nps, core/scale (builder)
 */

/**
 * External Dependencies
 */
import { Gauge, SlidersHorizontal, Star, ToggleLeft } from '@phosphor-icons/react';
import type { ReactElement } from 'react';

/**
 * Internal Dependencies
 */
import type { NpsSettings, RatingSettings, ScaleSettings, YesNoSettings } from '@emforms/schema';
import { t } from '@/admin/lib/i18n';
import { NumberControl, SelectControl, TextControl } from '../controls';
import { type FieldSettingsProps, type FieldUi, settingsOf } from './types';

/** Low/high label pair. */
function EndLabels({ field, onSettings, readOnly }: FieldSettingsProps): ReactElement {
  const s = settingsOf<NpsSettings>(field);
  return (
    <div className="emf-admin-grid-2">
      <TextControl
        label={t('set.lowLabel')}
        value={s.lowLabel ?? ''}
        disabled={readOnly}
        onChange={(v) => onSettings({ lowLabel: v || undefined })}
      />
      <TextControl
        label={t('set.highLabel')}
        value={s.highLabel ?? ''}
        disabled={readOnly}
        onChange={(v) => onSettings({ highLabel: v || undefined })}
      />
    </div>
  );
}

/** Yes/no panel. */
function YesNoPanel({ field, onSettings, readOnly }: FieldSettingsProps): ReactElement {
  const s = settingsOf<YesNoSettings>(field);
  return (
    <div className="emf-admin-grid-2">
      <TextControl
        label={t('set.yesLabel')}
        placeholder={t('common.yes')}
        value={s.yesLabel ?? ''}
        disabled={readOnly}
        onChange={(v) => onSettings({ yesLabel: v || undefined })}
      />
      <TextControl
        label={t('set.noLabel')}
        placeholder={t('common.no')}
        value={s.noLabel ?? ''}
        disabled={readOnly}
        onChange={(v) => onSettings({ noLabel: v || undefined })}
      />
    </div>
  );
}

/** Rating panel. */
function RatingPanel({ field, onSettings, readOnly }: FieldSettingsProps): ReactElement {
  const s = settingsOf<RatingSettings>(field);
  return (
    <div className="emf-admin-grid-2">
      <NumberControl
        label={t('set.ratingMax')}
        value={s.max ?? 5}
        min={3}
        max={10}
        disabled={readOnly}
        onChange={(v) => onSettings({ max: v ?? 5 })}
      />
      <SelectControl
        label={t('set.ratingIcon')}
        value={s.icon ?? 'star'}
        disabled={readOnly}
        options={(['star', 'heart', 'thumb'] as const).map((v) => ({ value: v, label: t(`set.ratingIcon.${v}`) }))}
        onChange={(icon) => onSettings({ icon })}
      />
    </div>
  );
}

/** Scale panel. */
function ScalePanel(props: FieldSettingsProps): ReactElement {
  const s = settingsOf<ScaleSettings>(props.field);
  return (
    <>
      <div className="emf-admin-grid-2">
        <SelectControl
          label={t('set.scaleStart')}
          value={String(s.min ?? 1) as '0' | '1'}
          disabled={props.readOnly}
          options={[
            { value: '0', label: '0' },
            { value: '1', label: '1' },
          ]}
          onChange={(v) => props.onSettings({ min: Number(v) })}
        />
        <NumberControl
          label={t('set.max')}
          value={s.max ?? 5}
          min={2}
          max={10}
          disabled={props.readOnly}
          onChange={(v) => props.onSettings({ max: v ?? 5 })}
        />
      </div>
      <EndLabels {...props} />
    </>
  );
}

/** Builder definition: yes/no. */
export const yesNoUi: FieldUi = {
  type: 'core/yes_no',
  icon: ToggleLeft,
  keywords: 'yes no boolean toggle',
  defaults: () => ({ label: t('default.core/yes_no'), settings: {} }),
  Settings: YesNoPanel,
};

/** Builder definition: rating. */
export const ratingUi: FieldUi = {
  type: 'core/rating',
  icon: Star,
  keywords: 'rating stars hearts',
  defaults: () => ({ label: t('default.core/rating'), settings: { max: 5, icon: 'star' } }),
  Settings: RatingPanel,
};

/** Builder definition: NPS. */
export const npsUi: FieldUi = {
  type: 'core/nps',
  icon: Gauge,
  keywords: 'nps net promoter score recommend 0 10',
  defaults: () => ({ label: t('default.core/nps'), settings: {} }),
  Settings: EndLabels,
};

/** Builder definition: opinion scale. */
export const scaleUi: FieldUi = {
  type: 'core/scale',
  icon: SlidersHorizontal,
  keywords: 'scale opinion likert range',
  defaults: () => ({ label: t('default.core/scale'), settings: { min: 1, max: 5 } }),
  Settings: ScalePanel,
};
