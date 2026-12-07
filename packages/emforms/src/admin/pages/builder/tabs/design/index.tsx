/**
 * Design Tab
 *
 * Theme cards (core + add-on themes), accent colour with a live WCAG check, corners, font, layout, progress, labels.
 */

/**
 * External Dependencies
 */
import { Button } from '@cloudflare/kumo';
import { CheckCircle, WarningCircle } from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import type { ReactElement } from 'react';

/**
 * Internal Dependencies
 */
import { COLOR_SCHEMES, type ThemeRef, type ThemeToken } from '@emforms/schema';
import { SelectControl, TextControl } from '@/admin/builder/controls';
import { QueryView, Segmented } from '@/admin/components';
import { catalog } from '@/admin/lib/api';
import { unavailableReason } from '@/admin/lib/catalog';
import { contrastRatio } from '@/admin/lib/contrast';
import { t } from '@/admin/lib/i18n';
import { useBuilder } from '../../context';
import { Preview } from '../build/preview';
import { fixedScheme } from './scheme';

/** Corner presets. */
const CORNERS = { square: '2px', soft: '8px', round: '16px' } as const;

/** Font presets. */
const FONTS = {
  site: 'inherit',
  system: 'system-ui, -apple-system, "Segoe UI", sans-serif',
  serif: 'Georgia, "Times New Roman", serif',
} as const;

/** Key of a value in a preset map. */
function keyOf<K extends string>(map: Record<K, string>, value: string | undefined, fallback: K): K {
  return (Object.entries(map).find(([, v]) => v === value)?.[0] as K | undefined) ?? fallback;
}

