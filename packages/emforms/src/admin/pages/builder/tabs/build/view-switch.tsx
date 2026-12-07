/**
 * Build View Switch
 *
 * Edit / Preview (plus Questions on phones) for screens too narrow for three panes. From 768 px it sits in the
 * header's tab row, so the panes start right under the header; on phones it heads the Build tab.
 */

/**
 * External Dependencies
 */
import type { ReactElement } from 'react';

/**
 * Internal Dependencies
 */
import { Segmented } from '@/admin/components';
import { t } from '@/admin/lib/i18n';
import { useBuilder } from '../../context';
import { useMedia } from './use-media';

/** Pane names. */
export type BuildView = 'outline' | 'edit' | 'preview';

/** Width under which the preview hides behind the switch. */
export const NARROW = '(max-width: 1279px)';

/** Width under which one pane shows at a time. */
export const PHONE = '(max-width: 767px)';

/** The pane on screen: wider screens show Edit where phones show Questions. */
export function shownView(view: BuildView, phone: boolean): BuildView {
  return !phone && view === 'outline' ? 'edit' : view;
}

/**
 * Build View Switch Props
 */
export interface BuildViewSwitchProps {
  /**
   * Where it renders: `header` (768–1279 px) or `tab` (phones).
   */
  where: 'header' | 'tab';
}

/** Renders the switch when it belongs at this width and place, else nothing. */
export function BuildViewSwitch({ where }: BuildViewSwitchProps): ReactElement | null {
  const { state, buildView = 'outline', setBuildView } = useBuilder();
  const narrow = useMedia(NARROW);
  const phone = useMedia(PHONE);
  if (!narrow || !setBuildView || state.draft.fields.length === 0) return null;
  if ((where === 'tab') !== phone) return null;
  const options = [
    ...(phone ? [{ value: 'outline' as const, label: t('build.view.outline') }] : []),
    { value: 'edit' as const, label: t('preview.edit') },
    { value: 'preview' as const, label: t('preview.show') },
  ];
  return (
    <div
      className={where === 'tab' ? 'emf-admin-build__switch' : 'emf-admin-build__switch emf-admin-build__switch--head'}
    >
      <Segmented
        label={t('build.view')}
        value={shownView(buildView, phone)}
        onChange={setBuildView}
        options={options}
        testId="emforms-build-view"
      />
    </div>
  );
}

export default BuildViewSwitch;
