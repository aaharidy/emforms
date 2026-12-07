/**
 * Preview Toolbar
 *
 * Display mode (or, on the Design tab, which screen: a question or the ending), device size (with tooltips) and a
 * stepper: questions in conversational mode, pages in classic mode.
 */

/**
 * External Dependencies
 */
import { Button } from '@cloudflare/kumo';
import { CaretLeft, CaretRight, Desktop, DeviceMobile, DeviceTablet } from '@phosphor-icons/react';
import type { ReactElement } from 'react';

/**
 * Internal Dependencies
 */
import { Segmented } from '@/admin/components';
import { t } from '@/admin/lib/i18n';
import type { Device } from './use-device-scale';

/**
 * Preview Toolbar Props
 */
export interface PreviewToolbarProps {
  /**
   * Display mode.
   */
  mode: 'classic' | 'conversational';

  /**
   * Changes the mode (absent: no mode switch).
   */
  onMode?: ((mode: 'classic' | 'conversational') => void) | undefined;

  /**
   * Device size.
   */
  device: Device;

  /**
   * Changes the device.
   */
  onDevice: (device: Device) => void;

  /**
   * Current step (0-based) and how many (questions or pages); no stepper when `total` < 2.
   */
  step: number;

  /**
   * Steps in all.
   */
  total: number;

  /**
   * Moves to a step.
   */
  onStep: (step: number) => void;

  /**
   * Which screen shows (Design tab): a question or the ending.
   */
  screen?: PreviewScreen;

  /**
   * Changes the screen (absent: no screen switch).
   */
  onScreen?: ((screen: PreviewScreen) => void) | undefined;
}

/** Screens the Design preview can show. */
export type PreviewScreen = 'question' | 'ending';

/** Renders the tools row. */
export function PreviewToolbar(props: PreviewToolbarProps): ReactElement {
  const { mode, device, step, total } = props;
  const label = mode === 'conversational' ? 'preview.step' : 'preview.page';
  return (
    <div className="emf-admin-preview__tools">
      {props.onMode ? (
        <Segmented
          small
          label={t('preview.mode')}
          value={mode}
          onChange={props.onMode}
          testId="emforms-preview-mode"
          options={[
            { value: 'classic', label: t('common.mode.classic') },
            { value: 'conversational', label: t('common.mode.conversational') },
          ]}
        />
      ) : null}
      {props.onScreen ? (
        <Segmented
          small
          label={t('preview.screen')}
          value={props.screen ?? 'question'}
          onChange={props.onScreen}
          testId="emforms-preview-screen"
          options={[
            { value: 'question', label: t('preview.screen.question') },
            { value: 'ending', label: t('preview.screen.ending') },
          ]}
        />
      ) : null}
      <Segmented
        small
        label={t('preview.device')}
        value={device}
        onChange={props.onDevice}
        testId="emforms-preview-device"
        options={[
          {
            value: 'desktop',
            label: <Desktop size={16} aria-hidden="true" />,
            ariaLabel: t('preview.desktop'),
          },
          {
            value: 'tablet',
            label: <DeviceTablet size={16} aria-hidden="true" />,
            ariaLabel: t('preview.tablet'),
          },
          {
            value: 'phone',
            label: <DeviceMobile size={16} aria-hidden="true" />,
            ariaLabel: t('preview.phone'),
          },
        ]}
      />
      {total > 1 && props.screen !== 'ending' ? (
        <div className="emf-admin-stepper" data-testid="emforms-preview-stepper">
          <Button
            variant="ghost"
            shape="square"
            aria-label={t(mode === 'conversational' ? 'preview.prev' : 'preview.prevPage')}
            disabled={step <= 0}
            onClick={() => props.onStep(step - 1)}
          >
            <CaretLeft size={16} aria-hidden="true" className="emf-admin-flip" />
          </Button>
          <span aria-live="polite">{t(label, { n: Math.min(step + 1, total), total })}</span>
          <Button
            variant="ghost"
            shape="square"
            aria-label={t(mode === 'conversational' ? 'preview.next' : 'preview.nextPage')}
            disabled={step >= total - 1}
            onClick={() => props.onStep(step + 1)}
          >
            <CaretRight size={16} aria-hidden="true" className="emf-admin-flip" />
          </Button>
        </div>
      ) : null}
    </div>
  );
}

export default PreviewToolbar;
