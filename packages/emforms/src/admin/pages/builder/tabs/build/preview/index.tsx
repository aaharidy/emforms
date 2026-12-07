/**
 * Live Preview
 *
 * The real `renderForm()` HTML in a shadow root with the theme sheets (core + add-on), run by the client runtime in
 * preview mode. It follows the selection (page and scroll), and renders tablet and phone at their real width, scaled.
 */

/**
 * External Dependencies
 */
import { useQuery } from '@tanstack/react-query';
import { type CSSProperties, type ReactElement, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

/**
 * Internal Dependencies
 */
import { getController, start } from '@emforms/render/client';
import { evaluateForm } from '@emforms/schema/client';
import type { FormDefinition } from '@emforms/schema';
import { useSlots } from '@/admin/hooks';
import { catalog } from '@/admin/lib/api';
import { t } from '@/admin/lib/i18n';
import { previewSteps } from './preview-steps';
import { markHidden, markSelected, renderPreview, showEndingPreview } from './render-preview';
import { PREVIEW_SHEETS } from './sheets';
import { type PreviewScreen, PreviewToolbar } from './toolbar';
import { DEVICE_WIDTHS, type Device, useDeviceScale } from './use-device-scale';

/**
 * Preview Props
 */
export interface PreviewProps {
  /**
   * Draft to render.
   */
  draft: FormDefinition;

  /**
   * Selected field id.
   */
  selectedId: string | null;

  /**
   * Selects a field clicked in the preview (or reached with the stepper).
   */
  onSelect?: (id: string) => void;

  /**
   * Hide the mode switch (Design tab follows its own display setting).
   * @default false
   */
  compact?: boolean;

  /**
   * Form slug for the frame's address bar.
   */
  slug?: string;

  /**
   * Full-screen use (preview dialog).
   * @default false
   */
  large?: boolean;

  /**
   * Offer the Question / Ending switch (Design tab).
   * @default false
   */
  screens?: boolean;
}

/** Attaches the shadow root once. */
function ensureShadow(host: HTMLElement): ShadowRoot {
  return host.shadowRoot ?? host.attachShadow({ mode: 'open' });
}

/** Adopts the core theme sheets, then the add-on theme sheets (same files the site gets), then the builder sheet. */
function adoptSheets(shadow: ShadowRoot, addonCss: string): void {
  if (!('adoptedStyleSheets' in shadow) || typeof CSSStyleSheet === 'undefined') return;
  if (!('replaceSync' in CSSStyleSheet.prototype)) return;
  const builder = PREVIEW_SHEETS.at(-1) ?? '';
  shadow.adoptedStyleSheets = [...PREVIEW_SHEETS.slice(0, -1), addonCss, builder].map((css) => {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(css);
    return sheet;
  });
}

/** The started preview form in a shadow root, or null. */
function formOf(shadow: ShadowRoot | null | undefined): HTMLFormElement | null {
  return shadow?.querySelector<HTMLFormElement>('form[data-emf]') ?? null;
}

/** Scrolls `area` so `el` sits in its middle. */
function centerIn(area: HTMLElement, el: HTMLElement): void {
  const a = area.getBoundingClientRect();
  const r = el.getBoundingClientRect();
  const top = area.scrollTop + (r.top - a.top) - (a.height - r.height) / 2;
  area.scrollTo?.({ top: Math.max(0, top), behavior: 'smooth' });
}

/** Field id of the first shell the visitor can see now (the current conversational step). */
function visibleShell(form: HTMLFormElement): string | null {
  for (const el of form.querySelectorAll<HTMLElement>('[data-field]')) {
    if (!el.hidden && !el.closest('[hidden]') && el.getClientRects().length) return el.getAttribute('data-field');
  }
  return null;
}

/** Renders the preview pane. */
export function Preview(props: PreviewProps): ReactElement {
  const { draft, selectedId, onSelect, compact = false, slug = '', large = false, screens = false } = props;
  const [screen, setScreen] = useState<PreviewScreen>('question');
  const hostRef = useRef<HTMLElement>(null);
  const [mode, setMode] = useState(draft.display.mode);
  const [device, setDevice] = useState<Device>('desktop');
  const [step, setStep] = useState(0);
  const steps = useMemo(() => previewSteps(draft, mode), [draft, mode]);
  const { stageRef, frameRef, scale, height, width } = useDeviceScale(DEVICE_WIDTHS[device]);
  const cat = useQuery({ queryKey: ['emforms', 'catalog'], queryFn: catalog, staleTime: 300_000 });
  const themeId = draft.display.theme.id;
  const themeLabel = cat.data?.themes.find((x) => x.id === themeId)?.label ?? themeId.split('/').pop() ?? themeId;
  const sheetSlots = useSlots('themeSheets');
  // one string key: the slot list is a new array on every render
  const addonCss = sheetSlots.flatMap((s) => Object.values(s)).join('\n');
  const hidden = useMemo(() => {
    // The one logic evaluator, run with no answers: fields it does not show start hidden.
    const visible = evaluateForm({ definition: draft, answers: {} }).visible;
    return new Set(draft.fields.filter((f) => f.type !== 'core/page_break' && !visible.has(f.id)).map((f) => f.id));
  }, [draft]);
  useEffect(() => setMode(draft.display.mode), [draft.display.mode]);
  // The selection drives the step (question or page).
  useEffect(() => {
    const i = steps.findIndex((s) => s.ids.includes(selectedId ?? ''));
    if (i >= 0) setStep(i);
  }, [selectedId, steps]);
  useLayoutEffect(() => {
    if (hostRef.current) adoptSheets(ensureShadow(hostRef.current), addonCss);
  }, [addonCss]);
  // New HTML only when the draft or mode changes, so answers typed in the preview survive a selection.
  useLayoutEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const shadow = ensureShadow(host);
    const opts = { mode, hidden, hiddenTag: t('preview.hiddenTag') };
    const body = draft.fields.length
      ? renderPreview(draft, opts)
      : `<div class="emf"><p class="emf-admin-empty">${t('preview.empty')}</p></div>`;
    shadow.innerHTML = `<div class="emf-admin-preview-root">${body}</div>`;
    markHidden(shadow, opts);
    start(shadow, { preview: true });
    if (screen === 'ending') showEndingPreview(shadow);
  }, [draft, mode, hidden, screen]);
  // Show the step, mark the selection and bring it into view.
  useLayoutEffect(() => {
    const shadow = hostRef.current?.shadowRoot;
    const form = formOf(shadow);
    if (!shadow || !form || screen === 'ending') return;
    const target = steps[step]?.ids.includes(selectedId ?? '') ? selectedId : steps[step]?.ids[0];
    if (target) getController(form)?.show(target);
    const shell = markSelected(shadow, selectedId);
    // Scroll only the preview pane (scrollIntoView would also move the admin page).
    const stage = stageRef.current;
    if (shell && stage && mode === 'classic') centerIn(stage, shell);
  }, [mode, step, steps, selectedId, stageRef, screen]);
  useEffect(() => {
    const shadow = hostRef.current?.shadowRoot;
    if (!shadow || !onSelect) return;
    /** A click on a question selects it; a click that moves the form on selects the new step. */
    const onClick = (e: Event): void => {
      const id = (e.target as Element | null)?.closest?.('[data-field]')?.getAttribute('data-field');
      if (id) onSelect(id);
      const form = formOf(shadow);
      if (!form || mode !== 'conversational') return;
      requestAnimationFrame(() => {
        const now = visibleShell(form);
        if (now && now !== id) onSelect(now);
      });
    };
    shadow.addEventListener('click', onClick);
    return () => shadow.removeEventListener('click', onClick);
  }, [onSelect, mode]);
  /** Stepper: moves and selects the first question there. */
  const goStep = (i: number): void => {
    setStep(i);
    const id = steps[i]?.ids[0];
    if (id && onSelect) onSelect(id);
  };
  const zoom = Math.round(scale * 100);
  // Computed device size and scale are the inline styles here.
  const frameStyle: CSSProperties = {
    inlineSize: width || undefined,
    transform: scale < 1 ? `scale(${scale})` : undefined,
  };
  const boxStyle: CSSProperties = {
    inlineSize: width ? width * scale : undefined,
    blockSize: height ? height * scale : undefined,
  };
  return (
    <section
      className={`emf-admin-pane emf-admin-preview${large ? ' emf-admin-preview--large' : ''}`}
      aria-labelledby="emf-preview-h"
      data-device={device}
    >
      <header className="emf-admin-pane__head">
        <h2 id="emf-preview-h" className="emf-admin-sr">
          {t('preview.title')}
        </h2>
        <PreviewToolbar
          mode={mode}
          onMode={compact ? undefined : setMode}
          device={device}
          onDevice={setDevice}
          step={step}
          total={steps.length}
          onStep={goStep}
          {...(screens ? { screen, onScreen: setScreen } : {})}
        />
      </header>
      <div className="emf-admin-pane__body emf-admin-preview__stage" ref={stageRef}>
        <div className="emf-admin-preview__box" style={boxStyle}>
          <div className="emf-admin-preview__frame" ref={frameRef} style={frameStyle}>
            <div className="emf-admin-preview__bar" aria-hidden="true">
              <i />
              <i />
              <i />
              <span className="emf-admin-preview__url">{`/f/${slug}`}</span>
              <span>{t('preview.theme', { theme: themeLabel })}</span>
            </div>
            <section
              ref={hostRef}
              className="emf-admin-preview__host"
              aria-label={t('preview.region')}
              data-testid="emforms-preview-host"
            />
          </div>
        </div>
        <p className="emf-admin-help emf-admin-center" data-testid="emforms-preview-size">
          {t('preview.size', { device: t(`preview.${device}`), width: Math.round(width), zoom })}
          {onSelect ? ` ${t('preview.note')}` : ''}
        </p>
      </div>
    </section>
  );
}

export default Preview;
