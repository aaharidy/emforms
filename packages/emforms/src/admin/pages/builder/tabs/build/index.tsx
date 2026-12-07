/**
 * Build Tab
 *
 * Three panes that scroll on their own: spine outline, live preview, field settings. Below 1280 px the preview sits
 * behind an Edit / Preview switch in the header's tab row; below 768 px one pane at a time (Questions / Edit /
 * Preview), starting on Questions.
 */

/**
 * External Dependencies
 */
import { type CSSProperties, type ReactElement, useCallback } from 'react';

/**
 * Internal Dependencies
 */
import { useBuilder } from '../../context';
import { useIssues } from '../../hooks/use-issues';
import { FieldSettings } from './field-settings';
import { FirstQuestion } from './first-question';
import { Outline } from './outline';
import { Preview } from './preview';
import { usePaneHeight } from './use-pane-height';
import { useMedia } from './use-media';
import { type BuildView, BuildViewSwitch, NARROW, PHONE, shownView } from './view-switch';

export { useMedia } from './use-media';
export type { BuildView } from './view-switch';

/** Renders the Build tab. */
export function BuildTab(): ReactElement {
  const { state, dispatch, buildView = 'outline', setBuildView } = useBuilder();
  const issues = useIssues(state.draft);
  const narrow = useMedia(NARROW);
  const phone = useMedia(PHONE);
  const { ref, height } = usePaneHeight(!phone);
  const empty = state.draft.fields.length === 0;
  const onSelect = useCallback((id: string) => dispatch({ type: 'select', id }), [dispatch]);
  // On phones, picking a question in the list opens its settings.
  const onPick = useCallback(() => {
    if (phone) setBuildView?.('edit');
  }, [phone, setBuildView]);
  const shown: BuildView = shownView(buildView, phone);
  return (
    <div className="emf-admin-build" data-view={narrow ? shown : 'all'} data-empty={empty || undefined}>
      <BuildViewSwitch where="tab" />
      {/* Measured pane height is the one inline style here. */}
      <div
        ref={ref}
        className="emf-admin-build__grid"
        style={height ? ({ '--emf-build-h': `${height}px` } as CSSProperties) : undefined}
      >
        <Outline onPick={onPick} />
        {empty ? (
          <FirstQuestion />
        ) : (
          <Preview draft={state.draft} selectedId={state.selectedId} onSelect={onSelect} slug={state.slug} />
        )}
        <FieldSettings issues={issues} />
      </div>
    </div>
  );
}

export default BuildTab;