/** Renders the Design tab. */
export function DesignTab(): ReactElement {
  const { state, dispatch, readOnly } = useBuilder();
  const display = state.draft.display;
  const cat = useQuery({ queryKey: ['emforms', 'catalog'], queryFn: catalog, staleTime: 300_000 });
  const theme = cat.data?.themes.find((x) => x.id === display.theme.id);
  const tokens = { ...(theme?.tokens ?? {}), ...(display.theme.tokens ?? {}) };
  const fixed = fixedScheme(theme);
  /** Sets one token override. */
  const setToken = (token: ThemeToken, value: string, key = token): void =>
    dispatch({
      type: 'setDisplay',
      patch: { theme: { ...display.theme, tokens: { ...(display.theme.tokens ?? {}), [token]: value } } },
      key: `token:${key}`,
    });
  /** A theme ref for `id` that keeps the chosen colour scheme. */
  const withScheme = (id: string): ThemeRef => (display.theme.scheme ? { id, scheme: display.theme.scheme } : { id });
  const accent = tokens.accent ?? '#2f5ef0';
  const ratio = contrastRatio('#ffffff', accent);
  // The focus ring sits on the form background: needs 3:1 (WCAG 1.4.11).
  const ringRatio = contrastRatio(tokens.bg ?? '#ffffff', accent) ?? contrastRatio('#ffffff', accent);
  const valid = /^#[0-9a-f]{6}$/i.test(accent);
  const passes = ratio !== null && ratio >= 4.5;
  return (
    <div className="emf-admin-design">
      <div className="emf-admin-stack">
        <section className="emf-admin-card emf-admin-card--pad" aria-labelledby="emf-theme-h">
          <h2 id="emf-theme-h" className="emf-admin-h3">
            {t('design.theme')}
          </h2>
          <QueryView query={cat}>
            {(data) => (
              <div className="emf-admin-themes" role="radiogroup" aria-labelledby="emf-theme-h">
                {data.themes.map((th) => {
                  const current = th.id === display.theme.id;
                  // The saved theme stays selectable so a lapsed licence never breaks a live form.
                  const reason = current ? null : unavailableReason(th);
                  return (
                    <label
                      key={th.id}
                      className="emf-admin-theme"
                      data-checked={current || undefined}
                      data-unavailable={reason ? true : undefined}
                    >
                      <input
                        type="radio"
                        name="emf-theme"
                        className="emf-admin-sr"
                        checked={current}
                        disabled={readOnly || reason !== null}
                        onChange={() => dispatch({ type: 'setDisplay', patch: { theme: withScheme(th.id) } })}
                      />
                      {/* Swatch colours come from the theme's own tokens (computed values). */}
                      <span
                        className="emf-admin-theme__swatch"
                        aria-hidden="true"
                        style={{ background: th.tokens.bg, borderColor: th.tokens.muted }}
                      >
                        <span style={{ background: th.tokens.text }} />
                        <span style={{ background: th.tokens.muted }} />
                        <span style={{ background: th.tokens.accent, borderRadius: th.tokens.radius }} />
                      </span>
                      <span className="emf-admin-theme__name">
                        <span>{th.label}</span>
                        {th.sourceLabel ? (
                          <>
                            {' '}
                            <span className="emf-admin-theme__source">{th.sourceLabel}</span>
                          </>
                        ) : null}
                      </span>
                      {reason ? <span className="emf-admin-theme__reason">{reason}</span> : null}
                    </label>
                  );
                })}
              </div>
            )}
          </QueryView>
          <div className="emf-admin-field emf-admin-design__scheme">
            <span className="emf-admin-label">{t('design.scheme')}</span>
            {fixed ? (
              <p className="emf-admin-muted" data-testid="emforms-scheme-fixed">
                {t(fixed === 'dark' ? 'care.scheme.alwaysDark' : 'care.scheme.alwaysLight', {
                  theme: theme?.label ?? '',
                })}
              </p>
            ) : (
              <>
                <Segmented
                  label={t('design.scheme')}
                  value={display.theme.scheme ?? 'light'}
                  onChange={(scheme) =>
                    dispatch({ type: 'setDisplay', patch: { theme: { ...display.theme, scheme } } })
                  }
                  options={COLOR_SCHEMES.map((k) => ({ value: k, label: t(`design.scheme.${k}`) }))}
                  testId="emforms-scheme"
                />
                <span className="emf-admin-help">{t('design.scheme.help')}</span>
              </>
            )}
          </div>
        </section>
        <section className="emf-admin-card emf-admin-card--pad emf-admin-stack" aria-labelledby="emf-adjust-h">
          <div className="emf-admin-row-between">
            <h2 id="emf-adjust-h" className="emf-admin-h3">
              {t('design.adjust')}
            </h2>
            {!readOnly ? (
              <Button
                variant="ghost"
                size="base"
                onClick={() => dispatch({ type: 'setDisplay', patch: { theme: withScheme(display.theme.id) } })}
              >
                {t('design.reset')}
              </Button>
            ) : null}
          </div>
          <div className="emf-admin-field">
            <span className="emf-admin-label" id="emf-accent-l">
              {t('design.accent')}
            </span>
            <div className="emf-admin-inline">
              <input
                type="color"
                className="emf-admin-color"
                aria-labelledby="emf-accent-l"
                value={accent}
                disabled={readOnly}
                onChange={(e) => setToken('accent', e.currentTarget.value)}
              />
              <input
                className="emf-admin-input emf-admin-input--mono emf-admin-input--short"
                aria-labelledby="emf-accent-l"
                value={accent}
                disabled={readOnly}
                maxLength={7}
                onChange={(e) => setToken('accent', e.currentTarget.value)}
              />
            </div>
            <span className={valid && passes ? 'emf-admin-ok-text' : 'emf-admin-error-text'} role="status">
              {valid && passes ? (
                <CheckCircle size={14} aria-hidden="true" />
              ) : (
                <WarningCircle size={14} aria-hidden="true" />
              )}{' '}
              {valid
                ? `${t('design.accent.check', {
                    ratio: ratio ? ratio.toFixed(1) : '?',
                    verdict: passes ? t('design.accent.pass') : t('design.accent.fail'),
                  })} ${ringRatio ? t('design.accent.focus', { ratio: ringRatio.toFixed(1) }) : ''}`.trim()
                : t('design.accent.invalid')}
            </span>
          </div>
          <div className="emf-admin-field">
            <span className="emf-admin-label">{t('design.corners')}</span>
            <Segmented
              label={t('design.corners')}
              value={keyOf(CORNERS, tokens.radius, 'soft')}
              onChange={(k) => setToken('radius', CORNERS[k])}
              options={(['square', 'soft', 'round'] as const).map((k) => ({
                value: k,
                label: t(`design.corners.${k}`),
              }))}
            />
          </div>
          <SelectControl
            label={t('design.font')}
            value={keyOf(FONTS, tokens.font, 'site')}
            disabled={readOnly}
            onChange={(k) => setToken('font', FONTS[k])}
            options={(['site', 'system', 'serif'] as const).map((k) => ({ value: k, label: t(`design.font.${k}`) }))}
          />
          <div className="emf-admin-grid-2">
            <SelectControl
              label={t('design.layout')}
              value={display.layout}
              disabled={readOnly}
              onChange={(layout) => dispatch({ type: 'setDisplay', patch: { layout } })}
              options={(['inline', 'fullpage'] as const).map((k) => ({ value: k, label: t(`design.layout.${k}`) }))}
            />
            <SelectControl
              label={t('design.progress')}
              value={display.progress}
              disabled={readOnly}
              onChange={(progress) => dispatch({ type: 'setDisplay', patch: { progress } })}
              options={(['none', 'bar', 'steps'] as const).map((k) => ({ value: k, label: t(`design.progress.${k}`) }))}
            />
          </div>
          <div className="emf-admin-field">
            <span className="emf-admin-label">{t('preview.mode')}</span>
            <Segmented
              label={t('preview.mode')}
              value={display.mode}
              onChange={(mode) => !readOnly && dispatch({ type: 'setDisplay', patch: { mode } })}
              options={(['classic', 'conversational'] as const).map((k) => ({
                value: k,
                label: t(`common.mode.${k}`),
              }))}
              testId="emforms-display-mode"
            />
          </div>
          <fieldset className="emf-admin-fieldset emf-admin-stack-sm">
            <legend className="emf-admin-label">{t('design.labels')}</legend>
            {(['submit', 'next', 'back'] as const).map((k) => (
              <TextControl
                key={k}
                label={t(`design.label.${k}`)}
                value={display.labels[k]}
                maxLength={60}
                disabled={readOnly}
                onChange={(v) =>
                  dispatch({ type: 'setDisplay', patch: { labels: { ...display.labels, [k]: v } }, key: `label:${k}` })
                }
              />
            ))}
          </fieldset>
        </section>
      </div>
      <Preview draft={state.draft} selectedId={null} compact screens slug={state.slug} />
    </div>
  );
}

export default DesignTab;
